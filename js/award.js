'use strict';
// ===== 表彰状：A3横・縦書き =====
// CERTIFICATES：大会の前に、市販の賞状用紙（枠だけ）へ題字・クラス・順位・殿・本文・日付・主催者を印刷する。枠・ロゴ・印は作らない（場所だけ空ける）
// PRINT：当日、できあがった表彰状に名前だけを重ねて印刷する
// 位置は mm（紙の右端・上端から）。
const AW_RANKS = [['first', '優勝'], ['second', '準優勝'], ['third', '三位']];
const AW_PAPER0 = { x: 145, top: 81, bottom: 231, size: 18, rank: false };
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
const awBold = size => ({ renderMode: PDFLib.TextRenderingMode.FillAndOutline, strokeWidth: size * 0.022, strokeColor: PDFLib.rgb(0, 0, 0) });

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
  return d.save();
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
    const inp = {}, rk = h('input', { type: 'checkbox', checked: P.rank });
    const read = () => { const o = { rank: rk.checked }; for (const [k] of F) { const v = parseFloat(inp[k].value); if (!(v > 0 && v < 420)) return null; o[k] = v; } return o.x < 420 && o.bottom <= 297 && o.top + o.size * 4 < o.bottom ? o : null; };
    const done = test => { const o = read(); if (!o) return toast('数字を確認してください'); close({ o, test }); };
    return [h('h3', null, '名前の位置'),
      h('label', { class: 'aw-row' }, rk, h('b', null, '順位も当日に印刷する')),
      F.map(([k, lab]) => h('label', { class: 'aw-f' }, h('span', null, lab), inp[k] = h('input', { type: 'number', step: '0.5', inputmode: 'decimal', value: P[k] }), 'mm')),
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
function awText() {
  const m = SETUP.meta || {};
  return Object.assign({ title: '表彰状', body: 'あなたは' + (m.name || '') + 'に於いて頭書の成績を収められました\nよってここに表彰致します', date: awDateJa(m.date), org: '', post: '', rep: '' }, awSaved().text);
}
// 縦書きの部品に分ける：漢字・かなは1字ずつ、英単語は寝かせる、2〜3桁の数字と kg は横に並べて1字ぶん
function awTokens(fo, text) {
  return (String(text).match(/kg|\d+(?=kg)|[A-Za-z0-9][A-Za-z0-9'&.\-]*|[\s　]+|[^]/gu) || []).map(t => {
    if (/^[\s　]/.test(t)) return { t: '', u: 0.5 };
    if (/^(kg|\d{1,3}|[A-Za-z])$/.test(t)) return { t, u: 1, k: 'h' };
    if (/^[A-Za-z0-9]/.test(t)) return { t, u: fo.widthOfTextAtSize(t, 1) + 0.1, k: 'r' };
    return { t, u: 1 };
  });
}
// 1行（縦）。o = { x, top, bottom, size, just }（mm）。長いときは小さくする。just＝上から下までに広げる
function awCol(pg, toks, o) {
  const MM = KP.MM, fo = pg.font('YV'), cx = pg.W - o.x * MM, H = (o.bottom - o.top) * MM;
  while (toks.length && !toks[toks.length - 1].t) toks = toks.slice(0, -1);
  const U = toks.reduce((a, t) => a + t.u, 0); if (!U) return;
  const size = Math.min(o.size * MM, H / (U * 1.04)), n = toks.filter(t => t.t).length;
  const lead = o.just && n > 1 ? (H - U * size) / (n - 1) : size * 0.04;
  let y = o.top * MM;
  toks.forEach(k => {
    if (k.k === 'r') pg.pg.drawText(k.t, { x: cx - size * 0.36, y: pg.H - y - size * 0.05, size, font: fo, rotate: PDFLib.degrees(-90), ...awBold(size) });
    else if (k.t) {
      const f = pg.doc.has('YV', k.t[0]) || !pg.doc.F.B ? fo : pg.font('B'), w = f.widthOfTextAtSize(k.t, size), s = k.k === 'h' && w > size ? size * size / w : size;
      pg.pg.drawText(k.t, { x: cx - f.widthOfTextAtSize(k.t, s) / 2, y: pg.H - y - size * 0.5 - s * 0.38, size: s, font: f, ...awBold(s) });
    }
    y += k.u * size + (k.t ? lead : 0);
  });
}
// 本文：入る大きさを探して、右から左へ並べる
const AW_B = { x: 178.5, w: 90, top: 80, bottom: 255, size: 15.5 };
function awBody(pg, text) {
  const fo = pg.font('YV'), paras = String(text).split('\n').map(x => x.trim()).filter(Boolean).map(x => awTokens(fo, x)); if (!paras.length) return;
  let lines, size = AW_B.size;
  for (; size > 5; size -= 0.25) {
    const max = (AW_B.bottom - AW_B.top) / (size * 1.04); lines = [];
    paras.forEach(p => {
      let cur = [], u = 0;
      p.forEach(t => {
        // 行の頭に来てはいけない字（ー・小さい字・句読点など）は、前の行に入れる
        if (u + t.u > max && cur.length && !/^[ーっゃゅょッャュョァィゥェォ々、。，．・）」＋!！?？]$/.test(t.t)) { lines.push(cur); cur = []; u = 0; }
        if (!t.t && !cur.length) return;
        cur.push(t); u += t.u;
      });
      if (cur.length) lines.push(cur);
    });
    if ((lines.length - 1) * size * 1.35 <= AW_B.w && lines.every(l => l.reduce((a, t) => a + t.u, 0) <= max + 1)) break;
  }
  const step = lines.length > 1 ? Math.min(22.5, AW_B.w / (lines.length - 1)) : 0;
  lines.forEach((l, i) => awCol(pg, l, { x: AW_B.x + i * step, top: AW_B.top, bottom: AW_B.bottom + size, size }));
}
function awCert(pg, c, rank, T0, P) {
  const fo = pg.font('YV'), col = (t, o) => awCol(pg, awTokens(fo, t || ''), o);
  col(T0.title, { x: 75, top: 105, bottom: 200, size: 25, just: true });
  col((anHand(c) === 'LEFT' ? 'レフトハンド' : 'ライトハンド') + '　' + anGroup(c), { x: 109, top: 79, bottom: 232, size: 11.5 });
  if (!P.rank) awDraw(pg, { rank, name: '' }, Object.assign({}, P, { rank: true }));
  col('殿', { x: P.x, top: P.bottom + 7, bottom: P.bottom + 26, size: P.size * 0.94 });
  awBody(pg, T0.body);
  col(T0.date, { x: 299.5, top: 84, bottom: 225, size: 11 });
  col(T0.org, { x: 321, top: 85, bottom: 231, size: 13.5 }); // 下は印の場所
  col(T0.post, { x: 344.5, top: 112, bottom: 160, size: 11 });
  col(T0.rep, { x: 344.5, top: 172, bottom: 231, size: 15, just: String(T0.rep).length > 2 });
}
function awCertClasses() { const all = leftFirst(SETUP.divisions || []), has = all.filter(d => (d.entrants || []).length); return has.length ? has : all; }
async function awCertPdf(cs, title) {
  const T0 = awText(), P = awPaper(), all = Object.values(T0).join('') + cs.map(anGroup).join('');
  let d = await KP.doc(['YV'], title);
  const miss = [...new Set(Array.from(all).filter(ch => ch.trim() && !d.has('YV', ch)))];
  if (miss.length) { d = await KP.doc(['YV', 'B'], title); toast('筆文字にない字があります：' + miss.join(' '), 6000); }
  cs.forEach(c => AW_RANKS.forEach(([, rank]) => awCert(d.page(...A3L), c, rank, T0, P)));
  return d.save();
}
async function awCertSetup() {
  const cs = awCertClasses(); if (!cs.length) return toast('先にクラスを登録してください');
  const T0 = awText(), F = [['title', '題字'], ['body', '本文'], ['date', '日付'], ['org', '主催者名'], ['post', '肩書き'], ['rep', '代表者の名前']];
  const name = c => anGroup(c) + '　' + (anHand(c) === 'LEFT' ? 'レフトハンド' : 'ライトハンド');
  const r = await modal(close => {
    const inp = {}, sel = h('select', null, h('option', { value: '' }, '全クラス（' + cs.length * 3 + '枚）'), cs.map(c => h('option', { value: c.id }, name(c))));
    return [h('h3', null, '表彰状を作る'),
      h('label', { class: 'aw-t' }, h('span', null, '印刷するクラス'), sel),
      F.map(([k, lab]) => { const e = inp[k] = k === 'body' ? h('textarea', { rows: 4 }) : h('input', { type: 'text' }); e.value = T0[k]; return h('label', { class: 'aw-t' }, h('span', null, lab), e); }),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => { const text = {}; F.forEach(([k]) => { text[k] = inp[k].value.trim(); }); close({ text, id: sel.value }); } }, 'PREVIEW'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (!r) return;
  if (JSON.stringify(r.text) !== JSON.stringify(T0) && !await awSave({ text: r.text })) return;
  const use = r.id ? cs.filter(c => c.id === r.id) : cs, title = '表彰状_' + (r.id ? name(use[0]) : '全クラス'), path = KP.safeName(title) + '.pdf';
  kitPreview({ key: 'cert', en: 'CERTIFICATES', ja: title, files: async () => [{ path, data: await awCertPdf(use, title) }] });
}
