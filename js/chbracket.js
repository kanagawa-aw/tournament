'use strict';
// ===== 線でつないだトーナメント表（左から右へ勝ち上がる形） =====
const BK = { W: 210, H: 58, GX: 56, GY: 14, HEAD: 30 };
function bkSection(c, cols, labels, opt) {
  const pos = {}, cards = [], lines = [];
  let maxY = 0;
  cols.forEach((col, ci) => {
    const x = ci * (BK.W + BK.GX) + 34;
    let prev = -Infinity;
    col.forEach(id => {
      const m = matchById(c, id); if (!m) return;
      const srcs = m.slots.filter(s => (s[0] === 'w') && pos[s[1]]).map(s => pos[s[1]]);
      let y = srcs.length ? srcs.reduce((a, p) => a + p.y, 0) / srcs.length : prev + BK.H + BK.GY;
      if (!isFinite(y)) y = 0;
      if (y < prev + BK.H + BK.GY) y = prev + BK.H + BK.GY;
      prev = y; pos[id] = { x, y };
      srcs.forEach(p => lines.push([p.x + BK.W, p.y + BK.H / 2, x, y + BK.H / 2]));
      cards.push(bkCard(c, m, x, y, opt));
      maxY = Math.max(maxY, y + BK.H);
    });
  });
  const W = cols.length * (BK.W + BK.GX) + 10, Hh = maxY + 10;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', W); svg.setAttribute('height', Hh); svg.setAttribute('class', 'bk-lines');
  lines.forEach(([x1, y1, x2, y2]) => { const mx = x1 + BK.GX / 2; const p = document.createElementNS(NS, 'path'); p.setAttribute('d', `M${x1} ${y1}H${mx}V${y2}H${x2}`); svg.append(p); });
  const heads = h('div', { class: 'bk-heads', style: `width:${W}px` }, cols.map((_, i) => h('div', { class: 'bk-rh', style: `left:${i * (BK.W + BK.GX) + 34}px;width:${BK.W}px` }, labels[i] || '')));
  return h('div', { class: 'bk-sec' }, heads, h('div', { class: 'bk-area', style: `width:${W}px;height:${Hh}px` }, svg, cards));
}
function bkCard(c, m, x, y, opt) {
  const r = RS[c.id][m.id], tb = r.status === 'ready' ? tableOf(c.id, m.id) : 0, act = opt && opt.active === m.id;
  const rows = r.parts.map((p, i) => {
    if (r.status === 'skip') return h('div', { class: 'bk-r e' }, h('span', { class: 'bk-n' }, i === 0 ? '2戦目なし' : ''), h('span', { class: 'bk-s' }));
    if (p.k === 'n') {
      const isW = r.status === 'done' && p.name === r.winner, isB = r.status === 'bye', isL = r.status === 'done' && p.name !== r.winner;
      return h('div', { class: 'bk-r' + (isW ? ' w' : '') + (isB ? ' b' : '') + (isL ? ' l' : ''), 'data-n': p.name, },
        h('span', { class: 'bk-n' }, p.name), h('span', { class: 'bk-k' }, kanaOf(c, p.name)), h('span', { class: 'bk-s' }, isW ? 'W' : isL ? 'L' : ''));
    }
    if (p.k === 'e') return h('div', { class: 'bk-r e' }, h('span', { class: 'bk-n' }, m.slots[i][0] === 'b' ? 'BYE' : '―'), h('span', { class: 'bk-s' }));
    return h('div', { class: 'bk-r p' }, h('span', { class: 'bk-n' }, bkSrcLabel(c, p.src, p.t)), h('span', { class: 'bk-s' }));
  });
  const el = h('div', { class: 'bk-m st-' + r.status + (tb || act ? ' on' : '') + (r.status === 'ready' ? ' rd' : '') + (act ? ' act' : ''), style: `left:${x}px;top:${y}px`, 'data-id': m.id },
    h('div', { class: 'bk-id' }, m.id.replace(/^[AB]-/, '')), h('div', { class: 'bk-box' }, rows), act ? h('div', { class: 'bk-tb' }, '● 競技中') : tb ? h('div', { class: 'bk-tb' }, '● 試合中') : null);
  if (opt && opt.onclick) el.addEventListener('click', () => opt.onclick(c, m, RS[c.id][m.id]));
  return el;
}
// ブロック決勝などは、わかりやすい名前で出す
function bkSrcLabel(c, src, t) {
  const wl = t === 'w' ? '勝者' : '敗者';
  for (const b of (c.blocks || [])) {
    const w = b.wbCols[b.wbCols.length - 1][0], l = b.lbCols[b.lbCols.length - 1][0], n = b.name || (c.blocks && c.blocks.length > 1 ? 'AB'[c.blocks.indexOf(b)] + 'ブロック' : '');
    if (c.blocks.length > 1 && src === w) return n + ' 本戦の' + wl;
    if (c.blocks.length > 1 && src === l) return n + ' 敗者復活の' + wl;
  }
  return src + ' の' + wl;
}
// 試合の進む順番：本戦（全勝が決まるまで。ブロックは回戦ごとにA → B、合同の本戦決勝M1まで）→ 敗者復活戦 → 合同の敗者復活（M2・M3）→ 決勝
function bkOrder(c) {
  const bs = blocksOf(c), out = [];
  const nw = Math.max(...bs.map(b => b.wbCols.length)), nl = Math.max(...bs.map(b => b.lbCols.length));
  for (let k = 0; k < nw; k++) bs.forEach(b => (b.wbCols[k] || []).forEach(id => out.push(id)));
  const ms = [].concat(...(c.mCols || []));
  ms.filter(id => id === 'M1').forEach(id => out.push(id));
  for (let k = 0; k < nl; k++) bs.forEach(b => (b.lbCols[k] || []).forEach(id => out.push(id)));
  ms.filter(id => id !== 'M1').forEach(id => out.push(id));
  bkFinalIds(c).forEach(id => out.push(id));
  c.matches.forEach(m => { if (!out.includes(m.id)) out.push(m.id); });
  return out;
}
function bkFinalIds(c) { return [].concat(...(c.fCols || [])); }
// 全クラスの予選（決勝以外）が終わったか。決勝はそれまで「競技中」にしない
function bkQualDone() {
  return T.classes.every(c => { const R = RS[c.id] || {}, f = bkFinalIds(c); return c.matches.every(m => f.includes(m.id) || !R[m.id] || R[m.id].status !== 'ready' && R[m.id].status !== 'wait'); });
}
// いま競技中の試合＝順番の中で、まだ結果が出ていない最初の試合（決勝は全クラスの予選が終わってから）
function bkActive(c) {
  const R = RS[c.id], id = bkOrder(c).find(id => R[id] && R[id].status === 'ready') || '';
  if (id && bkFinalIds(c).includes(id) && !bkQualDone()) return '';
  return id;
}
const bkLastAct = {};
function bkHover(wrap) {
  let cur = '';
  const set = name => {
    if (name === cur) return; cur = name;
    wrap.querySelectorAll('.bk-r.hv').forEach(r => r.classList.remove('hv'));
    wrap.querySelectorAll('.bk-m.hv-path').forEach(m => m.classList.remove('hv-path'));
    if (!name) return;
    wrap.querySelectorAll('.bk-r').forEach(r => { if (r.dataset.n === name) { r.classList.add('hv'); r.closest('.bk-m').classList.add('hv-path'); } });
  };
  const rowOf = e => e.target.closest && e.target.closest('.bk-r[data-n]');
  let touch = false, x0 = 0, y0 = 0;
  wrap.addEventListener('mouseover', e => { if (touch) return; const r = rowOf(e); set(r ? r.dataset.n : ''); });
  wrap.addEventListener('mouseleave', () => { if (!touch) set(''); });
  wrap.addEventListener('touchstart', e => { touch = true; const r = rowOf(e), t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; set(r && e.touches.length === 1 ? r.dataset.n : ''); }, { passive: true });
  wrap.addEventListener('touchmove', e => { const t = e.touches[0]; if (Math.abs(t.clientX - x0) + Math.abs(t.clientY - y0) > 10) set(''); }, { passive: true }); // スクロールし始めたら消す
  const end = () => { set(''); setTimeout(() => { touch = false; }, 600); };
  wrap.addEventListener('touchend', end); wrap.addEventListener('touchcancel', end);
  wrap.addEventListener('contextmenu', e => { if (rowOf(e)) e.preventDefault(); }); // 長押しメニューを出さない
}
const bkPage = {}, bkPageAct = {};
let bkZoom = +(lsGet('bkZoom', '')) || (window.innerWidth < 600 ? 0.8 : 1);
function classView(c, opt) {
  const bs = blocksOf(c), multi = bs.length > 1, out = opt && opt.staff ? [] : [resultBox(c)];
  const secs = [];
  const active = clsStarted(c) && !(opt && opt.preview) ? bkActive(c) : '';
  opt = Object.assign({}, opt || {}, { active });
  // A・Bブロックがあるクラスは、Aブロック／Bブロック／決勝ラウンドをページで分ける
  let pages = null, pg = 0;
  if (multi) {
    pages = bs.map((b, k) => b.name || ('AB'[k] || (k + 1)) + 'ブロック').concat(c.mCols || c.fCols ? ['決勝ラウンド'] : []);
    const pageOf = id => { const i = bs.findIndex((b, k) => id.startsWith('AB'[k] + '-')); return i >= 0 ? i : pages.length - 1; };
    if (active && bkPageAct[c.id] !== active) { bkPageAct[c.id] = active; bkPage[c.id] = pageOf(active); } // 競技中の試合があるページへ
    pg = Math.min(bkPage[c.id] || 0, pages.length - 1);
    const livePg = active ? pageOf(active) : -1;
    out.push(h('div', { class: 'bk-pages' }, pages.map((nm, i) => h('button', { class: (i === pg ? 'act' : '') + (i === livePg ? ' live' : ''), onclick: () => { bkPage[c.id] = i; (typeof render === 'function' ? render : renderView)(true); document.querySelectorAll('.bk-wrap').forEach(w => { w.scrollLeft = 0; }); } }, i === livePg ? h('span', { class: 'dot' }) : null, nm))));
  }
  bs.forEach((b, bi) => {
    if (multi && bi !== pg) return;
    const L = colLabels(b, multi), p = ''; // ブロック名はページの切り替えに出ている
    const wb = b.wbCols.slice(), wl = L.wb.slice();
    if (!multi && !c.mCols && c.fCols) { c.fCols[0].forEach((id, i) => { wb.push([id]); wl.push(i ? '決勝 2戦目' : '決勝'); }); }
    secs.push(h('div', { class: 'bk-t' }, p + '本戦'), bkSection(c, wb, wl, opt));
    secs.push(h('div', { class: 'bk-t' }, p + '敗者復活戦'), bkSection(c, b.lbCols, L.lb, opt));
  });
  if ((c.mCols || multi && c.fCols) && (!multi || pg === pages.length - 1)) {
    const cols = c.mCols ? [['M1', 'M2'], ['M3']] : [], lb = c.mCols ? ['本戦決勝／敗者復活準決勝', '敗者復活決勝'] : [];
    if (c.fCols) c.fCols[0].forEach((id, i) => { cols.push([id]); lb.push(i ? '決勝 2戦目' : '決勝'); });
    secs.push(h('div', { class: 'bk-t' }, '決勝ラウンド（A・Bブロック合同）'), bkSection(c, cols, lb, opt));
  }
  const inner = h('div', { class: 'bk-inner', style: `zoom:${bkZoom}` }, secs);
  const z = d => { bkZoom = Math.max(.5, Math.min(1.5, Math.round((bkZoom + d) * 10) / 10)); lsSet('bkZoom', bkZoom); inner.style.zoom = bkZoom; zl.textContent = Math.round(bkZoom * 100) + '%'; };
  const zl = h('span', { class: 'bk-zl' }, Math.round(bkZoom * 100) + '%');
  out.push(h('div', { class: 'bk-bar' }, h('span'), h('span', { class: 'bk-zm' }, h('button', { onclick: () => z(-.1) }, '－'), zl, h('button', { onclick: () => z(.1) }, '＋'))));
  const hlOk = !opt.staff; // 名前タップで勝ち上がりを光らせるのは観客画面だけ
  const wrap = h('div', { class: 'bk-wrap' }, inner);
  if (hlOk) bkHover(wrap); // PC：カーソルを合わせている間、スマホ：指を置いている間だけ、その選手の勝ち上がりに色が付く
  out.push(wrap);
  setTimeout(() => {
    // 運営画面：競技中の試合が変わったら、その試合が見える位置まで動かす
    if (opt.staff && active && bkLastAct[c.id] !== active) {
      bkLastAct[c.id] = active;
      const el = document.querySelector('.bk-m[data-id="' + active + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
    // 観客画面：最初に開いたとき、競技中の試合が見える位置まで横に動かす
    if (!opt.staff && active && bkLastAct[c.id] !== active) {
      bkLastAct[c.id] = active;
      const el = document.querySelector('.bk-m[data-id="' + active + '"]'), w = document.querySelector('.bk-wrap');
      if (el && w) { const z = bkZoom || 1; w.scrollLeft = Math.max(0, (el.offsetLeft + el.offsetWidth / 2) * z - w.clientWidth / 2); }
    }
  }, 50);
  return h('div', null, out);
}
