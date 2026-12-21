'use strict';
// ===== 共通部品 =====
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  if (tag === 'button' && /^[A-Z0-9 &＋×←›.,↺]+$/.test(e.textContent.trim()) && /[A-Z]/.test(e.textContent)) e.classList.add('en'); // 英語だけのボタンは見出しと同じ字体
  if (tag === 'button' && e.querySelector(':scope > .ej')) e.classList.add('hasej'); // 英語＋日本語の2段のボタン（中央にそろえる）
  return e;
}
const $ = (s, r) => (r || document).querySelector(s);
const obj = x => (Array.isArray(x) || !x) ? {} : x;
let TABLES = 4;
const isMid = id => /^M\d$/.test(id);
let T = null, S = null, RS = {}, SETUP = null, TID = '';

// ===== サーバー（Google Apps Script）との通信 =====
const API = {
  url() { if (!window.GAS_URL || /ここに/.test(window.GAS_URL)) throw new Error('config.js に Google Apps Script のURLが設定されていません'); return window.GAS_URL; },
  async get(fn, params) {
    const q = new URLSearchParams(Object.assign({ fn }, viewPass(), params || {}));
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(API.url() + '?' + q.toString(), { cache: 'no-store', signal: ctl.signal });
      const j = await r.json(); if (j && j.error) { if (j.error === 'VIEWPASS') viewGate(); throw new Error(j.error === 'VIEWPASS' ? '閲覧パスワードが必要です' : j.error); } return j;
    } finally { clearTimeout(tm); }
  },
  async post(fn, body, o) {
    const busy = !(o && o.quiet) && !QUIET_FN.includes(fn); if (busy) busyOn();
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(API.url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ fn }, viewPass(), body || {})), signal: ctl.signal });
      const j = await r.json(); if (j && j.error) { if (j.error === 'VIEWPASS') viewGate(); throw new Error(j.error === 'VIEWPASS' ? '閲覧パスワードが必要です' : j.error); } return j;
    } catch (e) { if (e.name === 'AbortError') throw new Error('通信に時間がかかっています。結果が入ったか、画面で確認してください'); throw e; }
    finally { clearTimeout(tm); if (busy) busyOff(); }
  }
};
// 送信中は「読み込み中」を出して、ほかのボタンを押せなくする（読み取りだけの通信は対象外）
const QUIET_FN = ['setup', 'state', 'list', 'log', 'checkPass'];
let BUSY = 0, busyEl = null, busyTm = null;
function busyOn() {
  if (BUSY++ > 0) return;
  busyEl = h('div', { class: 'busy' }, h('div', { class: 'busy-pill' }, h('span', { class: 'spin' }), '読み込み中…'));
  document.body.append(busyEl);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  busyTm = setTimeout(() => busyEl && busyEl.classList.add('show'), 250); // すぐ終わるときはチラつかせない
}
function busyOff() { if (--BUSY > 0) return; BUSY = 0; clearTimeout(busyTm); if (busyEl) busyEl.remove(); busyEl = null; }
// 画面を開いたときなど、まだ何も表示できないあいだの読み込みにも使う
async function withBusy(fn) { busyOn(); try { return await fn(); } finally { busyOff(); } }
// 閲覧パスワード（観客・選手の画面用）
function viewPass() { const v = lsGet('vpass', '') || lsGet('pass', ''); return v ? { vp: v } : {}; }
let gateOpen = false;
function viewGate() {
  if (gateOpen) return; gateOpen = true;
  const had = !!lsGet('vpass', '');
  const i = h('input', { type: 'password', placeholder: '閲覧パスワード', style: 'width:100%' });
  const go = () => { lsSet('vpass', i.value.trim()); location.reload(); };
  i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  document.body.append(h('div', { class: 'modal' }, h('div', { class: 'm' }, h('h3', null, 'パスワードを入れてください'),
    h('p', { class: 'muted' }, had ? 'パスワードが違います。もう一度入れてください。' : 'このページは、関係者だけが見られます。'), i,
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri en', onclick: go }, 'LOGIN')))));
  setTimeout(() => i.focus(), 50);
}
// ログイン（パスワード・権限）はこのタブの中だけ覚える。タブやブラウザを閉じたら消え、次はパスワードを聞く
const SESSION_KEYS = { pass: 1, role: 1 };
function storeFor(k) { return SESSION_KEYS[k] ? sessionStorage : localStorage; }
function lsGet(k, d) { try { const v = storeFor(k).getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { storeFor(k).setItem(k, v); } catch (e) { } }
(() => {
  try {
    // 以前の版で端末に残したログインを消す
    localStorage.removeItem('pass'); localStorage.removeItem('role');
    // 運営画面から別タブで開いたページ（印刷用の表など）へ、ログインを一度だけ引き継ぐ（15秒以内）
    const raw = localStorage.getItem('awHand');
    if (raw) {
      const hd = JSON.parse(raw);
      if (!hd || hd.x < Date.now()) localStorage.removeItem('awHand');
      else if (!sessionStorage.getItem('pass')) { localStorage.removeItem('awHand'); sessionStorage.setItem('pass', hd.p); sessionStorage.setItem('role', hd.r || ''); }
    }
  } catch (e) { }
  const hand = e => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.origin !== location.origin) return;
    if (!(a.target === '_blank' || e.button === 1 || e.metaKey || e.ctrlKey || e.shiftKey)) return;
    try { const p = sessionStorage.getItem('pass'); if (p) localStorage.setItem('awHand', JSON.stringify({ p, r: sessionStorage.getItem('role') || '', x: Date.now() + 15000 })); } catch (er) { }
  };
  document.addEventListener('click', hand, true); document.addEventListener('auxclick', hand, true);
})();

// 所属チーム：複数のときは「・」区切り（例：WARRIORS・シャボンディ湘南）。1つでも同じなら同じチーム
function teamList(t) { return String(t || '').split(/[・、,，\/／]+/).map(x => x.trim()).filter(x => x && x !== '無所属'); }
// 所属チーム（1つ）と、よく練習に行くチーム（複数、p.sub の配列）。前の形（所属が「A・B」）は、最初を所属、残りを練習とみなす
function teamMain(p) { const t = String((p && p.team) || '').trim(); return /^(無所属|なし|-|―)?$/.test(t) ? '' : Array.isArray(p.sub) ? t : teamList(t)[0] || ''; }
function teamSubs(p) { return !p ? [] : Array.isArray(p.sub) ? p.sub : teamList(p.team).slice(1); }
// 組み合わせを作るときの選手の情報。teams＝離す対象のチーム（所属＋練習先。どちらも同じ強さ）。チーム名は、全角半角・空白・大文字小文字の違いをそろえて比べる
const teamNorm = t => String(t || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
function drawInfo(p, players) {
  const av = new Set((p.avoid || []).map(id => (players || []).find(x => x.id === id)).filter(Boolean).map(x => x.name));
  return { name: p.name, teams: [...new Set([teamMain(p), ...teamSubs(p)].map(teamNorm).filter(Boolean))], avoid: av };
}
function sameTeam(a, b) { const A = teamList(a); return A.length > 0 && teamList(b).some(x => A.includes(x)); }
// 再読み込み（⌘＋R など）で開いたか。入口やリンクから開いたときは false＝最初の画面から
const isReload = (() => { try { const n = performance.getEntriesByType('navigation')[0]; return n ? n.type === 'reload' : performance.navigation.type === 1; } catch (e) { return false; } })();
// どの大会を表示するか（URLの ?t=… か、再読み込みのときだけ前回選んだもの）
function pickTid() {
  const u = new URLSearchParams(location.search).get('t');
  TID = (u || (isReload ? lsGet('tid', '') : '') || '').replace(/[^a-z0-9]/g, '');
  return TID;
}
function setTid(id) { TID = id; lsSet('tid', id); const u = new URL(location.href); if (u.searchParams.get('t') === id) return; u.searchParams.set('t', id); history.pushState({ aw: 1 }, '', u.toString()); }
// ブラウザの「戻る」「進む」：URLに合わせて開き直す（?t=なし＝EVENTS）
// ブラウザの「戻る」で前の画面がそのまま復元されたとき（Safariなど）は読み込み直して、ポップアップの開きっぱなしやログイン状態のずれを防ぐ
// 画面が onRoute を持っていれば、読み込み直さずにその場で開き直す（iPhoneのSafariは、戻る・進むのたびに読み込み直すと履歴がずれる）
window.addEventListener('pageshow', e => { if (e.persisted) { document.querySelectorAll('.modal,.busy').forEach(x => x.remove()); if (window.onRoute) window.onRoute(); else location.reload(); } });
window.addEventListener('popstate', e => { if (e.state && e.state.awBase && window.onBackBase) { window.onBackBase(); return; } if (!new URLSearchParams(location.search).get('t')) lsSet('tid', ''); document.querySelectorAll('.modal').forEach(x => x.remove()); if (window.onRoute) window.onRoute(); else location.reload(); });

function normState(st) {
  st.results = obj(st.results); st.started = obj(st.started); st.walkins = obj(st.walkins); st.tables = obj(st.tables); st.finals = obj(st.finals);
  st.recent = Array.isArray(st.recent) ? st.recent : []; st.version = st.version || 0;
  // この端末だけの「開始」の印は、Google側に届いたら消す（そのあと初期化されたとき、古い印で「開始済み」に見えないように）
  try { const pre = 'start_' + TID + '_'; Object.keys(localStorage).forEach(k => { if (k.startsWith(pre) && localStorage.getItem(k) === '1' && st.started[k.slice(pre.length)]) localStorage.removeItem(k); }); } catch (e) { }
  return st;
}
// 大会の設定から、表示用のクラス一覧を作る（確定したトーナメントだけ）
// 当日の欠場・キャンセル・変更の記録（クラスごと division.events）。運営 ENTRIES の CHANGES 一覧と、運営・スタッフの表の棒線に使う
const EV_KINDS = { absent: ['ABSENT', '欠場'], forfeit: ['WITHDREW', '途中棄権'], move: ['CLASS CHANGE', 'クラス変更'], add: ['ADDED', '当日追加'], rename: ['NAME FIX', '名前の修正'], swap: ['SWAP', '位置の入れ替え'], pos: ['POSITION', '空いた枠へ移動'] };
const EV_ABS = ['absent', 'forfeit']; // 欠場（当日欠場・締切後キャンセルは区別しない）と途中棄権
// 棒線を引く選手：試合が始まってからの棄権（W.O. で負けた選手、または一覧に「途中棄権」と記録した選手）。開始前の欠場・キャンセル・クラス変更は表から外すので棒線なし
function evStruck(c, name) { return (c.events || []).some(e => e.k === 'forfeit' && e.name === name); }
function buildT(setup) {
  (setup.divisions || []).forEach(d => { if (d.title) d.title = d.title.replace(/(ライト|レフト)(?!ハンド)/, '$1ハンド'); });
  SETUP = setup;
  TABLES = (setup.meta && +setup.meta.tables) || 4;
  const classes = (setup.divisions || []).filter(d => d.fixed && d.bracket).map(d => Object.assign({}, d.bracket, { id: d.id, group: d.group, hand: d.hand, title: d.title + '（' + d.bracket.N + '名）', events: d.events || [] })).map(splitBlocks);
  T = { event: setup.meta || {}, classes, byId: {} };
  classes.forEach(c => T.byId[c.id] = c);
  return T;
}
// 古い形式のデータ（A・Bブロックが1つの表に混ざっている）を、Aブロック／Bブロック／合同の試合に分ける
function splitBlocks(c) {
  const bl = c.blocks || [], one = bl.length ? bl[0] : c;
  if (bl.length > 1 || !one.wbCols) return c;
  const all = [].concat(...one.wbCols, ...(one.lbCols || []));
  if (!all.some(id => /^B-/.test(id)) || !all.some(id => /^A-/.test(id))) return c;
  const pick = (cols, pre) => cols.map(col => col.filter(id => id.startsWith(pre))).filter(col => col.length);
  const blocks = ['A-', 'B-'].map((pre, i) => ({ name: ['Aブロック', 'Bブロック'][i], P: (one.P || 0) / 2, wbCols: pick(one.wbCols, pre), lbCols: pick(one.lbCols || [], pre) }));
  const out = Object.assign({}, c, { blocks });
  if (!c.mCols) {
    const ids = c.matches.map(m => m.id);
    if (ids.includes('M1')) out.mCols = ['M1', 'M2', 'M3'].filter(x => ids.includes(x)).map(x => [x]);
  }
  return out;
}
function myPass() { return (typeof PASS !== 'undefined' && PASS) || lsGet('pass', ''); }
async function loadSetup() { const pw = myPass(); const st = pw ? await API.post('setup', { t: TID, pass: pw }) : await API.get('setup', { t: TID }); cacheSet('setup', st); return buildT(st); }
// 前回のデータを端末に残しておき、開いたらすぐ表示する（そのあと最新に更新）
function cacheSet(k, v) { try { localStorage.setItem('c_' + k + '_' + TID, JSON.stringify(v)); } catch (e) { } }
function cacheGet(k) { try { const v = localStorage.getItem('c_' + k + '_' + TID); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
async function fetchState(lastV) {
  const pw = myPass(), q = { t: TID, v: lastV == null ? -1 : lastV };
  const st = pw ? await API.post('state', Object.assign({ pass: pw }, q)) : await API.get('state', q);
  if (st.same) return null;
  return normState(st);
}
function recompute() { RS = {}; for (const c of T.classes) RS[c.id] = resolve(c, S); }
function evTitle(withDate) { return withDate ? [T.event.date, T.event.name].filter(Boolean).join('　') : (T.event.name || ''); } // 画面の見出しは大会名だけ（印刷用の結果表だけ日付付き）

// ===== 勝ち上がりの計算 =====
// 各枠: {k:'n',name} 選手 / {k:'e'} 対戦相手なし / {k:'p',src,t} 前の試合の結果待ち
function resolve(c, st) {
  const R = {};
  for (const m of c.matches) {
    const parts = m.slots.map(s => {
      if (s[0] === 'n') return { k: 'n', name: s[1] };
      if (s[0] === 'b') { const w = st.walkins[c.id + '|' + m.id]; return w ? { k: 'n', name: w, walkin: true } : { k: 'e' }; }
      const src = R[s[1]];
      const v = s[0] === 'w' ? src.winner : src.loser;
      if (v != null) return { k: 'n', name: v };
      if (s[0] === 'l' && src.noLoser) return { k: 'e' }; // 不戦勝になると決まっている試合には敗者が出ない
      return src.settled ? { k: 'e' } : { k: 'p', src: s[1], t: s[0] };
    });
    const [a, b] = parts; const r = { id: m.id, parts, winner: null, loser: null, settled: false, status: 'wait', invalid: false };
    const cnd = m.cond && R[m.cond];
    if (cnd && cnd.settled && cnd.status === 'done' && cnd.winner === cnd.parts[0].name) {
      // 決勝で全勝の選手が勝ったので、2戦目はなし
      r.status = 'skip'; r.settled = true; r.winner = cnd.winner; r.loser = cnd.loser;
    } else if (a.k === 'n' && b.k === 'n') {
      const res = st.results[c.id + '|' + m.id];
      if (res && (res.w === a.name || res.w === b.name)) { r.winner = res.w; r.loser = res.w === a.name ? b.name : a.name; r.settled = true; r.status = 'done'; r.by = res.by; r.t = res.t; if (res.wo) r.wo = true; }
      else { r.status = 'ready'; if (res) r.invalid = true; }
    } else if ((a.k === 'n' && b.k === 'e') || (a.k === 'e' && b.k === 'n')) {
      r.winner = (a.k === 'n' ? a : b).name; r.settled = true; r.status = 'bye';
    } else if (a.k === 'e' && b.k === 'e') { r.settled = true; r.status = 'void'; }
    else if (r.status === 'wait' && (a.k === 'e' || b.k === 'e')) r.noLoser = true; // 片方が空き＝相手が来ても不戦勝
    R[m.id] = r;
  }
  return R;
}
function tableOf(c, id) { for (let n = 1; n <= TABLES; n++) { const t = S.tables['t' + n]; if (t && t.c === c && t.id === id) return n; } return 0; }
function matchById(c, id) { return c.matches.find(m => m.id === id); }
function kanaOf(c, name) { if (c.kana && c.kana[name]) return c.kana[name]; const p = SETUP && SETUP.players && SETUP.players.find(x => x.name === name); return (p && p.kana) || ''; }
function colLabels(b, inBlock) {
  const n = b.wbCols.length, lbn = b.lbCols.length;
  const wb = b.wbCols.map((_, i) => { const r = i + 1; return r === n ? (inBlock ? 'ブロック決勝' : '本戦決勝') : r === n - 1 ? '準決勝' : r === n - 2 ? '準々決勝' : r + '回戦'; });
  const lb = b.lbCols.map((_, i) => i === lbn - 1 ? (inBlock ? '敗者復活ブロック決勝' : '敗者復活決勝') : '敗者復活 ' + (i + 1) + '回戦');
  return { wb, lb };
}
// ===== BYEを出さない表（noBye：ツールで組み合わせを作ったクラス） =====
// 対戦相手がいない試合は表に出さず、1回戦がない選手は2回戦の枠に最初から名前を出す。試合ID（W1…・L1…）も、出ている試合だけで数える。
// 中のデータ（試合のつながり・結果の保存）は今までと同じ。取り込んだ表（12/20など）は noBye がないので、今までどおりBYEも出る
function slimOf(c) {
  if (!c || !c.noBye) return null;
  const n = {}, M = {}, id = {};
  c.matches.forEach(m => { M[m.id] = m; n[m.id] = m.slots.filter(s => s[0] === 'n' || (s[0] === 'b' ? S && S.walkins && S.walkins[c.id + '|' + m.id] : n[s[1]] >= (s[0] === 'w' ? 1 : 2))).length; });
  const show = x => n[x] == null || n[x] > 1;
  // 出ない試合を飛ばして、その枠に来る選手・試合までたどる
  const via = s => { while (s && (s[0] === 'w' || s[0] === 'l') && !show(s[1])) { const m = M[s[1]]; s = s[0] === 'l' ? null : m.slots.find(x => x[0] === 'n' || ((x[0] === 'w' || x[0] === 'l') && n[x[1]] >= (x[0] === 'w' ? 1 : 2))); } return s || ['b']; };
  // 2回戦から出る選手の、もとの枠 [試合ID, 上下]
  const seat = (mid, i) => { let s = M[mid].slots[i]; while (s && s[0] === 'w' && !show(s[1])) { const m = M[s[1]], k = m.slots.findIndex(x => x[0] === 'n'); if (k >= 0) return [m.id, k]; s = m.slots.find(x => x[0] === 'w' && n[x[1]] >= 1); } return s && s[0] === 'n' ? [mid, i] : null; };
  blocksOf(c).forEach(b => [['W', b.wbCols], ['L', b.lbCols]].forEach(([p, cols]) => { let k = 0; cols.flat().forEach(x => { if (show(x)) id[x] = p + (++k); }); }));
  // 出る試合だけの列。次の試合が2つ以上先の列にある試合は、すぐ手前の列に置く（線が別の試合をまたがないように）
  const cols = cs => {
    const out = cs.map(col => col.filter(show)), at = {}; out.forEach((col, i) => col.forEach(x => { at[x] = i; }));
    for (let i = out.length - 1; i > 0; i--) Object.keys(at).filter(x => at[x] === i).forEach(x => M[x].slots.map(via).forEach(v => { if (v[0] === 'w' && at[v[1]] != null && at[v[1]] < i - 1) at[v[1]] = i - 1; }));
    const all = cs.flat().filter(show);
    return out.map((_, i) => all.filter(x => at[x] === i)).filter(col => col.length);
  };
  return { show, via, seat, id, cols };
}
// BYEを出さない表の縦の並び：つながる試合がない試合に上から場所を取り（0,1,2…）、次の試合はその真ん中に置く。[{試合ID: {ci: 列, u: 縦の位置}}, 場所の数]
function slimPlace(c, cols, via) {
  const at = {}, pos = {}; let n = 0; cols.forEach((col, ci) => col.forEach(id => { at[id] = ci; }));
  const put = id => {
    if (pos[id]) return pos[id].u;
    const src = matchById(c, id).slots.map(via).filter(s => s[0] === 'w' && at[s[1]] != null).map(s => put(s[1]));
    pos[id] = { ci: at[id], u: src.length ? src.reduce((a, y) => a + y, 0) / src.length : n++ }; return pos[id].u;
  };
  cols.slice().reverse().forEach(col => col.forEach(put));
  return [pos, n];
}
// 印刷用：出ている試合だけの表に直したもの（1回戦がない選手は、2回戦の枠に名前が入る）
function slimClass(c) {
  const s = slimOf(c), bl = b => Object.assign({}, b, { wbCols: s.cols(b.wbCols), lbCols: s.cols(b.lbCols) });
  return Object.assign({}, c, { noBye: false, blocks: blocksOf(c).map(bl), qual: qualOf(c), matches: c.matches.filter(m => s.show(m.id) || ['M', 'F'].includes(m.br)).map(m => Object.assign({}, m, { slots: m.slots.map(s.via) })) });
}
// 画面に出す試合ID（A-・B- は付けない）
function dispId(c, id) { const s = slimOf(c); return (s && s.id[id]) || String(id).replace(/^[AB]-/, ''); }
// 選手の位置（組み合わせを変えたかの見比べ用）。noBye は表の大きさが変わっても、同じ場所なら同じ値
function posOf(b) {
  const r = {};
  ((b || {}).matches || []).forEach(m => (m.slots || []).forEach((s, i) => { if (!s || s[0] !== 'n') return; const x = b.noBye && /^([AB]-)?W(\d+)$/.exec(m.id); if (!x) { r[s[1]] = m.id + ':' + i; return; }
    const cnt = b.matches.filter(y => y.br === 'W' && y.rnd === 1 && y.id.startsWith(x[1] || 'W')).length; r[s[1]] = (x[1] || '') + ((+x[2] - 1) * 2 + i) / (cnt * 2); }));
  return r;
}
// クラス内のブロック（NOVICEはA・Bの2つ、それ以外は1つ）
function blocksOf(c) { return c.blocks || [{ name: '', wbCols: c.wbCols, lbCols: c.lbCols }]; }
function firstRoundIds(c) { return blocksOf(c).flatMap(b => b.wbCols[0]); }
function playersOf(c) { const set = new Set(c.names); for (const k in S.walkins) if (k.startsWith(c.id + '|')) set.add(S.walkins[k]); return [...set]; }
function shortTitle(c) { return c.title.replace(/（\d+名）/, ''); }

// ===== 表示部品 =====
function matchCard(c, m, opt) {
  opt = opt || {};
  const r = RS[c.id][m.id]; const tb = r.status === 'ready' ? tableOf(c.id, m.id) : 0;
  const rows = r.parts.map((p, i) => {
    if (p.k === 'n') {
      const isW = r.status === 'done' && p.name === r.winner, isL = r.status === 'done' && p.name !== r.winner;
      const kn = kanaOf(c, p.name);
      if (r.status === 'skip') return h('div', { class: 'pr e' }, i === 0 ? '2戦目はありません（全勝の選手がF1に勝利）' : '');
      return h('div', { class: 'pr' + (isW ? ' w' : '') + (isL ? ' l' : '') },
        h('span', { class: 'nm' }, p.name), kn ? h('span', { class: 'kn' }, kn) : null, p.walkin ? h('span', { class: 'kn' }, '飛入') : null,
        isW ? h('span', { class: 'mk' }, '◯') : (r.status === 'bye' ? h('span', { class: 'mk muted' }, '勝ち上がり') : null));
    }
    if (r.status === 'skip') return h('div', { class: 'pr e' }, i === 0 ? '2戦目はありません（全勝の選手がF1に勝利）' : '');
    if (p.k === 'e') return h('div', { class: 'pr e' }, m.slots[i][0] === 'b' ? 'BYE' : '―');
    return h('div', { class: 'pr p' }, p.src + ' の' + (p.t === 'w' ? '勝者' : '敗者'));
  });
  const el = h('div', { class: 'mc st-' + r.status + (tb ? ' on' : '') + (opt.onclick ? ' click' : ''), 'data-id': m.id },
    h('div', { class: 'mid' }, h('b', null, dispId(c, m.id)), r.invalid ? h('span', { class: 'err' }, '要確認') : null),
    rows, tb ? h('div', { class: 'tb' }, 'テーブル' + tb + ' 試合中') : null);
  if (opt.onclick) el.addEventListener('click', () => opt.onclick(c, m, RS[c.id][m.id]));
  return el;
}
function colsView(c, ids, labels, opt) {
  return h('div', { class: 'cols' }, ids.map((col, i) =>
    h('div', { class: 'col' }, h('h3', null, labels[i]), col.map(id => matchCard(c, matchById(c, id), opt)))));
}
function qualOf(c) { return c.qual || { all: c.wbCols[c.wbCols.length - 1][0], one: c.lbCols[c.lbCols.length - 1][0] }; }
// 順位（決勝の結果から自動。運営が「最終結果」で入れた場合はそちらを優先）
function placings(c) {
  const R = RS[c.id], q = qualOf(c), f = S.finals[c.id] || {};
  const auto = { first: '', second: '', third: '' };
  const F1 = R.F1, F2 = R.F2;
  const fin = F2 && (F2.status === 'done' || F2.status === 'skip') ? F2 : (!F2 && F1 && F1.status === 'done' ? F1 : null);
  if (fin) { auto.first = fin.winner; auto.second = fin.loser; }
  if (R[q.one] && R[q.one].status === 'done') auto.third = R[q.one].loser;
  return { first: f.first || auto.first, second: f.second || auto.second, third: f.third || auto.third, manual: !!(f.first || f.second || f.third), auto };
}
const CROWN_SVG = '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path fill="currentColor" d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5L3 7zm2 12.5h14V21H5z"/></svg>';
// 名前を区切り（空白・「・」「＝」「-」）のところで折り返す
// 区切りの文字のすぐ後ろで分ける（古いiPhoneでも動くように、後読みの正規表現は使わない）
function nmParts(name) { return String(name || '').match(/[^\s・＝=\-]*[\s・＝=\-]|[^\s・＝=\-]+$/g) || ['']; }
function nmWrap(el, name) {
  nmParts(name).forEach((t, i) => { const sp = /\s$/.test(t); if (i) el.append(h('wbr')); el.append(h('span', { class: 'nm-seg' }, t.replace(/\s+$/, ''))); if (sp) el.append(' '); });
  return el;
}
// 表彰台（左から2位・1位・3位。長い名前は文字を小さくして折り返す）
function podium(pl) {
  const len = s => Array.from(s || '').reduce((n, ch) => n + (/[\u0000-\u00ff]/.test(ch) ? 0.55 : 1), 0); // 半角は細いので少なめに数える
  const col = (rank, en, name) => {
    const cr = rank === 1 ? h('div', { class: 'pd-cr' }) : null; if (cr) cr.innerHTML = CROWN_SVG;
    const L = len(name), sz = L > 16 ? ' xl' : L > 9 ? ' lg' : '';
    const W = Math.max(1, ...nmParts(name).map(t => len(t.trim()))); // いちばん長い区切りが1行に入る大きさにする
    return h('div', { class: 'pd-p pd' + rank + (name ? '' : ' none') }, cr, h('div', { class: 'pd-en' }, en),
      nmWrap(h('div', { class: 'pd-nm' + sz, style: '--n:' + (W + 0.4).toFixed(1) }), name || '—'), h('div', { class: 'pd-st' }, h('span', { class: 'pd-md' }, String(rank))));
  };
  return h('div', { class: 'pod-w' }, h('div', { class: 'pod' }, col(2, '2ND', pl.second), col(1, 'CHAMPION', pl.first), col(3, '3RD', pl.third)), h('div', { class: 'pod-base' }));
}
function resultBox(c) {
  const R = RS[c.id]; const q = qualOf(c), pl = placings(c);
  return h('div', { class: 'res2' },
    h('div', { class: 'res2-h' }, ej('FINAL RESULTS', '最終結果')),
    podium(pl),
    h('div', { class: 'res2-q' }, h('span', { class: 'q-h' }, ej('FINALISTS', '決勝進出')),
      h('span', null, h('small', null, '全勝'), R[q.all].winner || h('span', { class: 'q-none' }, '—')), h('span', null, h('small', null, '1敗'), R[q.one].winner || h('span', { class: 'q-none' }, '—'))));
}
function classView(c, opt) {
  const bs = blocksOf(c), multi = bs.length > 1, out = [resultBox(c)];
  for (const b of bs) {
    const L = colLabels(b, multi), p = b.name ? b.name + '　' : '';
    if (multi) out.push(h('div', { class: 'blk-h' }, b.name));
    out.push(h('div', { class: 'sec-h' }, p + '本戦'), colsView(c, b.wbCols, L.wb, opt),
      h('div', { class: 'sec-h' }, p + '敗者復活戦'), colsView(c, b.lbCols, L.lb, opt));
  }
  if (c.mCols) out.push(h('div', { class: 'blk-h' }, 'A・Bブロック合同（決勝進出をかけた試合）'),
    h('p', { class: 'muted' }, 'M1の勝者が「全勝」、M3の勝者が「1敗」で決勝に進みます。'),
    colsView(c, c.mCols, ['本戦決勝', '敗者復活 準決勝', '敗者復活決勝'], opt));
  if (c.fCols) out.push(h('div', { class: 'blk-h' }, '決勝（全勝 vs 1敗）'),
    h('p', { class: 'muted' }, c.fCols[0].length > 1 ? '1敗の選手がF1に勝った場合だけ、F2（2戦目）を行います。' : ''),
    colsView(c, [c.fCols[0]], ['決勝'], opt));
  return h('div', null, out);
}
function nowPlaying() {
  const out = [];
  for (let n = 1; n <= TABLES; n++) {
    const t = S.tables['t' + n]; let item = { n, t: null };
    if (t && T.byId[t.c]) { const c = T.byId[t.c], m = matchById(c, t.id); if (m) item = { n, c, m, r: RS[c.id][m.id], t }; }
    out.push(item);
  }
  return out;
}
function tableCard(it) {
  const tn = h('div', { class: 'tn' }, 'TABLE', h('b', null, String(it.n)));
  if (!it.c) return h('div', { class: 'tcard' }, tn, h('div', { class: 'idle' }, '準備中'));
  const [a, b] = it.r.parts.map(p => p.k === 'n' ? p.name : '―');
  return h('div', { class: 'tcard on' }, tn, h('div', { class: 'cl' }, shortTitle(it.c) + '　' + it.m.id),
    h('div', { class: 'vs' }, a, h('span', { class: 'x' }, 'VS'), b));
}
// クラスの進み具合：'live'（試合が始まって、まだ終わっていない）／'done'（終了）／''（開始前）
function classState(c) {
  if (!RS[c.id]) return '';
  if (placings(c).first) return 'done';
  if (clsLive(c)) return 'live';
  return clsNext(c); // 予選（本戦・敗者復活）が終わって、次（AB決・決勝）のSTART待ち：'nextM'／'nextF'
}
// 予選などが全部終わり、次の単位（AB決 M／決勝 F）がまだ始まっていないとき、その単位を返す
function clsNext(c) {
  if (!clsStarted(c)) return '';
  const us = unitsOf(c), R = RS[c.id] || {}, k = us.findIndex(u => !unitStarted(c, u));
  if (k < 1 || !['M', 'F'].includes(us[k])) return '';
  const left = us.slice(0, k).some(u => unitLane(c, u).some(id => R[id] && ['ready', 'wait'].includes(R[id].status)));
  return left ? '' : 'next' + us[k];
}
// いま競技中の段階（表示用）：AB決なら PLAYOFF、決勝なら FINAL、予選中は空
function liveSub(c) { return unitLive(c, 'F') ? 'FINAL' : unitLive(c, 'M') ? 'PLAYOFF' : ''; }
// クラスの状態の札（LIVE・決勝待ち・終了）。開始前は空（selected=true の時だけ STANDBY）
function stateBadge(c, cs, selected) {
  if (cs === 'live') { const sb = liveSub(c); return h('span', { class: 'live' }, h('i', { 'aria-hidden': 'true' }), 'LIVE', sb ? h('span', { class: 'lsub' }, '· ' + sb) : null); }
  if (cs === 'nextF' || cs === 'nextM') return h('span', { class: 'badge en nextu' }, cs === 'nextF' ? 'FINAL' : 'PLAYOFF');
  if (cs === 'done') return h('span', { class: selected ? 'badge en' : 'csel-done en' }, 'FINISHED');
  return selected ? h('span', { class: 'badge en' }, 'STANDBY') : null;
}
// クラスの試合が始まっているか（結果が1つでもある／進行スタッフが「開始」を押した）
// 進行の単位（それぞれの担当者が「開始」を押して始める）
// A・Bブロックのクラス：A / B / M（AB決 M1〜M3）/ F（決勝）。ブロックなし：main / F
function unitsOf(c) { const bs = blocksOf(c); return (bs.length > 1 ? bs.map((b, k) => 'AB'[k]) : ['main']).concat(c.mCols ? ['M'] : [], (c.fCols || []).length ? ['F'] : []); }
function unitLane(c, u) {
  const bs = blocksOf(c), flat = cols => [].concat(...(cols || []));
  if (u === 'M') return flat(c.mCols); if (u === 'F') return flat(c.fCols);
  const b = u === 'main' ? bs[0] : bs['AB'.indexOf(u)]; return b ? flat(b.wbCols).concat(flat(b.lbCols)) : [];
}
// 英語を大きく、下に小さく日本語
function ej(en, ja) { return h('span', { class: 'ej' }, h('span', { class: 'en' }, en), ja ? h('small', null, ja) : null); }
// 大会一覧の見出し：EVENTS（下に小さく日本語）
// ゴミ箱アイコン
function trashIcon() { const s = h('span', { class: 'ico' }); s.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h-0.01H14v-8z"/></svg>'; return s; }
function homeHead(ja) { document.querySelector('header h1').replaceChildren(ej('EVENTS', ja)); }
function unitEn(u) { return { A: 'BLOCK A', B: 'BLOCK B', M: 'PLAYOFF', F: 'FINAL', main: 'CLASS' }[u] || u; }
function unitName(u) { return { A: 'Aブロック', B: 'Bブロック', M: 'AB決（M1〜M3）', F: '決勝', main: 'このクラス' }[u] || u; }
// 試合がどの単位（ブロック・AB決・決勝）に入るか
function unitOfMatch(c, id) { return unitsOf(c).find(u => unitLane(c, u).includes(id)) || unitsOf(c)[0]; }
// 開始前（STARTを押す前）の試合は結果を入れられない。結果がすでにある試合は訂正できる
function matchLocked(c, id) { return !S.results[c.id + '|' + id] && !unitStarted(c, unitOfMatch(c, id)); }
function unitHasResults(c, u) { return unitLane(c, u).some(id => S.results[c.id + '|' + id]); }
function unitStarted(c, u) {
  const k = c.id + ':' + u, first = unitsOf(c)[0];
  return unitHasResults(c, u) || !!(S.started && S.started[k]) || lsGet('start_' + TID + '_' + k, '') === '1'
    || u === first && (!!(S.started && S.started[c.id]) || lsGet('start_' + TID + '_' + c.id, '') === '1'); // 以前の形式（クラス単位の開始）
}
function clsStarted(c) { return Object.keys(S.results).some(k => k.startsWith(c.id + '|')) || unitsOf(c).some(u => unitStarted(c, u)); }
// いま競技中か：STARTを押した単位に、まだ終わっていない試合がある
function unitLive(c, u) { const R = RS[c.id] || {}; return unitStarted(c, u) && unitLane(c, u).some(id => R[id] && ['ready', 'wait'].includes(R[id].status)); }
function clsLive(c) { return unitsOf(c).some(u => unitLive(c, u)); }
function liveBadge(txt) { return h('span', { class: 'live' }, h('i', { 'aria-hidden': 'true' }), txt || 'LIVE'); }
// クラスの選択：システムの色に合わせた、独自のドロップダウン（どのブラウザでも同じ見た目）
let cselOpen = false;
// 選ぶときの並び：同じクラスの中はレフトを先に（試合はいつもレフトから）。表・番号・印刷の順は変えない
function leftFirst(list) { const g0 = {}, lf = c => /レフト/.test((c.hand || '') + (c.title || '')) ? 0 : 1; list.forEach((c, i) => { if (!(c.group in g0)) g0[c.group] = i; }); return list.map((c, i) => [c, i]).sort((a, b) => g0[a[0].group] - g0[b[0].group] || lf(a[0]) - lf(b[0]) || a[1] - b[1]).map(x => x[0]); }
function classSelect(onchange, withAll) {
  if (withAll) return classSelectNative(onchange, withAll);
  let cur = '';
  const groups = {};
  leftFirst(T.classes).forEach(c => { (groups[c.group] = groups[c.group] || []).push(c); });
  const label = c => shortTitle(c) + '（' + c.N + '名）';
  const lab = h('span', { class: 'csel-lab' });
  const btn = h('button', { type: 'button', class: 'csel-btn', 'aria-haspopup': 'listbox' }, lab, h('i', { class: 'csel-ar', 'aria-hidden': 'true' }));
  const pop = h('div', { class: 'csel-pop', role: 'listbox', hidden: true });
  const el = h('div', { class: 'csel' }, btn, pop);
  const paint = () => {
    const c = T.byId[cur]; const cs = c ? classState(c) : '';
    lab.replaceChildren(...(c ? [cs === 'live' ? stateBadge(c, cs, true) : null, h('span', { class: 'csel-t' }, label(c)), typeof chgDiv === 'function' && chgDiv(c.id) ? h('span', { class: 'badge chg' }, 'CHANGED') : null, cs === 'live' ? null : stateBadge(c, cs, true)].filter(Boolean) : [ej('SELECT CLASS', 'クラスを選ぶ')]));
    pop.querySelectorAll('.csel-o').forEach(o => o.classList.toggle('cur', o.dataset.v === cur));
  };
  const close = () => { pop.hidden = true; el.classList.remove('open'); cselOpen = false; document.removeEventListener('click', outside, true); };
  const outside = e => { if (!el.contains(e.target)) close(); };
  for (const g in groups) {
    pop.append(h('div', { class: 'csel-g' }, g));
    groups[g].forEach(c => {
      const cs = classState(c);
      pop.append(h('div', { class: 'csel-o', role: 'option', 'data-v': c.id, onclick: () => { close(); if (cur !== c.id) { cur = c.id; paint(); onchange(c.id); } } },
        h('span', { class: 'csel-ck' }, '✓'), h('span', { class: 'csel-t' }, (c.hand || '').replace('ハンド', '') ? c.hand + '（' + c.N + '名）' : label(c)),
        typeof chgDiv === 'function' && chgDiv(c.id) ? h('span', { class: 'badge chg' }, 'CHANGED') : null, // 運営・スタッフ画面だけ
        stateBadge(c, cs, false)));
    });
  }
  btn.addEventListener('click', () => {
    if (!pop.hidden) return close();
    pop.hidden = false; el.classList.add('open'); cselOpen = true;
    setTimeout(() => document.addEventListener('click', outside, true), 0);
    const o = pop.querySelector('.csel-o.cur'); if (o) pop.scrollTop = o.offsetTop - pop.clientHeight / 2;
  });
  Object.defineProperty(el, 'value', { get: () => cur, set: v => { cur = v; paint(); } });
  paint();
  return el;
}
function classSelectNative(onchange, withAll) {
  const sel = h('select', { onchange: () => onchange(sel.value) });
  if (withAll) sel.append(h('option', { value: '' }, '全クラス'));
  const groups = {};
  leftFirst(T.classes).forEach(c => { (groups[c.group] = groups[c.group] || []).push(c); });
  for (const g in groups) { const og = h('optgroup', { label: g }); groups[g].forEach(c => {
      const cs = classState(c);
      og.append(h('option', { value: c.id }, (cs === 'live' ? '● LIVE' + (liveSub(c) ? ' · ' + liveSub(c) : '') + '　' : '') + shortTitle(c) + '（' + c.N + '名）' + (cs === 'done' ? '　終了' : cs === 'nextF' ? '　FINAL' : cs === 'nextM' ? '　PLAYOFF' : '') + (withAll && c.blocks ? '　A・B両方' : '')));
      if (withAll && c.blocks) c.blocks.forEach((b, i) => og.append(h('option', { value: c.id + '|' + 'AB'[i] + '-' }, shortTitle(c) + '　' + b.name + '（M1〜M3を含む）')));
    }); sel.append(og); }
  return sel;
}
function toast(msg, ms) { const t = h('div', { class: 'toast' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms || 2200); }
function fmtTime(ts) { const d = new Date(ts * 1000); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }

// ===== 自動更新 =====
function startPolling(cb, ms) {
  let busy = false, setupFresh = false; // 開いた直後は、端末に残っている古い表を使わず必ず最新を読み直す
  const syncEl = $('#sync');
  async function tick(force) {
    if (busy || !TID) return;
    const tid = TID; // 読み込み中に別の大会へ移ったら、古い結果は使わない
    if (typeof PENDING !== 'undefined' && PENDING > 0) return; // 送信中は、古い状態で上書きしない
    busy = true;
    try {
      const first = !S; // まだ何も表示していないときだけ「読み込み中」を出す
      const get = async () => { const st = await fetchState(force || !S ? -1 : S.version); if (st && (!SETUP || st.setupRev !== SETUP.rev || !setupFresh)) { await loadSetup(); setupFresh = true; } return st; };
      const st = first ? await withBusy(get) : await get();
      if (tid !== TID) { busy = false; if (TID) tick(true); return; }
      if (st) {
        S = st; recompute(); cb(true); cacheSet('state', st);
      }
      if (syncEl) syncEl.textContent = ''; // 更新時刻は出さない（通信できないときだけ知らせる）
    } catch (e) { if (syncEl) syncEl.textContent = '通信できません（再試行中）'; }
    busy = false;
  }
  // 前回のデータがあれば、通信を待たずにすぐ表示
  const cached = () => { if (!S) { const cs = cacheGet('setup'), cst = cacheGet('state'); if (cs && cst) { try { if (!SETUP || SETUP.rev !== cs.rev) buildT(cs); S = normState(cst); recompute(); cb(true);  } catch (e) { S = null; } } } };
  cached();
  // 同じ画面のまま別の大会を開いたとき：前回のデータがあればすぐ出して、最新を読み直す
  tick.reopen = () => { setupFresh = false; cached(); tick(true); };
  tick(true); setInterval(() => { if (!document.hidden) tick(); }, ms + Math.floor(Math.random() * 1000));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  return tick;
}
function setState(st) { S = normState(st); recompute(); cacheSet('state', S); }

// 再描画しても、横スクロールの位置を保つ
function renderKeep(container, build) {
  const sl = [...container.querySelectorAll('.cols,.bk-wrap')].map(e => [e.dataset.k || '', e.scrollLeft]);
  const y = window.scrollY;
  const nodes = build();
  container.replaceChildren(...[].concat(nodes).flat(Infinity).filter(Boolean));
  // 横スクロールは同じクラス・同じページのときだけ保つ（クラスを変えたら最初の位置から）
  container.querySelectorAll('.cols,.bk-wrap').forEach((e, i) => { if (sl[i] && sl[i][1] && sl[i][0] === (e.dataset.k || '')) e.scrollLeft = sl[i][1]; });
  window.scrollTo(0, y);
}

// ===== 大会の一覧 =====
function todayStr() { const d = new Date(); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); }
function tStatus(x) { const d = (x.date || '').replace(/-/g, '.'), t = todayStr(); if (!d) return 'up'; return d < t ? 'past' : d === t ? 'today' : 'up'; }
function sortTours(list) { return list.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created || 0) - (a.created || 0)); }
async function fetchTours(pass) { const j = pass ? await API.post('list', { pass }) : await API.get('list'); return sortTours(j.tournaments || []); }
// 大会を選ぶ画面（itemExtra: 各行に足すボタン）
async function tournamentChooser(root, onPick, pass, opt) {
  opt = opt || {};
  root.replaceChildren(h('div', { class: 'muted' }, '大会の一覧を読み込み中…'));
  try {
    const all = await withBusy(() => fetchTours(pass)), list = all.filter(x => !x.deleted), gone = all.filter(x => x.deleted);
    const sec = (title, arr, cls) => arr.length ? [h('h2', { class: cls || '' }, title), h('div', { class: 'list' }, arr.map(x => { const ok = !(opt.public && !x.published && !x.test); return h('div', { class: 'it bk' + (ok ? ' tour' : ''), onclick: ok ? () => { setTid(x.id); onPick(x.id); } : null },
      h('div', { class: 'tname', style: 'flex:1 1 220px' }, h('b', null, x.name),
        h('div', { class: 't' }, [x.date, x.venue].filter(Boolean).join('　') + (x.test ? '' : x.hidden ? '　（非公開）' : '')),
        x.test ? h('span', { class: 'chip test en' }, 'TEST') : null, x.entryOpen && tStatus(x) !== 'past' ? h('span', { class: 'chip open' }, 'エントリー受付中') : null, tStatus(x) === 'today' && x.published ? liveBadge() : null),
      h('div', { class: 'row tbtns', style: 'margin:0', onclick: e => { if (e.target.closest('button') && !e.target.closest('button.go')) e.stopPropagation(); } }, (opt.extra ? opt.extra(x) : []), opt.public && !x.published && !x.test ? h('button', { disabled: true }, ej('COMING SOON', 'トーナメント公開前')) : h('button', { class: 'pri go' }, Array.isArray(opt.openLabel) ? ej(opt.openLabel[0], opt.openLabel[1]) : (opt.openLabel || (tStatus(x) === 'past' ? '結果を見る' : '見る'))))); }))] : [];
    const live = list.filter(x => tStatus(x) === 'today'), up = list.filter(x => tStatus(x) === 'up'), past = list.filter(x => tStatus(x) === 'past');
    root.replaceChildren(...[...(opt.head || []), ...sec(ej('NOW ON', '開催中の大会'), live), ...sec(ej('UPCOMING', '開催予定の大会'), up.slice().reverse()), ...sec(ej('FINISHED', '終了した大会'), past),
      !list.length ? h('div', { class: 'box muted' }, 'まだ大会がありません。') : null,
      ...(opt.deleted && gone.length ? [h('h2', null, ej('DELETED', '削除した大会')), h('div', { class: 'list' }, gone.map(x => h('div', { class: 'it' }, h('div', { style: 'flex:1 1 220px' }, h('b', { class: 'muted' }, x.name), h('div', { class: 't' }, [x.date, x.venue].filter(Boolean).join('　'))), h('div', { class: 'row', style: 'margin:0;gap:8px' }, h('button', { onclick: () => opt.deleted(x) }, 'RESTORE'), opt.purge ? h('button', { class: 'trash', title: '完全に削除', 'aria-label': '完全に削除', onclick: () => opt.purge(x) }, trashIcon()) : null))))] : [])].filter(Boolean));
    const sy = $('#sync'); if (sy) sy.textContent = '';
  } catch (e) { root.replaceChildren(h('div', { class: 'box err' }, '読み込めませんでした：' + e.message)); }
}
// サイトの一番上のアドレス（/admin のように .html なしで開いても、login/ からでも同じになる）
function siteBase() { return location.origin + location.pathname.replace(/[^/]*$/, '').replace(/login\/$/, ''); }
// 画面の一番下に「POWERED BY AW TOURNAMENT MANAGER」と著作権表示
document.addEventListener('DOMContentLoaded', () => {
  if (document.body.classList.contains('mon') || document.querySelector('.awft')) return;
  document.body.appendChild(h('div', { class: 'awft' }, 'POWERED BY', h('b', null, 'AW TOURNAMENT MANAGER'), h('div', { class: 'cp' }, '© 2026 KANAGAWA ARMWRESTLING ASSOCIATION')));
});
