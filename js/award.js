'use strict';
// ===== 表彰状：印刷済みの用紙（A3横）に、順位と名前だけを重ねて印刷する =====
// 枠・ロゴ・クラス名・本文・「殿」・印は用紙に印刷済み。ここでは作らない。
// 位置は用紙とプリンターで変わるので、大会ごとにこの端末へ覚える（mm、紙の右端・上端から）。
const AW_RANKS = [['first', '優勝'], ['second', '準優勝'], ['third', '三位']];
const AW_PAPER0 = { x: 145, top: 81, bottom: 231, size: 18, rank: true };
function awPaper() { let p = {}; try { p = JSON.parse(lsGet('awPaper_' + TID, '{}')) || {}; } catch (e) { } return Object.assign({}, AW_PAPER0, p); }

// 本文の太い筆文字に合わせて、輪郭を足して少し太くする
const awBold = size => ({ renderMode: PDFLib.TextRenderingMode.FillAndOutline, strokeWidth: size * 0.022, strokeColor: PDFLib.rgb(0, 0, 0) });

// 1枚ぶんを縦書きで描く。s = { rank: '優勝', name: '神野 玲' }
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
  const name = s.name.trim();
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
    return [h('h3', null, '用紙の位置'),
      h('label', { class: 'aw-row' }, rk, h('b', null, '順位も印刷する')),
      F.map(([k, lab]) => h('label', { class: 'aw-f' }, h('span', null, lab), inp[k] = h('input', { type: 'number', step: '0.5', inputmode: 'decimal', value: P[k] }), 'mm')),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => done(false) }, 'SAVE'), h('button', { onclick: () => done(true) }, 'TEST'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (!r) return;
  lsSet('awPaper_' + TID, JSON.stringify(r.o));
  if (r.test) awPreview([{ rank: '準優勝', name: '見本 太郎' }], '表彰状_位置合わせ'); else toast('保存しました');
}
