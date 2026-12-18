'use strict';
// ===== 結果・印刷（トーナメント表 A3、入賞者一覧、インスタ用画像） =====
const P = new URLSearchParams(location.search);
let VIEW = P.get('view') || 'sheets', FILLED = P.get('filled') === '1', ONLY = P.get('c') || '';
const NS = 'http://www.w3.org/2000/svg';
const tw = (str, fs) => { let w = 0; for (const ch of String(str)) w += /[\x20-\x7e]/.test(ch) ? 0.58 : 1; return w * fs; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- トーナメント表（SVG） ----------
const PW = 1587, PH = 1123; // A3横（96dpi）
function sheetSVG(c) {
  const R = RS[c.id];
  const out = [];
  const T2 = (x, y, s, size, o) => { o = o || {}; out.push(`<text x="${x}" y="${y}" font-size="${size}" ${o.anchor ? `text-anchor="${o.anchor}"` : ''} ${o.bold ? 'font-weight="700"' : ''} fill="${o.fill || '#000'}" ${o.dom ? 'dominant-baseline="middle"' : ''}>${esc(s)}</text>`); };
  const rect = (x, y, w, h2, o) => { o = o || {}; out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h2}" fill="${o.fill || '#fff'}" stroke="${o.stroke || '#000'}" stroke-width="${o.sw || 1.2}"/>`); };
  const line = pts => out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#000" stroke-width="1.2"/>`);
  // タイトル帯
  rect(20, 14, PW - 40, 44, { fill: '#000' });
  T2(36, 36, c.title, 26, { bold: true, fill: '#fff', dom: true });
  T2(PW - 36, 36, evTitle(true), 17, { anchor: 'end', fill: '#fff', dom: true, bold: true });

  const blocks = blocksOf(c), two = blocks.length > 1;
  const pos = {}; // 試合ID → {x,y,w,h,dir}
  const NAMEW = 1;
  // 1つの木（列の並び）を描く
  function drawTree(cols, labels, area, dir, isLB) {
    const n = cols.length;
    const gap = Math.min(26, area.w / n * 0.16);
    const bw = Math.min(170, (area.w - gap * (n - 1)) / n);
    const first = cols[0].length;
    const rowH = Math.max(13, Math.min(24, (area.h - 26) / first / 2 - 3));
    const bh = rowH * 2;
    const slot = (area.h - 26) / first;
    cols.forEach((col, ci) => {
      const x = dir > 0 ? area.x + ci * (bw + gap) : area.x + area.w - (ci + 1) * bw - ci * gap;
      T2(x + bw / 2, area.y + 10, labels[ci], 12, { anchor: 'middle', bold: true });
      col.forEach((id, i) => {
        const m = matchById(c, id);
        let cy;
        const feeders = m.slots.filter(s => s[0] === 'w' && pos[s[1]] && (isLB ? s[1].includes('L') : true)).map(s => pos[s[1]]);
        if (ci === 0) cy = area.y + 26 + slot * (i + 0.5);
        else if (feeders.length === 2) cy = (feeders[0].cy + feeders[1].cy) / 2;
        else if (feeders.length === 1) cy = feeders[0].cy;
        else cy = area.y + 26 + (area.h - 26) / col.length * (i + 0.5);
        pos[id] = { x, cy, w: bw, h: bh, dir };
        // つなぎの線
        feeders.forEach(f => {
          const fx = dir > 0 ? f.x + f.w : f.x, tx = dir > 0 ? x : x + bw, mx = (fx + tx) / 2;
          const ty = feeders.length === 2 ? cy + (f.cy < cy ? -rowH / 2 : rowH / 2) : cy - rowH / 2;
          line([[fx, f.cy], [mx, f.cy], [mx, ty], [tx, ty]]);
        });
        drawBox(m, x, cy - bh / 2, bw, rowH, dir);
      });
    });
    return pos;
  }
  function drawBox(m, x, y, w, rh, dir) {
    const r = R[m.id], idw = Math.min(30, w * 0.2);
    const bx = dir > 0 ? x + idw : x, nw = w - idw;
    rect(x, y, w, rh * 2);
    rect(dir > 0 ? x : x + w - idw, y, idw, rh * 2, { fill: '#000' });
    T2(dir > 0 ? x + idw / 2 : x + w - idw / 2, y + rh, m.id.replace(/^[AB]-/, ''), Math.min(12, rh * 0.62), { anchor: 'middle', fill: '#fff', bold: true, dom: true });
    out.push(`<line x1="${bx}" y1="${y + rh}" x2="${bx + nw}" y2="${y + rh}" stroke="#000" stroke-width=".6"/>`);
    m.slots.forEach((s, i) => {
      const ty = y + rh * i + rh / 2;
      let name = '', kana = '', hint = '', bye = false, win = false;
      if (s[0] === 'n') { name = s[1]; kana = kanaOf(c, name); }
      else if (s[0] === 'b') { const wk = S.walkins[c.id + '|' + m.id]; if (wk && FILLED) name = wk; else bye = true; }
      else hint = (m.br === 'M' ? s[1].replace('-', ' ') : s[1].replace(/^[AB]-/, '')) + (s[0] === 'w' ? ' 勝者' : ' 敗者');
      if (FILLED && s[0] !== 'n' && s[0] !== 'b') { const p = r.parts[i]; if (p.k === 'n') { name = p.name; kana = kanaOf(c, name); } }
      if (FILLED && r.status === 'done' && name && r.winner === name) win = true;
      if (bye) { out.push(`<rect x="${bx + .6}" y="${y + rh * i + .6}" width="${nw - 1.2}" height="${rh - 1.2}" fill="#e9e9e9"/>`); T2(bx + 6, ty, 'BYE', rh * 0.5, { fill: '#888', dom: true }); return; }
      if (name) {
        if (win) out.push(`<rect x="${bx + .6}" y="${y + rh * i + .6}" width="${nw - 1.2}" height="${rh - 1.2}" fill="#dcdcdc"/>`);
        const room = nw - 10 - (win ? 16 : 0);
        let fs = Math.min(15, rh * 0.66); while (fs > 8 && tw(name, fs) > room) fs -= 0.5;
        T2(bx + 5, ty, name, fs, { bold: true, dom: true });
        const ks = fs * 0.5, left = room - tw(name, fs) - 5;
        if (kana && left > ks * 3) { let k = kana; while (k && tw(k, ks) > left) k = k.slice(0, -1); T2(bx + 9 + tw(name, fs), ty + 1, k, ks, { dom: true }); }
        if (win) T2(bx + nw - 5, ty, '◯', Math.min(13, rh * 0.6), { anchor: 'end', bold: true, dom: true });
      } else if (hint && (s[0] === 'l' || m.br === 'M' || m.br === 'F')) T2(bx + 5, ty, hint, Math.min(10, rh * 0.48), { fill: '#777', dom: true });
    });
  }
  function resultPanel(x, y, w) {
    const pl = placings(c), q = qualOf(c);
    const item = (yy, label, val) => { rect(x, yy, w, 40); rect(x, yy, 70, 40, { fill: '#000' }); T2(x + 35, yy + 20, label, 15, { anchor: 'middle', fill: '#fff', bold: true, dom: true }); if (val) T2(x + 80, yy + 20, val, 16, { bold: true, dom: true }); };
    rect(x, y, w, 30, { fill: '#000' }); T2(x + w / 2, y + 15, '予選結果', 15, { anchor: 'middle', fill: '#fff', bold: true, dom: true });
    item(y + 38, '全勝', FILLED ? R[q.all].winner : ''); item(y + 84, '1敗', FILLED ? R[q.one].winner : '');
    rect(x, y + 140, w, 30, { fill: '#000' }); T2(x + w / 2, y + 155, '最終結果', 15, { anchor: 'middle', fill: '#fff', bold: true, dom: true });
    item(y + 178, '優勝', FILLED ? pl.first : ''); item(y + 224, '準優勝', FILLED ? pl.second : ''); item(y + 270, '3位', FILLED ? pl.third : '');
  }
  const top = 70, mid = 640, bot = PH - 16;
  if (!two) {
    const b = blocks[0], L = colLabels(b, false);
    T2(24, top + 6, '■ 本戦', 16, { bold: true });
    drawTree(b.wbCols, L.wb, { x: 40, y: top + 10, w: PW - 330, h: mid - top - 20 }, 1, false);
    T2(24, mid + 10, '■ 敗者復活戦', 16, { bold: true });
    drawTree(b.lbCols, L.lb, { x: 40, y: mid + 14, w: PW - 80, h: bot - mid - 14 }, 1, true);
    resultPanel(PW - 270, top + 30, 240);
  } else {
    const [A, B] = blocks, LA = colLabels(A, true), LB = colLabels(B, true), cw = 250, half = (PW - cw) / 2 - 30;
    T2(24, top + 6, 'Aブロック', 17, { bold: true }); T2(PW - 24, top + 6, 'Bブロック', 17, { bold: true, anchor: 'end' });
    T2(PW / 2, top + 6, '■ 本戦', 16, { bold: true, anchor: 'middle' });
    drawTree(A.wbCols, LA.wb, { x: 24, y: top + 14, w: half, h: mid - top - 24 }, 1, false);
    drawTree(B.wbCols, LB.wb, { x: PW - 24 - half, y: top + 14, w: half, h: mid - top - 24 }, -1, false);
    T2(PW / 2, mid + 10, '■ 敗者復活戦', 16, { bold: true, anchor: 'middle' });
    drawTree(A.lbCols, LA.lb, { x: 24, y: mid + 14, w: half, h: bot - mid - 14 }, 1, true);
    drawTree(B.lbCols, LB.lb, { x: PW - 24 - half, y: mid + 14, w: half, h: bot - mid - 14 }, -1, true);
    // 中央：M1・M2・M3
    const cx = PW / 2 - 100, mw = 200, rh = 22;
    const mbox = (id, label, y) => { const m = matchById(c, id); T2(PW / 2, y - 8, label, 12, { anchor: 'middle', bold: true }); drawBox(m, cx, y, mw, rh, 1); pos[id] = { x: cx, cy: y + rh, w: mw, h: rh * 2 }; };
    mbox('M1', '本戦決勝', top + 230);
    [A, B].forEach((bk, i) => { const f = pos[bk.wbCols[bk.wbCols.length - 1][0]]; const fx = i === 0 ? f.x + f.w : f.x, tx = i === 0 ? cx : cx + mw; line([[fx, f.cy], [(fx + tx) / 2, f.cy], [(fx + tx) / 2, pos.M1.cy + (i ? 11 : -11)], [tx, pos.M1.cy + (i ? 11 : -11)]]); });
    mbox('M2', '敗者復活 準決勝', mid + 150);
    [A, B].forEach((bk, i) => { const f = pos[bk.lbCols[bk.lbCols.length - 1][0]]; const fx = i === 0 ? f.x + f.w : f.x, tx = i === 0 ? cx : cx + mw; line([[fx, f.cy], [(fx + tx) / 2, f.cy], [(fx + tx) / 2, pos.M2.cy + (i ? 11 : -11)], [tx, pos.M2.cy + (i ? 11 : -11)]]); });
    mbox('M3', '敗者復活決勝', mid + 250);
    // 結果欄
    const pl = placings(c), q = qualOf(c);
    const item = (yy, label, val) => { rect(cx, yy, mw, 34); rect(cx, yy, 64, 34, { fill: '#000' }); T2(cx + 32, yy + 17, label, 13, { anchor: 'middle', fill: '#fff', bold: true, dom: true }); if (val) T2(cx + 72, yy + 17, val, 15, { bold: true, dom: true }); };
    item(top + 300, '全勝', FILLED ? R[q.all].winner : '');
    T2(PW / 2, top + 370, '最終結果', 14, { anchor: 'middle', bold: true });
    item(top + 380, '優勝', FILLED ? pl.first : ''); item(top + 420, '準優勝', FILLED ? pl.second : ''); item(top + 460, '3位', FILLED ? pl.third : '');
    item(mid + 330, '1敗', FILLED ? R[q.one].winner : '');
  }
  return `<svg xmlns="${NS}" viewBox="0 0 ${PW} ${PH}" font-family="'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif">${out.join('')}</svg>`;
}

// ---------- 入賞者一覧 ----------
function winnersView() {
  const teamOf = (c, n) => (c.team && c.team[n]) || teamMap[n] || '';
  const cell = (c, n) => n ? h('td', null, n, teamOf(c, n) && teamOf(c, n) !== '無所属' ? h('span', { class: 'tm' }, teamOf(c, n)) : null) : h('td', null, '');
  return h('div', { class: 'winners' }, h('h1', null, T.event.name + '　入賞者一覧'), h('div', { class: 'muted' }, [T.event.date, T.event.venue].filter(Boolean).join('　')),
    h('table', null, h('thead', null, h('tr', null, h('th', null, 'クラス'), h('th', null, '優勝'), h('th', null, '準優勝'), h('th', null, '3位'))),
      h('tbody', null, T.classes.map(c => { const p = placings(c); return h('tr', null, h('td', { class: 'cl' }, shortTitle(c)), cell(c, p.first), cell(c, p.second), cell(c, p.third)); }))));
}
let teamMap = {};

// ---------- インスタ用画像 ----------
const LOGO = new Image(); LOGO.src = 'img/jawa_dark.png';
function snsCanvas(c) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = "'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif", B = "'Bebas Neue'," + F;
  const GOLD = '#e3c06b';
  const p = placings(c);
  // 背景（グラファイト＋上部の金の光）
  g.fillStyle = '#1b1d21'; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W * .85, 0, 40, W * .85, 0, 900); rg.addColorStop(0, 'rgba(120,100,50,.55)'); rg.addColorStop(1, 'rgba(27,29,33,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // 右上の王冠
  g.save(); g.globalAlpha = .2; g.translate(W - 250, 40); g.strokeStyle = GOLD; g.fillStyle = GOLD; g.lineWidth = 4;
  g.beginPath(); g.arc(150, 150, 140, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(80, 190); g.lineTo(80, 125); g.lineTo(115, 158); g.lineTo(150, 105); g.lineTo(185, 158); g.lineTo(220, 125); g.lineTo(220, 190); g.closePath(); g.globalAlpha = .12; g.fill(); g.globalAlpha = .2; g.lineWidth = 6; g.stroke();
  g.fillRect(78, 198, 144, 20); [[80, 116, 9], [150, 95, 10], [220, 116, 9]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
  g.restore();
  // ロゴ
  if (LOGO.complete && LOGO.naturalWidth) { const lh = 92, lw = LOGO.naturalWidth / LOGO.naturalHeight * lh; g.drawImage(LOGO, 72, 70, lw, lh); }
  g.textAlign = 'left'; g.fillStyle = GOLD; g.font = `400 40px ${B}`; g.fillText('OFFICIAL RESULT', 72, 228);
  g.fillStyle = '#fff'; fitTextL(g, (T.event.name || ''), 72, 290, W - 144, 50, '700', F);
  g.fillStyle = '#bbb'; g.font = `400 36px ${B}`; g.fillText([T.event.date, T.event.venue].filter(Boolean).join('  /  '), 72, 344);
  // クラス名の帯
  g.fillStyle = GOLD; roundRect(g, 72, 392, W - 144, 104, 18); g.fill();
  g.fillStyle = '#1b1d21'; g.textAlign = 'center'; fitText(g, shortTitle(c), W / 2, 462, W - 200, 54, '900', F);
  // 順位
  const rows = [['CHAMPION', '優勝', p.first, 96, 640, GOLD], ['2ND', '準優勝', p.second, 72, 880, '#cfcfcf'], ['3RD', '3位', p.third, 66, 1090, '#c58b54']];
  rows.forEach(([en, jp, nm, size, y, col]) => {
    g.textAlign = 'center'; g.fillStyle = col; g.font = `400 ${Math.round(size * .55)}px ${B}`; g.fillText(en + '  ' + jp, W / 2, y - size * .35);
    g.fillStyle = '#fff'; fitText(g, nm || '―', W / 2, y + size * .7, W - 160, size, '900', F);
    const tm = nm && ((c.team && c.team[nm]) || teamMap[nm]); if (tm && tm !== '無所属') { g.fillStyle = '#9a9da3'; g.font = `500 30px ${F}`; g.fillText(tm, W / 2, y + size * .7 + 48); }
  });
  g.fillStyle = GOLD; g.fillRect(72, H - 70, W - 144, 3);
  return cv;
}
function roundRect(g, x, y, w, h2, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h2, r); g.arcTo(x + w, y + h2, x, y + h2, r); g.arcTo(x, y + h2, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fitTextL(g, s, x, y, maxW, size, wt, F) { let z = size; do { g.font = `${wt} ${z}px ${F}`; z -= 2; } while (g.measureText(s).width > maxW && z > 14); g.fillText(s, x, y); }
function fitText(g, s, x, y, maxW, size, wt, F) { let z = size; do { g.font = `${wt} ${z}px ${F}`; z -= 2; } while (g.measureText(s).width > maxW && z > 14); g.fillText(s, x, y); }
function download(cv, name) { const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = name.replace(/[\\/:*?"<>|&#'　\s]+/g, '_') + '.png'; document.body.append(a); a.click(); a.remove(); }

// ---------- 画面 ----------
function bar() {
  const sel = h('select', { onchange: e => { ONLY = e.target.value; draw(); } }, h('option', { value: '' }, '全クラス'), T.classes.map(c => h('option', { value: c.id, selected: c.id === ONLY }, shTitle(c).replace(/（\d+名）/, ''))));
  const views = [['sheets', 'トーナメント表'], ['winners', '入賞者一覧'], ['sns', 'インスタ用画像']];
  return [h('select', { onchange: e => { VIEW = e.target.value; draw(); } }, views.map(([v, l]) => h('option', { value: v, selected: v === VIEW }, l))),
    VIEW === 'sheets' ? h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: FILLED, onchange: e => { FILLED = e.target.checked; draw(); } }), '結果を入れる') : null,
    VIEW !== 'winners' ? sel : null,
    VIEW !== 'sns' ? h('button', { class: 'pri en', onclick: printNow }, 'PRINT / PDF') : h('button', { class: 'pri', onclick: async () => { for (const c of list()) { download(snsCanvas(c), shortTitle(c)); await new Promise(r => setTimeout(r, 400)); } } }, '表示中の画像をすべて保存'),
    h('span', { class: 'muted' }, VIEW === 'sheets' ? '用紙：A3横' : VIEW === 'winners' ? '用紙：A4縦' : '1080×1350（インスタの縦長）')];
}
const list = () => T.classes.filter(c => !ONLY || c.id === ONLY);
function draw() {
  $('#bar').replaceChildren(...bar().filter(Boolean));
  let pg = document.getElementById('pagesz'); if (!pg) { pg = document.createElement('style'); pg.id = 'pagesz'; document.head.append(pg); }
  pg.textContent = VIEW === 'winners' ? '@media print{@page{size:A4 portrait;margin:12mm}}' : '@media print{@page{size:A3 landscape;margin:0}}';
  document.body.classList.toggle('a4', VIEW === 'winners');
  const root = $('#root');
  if (!T.classes.length) { root.replaceChildren(h('div', { class: 'wrap box' }, '確定したトーナメントがありません。')); return; }
  if (VIEW === 'winners') root.replaceChildren(winnersView());
  else if (VIEW === 'sns') root.replaceChildren(h('div', { class: 'snsgrid' }, list().map(c => { const cv = snsCanvas(c); return h('div', { class: 'card' }, cv, h('div', { class: 'row' }, h('button', { onclick: () => download(cv, shortTitle(c)) }, '画像を保存'))); })));
  else { root.innerHTML = list().map(c => `<div class="sheet">${sheetSVG2(c, { filled: FILLED }) || sheetSVG(c)}</div>`).join(''); }
  document.title = pdfName();
}
// PDFに保存するときのファイル名（印刷画面の「PDFとして保存」で、この名前が最初から入る）
function pdfName() {
  if (VIEW === 'winners') return '入賞者一覧';
  if (VIEW !== 'sheets') return '結果・印刷';
  if (!ONLY) return 'トーナメント表_全クラス' + (FILLED ? '_結果入り' : '');
  const c = T.byId[ONLY], i = T.classes.indexOf(c) + 1;
  return String(i).padStart(2, '0') + '_' + shTitle(c).replace(/（(\d+)名）/, '_$1名').replace(/[\s　]+/g, '_') + (FILLED ? '_結果入り' : '');
}
function printNow() { document.title = pdfName(); window.print(); }
(async () => {
  if (!pickTid()) { tournamentChooser($('#root'), () => location.reload()); return; }
  try {
    await withBusy(async () => {
      await loadSetup();
      (SETUP.players || []).forEach(p => { if (p.team) teamMap[p.name] = p.team; });
      S = await fetchState(-1); // 管理者のパスワードで読む（非公開でも結果が出る）
    });
    recompute();
  } catch (e) { $('#root').replaceChildren(h('div', { class: 'wrap box err' }, '読み込めませんでした：' + e.message)); return; }
  $('#ev').textContent = evTitle();
  try { await Promise.all([document.fonts.load('40px "Bebas Neue"'), document.fonts.load('900 40px "Noto Sans JP"'), document.fonts.load('700 20px "Noto Sans JP"'), document.fonts.load('400 20px "Noto Sans JP"'), LOGO.decode()]); } catch (e) { }
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  draw();
})();
