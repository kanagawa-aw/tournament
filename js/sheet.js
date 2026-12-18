'use strict';
// ===== 印刷用トーナメント表（A3横）=====
// 12/16に印刷した表（matplotlib製）と同じ位置・大きさで描く。単位は pt（A3横 = 1190.55 × 841.89）
const SH = { W: 1190.55, H: 841.89, FONT: "'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif" };
// 枠数ごとの寸法（印刷表から測った値）
const SHP = {
  8: { tab: 22, bh: 58, wbX: [32, 328, 594], wbW: [230, 200, 200], wbTop: 112.2, wbPitch: 82.5, lbX: [32, 294, 556, 818], lbW: 200, lbTop: 561, lbPitch: 140,
    nm: 15, kn: 9, bye: 12, id: 10.2, vert: 12, cd: 20.2, cf: 13.2, cf2: 12, lab: 9, hW: 12, hL: 11, secW: 71.32, headW: 88.56, secL: 489.32, headL: 508.18, labLeft: false },
  16: { tab: 18, bh: 40, wbX: [32, 280, 478, 676], wbW: [200, 150, 150, 150], wbTop: 98.9, wbPitch: 45.75, lbX: [32, 222, 412, 602, 792, 982], lbW: 150, lbTop: 550.9, lbPitch: 69.75,
    nm: 12.5, kn: 7.5, bye: 10, id: 8.1, vert: 9.5, cd: 16.2, cf: 10.45, cf2: 9.6, lab: 7.5, hW: 10.5, hL: 9.5, secW: 71.32, headW: 83.99, secL: 505.32, headL: 523.61, labLeft: false },
  32: { tab: 15, bh: 27, wbX: [32, 239, 386, 533, 680], wbW: [170, 110, 110, 110, 110], wbTop: 81.2, wbPitch: 29.373, lbX: [66, 211, 356, 501, 646, 791, 936, 1081], lbW: 94, lbTop: 601.2, lbPitch: 29.5,
    nm: 10.5, kn: 6.3, bye: 8.4, id: 6.8, vert: 8, cd: 11.7, cf: 8.8, cf2: 8.05, lab: 6, hW: 9.5, hL: 8.5, secW: 67.32, headW: 67.61, secL: 575.32, headL: 587.23, labLeft: true },
};
// NOVICE（A・Bブロック、各16枠）。Bブロックは左右反転
const SHN = { tab: 14, bh: 36, wb1X: 125.3, wb1W: 140, wbX: [278.3, 363.3, 448.3], wbW: 72, wbTop: 97.5, wbPitch: 47, gap: 13,
  lbX: [23.3, 108.3, 193.3, 278.3, 363.3, 448.3], lbW: 72, lbTop: 547.5, lbPitch: 67,
  nm: 10, kn: 5.5, bye: 8, id: 7, vert: 8, cd: 12.2, cf: 7, cf2: 6.4, lab: 6, hW: 8.5, hL: 7.5, cx: 534.3, cw: 122 };

let shCtx = null;
function shTW(s, fs, wt) { // 文字の幅（pt）
  if (!shCtx) shCtx = document.createElement('canvas').getContext('2d');
  shCtx.font = `${wt || 400} ${fs}px ${SH.FONT}`;
  return shCtx.measureText(String(s)).width;
}
function shTitle(c) { return c.title.replace(/(ライト|レフト)(?!ハンド)/, '$1ハンド'); }

