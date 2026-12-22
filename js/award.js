'use strict';
// ===== 表彰状：A3横・縦書き =====
// CERTIFICATES：大会の前に、市販の賞状用紙（枠だけ）へ題字・クラス・順位・殿・本文・日付・主催者を印刷する。枠と印は作らない（印の場所は空ける）
// PRINT：当日、できあがった表彰状に名前だけを重ねて印刷する
// 位置は mm（紙の右端・上端から）。
const AW_RANKS = [['first', '優勝'], ['second', '準優勝'], ['third', '三位']];
const AW_PAPER0 = { x: 149, top: 76.5, bottom: 223, size: 17, rank: false, wide: false };
// 用紙がA3ワイド（435×312mm）のときは、A3で作った面を紙の中央に置く。まわりの差は AW_WIDE mm ずつ
const AW_WIDE = 7.5;
function awFit(d) {
  if (awPaper().wide) d.pdf.getPages().forEach(p => { const m = AW_WIDE * KP.MM, { width, height } = p.getSize(); p.setSize(width + m * 2, height + m * 2); p.translateContent(m, m); });
  return d.save();
}
// 用紙の位置（paper）と表彰状の文面（text）は大会の設定 meta.award に入れて、どの端末でも同じにする
// LOCK中の大会は保存せず、開いているあいだだけ試せる（awDraft）
let awDraft = null, awDraftTid = '';
function awSaved() { return Object.assign({}, (SETUP.meta || {}).award, awDraftTid === TID ? awDraft : null); }
function awPaper() { return Object.assign({}, AW_PAPER0, awSaved().paper); }
async function awSave(part) {
  if (isLocked()) { awDraft = Object.assign({}, awDraftTid === TID ? awDraft : null, part); awDraftTid = TID; return true; }
  return saveSetup(ed => { ed.meta.award = Object.assign({}, ed.meta.award, part); }, '表彰状の設定');
}

// 本文の太い筆文字に合わせて、輪郭を足して少し太くする
const awBold = size => ({ renderMode: PDFLib.TextRenderingMode.FillAndOutline, strokeWidth: size * 0.025, strokeColor: PDFLib.rgb(0, 0, 0) });

