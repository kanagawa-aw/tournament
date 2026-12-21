'use strict';
// ===== 線でつないだトーナメント表（左から右へ勝ち上がる形） =====
const BK = { W: 210, H: 58, GX: 56, GY: 14, HEAD: 30 };
function bkSection(c, cols, labels, opt) {
  const pos = {}, cards = [], lines = [];
  let maxY = 0;
  const sl = slimOf(c);
  if (sl) {
    // BYEを出さない表：つながる試合がない試合に上から場所を取り、次の試合はその真ん中に置く
    cols = sl.cols(cols);
    const at = {}; cols.forEach((col, ci) => col.forEach(id => { at[id] = ci; }));
    let next = 0;
    const put = id => {
      if (pos[id]) return pos[id];
      const m = matchById(c, id), src = m.slots.map(sl.via).filter(s => s[0] === 'w' && at[s[1]] != null).map(s => put(s[1]));
      const y = src.length ? src.reduce((a, p) => a + p.y, 0) / src.length : next++ * (BK.H + BK.GY), x = at[id] * (BK.W + BK.GX) + 34;
      src.forEach(p => lines.push([p.x + BK.W, p.y + BK.H / 2, x, y + BK.H / 2]));
      maxY = Math.max(maxY, y + BK.H); cards.push(bkCard(c, m, x, y, opt));
      return (pos[id] = { x, y });
    };
    cols.slice().reverse().forEach(col => col.forEach(put));
  } else cols.forEach((col, ci) => {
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
  const r = RS[c.id][m.id], tb = r.status === 'ready' ? tableOf(c.id, m.id) : 0, act = !!(opt && opt.actives && opt.actives.includes(m.id)), saving = typeof SAVING !== 'undefined' && SAVING.has(c.id + '|' + m.id);
  const rows = r.parts.map((p, i) => {
    if (r.status === 'skip') return h('div', { class: 'bk-r e' }, h('span', { class: 'bk-n' }, i === 0 ? '2戦目なし' : ''), h('span', { class: 'bk-s' }));
    if (p.k === 'n') {
      const isW = r.status === 'done' && p.name === r.winner, isB = r.status === 'bye', isL = r.status === 'done' && p.name !== r.winner;
      const mk = opt && opt.mark && opt.mark[p.name]; // 組み合わせ変更：クラス移動(mv)・位置が変わった(pos)
      const wo = isL && r.wo, wd = wo || evStruck(c, p.name); // 棄権した選手は棒線（W.O.＝相手の不戦勝）
      return h('div', { class: 'bk-r' + (isW ? ' w' : '') + (isB ? ' b' : '') + (isL ? ' l' : '') + (mk ? ' mk-' + mk : '') + (wd ? ' wd' : ''), 'data-n': p.name, },
        h('span', { class: 'bk-n' }, p.name), h('span', { class: 'bk-k' + (wd ? ' wdk' : '') }, wd ? '棄権' : kanaOf(c, p.name)), h('span', { class: 'bk-s' + (isW && r.wo ? ' wo' : '') }, isW ? (r.wo ? 'W.O.' : 'W') : isL ? 'L' : ''));
    }
    if (p.k === 'e') return h('div', { class: 'bk-r e' }, h('span', { class: 'bk-n' }, m.slots[i][0] === 'b' ? 'BYE' : '―'), h('span', { class: 'bk-s' }));
    return h('div', { class: 'bk-r p' }, h('span', { class: 'bk-n' }, bkSrcLabel(c, p.src, p.t)), h('span', { class: 'bk-s' }));
  });
  const chk = !!(r.invalid && opt && opt.unitCtl); // 試合進行：前の試合の結果を訂正して、入っていた結果が合わなくなった試合
  const el = h('div', { class: 'bk-m st-' + r.status + (tb || act ? ' on' : '') + (r.status === 'ready' ? ' rd' : '') + (act ? ' act' : '') + (saving ? ' saving' : '') + (chk ? ' chk' : ''), style: `left:${x}px;top:${y}px`, 'data-id': m.id },
    h('div', { class: 'bk-id' }, opt && opt.order && opt.order[m.id] ? h('span', { class: 'bk-no' }, opt.order[m.id]) : null, h('span', null, dispId(c, m.id))), h('div', { class: 'bk-box' }, rows), saving ? h('div', { class: 'bk-tb sv' }, '保存中…') : chk ? h('div', { class: 'bk-tb chk' }, '⚠ 要確認') : act ? h('div', { class: 'bk-tb' }, '● 競技中') : tb ? h('div', { class: 'bk-tb' }, '● 試合中') : null);
  const noTap = ['bye', 'void', 'skip'].includes(r.status) // 対戦相手がいない試合は押せない
    || !!(opt && opt.unitCtl && matchLocked(c, m.id)); // 試合進行：STARTを押す前の試合は押せない
  if (opt && opt.onclick && (!noTap || opt.tapAll)) el.addEventListener('click', () => opt.onclick(c, m, RS[c.id][m.id])); else el.classList.add('notap');
  return el;
}
// ブロック決勝などは、わかりやすい名前で出す
function bkSrcLabel(c, src, t) {
  const sl = slimOf(c); if (sl) { const v = sl.via([t, src]); if (v[0] === 'w' || v[0] === 'l') { t = v[0]; src = v[1]; } }
  const wl = t === 'w' ? '勝者' : '敗者';
  for (const b of (c.blocks || [])) {
    const w = b.wbCols[b.wbCols.length - 1][0], l = b.lbCols[b.lbCols.length - 1][0], n = b.name || (c.blocks && c.blocks.length > 1 ? 'AB'[c.blocks.indexOf(b)] + 'ブロック' : '');
    if (c.blocks.length > 1 && src === w) return n + ' 本戦の' + wl;
    if (c.blocks.length > 1 && src === l) return n + ' 敗者復活の' + wl;
  }
  return (sl ? dispId(c, src) : src) + ' の' + wl;
}
// 試合順の番号：ブロックごと（A・Bは同時進行なので別々に1から）。決勝ラウンドはAB合同→決勝の順で続けて数える。BYEや相手のいない試合は数えない
// 印刷表の番号（試合データの no）があればそれを使う。なければ（当日に組み合わせを変えたクラスなど）マッスルゲート大会の決まりで数える：
//  ・同じ回戦の中は上から順。ただし直前に試合をした選手が入る試合は後回し（連戦を避ける）
//  ・本戦の回戦は、前の試合が早く終わった選手の試合から
function bkIsReal(R, id) { const r = R[id]; return !!r && !['bye', 'void', 'skip'].includes(r.status) && !r.parts.some(p => p.k === 'e'); }
function bkRuleOrder(c, b, R, no) {
  const last = id => { if (no[id]) return no[id]; const m = matchById(c, id); if (!m) return 0; let v = 0; m.slots.forEach(s => { if (s[0] === 'w' || s[0] === 'l') v = Math.max(v, last(s[1])); }); return v; };
  const lastp = id => matchById(c, id).slots.filter(s => s[0] === 'w' || s[0] === 'l').map(s => last(s[1]));
  let n = 0;
  b.wbCols.concat(b.lbCols).forEach((col, ci) => {
    const rest = col.filter(id => bkIsReal(R, id));
    if (ci < b.wbCols.length) rest.sort((x, y) => Math.max(0, ...lastp(x)) - Math.max(0, ...lastp(y)));
    while (rest.length) {
      let k = rest.findIndex(id => lastp(id).every(l => !l || l !== n)); if (k < 0) k = 0;
      no[rest.splice(k, 1)[0]] = ++n;
    }
  });
  return n;
}
function bkOrder(c) {
  const R = RS[c.id], no = {}, bs = blocksOf(c);
  const blockLane = b => b.wbCols.flat().concat(b.lbCols.flat());
  let tail = 0;
  bs.forEach(b => {
    const lane = blockLane(b), real = lane.filter(id => bkIsReal(R, id));
    const fixed = real.length && real.every(id => (matchById(c, id) || {}).no) && lane.every(id => bkIsReal(R, id) || !(matchById(c, id) || {}).no);
    if (fixed) { real.forEach(id => { no[id] = matchById(c, id).no; }); tail = Math.max(...real.map(id => no[id])); }
    else tail = bkRuleOrder(c, b, R, no);
  });
  let n = bs.length > 1 ? 0 : tail; // 決勝ラウンド：A・Bがあるクラスは1から、ないクラスは続けて
  unitsOf(c).filter(u => u === 'M' || u === 'F').forEach(u => unitLane(c, u).forEach(id => { if (bkIsReal(R, id)) no[id] = ++n; }));
  return no;
}
// 決勝の2戦目（F2）は、F1で1敗の選手が勝ったときだけ表に出す
function bkFShow(c, id) { const m = matchById(c, id); if (!m || !m.cond) return true; const R = RS[c.id], f = R[m.cond], r = R[id]; return !!(f && f.status === 'done' && r && r.status !== 'skip'); }
function bkFinalIds(c) { return [].concat(...(c.fCols || [])); }
// いま競技中の試合：開始した単位（ブロック・AB決・決勝）ごとに、試合順（#番号）でまだ結果が出ていない最初の試合
// 各ブロックは本戦 → 敗者復活の順。どの単位をいつ始めるかは、担当者が開始ボタンで決める
function bkActives(c) {
  const R = RS[c.id], no = bkOrder(c), key = id => no[id] || 9999;
  // 試合順（#番号）の小さい順。番号のない試合は後ろ（表の並び順のまま）
  return unitsOf(c).filter(u => unitStarted(c, u)).map(u => unitLane(c, u).filter(id => R[id] && R[id].status === 'ready').sort((a, b) => key(a) - key(b))[0]).filter(Boolean);
}
function bkActive(c) { return bkActives(c)[0] || ''; }
const bkLastAct = {};
// 勝ち上がりの色付け　PC：カーソルを合わせている間だけ／スマホ：選手名をタップすると付き、もう一度タップ（または別の場所）で消える
let bkTapName = '';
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
  let touch = false, moved = false, x0 = 0, y0 = 0, row = null;
  wrap.addEventListener('mouseover', e => { if (touch) return; const r = rowOf(e); set(r ? r.dataset.n : ''); });
  wrap.addEventListener('mouseleave', () => { if (!touch) set(''); });
  wrap.addEventListener('touchstart', e => { touch = true; moved = false; row = e.touches.length === 1 ? rowOf(e) : null; const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
  wrap.addEventListener('touchmove', e => { const t = e.touches[0]; if (Math.abs(t.clientX - x0) + Math.abs(t.clientY - y0) > 10) moved = true; }, { passive: true }); // スクロールはタップにしない
  wrap.addEventListener('touchend', () => {
    if (!moved) { const n = row ? row.dataset.n : ''; bkTapName = n && n !== bkTapName ? n : ''; set(bkTapName); }
  });
  wrap.addEventListener('contextmenu', e => { if (rowOf(e)) e.preventDefault(); }); // 長押しメニューを出さない
  if (bkTapName) set(bkTapName); // 自動更新で表が描き直されても、タップした選手の色は残す
}
const bkPage = {}; let bkLastCls = ''; // クラスを変えたら最初のページ（Aブロック）に戻す
let bkZoom = +(lsGet('bkZoom', '')) || (window.innerWidth < 600 ? 0.8 : 1);
function classView(c, opt) {
  const bs = blocksOf(c), multi = bs.length > 1, out = opt && opt.preview ? [] : [resultBox(c)];
  if (bkLastCls !== c.id) { bkPage[c.id] = 0; bkLastCls = c.id; }
  const secs = [];
  const actives = clsStarted(c) && !(opt && opt.preview) ? bkActives(c) : [];
  let active = actives[0] || '';
  opt = Object.assign({}, opt || {}, { actives, order: bkOrder(c) });
  // A・Bブロックがあるクラスは、Aブロック／Bブロック／決勝ラウンドをページで分ける
  let pages = null, pg = 0;
  // 試合進行（運営・スタッフ）：ブロックのないクラスも、予選と決勝をページで分ける（決勝は決勝のSTARTで始める）
  const split = !multi && !c.mCols && !!(c.fCols || []).length && !!opt.unitCtl;
  // NOVICE（A・Bブロック）の試合進行：BLOCK A／BLOCK B／A・Bブロック決定戦／決勝 の4ページ
  const four = multi && !!c.mCols && !!(c.fCols || []).length && !!opt.unitCtl;
  if (multi || split) {
    pages = split ? ['予選', '決勝'] : bs.map((b, k) => b.name || ('AB'[k] || (k + 1)) + 'ブロック').concat(four ? ['A・Bブロック決定戦', '決勝'] : c.mCols || c.fCols ? ['決勝ラウンド'] : []);
    const pagesEn = split ? ['QUALIFYING', 'FINAL'] : pages.map((nm, i) => i < bs.length ? 'BLOCK ' + ('AB'[i] || (i + 1)) : four ? (i === bs.length ? 'PLAYOFF' : 'FINAL') : 'FINALS');
    const fIds = bkFinalIds(c);
    const pageOf = split ? (id => fIds.includes(id) ? 1 : 0) : (id => { const i = bs.findIndex((b, k) => id.startsWith('AB'[k] + '-')); return i >= 0 ? i : four && !fIds.includes(id) ? pages.length - 2 : pages.length - 1; });
    const livePgs = actives.map(pageOf);
    pg = Math.min(bkPage[c.id] || 0, pages.length - 1);
    active = actives.find(id => pageOf(id) === pg) || '';
    out.push(h('div', { class: 'bk-pages' }, pages.map((nm, i) => h('button', { class: (i === pg ? 'act' : '') + (livePgs.includes(i) ? ' live' : ''), onclick: () => { bkPage[c.id] = i; (typeof render === 'function' ? render : renderView)(true); document.querySelectorAll('.bk-wrap').forEach(w => { w.scrollLeft = 0; }); } }, livePgs.includes(i) ? h('span', { class: 'dot' }) : null, h('span', { class: 'pl' }, h('span', { class: 'en' }, pagesEn[i]), h('small', null, nm))))));
  }
  if (opt.unitCtl) { // 運営画面：このページの単位の「開始する」「中止する」
    const us = split ? [pg ? 'F' : 'main'] : four ? [['A', 'B', 'M', 'F'][pg]] : multi ? (pg < bs.length ? ['AB'[pg]] : unitsOf(c).filter(u => u === 'M' || u === 'F')) : unitsOf(c);
    out.push(...us.map(u => opt.unitCtl(c, u)).filter(Boolean));
  }
  bs.forEach((b, bi) => {
    if (multi && bi !== pg || split && pg === 1) return;
    const sl = slimOf(c); if (sl) b = Object.assign({}, b, { wbCols: sl.cols(b.wbCols), lbCols: sl.cols(b.lbCols) });
    const L = colLabels(b, multi), p = ''; // ブロック名はページの切り替えに出ている
    const wb = b.wbCols.slice(), wl = L.wb.slice();
    if (!multi && !split && !c.mCols && c.fCols) { c.fCols[0].filter(id => bkFShow(c, id)).forEach((id, i) => { wb.push([id]); wl.push(i ? '決勝 2戦目' : '決勝'); }); }
    secs.push(h('div', { class: 'bk-t' }, ej('WINNERS BRACKET', '本戦')), bkSection(c, wb, wl, opt));
    if (b.lbCols.length) secs.push(h('div', { class: 'bk-t' }, ej('LOSERS BRACKET', '敗者復活戦')), bkSection(c, b.lbCols, L.lb, opt));
  });
  if (split && pg === 1) {
    const cols = [], lb = [];
    c.fCols[0].filter(id => bkFShow(c, id)).forEach((id, i) => { cols.push([id]); lb.push(i ? '決勝 2戦目' : '決勝'); });
    secs.push(h('div', { class: 'bk-t' }, ej('FINAL', '決勝')), bkSection(c, cols, lb, opt));
  }
  if (four && pg >= bs.length) {
    if (pg === bs.length) secs.push(h('div', { class: 'bk-t' }, ej('A / B PLAYOFF', 'A・Bブロック決定戦')), bkSection(c, [['M1', 'M2'], ['M3']], ['本戦決勝／敗者復活準決勝', '敗者復活決勝'], opt));
    else { const cols = [], lb = []; c.fCols[0].filter(id => bkFShow(c, id)).forEach((id, i) => { cols.push([id]); lb.push(i ? '決勝 2戦目' : '決勝'); }); secs.push(h('div', { class: 'bk-t' }, ej('FINAL', '決勝')), bkSection(c, cols, lb, opt)); }
  } else if ((c.mCols || multi && c.fCols) && (!multi || pg === pages.length - 1)) {
    const cols = c.mCols ? [['M1', 'M2'], ['M3']] : [], lb = c.mCols ? ['本戦決勝／敗者復活準決勝', '敗者復活決勝'] : [];
    if (c.fCols) c.fCols[0].filter(id => bkFShow(c, id)).forEach((id, i) => { cols.push([id]); lb.push(i ? '決勝 2戦目' : '決勝'); });
    secs.push(h('div', { class: 'bk-t' }, ej('FINAL ROUND', '決勝ラウンド（A・Bブロック合同）')), bkSection(c, cols, lb, opt));
  }
  const inner = h('div', { class: 'bk-inner', style: `zoom:${bkZoom}` }, secs);
  const z = d => { bkZoom = Math.max(.5, Math.min(1.5, Math.round((bkZoom + d) * 10) / 10)); lsSet('bkZoom', bkZoom); inner.style.zoom = bkZoom; zl.textContent = Math.round(bkZoom * 100) + '%'; };
  const zl = h('span', { class: 'bk-zl' }, Math.round(bkZoom * 100) + '%');
  out.push(h('div', { class: 'bk-bar' }, h('span'), h('span', { class: 'bk-zm' }, h('button', { onclick: () => z(-.1) }, '－'), zl, h('button', { onclick: () => z(.1) }, '＋'))));
  const hlOk = !opt.staff; // 名前タップで勝ち上がりを光らせるのは観客画面だけ
  const wrap = h('div', { class: 'bk-wrap' + (opt.onclick ? ' ed' : ''), 'data-k': c.id + ':' + pg }, inner);
  if (hlOk) bkHover(wrap); // PC：カーソルを合わせている間、スマホ：指を置いている間だけ、その選手の勝ち上がりに色が付く
  out.push(wrap);
  setTimeout(() => {
    // 運営画面：競技中の試合が変わったら、その試合が見える位置まで動かす
    if (opt.staff && active && bkLastAct[c.id + pg] !== active) {
      bkLastAct[c.id + pg] = active;
      const el = document.querySelector('.bk-m[data-id="' + active + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
  }, 50);
  return h('div', null, out);
}