function sheetSVG2(c, opt) {
  opt = opt || {};
  const FILLED = !!opt.filled, R = RS[c.id], bs = blocksOf(c), order = bkOrder(c);
  const out = [], e = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const f = n => Math.round(n * 100) / 100;
  const T = (x, y, s, fs, o) => { o = o || {}; out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${fs}"${o.a ? ` text-anchor="${o.a}"` : ''}${o.b ? ' font-weight="700"' : ''}${o.fill ? ` fill="${o.fill}"` : ''}>${e(s)}</text>`); };
  const TC = (x, cy, s, fs, o) => T(x, cy + 0.38 * fs, s, fs, o); // 縦の中心に合わせる
  const rect = (x, y, w, hh, o) => { o = o || {}; out.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(hh)}" fill="${o.fill || 'none'}"${o.sw === 0 ? '' : ` stroke="#000" stroke-width="${o.sw || 1}"`}/>`); };
  const line = (pts, sw) => out.push(`<polyline points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}" fill="none" stroke="#000" stroke-width="${sw || 0.6}"/>`);
  const nameOf = (m, i) => {
    const s = m.slots[i], p = R && R[m.id] ? R[m.id].parts[i] : null;
    if (s[0] === 'n') return s[1];
    if (s[0] === 'b') return FILLED && p && p.k === 'n' ? p.name : null;
    return FILLED && p && p.k === 'n' ? p.name : '';
  };
  // 名前（太字）＋読みがな（細字・小）。入りきらなければ名前を小さく、かなは削る
  const nameText = (x, cy, room, name, P) => {
    let fs = P.nm; while (fs > 5 && shTW(name, fs, 700) > room) fs -= 0.25;
    T(x, cy + 0.38 * fs, name, fs, { b: true });
    let k = kanaOf(c, name) || '';
    const left = room - shTW(name, fs, 700) - 3;
    if (k) { while (k && shTW(k, P.kn) > left) k = k.slice(0, -1); if ([...k].length > 2) T(x + shTW(name, fs, 700) + 3, cy + 0.38 * fs - 0.32 * (fs - P.kn), k, P.kn, { fill: '#222' }); }
  };
  // 1試合の枠。g = {x: 枠の左端, y: 上端, tw: 黒い部分の幅, ww: 白い部分の幅, h, side: 黒い部分が左'L'／右'R'}
  const box = (m, g, P, pad) => {
    const wl = g.side === 'L' ? g.x + g.tw : g.x, tx = g.side === 'L' ? g.x : g.x + g.ww;
    const r = R && R[m.id];
    rect(g.x, g.y, g.tw + g.ww, g.h, { sw: 1 });
    rect(tx, g.y, g.tw, g.h, { fill: '#000', sw: 0 });
    line([[wl, g.y + g.h / 2], [wl + g.ww, g.y + g.h / 2]], 0.6);
    m.slots.forEach((s, i) => {
      const top = g.y + i * g.h / 2, cy = top + g.h / 4, nm = nameOf(m, i);
      if (nm === null) { // BYE
        out.push(`<rect x="${f(wl + 0.5)}" y="${f(top + 0.5)}" width="${f(g.ww - 1)}" height="${f(g.h / 2 - 1)}" fill="#ececec"/>`);
        TC(wl + pad, cy, 'BYE', P.bye, { fill: '#777' });
        return;
      }
      if (!nm) return;
      const win = FILLED && r && r.status === 'done' && r.winner === nm;
      if (win) out.push(`<rect x="${f(wl + 0.5)}" y="${f(top + 0.5)}" width="${f(g.ww - 1)}" height="${f(g.h / 2 - 1)}" fill="#dedede"/>`);
      nameText(wl + pad, cy, g.ww - pad - (win ? P.nm + 4 : 3), nm, P);
      if (win) TC(wl + g.ww - 3, cy, '◯', P.nm * 0.9, { a: 'end', b: true });
    });
    // 黒い部分：試合番号（上）と試合順（下の白丸）。試合順のない試合（BYEなど）は縦書き
    const id = m.id.replace(/^[AB]-/, ''), cx = tx + g.tw / 2, no = order[m.id];
    if (no) {
      const est = [...id].reduce((a, ch) => a + (ch === 'W' ? 0.92 : ch === 'L' ? 0.57 : ch === 'M' ? 0.85 : 0.59), 0);
      const fs = Math.min(P.id, (g.tw - 2.2) / est);
      TC(cx, g.y + g.h / 4, id, f(fs), { a: 'middle', b: true, fill: '#fff' });
      out.push(`<circle cx="${f(cx)}" cy="${f(g.y + g.h * 3 / 4)}" r="${f(P.cd / 2)}" fill="#fff"/>`);
      TC(cx, g.y + g.h * 3 / 4, no, no >= 10 ? P.cf2 : P.cf, { a: 'middle', b: true });
    } else {
      const lt = id.match(/^[A-Z]+/)[0], dg = id.slice(lt.length);
      TC(cx, g.y + g.h / 2 - P.vert / 2, lt, P.vert, { a: 'middle', b: true, fill: '#fff' });
      TC(cx, g.y + g.h / 2 + P.vert / 2, dg, P.vert, { a: 'middle', b: true, fill: '#fff' });
    }
  };
  // 決勝進出欄
  const finalist = (x, y, w, hh, tabw, lines, fs) => {
    rect(x, y, w, hh, { sw: 1.4 }); rect(x, y, tabw, hh, { fill: '#000', sw: 0 });
    const n = lines.length, sp = fs * 1.1;
    lines.forEach((s, i) => TC(x + tabw / 2, y + hh / 2 + (i - (n - 1) / 2) * sp, s, fs, { a: 'middle', b: true, fill: '#fff' }));
  };
  const q = qualOf(c), pl = FILLED ? placings(c) : {};
  const qAll = FILLED && R[q.all] && R[q.all].winner || '', qOne = FILLED && R[q.one] && R[q.one].winner || '';
  // 1つの木を配置する：1列目は等間隔、2列目以降は前の試合（同じ側の勝者）の中央
  const layout = (cols, xs, ws, top, pitch, bh, side, isLB) => {
    const pos = {};
    cols.forEach((col, ci) => col.forEach((id, i) => {
      const m = matchById(c, id);
      const fs = m.slots.map((s, k) => s[0] === 'w' && pos[s[1]] ? pos[s[1]].y + bh / 2 : null).filter(v => v != null);
      const y = ci === 0 || !fs.length ? top + i * pitch : fs.reduce((a, v) => a + v, 0) / fs.length - bh / 2;
      pos[id] = { x: xs[ci], y, w: ws[ci], col: ci };
    }));
    return pos;
  };
  const conns = (cols, pos, tw, bh, side, gapMid) => {
    cols.forEach(col => col.forEach(id => {
      const m = matchById(c, id), t = pos[id];
      m.slots.forEach((s, k) => {
        if (s[0] !== 'w' || !pos[s[1]]) return;
        const src = pos[s[1]], sy = src.y + bh / 2, ty = t.y + (k ? bh * 3 / 4 : bh / 4);
        if (side === 'L') { const sx = src.x + tw + src.w, tx = t.x, mx = gapMid != null ? sx + gapMid : (sx + tx) / 2; line([[sx, sy], [mx, sy], [mx, ty], [tx, ty]]); }
        else { const sx = src.x, tx = t.x + tw + t.w, mx = gapMid != null ? sx - gapMid : (sx + tx) / 2; line([[sx, sy], [mx, sy], [mx, ty], [tx, ty]]); }
      });
    }));
  };
  const lbLabel = (m, g, P, side, nov) => { // 「W1 敗者」
    m.slots.forEach((s, k) => {
      if (s[0] !== 'l' && !(nov && s[0] === 'w' && m.br === 'M')) return;
      if (s[0] === 'w' && pos0Has(s[1])) return;
      const txt = (s[1].replace(/^[AB]-/, '')) + (s[0] === 'l' ? ' 敗者' : ' 勝者');
      const wl = side === 'L' ? g.x + g.tw : g.x;
      if (P.labLeft) TC(g.x - 3, g.y + (k ? g.h * 3 / 4 : g.h / 4) + 0.01 * P.lab, txt, P.lab, { a: 'end', fill: '#4d4d4d' });
      else if (k === 0) T(wl + (nov ? 1 : 2), g.y - (nov ? 1.92 : 2.5), txt, P.lab, { fill: '#4d4d4d' });
      else T(wl + (nov ? 1 : 2), g.y + g.h + P.lab * 1.06, txt, P.lab, { fill: '#4d4d4d' });
    });
  };
  let pos0Has = () => false;
  const colHead = (b, inBlock) => {
    const n = b.wbCols.length, ln = b.lbCols.length;
    return {
      wb: b.wbCols.map((_, i) => { const r = i + 1; return r === n ? (inBlock ? 'ブロック決勝' : '本戦決勝') : r === n - 1 ? '準決勝' : r === n - 2 && r > 1 ? '準々決勝' : r + '回戦'; }),
      lb: b.lbCols.map((_, i) => i === ln - 1 ? (inBlock ? '敗者復活ブロック決勝' : '敗者復活決勝') : '敗者復活' + (i + 1) + '回戦'),
    };
  };
  const nov = bs.length > 1;
  // タイトル帯
  rect(18, 15.8, 1154.6, 31, { fill: '#000', sw: 0 });
  if (!nov) { T(30, 39.65, shTitle(c), 24, { b: true, fill: '#fff' }); T(1160, 36.94, evTitle(true).replace('　', ' '), 13, { a: 'end', b: true, fill: '#fff' }); }
  else { T(32.4, 39.28, shTitle(c), 22, { b: true, fill: '#fff' }); T(1158, 34.78, evTitle(true).replace('　', ' '), 13, { a: 'end', b: true, fill: '#fff' }); }

  if (!nov) {
    const b = bs[0], Pn = b.P || c.P || b.wbCols[0].length * 2, P = SHP[Pn];
    if (!P) return null; // 想定外の大きさ（今回の大会にはない）
    const H = colHead(b, false), tw = P.tab;
    const wpos = layout(b.wbCols, P.wbX, P.wbW, P.wbTop, P.wbPitch, P.bh, 'L');
    const lpos = layout(b.lbCols, P.lbX, b.lbCols.map(() => P.lbW), P.lbTop, P.lbPitch, P.bh, 'L', true);
    T(26, P.secW, '■ 本戦', 14, { b: true });
    b.wbCols.forEach((col, ci) => TC(P.wbX[ci] + (tw + P.wbW[ci]) / 2, P.headW - 0.38 * P.hW, H.wb[ci], P.hW, { a: 'middle', b: true }));
    T(26, P.secL, '■ 敗者復活戦', 14, { b: true });
    b.lbCols.forEach((col, ci) => TC(P.lbX[ci] + (tw + P.lbW) / 2, P.headL - 0.38 * (ci === b.lbCols.length - 1 ? P.hW : P.hL), H.lb[ci], ci === b.lbCols.length - 1 ? P.hW : P.hL, { a: 'middle', b: true }));
    conns(b.wbCols, wpos, tw, P.bh, 'L'); conns(b.lbCols, lpos, tw, P.bh, 'L');
    const pad = 5;
    b.wbCols.flat().forEach(id => { const p = wpos[id]; box(matchById(c, id), { x: p.x, y: p.y, tw, ww: p.w, h: P.bh, side: 'L' }, P, pad); });
    pos0Has = id => !!lpos[id];
    b.lbCols.flat().forEach(id => { const p = lpos[id], m = matchById(c, id), g = { x: p.x, y: p.y, tw, ww: p.w, h: P.bh, side: 'L' }; box(m, g, P, pad); lbLabel(m, g, P, 'L', false); });
    // 決勝進出欄（全勝・1敗）
    const wf = wpos[b.wbCols[b.wbCols.length - 1][0]], lf = lpos[b.lbCols[b.lbCols.length - 1][0]];
    [[wf, P.wbW[P.wbW.length - 1], '（全勝）', qAll], [lf, P.lbW, '（1敗）', qOne]].forEach(([p, w, lb, who]) => {
      const fy = p.y + P.bh + 18, cxm = p.x + tw + w / 2;
      line([[cxm, p.y + P.bh], [cxm, fy]], 0.6);
      finalist(p.x, fy, tw + w, 34, 62, ['決勝進出', lb], 9);
      if (who) TC(p.x + 62 + 6, fy + 17, who, 12, { b: true });
    });
    // 予選結果・最終結果
    const px = 994.6, pw = 170;
    const head = (y, s) => { rect(px, y, pw, 24, { fill: '#000', sw: 0 }); TC(px + pw / 2, y + 12, s, 13, { a: 'middle', b: true, fill: '#fff' }); };
    const row = (y, s, who) => { rect(px, y, pw, 38, { sw: 1.4 }); rect(px, y, 54, 38, { fill: '#000', sw: 0 }); TC(px + 27, y + 19, s, 12, { a: 'middle', b: true, fill: '#fff' }); if (who) TC(px + 60, y + 19, who, 13, { b: true }); };
    head(74, '予選結果'); row(104, '全勝', qAll); row(150, '1敗', qOne);
    head(210, '最終結果'); row(240, '優勝', pl.first); row(286, '準優勝', pl.second); row(332, '3位', pl.third);
  } else {
    const N = SHN, tw = N.tab, M = 1190.6;
    const pos = {};
    T(18, 67.7, 'Aブロック', 15, { b: true }); T(1172.6, 67.7, 'Bブロック', 15, { a: 'end', b: true });
    T(595.3, 66.56, '■ 本戦', 12, { a: 'middle', b: true }); T(595.3, 516.56, '■ 敗者復活戦', 12, { a: 'middle', b: true });
    bs.forEach((b, bi) => {
      const side = bi === 0 ? 'L' : 'R', H = colHead(b, true);
      const xsW = [N.wb1X].concat(N.wbX), wsW = [N.wb1W - tw].concat(N.wbX.map(() => N.wbW - tw));
      const xsL = N.lbX, wsL = N.lbX.map(() => N.lbW - tw);
      const wp = layout(b.wbCols, xsW, wsW, N.wbTop, N.wbPitch, N.bh), lp = layout(b.lbCols, xsL, wsL, N.lbTop, N.lbPitch, N.bh);
      const mir = p => side === 'L' ? p : Object.assign({}, p, { x: M - p.x - tw - p.w });
      [wp, lp].forEach(o => Object.keys(o).forEach(k => { o[k] = mir(o[k]); pos[k] = o[k]; }));
      b.wbCols.forEach((col, ci) => { const p = wp[col[0]]; TC(p.x + (tw + p.w) / 2, 87.23 - 0.38 * N.hW, H.wb[ci], N.hW, { a: 'middle', b: true }); });
      b.lbCols.forEach((col, ci) => { const p = lp[col[0]]; TC(p.x + (tw + p.w) / 2, 526.85 - 0.38 * N.hL, H.lb[ci], N.hL, { a: 'middle', b: true }); });
      conns(b.wbCols, wp, tw, N.bh, side, N.gap / 2); conns(b.lbCols, lp, tw, N.bh, side, N.gap / 2);
      b.wbCols.flat().forEach(id => { const p = wp[id]; box(matchById(c, id), { x: p.x, y: p.y, tw, ww: p.w, h: N.bh, side }, N, 4); });
      pos0Has = id => !!lp[id];
      b.lbCols.flat().forEach(id => { const p = lp[id], m = matchById(c, id), g = { x: p.x, y: p.y, tw, ww: p.w, h: N.bh, side }; box(m, g, N, 4); lbLabel(m, g, N, side, true); });
    });
    // 中央：M1（本戦決勝）、M2（敗者復活準決勝）、M3（敗者復活決勝）
    const cx = N.cx, cw = N.cw, mid = cx + cw / 2;
    const mbox = (id, head, hy, tabY, by) => {
      const m = matchById(c, id); if (!m) return;
      TC(mid, hy - 0.38 * (id === 'M1' ? N.hW : N.hL), head, id === 'M1' ? N.hW : N.hL, { a: 'middle', b: true });
      rect(mid - 7, tabY, 14, 14, { fill: '#000', sw: 0 }); TC(mid, tabY + 7, id, 8, { a: 'middle', b: true, fill: '#fff' });
      rect(cx, by, cw, N.bh, { sw: 1 }); line([[cx, by + N.bh / 2], [cx + cw, by + N.bh / 2]], 0.6);
      m.slots.forEach((s, k) => {
        const nm = nameOf(m, k), cy = by + (k ? N.bh * 3 / 4 : N.bh / 4), r = R[m.id];
        if (nm) { const win = FILLED && r && r.status === 'done' && r.winner === nm; if (win) out.push(`<rect x="${f(cx + .5)}" y="${f(by + k * N.bh / 2 + .5)}" width="${cw - 1}" height="${N.bh / 2 - 1}" fill="#dedede"/>`); nameText(cx + 4, cy, cw - 8 - (win ? 12 : 0), nm, N); if (win) TC(cx + cw - 3, cy, '◯', 9, { a: 'end', b: true }); }
        if (s[0] === 'w' && pos[s[1]]) { // ブロック決勝からの線
          const src = pos[s[1]], sy = src.y + N.bh / 2, fromL = src.x < mid, sx = fromL ? src.x + tw + src.w : src.x, tx = fromL ? cx : cx + cw, mx = (sx + tx) / 2;
          line([[sx, sy], [mx, sy], [mx, cy], [tx, cy]]);
        } else if (s[0] === 'w' || s[0] === 'l') {
          T(cx + 1, k ? by + N.bh + N.lab * 1.08 : by - 1.92, s[1].replace(/^[AB]-/, '') + (s[0] === 'w' ? ' 勝者' : ' 敗者'), N.lab, { fill: '#4d4d4d' });
        }
      });
    };
    mbox('M1', '本戦決勝', 241.23, 248, 262);
    line([[mid, 298], [mid, 320]]); finalist(cx, 320, cw, 36, 44, ['決勝', '進出', '(全勝)'], 8); if (qAll) TC(cx + 50, 338, qAll, 10, { b: true });
    rect(cx, 374, cw, 18, { fill: '#000', sw: 0 }); TC(mid, 383, '最終結果', 10, { a: 'middle', b: true, fill: '#fff' });
    [['優勝', pl.first], ['準優勝', pl.second], ['3位', pl.third]].forEach(([s, who], i) => { const y = 398 + i * 26; rect(cx, y, cw, 22, { sw: 1.4 }); rect(cx, y, 44, 22, { fill: '#000', sw: 0 }); TC(cx + 22, y + 11, s, 8.5, { a: 'middle', b: true, fill: '#fff' }); if (who) TC(cx + 50, y + 11, who, 10, { b: true }); });
    mbox('M2', '敗者復活 準決勝', 586.85, 594, 608);
    line([[mid, 644], [mid, 660]]);
    mbox('M3', '敗者復活決勝', 670.85, 674, 688);
    line([[mid, 724], [mid, 740]]); finalist(cx, 740, cw, 36, 44, ['決勝', '進出', '(1敗)'], 8); if (qOne) TC(cx + 50, 758, qOne, 10, { b: true });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SH.W} ${SH.H}" width="420mm" height="297mm" font-family="${SH.FONT.replace(/"/g, '')}">${out.join('')}</svg>`;
}