// 順位と名前を縦書きで描く。s = { rank: '優勝', name: '神野 玲' }。名前の位置は順位の長さで決まるので、順位を印刷しないときも rank は渡す
function awDraw(pg, s, P) {
  const MM = KP.MM, cx = pg.W - P.x * MM, max = P.size * MM, top = P.top * MM, bottom = P.bottom * MM;
  const fo = pg.font('YV');
  const put = (ch, y, size) => { // y = 文字の枠の上端
    const f = pg.doc.has('YV', ch) || !pg.doc.F.B ? fo : pg.font('B');
    pg.pg.drawText(ch, { x: cx - f.widthOfTextAtSize(ch, size) / 2, y: pg.H - y - size * 0.88, size, font: f, ...awBold(size) });
  };
  const rk = Array.from(s.rank), rs = max * 0.94, rp = rs * 1.06;
  if (P.rank) rk.forEach((ch, i) => put(ch, top + i * rp, rs));
  const y0 = top + rk.length * rp + max * 0.8, Z = Math.max(max, bottom - y0);
  const name = (s.name || '').trim(); if (!name) return;
  if (/[A-Za-z]/.test(name)) { // 英字の名前は横向きに寝かせる
    let size = max; while (size > 6 && fo.widthOfTextAtSize(name, size) > Z) size -= 0.5;
    pg.pg.drawText(name, { x: cx - size * 0.36, y: pg.H - y0 - (Z - fo.widthOfTextAtSize(name, size)) / 2, size, font: fo, rotate: PDFLib.degrees(-90), ...awBold(size) });
    return;
  }
  const at = []; let u = 0; // u = 文字の位置（文字の送りを1として、姓と名の間は0.4あける）
  name.split(/[\s　]+/).forEach((part, k) => { if (k) u += 0.4; Array.from(part).forEach(ch => { at.push([ch, u]); u++; }); });
  const span = at.length ? at[at.length - 1][1] : 0;
  const size = Math.min(max, Z / (span * 1.04 + 1)), step = span ? Math.min((Z - size) / span, size * 1.45) : 0;
  const y1 = y0 + (Z - size - step * span) / 2;
  at.forEach(([ch, v]) => put(ch, y1 + v * step, size));
}
async function awPdf(sheets, title) {
  const P = awPaper();
  let d = await KP.doc(['YV'], title);
  // 筆文字の書体にない字があるときだけ、ゴシック体で補う
  const miss = [...new Set(sheets.flatMap(s => Array.from(s.name)).filter(ch => ch.trim() && !d.has('YV', ch)))];
  if (miss.length) { d = await KP.doc(['YV', 'B'], title); toast('筆文字にない字があります：' + miss.join(' '), 6000); }
  sheets.forEach(s => awDraw(d.page(...A3L), s, P));
  return awFit(d);
}
function awPreview(sheets, title) {
  const path = KP.safeName(title) + '.pdf';
  return kitPreview({ key: 'award', en: 'AWARDS', ja: title, files: async () => [{ path, data: await awPdf(sheets, title) }] });
}
// そのクラスで印刷できるもの。決勝の前は、決勝の2人を「優勝」「準優勝」の両方で出せる
function awSheets(c) {
  const p = placings(c), out = [], R = RS[c.id] || {}, q = qualOf(c);
  AW_RANKS.forEach(([k, rank]) => { if (p[k]) out.push({ rank, name: anName(p[k]), on: true }); });
  if (!p.first) {
    const fin = [q.all, q.one].map(id => R[id] && R[id].winner).filter(Boolean);
    if (fin.length === 2) out.unshift(...['優勝', '準優勝'].flatMap(rank => fin.map(n => ({ rank, name: anName(n), on: false, pre: true }))));
  }
  return out;
}
async function awPrint(c) {
  const list = awSheets(c), t = anGroup(c) + '　' + (anHand(c) === 'LEFT' ? 'レフトハンド' : 'ライトハンド');
  const sel = await modal(close => {
    const row = s => { s.box = h('input', { type: 'checkbox', checked: s.on }); return h('label', { class: 'aw-row' }, s.box, h('span', { class: 'aw-rk' }, s.rank), h('b', null, s.name)); };
    const pre = list.filter(s => s.pre), fix = list.filter(s => !s.pre);
    return [h('h3', null, t), fix.map(row), pre.length ? h('div', { class: 'aw-pre' }, '決勝の前に印刷') : null, pre.map(row),
      h('div', { class: 'row', style: 'margin-top:12px' },
        h('button', { class: 'pri', onclick: () => { const a = list.filter(s => s.box.checked); if (!a.length) return toast('印刷する人を選んでください'); close(a); } }, 'PREVIEW'),
        h('button', { onclick: () => { list.forEach(s => { s.box.checked = s.on; }); close(null); } }, 'CANCEL'))];
  });
  if (sel) awPreview(sel, '表彰状_' + t);
}
// 用紙に合わせて位置を直す
async function awSetup() {
  const P = awPaper();
  const F = [['x', '紙の右端から文字の中心まで'], ['top', '紙の上端から順位の上まで'], ['bottom', '紙の上端から名前の下まで（「殿」の少し上）'], ['size', '文字の大きさ']];
  const r = await modal(close => {
    const inp = {}, rk = h('input', { type: 'checkbox', checked: P.rank }), off = w => (w ? AW_WIDE : 0); // 画面の数字は、使う紙の端から測った mm
    let wide = !!P.wide;
    const pp = h('select', { onchange: () => { const w = pp.value === 'wide', d = off(w) - off(wide); wide = w; for (const k of ['x', 'top', 'bottom']) { const v = parseFloat(inp[k].value); if (v > 0) inp[k].value = v + d; } } }, h('option', { value: '' }, 'A3（420×297mm）'), h('option', { value: 'wide' }, 'A3ワイド（435×312mm）'));
    pp.value = wide ? 'wide' : '';
    const read = () => { const o = { rank: rk.checked, wide }; for (const [k] of F) { const v = parseFloat(inp[k].value) - (k === 'size' ? 0 : off(wide)); if (!(v > 0 && v < 420)) return null; o[k] = v; } return o.x < 420 && o.bottom <= 297 && o.top + o.size * 4 < o.bottom ? o : null; };
    const done = test => { const o = read(); if (!o) return toast('数字を確認してください'); close({ o, test }); };
    return [h('h3', null, '用紙と名前の位置'),
      h('label', { class: 'aw-t' }, h('span', null, '用紙'), pp),
      h('label', { class: 'aw-row' }, rk, h('b', null, '順位も当日に印刷する')),
      F.map(([k, lab]) => h('label', { class: 'aw-f' }, h('span', null, lab), inp[k] = h('input', { type: 'number', step: '0.5', inputmode: 'decimal', value: P[k] + (k === 'size' ? 0 : off(wide)) }), 'mm')),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => done(false) }, 'SAVE'), h('button', { onclick: () => done(true) }, 'TEST'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (!r) return;
  if (!await awSave({ paper: r.o })) return;
  if (r.test) awPreview([{ rank: '準優勝', name: '見本 太郎' }], '表彰状_位置合わせ');
}

// ---------- CERTIFICATES：表彰状そのもの（名前だけ空けておく） ----------
const awKan = n => { n = +n; const d = '〇一二三四五六七八九', t = Math.floor(n / 10), o = n % 10; return (t ? (t > 1 ? d[t] : '') + '十' : '') + (o || !t ? d[o] : ''); };
function awDateJa(s) { // 2026.12.20 → 令和八年十二月二十日
  const m = String(s || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); if (!m) return String(s || '');
  const y = m[1] - 2018; return '令和' + (y === 1 ? '元' : awKan(y)) + '年' + awKan(m[2]) + '月' + awKan(m[3]) + '日';
}
// 主催者名・肩書き・代表者名は、前に入れたものを次の大会でも最初から出す（この端末）
function awLast() { try { return JSON.parse(lsGet('awLast', '{}')) || {}; } catch (e) { return {}; } }
function awText() {
  const m = SETUP.meta || {}, L = awLast();
  return Object.assign({ title: '表彰状', body: 'あなたは' + (m.name || '') + '\nに於いて頭書の成績を\n収められました\nよってここに表彰致します', date: awDateJa(m.date), org: L.org || '', post: L.post || '', rep: L.rep || '' }, awSaved().text);
}
// 上部中央のロゴ：登録した画像。なければJAWAのロゴ（ネームホルダーと同じもの）
function awLogo() { const d = awDraftTid === TID && awDraft && awDraft.logo; return d || (typeof PRIV !== 'undefined' && PRIV && PRIV.kitLogos && PRIV.kitLogos.cert) || 'img/jawa.png'; }
// 「Aクラス　80kg超級」＋レフト → 「Aクラス +80kg級レフトハンド」
function awClass(c) {
  const g = anGroup(c).replace(/[\s　]+/g, ' ').replace(/(\d+)\s*kg\s*(以下|未満|超|以上)級?/i, (x, n, k) => (/以下|未満/.test(k) ? '-' : '+') + n + 'kg級');
  return g + (/級$/.test(g) ? '' : ' ') + (anHand(c) === 'LEFT' ? 'レフトハンド' : 'ライトハンド');
}
// 縦書きの部品に分ける。u＝縦に使う長さ（文字の大きさを1として）、j＝前の部品とのあいだで行を変えない
// 漢字・かな・大文字の英字は1字ずつ縦に。2〜3桁の数字と kg は横に並べて1字ぶん。小文字まじりの英単語は寝かせる
function awTokens(fo, text) {
  return (String(text).match(/kg|[+\-]?\d+(?=kg)|[A-Za-z0-9][A-Za-z0-9'&.\-]*|[\s　]+|[^]/gu) || []).flatMap(t => {
    if (/^[\s　]/.test(t)) return { t: '', u: 0.45 };
    if (t === 'kg' || /^[+\-]?\d{1,3}$/.test(t)) return { t, u: t === 'kg' ? 1.12 : 1, k: 'h' };
    if (/^[A-Z0-9'&.\-]+$/.test(t)) return Array.from(t).map((ch, i) => ({ t: ch, u: 0.86, k: 'c', j: i > 0 }));
    if (/^[A-Za-z0-9]/.test(t)) return { t, u: fo.widthOfTextAtSize(t, 1) + 0.1, k: 'r' };
    return { t, u: 1, j: /^[ーっゃゅょッャュョァィゥェォ々、。，．・）」＋+!！?？]$/.test(t) };
  });
}
const awLen = l => l.reduce((a, t) => a + t.u, 0);
// 1行（縦）。o = { x, top, bottom, size, just }（mm）。長いときは小さくする。just＝上から下までに広げる
function awCol(pg, toks, o) {
  const MM = KP.MM, fo = pg.font('YV'), cx = pg.W - o.x * MM, H = (o.bottom - o.top) * MM, latin = s => ({ ...awBold(s), strokeWidth: s * 0.05 });
  while (toks.length && !toks[toks.length - 1].t) toks = toks.slice(0, -1);
  const U = awLen(toks); if (!U) return;
  // 長い行は、まずかなの字間を詰めてから小さくする（実物の表彰状と同じ）
  const n = toks.filter(t => t.t).length, kana = t => /^[ぁ-ゖァ-ヺー]$/.test(t.t), kn = toks.filter(kana).length;
  const size = Math.min(o.size * MM, H / (U - kn * 0.14)), over = U * size - H;
  const lead = o.just && n > 1 ? -over / (n - 1) : over > 0 ? 0 : Math.min(size * 0.02, -over / Math.max(1, n - 1)), cut = !o.just && over > 0 && kn ? over / kn : 0;
  let y = o.top * MM;
  toks.forEach(k => {
    const mid = pg.H - y - k.u * size / 2; // この部品の上下の中央
    if (k.k === 'r') pg.pg.drawText(k.t, { x: cx - size * 0.36, y: pg.H - y - size * 0.05, size, font: fo, rotate: PDFLib.degrees(-90), ...latin(size) });
    else if (k.k === 'c') pg.pg.drawText(k.t, { x: cx - fo.widthOfTextAtSize(k.t, size) / 2, y: mid - size * AW_CAP / 2, size, font: fo, ...latin(size) });
    else if (k.k === 'h') { // 数字は列の中央に、＋－はその左へはみ出して置く
      const m = k.t.match(/^([+\-]?)(.*)$/), w1 = fo.widthOfTextAtSize(m[2], 1), s = Math.min(size * 1.25, size * 1.3 / w1), yb = mid - s * AW_CAP / 2, x = cx - w1 * s / 2;
      pg.pg.drawText(m[2], { x, y: yb, size: s, font: fo, ...latin(s) });
      if (m[1]) { const r = s * 0.24, sx = x - r - s * 0.1, sy = yb + s * AW_CAP / 2, ln = (a, b) => pg.pg.drawLine({ start: a, end: b, thickness: s * 0.09, color: PDFLib.rgb(0, 0, 0) });
        ln({ x: sx - r, y: sy }, { x: sx + r, y: sy }); if (m[1] === '+') ln({ x: sx, y: sy - r }, { x: sx, y: sy + r }); }
    } else if (k.t) {
      const f = pg.doc.has('YV', k.t) || !pg.doc.F.B ? fo : pg.font('B');
      pg.pg.drawText(k.t, { x: cx - f.widthOfTextAtSize(k.t, size) / 2, y: mid - size * 0.38, size, font: f, ...awBold(size) });
    }
    y += k.u * size + (k.t ? lead : 0) - (kana(k) ? cut : 0);
  });
}
// 本文：入力の改行ごとに1行。少し長い行は縮め、長すぎる行だけ折り返す。右から左へ並べる
const AW_CAP = 0.7, AW_B = { x: 177, step: 21.1, w: 106, top: 76, bottom: 248, size: 15.5 };
function awBody(pg, text) {
  const fo = pg.font('YV'), paras = String(text).split('\n').map(x => x.trim()).filter(Boolean).map(x => awTokens(fo, x)); if (!paras.length) return;
  let lines, size = AW_B.size;
  for (; size > 5; size -= 0.25) {
    const max = (AW_B.bottom - AW_B.top) / (size * 1.02); lines = [];
    paras.forEach(p => {
      if (awLen(p) <= max * 1.35) { lines.push(p); return; }
      let cur = [];
      p.forEach(t => {
        cur.push(t);
        if (awLen(cur) <= max) return;
        let i = cur.length - 1; while (i > 0 && cur[i].j) i--; // 単語の途中や「ー」の前では切らない
        if (i > 0) { lines.push(cur.slice(0, i)); cur = cur.slice(i); while (cur.length && !cur[0].t) cur.shift(); }
      });
      if (cur.length) lines.push(cur);
    });
    if ((lines.length - 1) * size * 1.35 <= AW_B.w) break;
  }
  const step = lines.length > 1 ? Math.min(AW_B.step, AW_B.w / (lines.length - 1)) : 0;
  lines.forEach((l, i) => awCol(pg, l, { x: AW_B.x + i * step, top: AW_B.top, bottom: AW_B.bottom, size }));
}
function awCert(pg, c, rank, T0, P, logo) {
  const fo = pg.font('YV'), MM = KP.MM, col = (t, o) => awCol(pg, awTokens(fo, t || ''), o);
  if (logo) pg.fit(logo, (210 - 26.5) * MM, 40 * MM, 53 * MM, 20 * MM); // 上部中央
  col(T0.title, { x: 75.5, top: 101, bottom: 193, size: 28, just: true });
  col(awClass(c), { x: 109, top: 76, bottom: 221, size: 13 });
  if (!P.rank) awDraw(pg, { rank, name: '' }, Object.assign({}, P, { rank: true }));
  col('殿', { x: P.x, top: P.bottom + 6.5, bottom: P.bottom + 26, size: P.size * 0.94 });
  awBody(pg, T0.body);
  col(T0.date, { x: 309, top: 77, bottom: 203, size: 11.5 });
  col(T0.org, { x: 329, top: 77, bottom: 220.5, size: 12 }); // 下（右端から305〜336mm、上から223〜249mm）は印の場所
  col(T0.post, { x: 346, top: 89, bottom: 151, size: 11 });
  col(T0.rep, { x: 346, top: 156, bottom: 221, size: 14, just: String(T0.rep).length > 2 });
}
function awCertClasses() { const all = leftFirst(SETUP.divisions || []), has = all.filter(d => (d.entrants || []).length); return has.length ? has : all; }
async function awCertPdf(cs, title) {
  const T0 = awText(), P = awPaper(), all = Object.values(T0).join('') + cs.map(awClass).join('');
  let d = await KP.doc(['YV'], title);
  const miss = [...new Set(Array.from(all).filter(ch => ch.trim() && !d.has('YV', ch)))];
  if (miss.length) { d = await KP.doc(['YV', 'B'], title); toast('筆文字にない字があります：' + miss.join(' '), 6000); }
  const logo = await d.img(awLogo());
  cs.forEach(c => AW_RANKS.forEach(([, rank]) => awCert(d.page(...A3L), c, rank, T0, P, logo)));
  return awFit(d);
}
async function awCertSetup() {
  if (!PRIV) await withBusy(loadPrivate);
  const cs = awCertClasses(); if (!cs.length) return toast('先にクラスを登録してください');
  const T0 = awText(), F = [['title', '題字'], ['body', '本文'], ['date', '日付'], ['org', '主催者名'], ['post', '肩書き'], ['rep', '代表者の名前']];
  const name = c => anGroup(c) + '　' + (anHand(c) === 'LEFT' ? 'レフトハンド' : 'ライトハンド');
  const r = await modal(close => {
    let logo = null; const im = h('img', { src: awLogo(), alt: '' });
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg', style: 'display:none', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { logo = await kitShrink(f); im.src = logo; } catch (er) { toast('画像を読み込めませんでした', 4000); } } });
    const inp = {}, sel = h('select', null, h('option', { value: '' }, '全クラス（' + cs.length * 3 + '枚）'), cs.map(c => h('option', { value: c.id }, name(c))));
    return [h('h3', null, '表彰状を作る'),
      h('label', { class: 'aw-t' }, h('span', null, '印刷するクラス'), sel),
      F.map(([k, lab]) => { const e = inp[k] = k === 'body' ? h('textarea', { rows: 4 }) : h('input', { type: 'text' }); e.value = T0[k]; return h('label', { class: 'aw-t' }, h('span', null, lab), e); }),
      h('div', { class: 'aw-t' }, h('span', null, 'ロゴ（上部中央）'), h('div', { class: 'aw-lg' }, h('div', { class: 'aw-li' }, im), h('label', { class: 'fbtn en' }, 'UPLOAD', file))),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => { const text = {}; F.forEach(([k]) => { text[k] = inp[k].value.trim(); }); close({ text, id: sel.value, logo }); } }, 'PREVIEW'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (!r) return;
  lsSet('awLast', JSON.stringify({ org: r.text.org, post: r.text.post, rep: r.text.rep }));
  if (JSON.stringify(r.text) !== JSON.stringify(awSaved().text || {}) || r.logo) {
    if (isLocked()) awSave(Object.assign({ text: r.text }, r.logo ? { logo: r.logo } : null));
    else if (!await saveSetup((ed, pv) => { ed.meta.award = Object.assign({}, ed.meta.award, { text: r.text }); if (r.logo && pv) pv.kitLogos = Object.assign({}, pv.kitLogos, { cert: r.logo }); }, '表彰状の文面')) return;
  }
  const use = r.id ? cs.filter(c => c.id === r.id) : cs, title = '表彰状_' + (r.id ? name(use[0]) : '全クラス'), path = KP.safeName(title) + '.pdf';
  kitPreview({ key: 'cert', en: 'CERTIFICATES', ja: title, files: async () => [{ path, data: await awCertPdf(use, title) }] });
}
