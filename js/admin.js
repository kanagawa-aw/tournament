'use strict';
// スタッフ用（staff.html）：結果入力だけ
const STAFF = !!window.STAFF_ONLY;
function isAdm() { return ROLE === 'admin' && !STAFF; }
// 左上の札（ADMIN=白／STAFF=青）と上端の線。管理画面にスタッフのパスワードで入ったときは STAFF にする
function roleMark(r) {
  const t = document.querySelector('header.top .tag'); if (!t) return;
  t.textContent = r === 'admin' ? 'ADMIN' : 'STAFF'; t.className = 'tag rt-' + r;
  document.body.classList.remove('role-admin', 'role-staff'); document.body.classList.add('role-' + r);
}
// ===== 運営・管理画面 =====
let me = Object.assign({ n: 1 }, JSON.parse(lsGet('adminMe', '{}') || '{}'), { name: '' }); // 名前の入力はなし（記録は「運営」「管理」）
let PASS = lsGet('pass', ''), ROLE = null;
const firstTab = () => STAFF ? 'input' : 'auto'; // スタッフ画面は MATCHES から。運営画面は大会の状態で決める（autoTab）
let tab = firstTab(), filterCls = '', fixCls = '', walkCls = '', finCls = '', logData = null;
// 再読み込み（⌘＋option＋R など）しても、開いていたタブ・クラスに戻す。このタブの中だけ覚える（閉じたら消える）
// 戻すのは再読み込みのときだけ（ログイン画面などから開いたときは最初の画面）
let viewSaved = null; try { viewSaved = isReload ? JSON.parse(sessionStorage.getItem('awView') || 'null') : null; } catch (e) { }
let viewScroll = null; // 再読み込みのあと、表がそろってから戻すスクロール位置
function saveView() {
  if (viewScroll) return; // 戻す前に上書きしない
  const w = document.querySelector('.bk-wrap');
  try { sessionStorage.setItem('awView', JSON.stringify({ tid: TID, tab, fixCls, preview: typeof preview !== 'undefined' ? preview : null, pg: fixCls && typeof bkPage !== 'undefined' ? bkPage[fixCls] || 0 : 0, sy: window.scrollY, sx: w ? w.scrollLeft : 0 })); } catch (e) { }
}
let viewTm = 0; const saveViewSoon = () => { clearTimeout(viewTm); viewTm = setTimeout(saveView, 200); };
window.addEventListener('scroll', saveViewSoon, { passive: true });
document.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('bk-wrap')) saveViewSoon(); }, { capture: true, passive: true });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
function restoreScroll() {
  const v = viewScroll; if (!v) return;
  setTimeout(() => { window.scrollTo(0, v.sy || 0); const w = document.querySelector('.bk-wrap'); if (w) w.scrollLeft = v.sx || 0; viewScroll = null; }, 400);
}
const draft = { walk: {}, fin: {} };
const saveMe = () => lsSet('adminMe', JSON.stringify(me));
let poll = null;

let PENDING = 0, saveQ = Promise.resolve(), savingEl = null;
const SAVING = new Set(); // 保存中の試合（同じ試合の二度押しを防ぐ）
function savingShow() {
  if (PENDING > 0) { if (!savingEl) { savingEl = h('div', { class: 'saving-pill' }, h('span', { class: 'spin' }), h('b')); document.body.append(savingEl); } savingEl.querySelector('b').textContent = '保存中…' + (PENDING > 1 ? '（' + PENDING + '件）' : ''); }
  else if (savingEl) { savingEl.remove(); savingEl = null; }
}
// 大会のロック（終わった大会を変更できないようにする）：見る・印刷・画像保存だけできる
function isLocked() { return !!(SETUP && SETUP.meta && SETUP.meta.locked); }
function lockedToast() { toast('LOCKED：この大会はロックされているので変更できません', 4000); }
async function api(fn, body) {
  if (isLocked() && ['result', 'start', 'reset', 'finals'].includes(fn)) { lockedToast(); throw new Error('LOCKED'); }
  // 結果・開始は、Googleの返事を待たずに画面へすぐ反映（失敗したら最新の状態に戻す）
  // 画面を止めずに、裏で順番に保存する（初期化だけは画面を止めて待つ）
  const quick = (fn === 'result' || fn === 'start') && S && body && body.c && !body.clear;
  if (quick) {
    if (fn === 'result') { const k = body.c + '|' + body.id; if (body.w) S.results[k] = Object.assign({ w: body.w, t: Math.floor(Date.now() / 1000), by: me.name || '運営' }, body.wo ? { wo: 1 } : {}); else delete S.results[k]; }
    else { S.started = S.started || {}; const sk = body.c + (body.u ? ':' + body.u : ''); if (body.off) delete S.started[sk]; else S.started[sk] = Math.floor(Date.now() / 1000);
      if (body.off && body.clear) Object.keys(S.started).forEach(k => { if (k === body.c || k.startsWith(body.c + ':')) delete S.started[k]; });
      if (body.off && body.clear) Object.keys(S.results).forEach(k => { if (k.startsWith(body.c + '|')) delete S.results[k]; }); }
    recompute(); render(true);
  }
  PENDING++; const sk = fn === 'result' && body ? body.c + '|' + body.id : '';
  if (quick) { if (sk) SAVING.add(sk); savingShow(); if (sk) render(true); }
  const full = Object.assign({ t: TID, pass: PASS, by: me.name || '運営' }, body);
  const ub = quick ? { fn, body: full } : null; if (ub) UNSENT.add(ub); // 画面を閉じたときに送り切るため、まだ終わっていない保存を覚えておく
  const send = () => API.post(fn, full, { quiet: quick });
  const done = () => { PENDING--; if (ub) UNSENT.delete(ub); if (sk) SAVING.delete(sk); if (quick) savingShow(); };
  try {
    let j;
    if (quick) { const p = saveQ.then(send); saveQ = p.catch(() => { }); j = await p; } else j = await send();
    done();
    if (sk && PENDING > 0) render(true);
    if (j.version !== undefined && j.results && PENDING === 0) { setState(j); render(true); }
    return j;
  } catch (e) {
    done();
    if (/パスワードが違います/.test(e.message)) { ROLE = null; PASS = ''; lsSet('pass', ''); render(true); }
    if (quick && poll) poll(true);
    throw e;
  }
}
// 「保存中…」のまま画面を閉じたとき
// ・PC・Android：閉じる前に「このページを離れますか？」の確認を出す（iPhoneのSafariには、この確認の仕組みがない）
// ・どの端末も：まだ終わっていない保存（順番待ちを含む）を、閉じる瞬間にまとめて送り切る（sendBeacon。同じ結果が2回届いても同じ内容で上書きされるだけ）
const UNSENT = new Set();
window.addEventListener('beforeunload', e => { if (PENDING > 0) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('pagehide', () => {
  if (!UNSENT.size || !navigator.sendBeacon) return;
  // 同じ試合（同じ開始ボタン）を続けて押していたときは、最後の内容だけを送る（順番が入れ替わって古い内容が残らないように）
  const last = new Map(); UNSENT.forEach(u => { const k = u.fn + '|' + u.body.c + '|' + (u.body.id || u.body.u || ''); last.delete(k); last.set(k, u); });
  try { const url = API.url(); last.forEach(u => { try { navigator.sendBeacon(url, JSON.stringify(Object.assign({ fn: u.fn }, viewPass(), u.body))); } catch (er) { } }); } catch (er) { }
  UNSENT.clear();
});
// すぐ反映する操作は、お知らせもすぐ出す
function runQuick(p, okMsg) { if (okMsg) toast(okMsg); return p.then(r => r, e => { toast('送れませんでした：' + e.message + '（もう一度お試しください）', 6000); }); }
async function run(p, okMsg) { try { const r = await p; if (okMsg) toast(okMsg); return r; } catch (e) { toast('失敗：' + e.message, 5000); } }
// 入力欄の中身（入力が変わったかを見るため）
const formSnap = el => Array.from(el.querySelectorAll('input,select,textarea')).filter(i => i.type !== 'file').map(i => i.type === 'checkbox' || i.type === 'radio' ? i.checked : i.value).join('\u0001');
function modal(build) {
  return new Promise(res => {
    let snap = null, asking = false;
    const done = v => { ov.remove(); res(v); };
    // 入力した内容があるのに CANCEL（や外側タップ）で閉じるときは、確認を出す
    const close = async v => {
      if ((v === null || v === false) && snap !== null && formSnap(ov) !== snap) {
        if (asking) return; asking = true;
        const ok = await modal(c => [h('h3', null, '入力内容が消えます'), h('p', null, '入力した内容は保存されません。閉じますか？'), h('div', { class: 'row', style: 'margin-top:12px' },
          h('button', { class: 'pri', onclick: () => c(true) }, 'OK'), h('button', { onclick: () => c(false) }, 'BACK'))]);
        asking = false; if (!ok) return;
      }
      done(v);
    };
    const ov = h('div', { class: 'modal', onclick: e => { if (e.target === ov) close(null); } }, h('div', { class: 'm' }, build(close)));
    document.body.append(ov);
    if (ov.querySelector('input:not([type=file]),select,textarea')) snap = formSnap(ov);
  });
}
const askOk = (title, body, ok, danger) => modal(close => [h('h3', null, title), body, h('div', { class: 'row', style: 'margin-top:12px' },
  h('button', { class: danger ? 'dangerfill' : 'pri', onclick: () => close(true) }, ok || 'OK'), h('button', { onclick: () => close(false) }, 'CANCEL'))]);
const askText = (title, label, val) => modal(close => { const i = h('input', { type: 'text', value: val || '', style: 'width:100%' }); setTimeout(() => i.focus(), 50); return [h('h3', null, title), h('div', { class: 'muted', style: 'line-height:1.6;margin-bottom:10px' }, label), i, h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => close(i.value.trim()) }, 'OK'), h('button', { onclick: () => close(null) }, 'CANCEL'))]; });
const tableNos = () => Array.from({ length: TABLES }, (_, i) => i + 1);

// ---------- ログイン ----------
function viewLogin() {
  const sy = $('#sync'); if (sy) sy.textContent = '';
  const pin = h('input', { type: 'password', placeholder: 'パスワード', autocomplete: 'current-password' });
  const err = h('div', { class: 'err' });
  const go = async () => {
    me.name = ''; saveMe(); err.textContent = '確認中…';
    try {
      const j = await withBusy(() => API.post('checkPass', { pass: pin.value }));
      if (!j.role) { err.textContent = 'パスワードが違います'; return; }
      PASS = pin.value; ROLE = j.role; lsSet('pass', PASS); lsSet('role', ROLE); err.textContent = ''; backGuard();
      start();
    } catch (e) { err.textContent = e.message; }
  };
  pin.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  return h('div', { class: 'box' }, h('h2', null, 'LOGIN'), h('div', { class: 'row' }, pin),
    h('div', { class: 'row' }, h('button', { class: 'pri en', onclick: go }, 'LOGIN')), err);
}

// ---------- 共通：試合の操作 ----------
const other = (r, name) => r.parts.map(p => p.k === 'n' ? p.name : null).find(x => x && x !== name) || '';
// 棄権（W.O.）：棄権した選手をタップ → 相手の不戦勝として記録（表では棄権した選手に棒線）
async function setWalkover(c, m, quit) {
  const r = RS[c.id][m.id], win = other(r, quit);
  const ok = await askOk(shortTitle(c) + '　' + dispId(c, m.id), h('p', { style: 'font-size:18px' }, '棄権： ', h('b', null, quit), h('br'), '勝者（不戦勝）： ', h('b', null, win), h('div', { class: 'muted' }, 'この内容で記録しますか？')), 'SAVE');
  if (!ok) return;
  await runQuick(api('result', { c: c.id, id: m.id, w: win, wo: 1, clearTable: true, msg: shortTitle(c) + ' ' + dispId(c, m.id) + '：' + quit + ' 棄権・' + win + ' 不戦勝' }), '記録しました');
}
async function setResult(c, m, name, clearTable) {
  const r = RS[c.id][m.id];
  const ok = await askOk(shortTitle(c) + '　' + dispId(c, m.id), h('p', { style: 'font-size:18px' }, '勝者： ', h('b', null, name), h('div', { class: 'muted' }, 'この内容で記録しますか？')), 'SAVE');
  if (!ok) return;
  await runQuick(api('result', { c: c.id, id: m.id, w: name, clearTable: !!clearTable, msg: shortTitle(c) + ' ' + dispId(c, m.id) + '：' + name + ' 勝ち（vs ' + other(r, name) + '）' }), '記録しました');
}
function startMatch(c, m, n) { return run(api('table', { n, c: c.id, id: m.id, msg: 'テーブル' + n + '：' + shortTitle(c) + ' ' + dispId(c, m.id) + ' 開始' }), 'テーブル' + n + 'に入れました'); }
function freeTable(n) { return run(api('table', { n, msg: 'テーブル' + n + 'を空けました' }), '空けました'); }
async function editMatch(c, m, r) {
  if (isLocked()) return lockedToast();
  if (SAVING.has(c.id + '|' + m.id)) { toast('この試合は保存中です。少しお待ちください'); return; }
  if (matchLocked(c, m.id)) { toast('STARTを押してから入力してください'); return; }
  await modal(close => {
    const kids = [h('h3', null, shortTitle(c) + '　' + dispId(c, m.id))];
    const names = r.parts.map(p => p.k === 'n' ? p.name : null);
    kids.push(h('div', null, r.parts.map(p => h('div', { class: 'row' }, p.k === 'n' ? h('b', null, p.name) : h('span', { class: 'muted' }, p.k === 'p' ? bkSrcLabel(c, p.src, p.t) + '待ち' : (p.k === 'e' ? '相手なし' : ''))))));
    if (r.status === 'ready' || r.status === 'done') {
      if (r.invalid) kids.push(h('p', { class: 'err' }, '⚠ 要確認：前の試合の結果が変わりました。勝者をもう一度選んでください'));
      kids.push(h('div', { class: 'sec-h' }, '勝った選手をタップ（訂正もここ）'));
      names.filter(Boolean).forEach(nm => kids.push(h('div', { class: 'win-tap' + (r.winner === nm ? ' cur' : ''), onclick: async () => { close(); await setResult(c, m, nm, true); } }, h('div', { class: 'wn' }, nm), r.winner === nm ? h('div', { class: 'wk' }, '現在の勝者') : null)));
      kids.push(h('div', { class: 'sec-h' }, ej('W.O.', '棄権した選手をタップ（相手の不戦勝）')), h('div', { class: 'row' }, names.filter(Boolean).map(nm => h('button', { class: 'wo-btn' + (r.wo && r.loser === nm ? ' cur' : ''), onclick: async () => { close(); await setWalkover(c, m, nm); } }, nm))));
      if (S.results[c.id + '|' + m.id]) kids.push(h('div', { class: 'row' }, h('button', { onclick: async () => { close(); const ok = await askOk('結果を取り消します', h('p', null, shortTitle(c) + ' ' + dispId(c, m.id) + ' の結果を消します。この試合より後の結果は、自動で「要確認」になる場合があります。'), '取り消す'); if (ok) runQuick(api('result', { c: c.id, id: m.id, w: null, msg: shortTitle(c) + ' ' + dispId(c, m.id) + '：結果を取り消し' }), '取り消しました'); } }, '結果を取り消す')));
    }
    if (!['ready', 'done'].includes(r.status)) kids.push(h('p', { class: 'muted' }, r.status === 'wait' ? 'この試合は、前の試合の結果待ちです。' : r.status === 'bye' ? '対戦相手がいないため、自動で勝ち上がりです。' : r.status === 'skip' ? '全勝の選手がF1に勝ったため、2戦目はありません。' : '選手がいない枠です。'));
    kids.push(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: () => close() }, 'CLOSE')));
    return kids;
  });
}

// ---------- タブ：試合入力（クラスを選んで、勝者をタップ） ----------
function noClasses() { return h('div', { class: 'box' }, '確定したトーナメントがまだありません。', isAdm() ? '「トーナメント作成」で作成・確定してください。' : '管理者がトーナメントを確定すると、ここに表示されます。'); }
function curCls(v) { return T.byId[v] ? v : (T.classes[0] && T.classes[0].id); }
// 当日に組み合わせを変えたクラス（運営・スタッフ画面だけに印を出す。一般ユーザー画面には出さない）
function chgDiv(id) { const d = SETUP && (SETUP.divisions || []).find(x => x.id === id); return d && d.changes && d.changes.length ? d : null; }
// 印刷表（当日最初の変更の前）と比べて、クラス移動してきた選手(mv)・位置が変わった選手(pos)
function chgMarks(id) {
  const d = chgDiv(id), mk = {}; if (!d || !d.base || !d.bracket) return mk;
  const B = posOf(d.bracket);
  Object.keys(B).forEach(n => { if (!(n in d.base)) mk[n] = chgWasIn(n, id, SETUP.divisions, true) ? 'mv' : 'new'; else if (d.base[n] !== B[n]) mk[n] = 'pos'; });
  return mk;
}
// ほかのクラスにいた選手か（いなければ、当日追加した選手）。useBase：変更前の位置（base）があるクラスはそちらで見る
function chgWasIn(name, exceptId, divs, useBase) {
  return (divs || []).some(x => x.id !== exceptId && x.bracket && (useBase && x.base ? name in x.base : (x.bracket.matches || []).some(m => (m.slots || []).some(s => s && s[0] === 'n' && s[1] === name))));
}
// 凡例：クラス移動（青）・当日追加（緑）・位置が変わった（ピンク）
function chgLegend(mk) {
  const v = Object.values(mk); if (!v.length) return null;
  return h('div', { class: 'de-leg' }, v.includes('mv') ? h('span', { class: 'mv' }, 'クラス移動') : null, v.includes('new') ? h('span', { class: 'new' }, '追加') : null, v.includes('pos') ? h('span', { class: 'pos' }, '位置が変わった') : null);
}
function chgRow(id) {
  if (!chgDiv(id)) return null; return chgLegend(chgMarks(id));
}
function tabInput() {
  if (!T.classes.length) return [noClasses()];
  // 開いたときはクラスを選ぶだけ（表と結果は選んでから出す）
  const c = T.byId[fixCls];
  const sel = classSelect(v => { fixCls = v; render(true); window.scrollTo(0, 0); }); if (c) sel.value = fixCls; sel.classList.add('clsel');
  if (!c) return [h('div', { class: 'row' }, sel)];
  const pl = placings(c), anyRes = Object.keys(S.results).some(k => k.startsWith(c.id + '|'));
  return [h('div', { class: 'row' }, sel), chgRow(c.id),
    classView(c, { onclick: editMatch, staff: true, unitCtl, mark: chgMarks(c.id) }),
    anyRes && isAdm() && !isLocked() ? h('div', { class: 'row', style: 'margin-top:40px;padding-top:16px;border-top:1px solid var(--line)' }, h('button', { class: 'danger', onclick: async () => {
      const n = Object.keys(S.results).filter(k => k.startsWith(c.id + '|')).length;
      if (!await askOk('トーナメントを初期状態に戻します', h('p', null, shortTitle(c) + ' の結果 ' + n + ' 試合分をすべて消して、「開始前」に戻します。'), 'RESET')) return;
      if (!await askOk('本当に戻しますか？', h('p', { class: 'err' }, '入力した結果はすべて消え、元に戻せません。'), 'YES, RESET', true)) return;
      resetClass(c);
    } }, '↺ RESET RESULTS')) : null];
}
// STARTボタンの表記：予選（本戦・敗者復活）／A・B決定戦／決勝戦
function startLabel(u) { return u === 'F' ? ['START FINAL', '決勝戦を開始する'] : u === 'M' ? ['START PLAYOFF', 'A・Bブロック決定戦を開始する'] : ['START QUALIFYING', '予選を開始する']; }
// 単位（ブロック・AB決・決勝）ごとの「開始する」「中止する」
function unitCtl(c, u) {
  if (isLocked()) return null;
  const R = RS[c.id], lane = unitLane(c, u);
  if (!lane.length || lane.every(id => !R[id] || !['ready', 'wait'].includes(R[id].status))) return null; // 終わった単位
  const nm = unitName(u);
  if (!unitStarted(c, u) && (u === 'M' || u === 'F') && !lane.some(id => R[id] && R[id].status === 'ready')) return null; // 対戦相手が決まってから出す
  if (!unitStarted(c, u)) return h('button', { class: 'startbig' + (u === 'F' || u === 'M' ? ' sub' : ''), onclick: () => startUnit(c, u) }, h('span', { class: 'sb-i' }, '▶'), ej(...startLabel(u)));
  if (!unitHasResults(c, u)) return h('div', { class: 'row' }, h('button', { class: 'danger', onclick: async () => {
    const ok = await askOk('トーナメントを中止します', h('p', null, shortTitle(c) + '　' + (u === 'main' ? '' : nm) + ' を「開始前」に戻します。まだ結果は入っていないので、何も消えません。'), 'STOP');
    if (ok) stopUnit(c, u);
  } }, '× ', ej('CANCEL', '中止する')));
  return null;
}
function unitMsg(c, u) { return shortTitle(c) + (u === 'main' ? '' : '　' + unitName(u)); }
function stopUnit(c, u) {
  lsSet('start_' + TID + '_' + c.id + ':' + u, ''); if (u === unitsOf(c)[0]) lsSet('start_' + TID + '_' + c.id, ''); toast('中止しました');
  api('start', { c: c.id, u, off: true, msg: unitMsg(c, u) + '：開始を中止' }).catch(() => { });
  if (u === unitsOf(c)[0] && S.started && S.started[c.id]) api('start', { c: c.id, off: true, msg: unitMsg(c, u) + '：開始を中止' }).catch(() => { }); // 以前の形式の開始も消す
}
function startUnit(c, u) {
  lsSet('start_' + TID + '_' + c.id + ':' + u, '1'); Object.keys(bkLastAct).forEach(k => { if (k.startsWith(c.id)) delete bkLastAct[k]; }); toast('開始しました');
  api('start', { c: c.id, u, msg: unitMsg(c, u) + '：試合を開始' }).catch(() => { render(true); }); // Google側が古いときは、この端末だけで開始
}
async function resetClass(c) {
  lsSet('start_' + TID + '_' + c.id, ''); unitsOf(c).forEach(u => lsSet('start_' + TID + '_' + c.id + ':' + u, '')); Object.keys(bkLastAct).forEach(k => { if (k.startsWith(c.id)) delete bkLastAct[k]; });
  try {
    const j = await api('start', { c: c.id, off: true, clear: true, msg: shortTitle(c) + '：トーナメントを初期状態に戻す' });
    // Google側（Code.gs）が古いときは、結果を1つずつ消す
    const left = Object.keys((j && j.results) || {}).filter(k => k.startsWith(c.id + '|'));
    for (const k of left) await api('result', { c: c.id, id: k.split('|')[1], w: null, msg: shortTitle(c) + ' ' + k.split('|')[1] + '：初期化で取り消し' });
    // 手で直した順位も、このクラスの分は消す（飛び入りの選手は組み合わせの一部なので残す）
    if ((j && j.finals ? j.finals : S.finals || {})[c.id]) await api('finals', { c: c.id, first: '', second: '', third: '', msg: shortTitle(c) + '：初期化で順位を消す' });
    toast('初期状態に戻しました');
  } catch (e) { toast('戻せませんでした：' + e.message + '（もう一度お試しください）', 6000); }
}
// ---------- タブ：飛び入り ----------
function tabWalk() {
  if (!T.classes.length) return [noClasses()];
  walkCls = curCls(walkCls);
  const c = T.byId[walkCls]; const sel = classSelect(v => { walkCls = v; render(true); }); sel.value = walkCls;
  const out = [h('div', { class: 'row' }, sel), h('p', { class: 'muted' }, '空いている枠（BYE）に、飛び入り選手の名前を入れると、その枠が試合になります。そのクラスの試合が始まる前に登録してください。')];
  const cand = firstRoundIds(c).map(id => matchById(c, id)).filter(m => m.slots.some(s => s[0] === 'b'));
  if (!cand.length) out.push(h('div', { class: 'box' }, 'このクラスにBYEの枠はありません（飛び入りは入れられません）。'));
  for (const m of cand) {
    const r = RS[c.id][m.id]; const key = c.id + '|' + m.id; const cur = S.walkins[key] || '';
    const opp = m.slots.find(s => s[0] === 'n')[1];
    const inp = h('input', { type: 'text', placeholder: '飛び入り選手の名前', value: key in draft.walk ? draft.walk[key] : cur, oninput: e => { draft.walk[key] = e.target.value; } });
    out.push(h('div', { class: 'box' }, h('div', { class: 'muted' }, m.id + '　' + (r.status === 'done' ? '（試合終了）' : '')), h('div', null, h('b', null, opp), '　vs　', cur ? h('b', null, cur) : h('span', { class: 'muted' }, 'BYE')),
      h('div', { class: 'row' }, inp, h('button', { class: 'pri', onclick: () => {
        const v = (inp.value || '').trim();
        if (!v) return toast('名前を入れてください');
        if (playersOf(c).includes(v) && v !== cur) return toast('同じ名前の選手がすでにいます');
        delete draft.walk[key]; run(api('walkin', { c: c.id, id: m.id, name: v, msg: shortTitle(c) + ' ' + dispId(c, m.id) + '：飛び入り ' + v + ' を登録' }), '登録しました');
      } }, cur ? 'CHANGE' : 'REGISTER'),
      cur ? h('button', { onclick: async () => { if (await askOk('飛び入りを取り消します', h('p', null, cur + ' を削除して、BYEに戻します。'), '取り消す')) { delete draft.walk[key]; run(api('walkin', { c: c.id, id: m.id, name: '', msg: shortTitle(c) + ' ' + dispId(c, m.id) + '：飛び入り ' + cur + ' を取り消し' }), '取り消しました'); } } }, '取り消す') : null)));
  }
  return out;
}
// ---------- タブ：最終結果 ----------
// ---------- タブ：履歴・設定 ----------
function tabLog() {
  if (!logData) { API.post('log', { t: TID, pass: PASS }).then(j => { logData = j.log || []; render(true); }).catch(() => { }); }
  const nm = h('input', { type: 'text', value: me.name, placeholder: 'お名前（記録に残ります）' });
  return [h('div', { class: 'box' }, h('div', { class: 'row' }, nm, h('button', { onclick: () => { me.name = nm.value.trim(); saveMe(); toast('保存しました'); } }, 'SAVE'))),
    h('div', { class: 'row' }, h('button', { onclick: () => { logData = null; render(true); } }, '履歴を更新'),
      
      h('button', { onclick: backToLogin, class: 'en' }, 'LOGOUT')),
    h('h2', null, '操作の履歴'), h('div', { class: 'list' }, (logData || []).slice().reverse().slice(0, 150).map(e => h('div', { class: 'it' }, h('div', null, h('div', { class: 't' }, fmtTime(e.t) + '　' + (e.by || '')), e.msg || e.k))))];
}

// ---------- 描画 ----------
const STAFF_TABS = [['checkin', 'CHECK-IN', '受付・検量'], ['input', 'MATCHES', '試合進行'], ['finals', 'FINALS', '決勝戦'], ['awards', 'AWARDS', '表彰状']];
const ADMIN_TABS = [['players', 'ENTRIES', 'エントリー'], ['brackets', 'DRAW', '組み合わせ'], ['kit', 'EVENT KIT', '大会運営キット']];
// 大会に入ったときに開くタブ：準備中はまだ終わっていない準備、試合が始まったら MATCHES、全クラス終了後は RESULTS（新しく作った大会だけ SETUP）
function autoTab() {
  if (!catsOf().length && !SETUP.players.length) return 'setup';
  if (T.classes.length && T.classes.some(c => clsStarted(c))) return T.classes.every(c => classState(c) === 'done') ? 'outputs' : 'input';
  if (!stepDone('players')) return 'players';
  if (!stepDone('brackets')) return 'brackets';
  const d = (SETUP.meta.date || '').replace(/\./g, '-'), now = new Date(), today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  return d && d > today ? 'kit' : 'input';
}
const DAY_TABS = [['checkin', 'CHECK-IN', '受付・検量'], ['input', 'MATCHES', '試合進行'], ['finals', 'FINALS', '決勝戦'], ['awards', 'AWARDS', '表彰状'], ['changes', 'CHANGES', '欠場・変更'], ['outputs', 'RESULTS', '結果・印刷']];
// 準備の各手順が終わっているか（タブに ✓）
function stepDone(k) {
  if (!SETUP) return false;
  if (k === 'setup') return !!(SETUP.meta.name && catsOf().length);
  if (k === 'players') return SETUP.players.length > 0;
  if (k === 'brackets') { const t = SETUP.divisions.filter(d => d.fixed || d.entrants.length >= 2); return t.length > 0 && t.every(d => d.fixed); }
  return false;
}
// タブ：英語を大きく、下に小さく日本語
// スタッフは一般ユーザーと同じ公開設定に従う：LIVE の大会だけ開ける（HIDDEN は一覧に出ない、LISTED は COMING SOON）。TEST は一般ユーザーに出さず、スタッフだけ入れる
let STAFF_HIDDEN = false;
function staffOpen() { const m = SETUP && SETUP.meta || {}; return !!m.test || (!!m.published && !STAFF_HIDDEN); } // TEST はスタッフ用URL（login/?t=）から入れる
const tabLab = (en, ja) => [h('span', { class: 'en' }, en), h('small', null, ja)];
function render(force) {
  const root = $('#root');
  if (!ROLE) { root.replaceChildren(viewLogin()); return; }
  if (!TID) return;
  if (!T || !S) { root.replaceChildren(h('div', { class: 'muted' }, '読み込み中…')); return; }
  if (!isAdm() && !staffOpen()) { roleMark('staff'); root.replaceChildren(h('div', { class: 'tabs' }, h('button', { onclick: goHome }, tabLab('← EVENTS', '大会一覧'))), h('div', { class: 'box muted' }, ej('COMING SOON', 'トーナメント公開前'))); return; }
  if (viewScroll) restoreScroll(); else saveView();
  const ae = document.activeElement;
  if (!force && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT') && root.contains(ae)) return;
  if (typeof manageBusy === 'function' && manageBusy() && !force) return;
  if (cselOpen && !force) return;
  const adm = !STAFF && isAdm();
  const tabs = adm ? ADMIN_TABS.concat(DAY_TABS) : STAFF_TABS;
  if (tab === 'auto') tab = adm ? autoTab() : 'input';
  if (!tabs.some(t => t[0] === tab) && !(adm && tab === 'setup')) tab = 'input';
  const fns = { checkin: () => tabCheckin(), input: tabInput, log: tabLog, setup: () => tabSetup(), players: () => tabPlayers(), brackets: () => tabBrackets(), kit: () => tabKit(), outputs: () => tabOutputs(), call: () => tabCall(), finals: () => tabFinals(), awards: () => tabAwards(), changes: () => tabChanges() };
  const tb = ([k, en, ja], n) => h('button', { class: (k === tab ? 'act' : '') + (n ? ' adm' : ''), onclick: () => { tab = k; if (k === 'log') logData = null; render(true); window.scrollTo(0, 0); } },
    h('span', { class: 'en' }, n ? h('span', { class: 'n' }, n) : null, en, n && stepDone(k) ? h('span', { class: 'ck' }, '✓') : null), h('small', null, ja));
  const back = h('button', { onclick: goHome }, tabLab('← EVENTS', '大会一覧'));
  const gear = h('button', { class: 'gear' + (tab === 'setup' ? ' act' : ''), title: 'SETUP 大会設定', onclick: () => { tab = 'setup'; render(true); window.scrollTo(0, 0); } }, h('span', { class: 'en' }, h('span', { class: 'gi', 'aria-hidden': 'true' }, '⚙'), 'SETUP'), h('small', null, '大会設定'));
  const bar = adm ? h('div', { class: 'tabs grouped' }, back, h('div', { class: 'sep' }),
    h('div', { class: 'grp' }, h('div', { class: 'gl' }, 'PREPARE　準備'), h('div', { class: 'gb' }, ADMIN_TABS.map((t, i) => tb(t, i + 1)))), h('div', { class: 'sep' }),
    h('div', { class: 'grp' }, h('div', { class: 'gl' }, 'EVENT DAY　当日'), h('div', { class: 'gb' }, DAY_TABS.map(t => tb(t, 0)))), h('div', { class: 'grp gearg' }, h('div', { class: 'gl' }, '\u00a0'), gear))
    : h('div', { class: 'tabs grouped one' }, back, h('div', { class: 'sep' }), h('div', { class: 'grp' }, h('div', { class: 'gl' }, 'EVENT DAY　当日'), h('div', { class: 'gb' }, tabs.map(t => tb(t, 0)))));
  pubSwitch(adm);
  roleMark(isAdm() ? 'admin' : 'staff');
  renderKeep(root, () => [bar, fns[tab]()]);
}
// HOMEに戻ったら、次に大会を開いたときは最初の状態（最初のタブ・クラス未選択・一番上）から
function resetView() { if (typeof ciStop === 'function') { ciStop(); ciTid = ''; } if (typeof deDiscardQuiet === 'function') deDiscardQuiet(); if (typeof kitReset === 'function') kitReset(); if (typeof pubIdx !== 'undefined') pubIdx = null; tab = firstTab(); filterCls = ''; fixCls = ''; walkCls = ''; finCls = ''; logData = null; pSearch = ''; pView = 'class'; pFlag = ''; pOpen.clear(); preview = null; swapSel = null; imp = null; bkTapName = ''; bkLastCls = ''; for (const k in bkPage) delete bkPage[k]; window.scrollTo(0, 0); }
// ---------- ログアウト ----------
function logout() { PASS = ''; ROLE = null; lsSet('pass', ''); lsSet('role', ''); location.replace('login/'); }
// ログイン後の画面では、ブラウザの「戻る」でログイン画面へ戻らないようにする（HOMEでは押しても何も起きない）
// Safari・Chrome は、画面に触れる前に足した履歴を「戻る」で飛ばすので、触れていなければ最初に触れたときに足す
let guardWait = false;
function backGuard() {
  const add = () => {
    const st = history.state;
    if (!PASS || (st && !st.awBase)) return; // 画面内の移動（大会を開く等）で付けた履歴なら何もしない
    if (!st) history.replaceState({ awBase: 1 }, '');
    history.pushState({ awGuard: 1 }, '');
  };
  if (navigator.userActivation && navigator.userActivation.hasBeenActive) return add();
  if (guardWait) return; guardWait = true;
  const evs = ['pointerup', 'touchend', 'keydown', 'click'];
  const once = () => { evs.forEach(e => window.removeEventListener(e, once, true)); guardWait = false; add(); };
  evs.forEach(e => window.addEventListener(e, once, true));
}
window.onBackBase = () => { if (PASS) history.pushState({ awGuard: 1 }, ''); else history.back(); };
// LOGOUT（戻る）：確認してからログアウトしてログイン画面へ
async function backToLogin() {
  const ok = await modal(close => [h('p', { style: 'margin-top:0' }, 'ログアウトして最初の画面に戻ります。'), h('div', { class: 'row', style: 'margin-top:12px' },
    h('button', { class: 'pri', onclick: () => close(true) }, 'BACK'), h('button', { onclick: () => close(false) }, 'CANCEL'))]);
  if (ok) logout();
}
// ブラウザの「戻る」「進む」：読み込み直さずに、URLに合わせてその場で開き直す（iPhoneのSafariで履歴がずれないように）
window.onRoute = () => {
  if (!PASS) { location.replace('login/'); return; }
  const q = new URLSearchParams(location.search), t = (q.get('t') || '').replace(/[^a-z0-9]/g, '');
  if (t && t === TID && !q.get('new') && T) return;
  resetView(); viewSaved = null; window.scrollTo(0, 0);
  if (!t) { lsSet('tid', ''); TID = ''; T = null; S = null; SETUP = null; PRIV = null; APPS = []; preview = null; imp = null; }
  start();
};
function goHome() { resetView(); lsSet('tid', ''); TID = ''; T = null; S = null; SETUP = null; PRIV = null; APPS = []; preview = null; imp = null; if (location.search) history.pushState({ aw: 1 }, '', location.pathname); start(); }
function homeView() { viewSaved = null;
  const root = $('#root'); $('#ev').textContent = ''; pubSwitch(false); homeHead('大会一覧');
  const listBox = h('div');
  const logoutRow = h('div', { class: 'row' }, h('button', { onclick: backToLogin }, ej('LOGOUT', '戻る')));
  if (isAdm()) {
    root.replaceChildren(h('div', { class: 'row' }, h('button', { class: 'pri newev', onclick: () => { history.pushState({ aw: 1 }, '', location.pathname + '?new=1'); newFromHome = true; newEventView(); window.scrollTo(0, 0); } }, ej('＋ NEW EVENT', ''))),
      listBox, logoutRow);
    tournamentChooser(listBox, () => { resetView(); start(); }, PASS, { openLabel: ['MANAGE EVENT', ''], deleted: x => run(API.post('updateIndex', { t: x.id, pass: PASS, deleted: false }), '元に戻しました').then(r => { if (r) homeView(); }),
      purge: async x => { if (!await askOk('大会を完全に削除します', h('p', null, '「' + x.name + '」を完全に削除します。この端末にバックアップファイルを保存してから消します。'), 'DELETE', true)) return;
        if (!await withBusy(() => saveBackup(x).then(() => true, e => { toast('バックアップを保存できなかったので、削除をやめました：' + e.message, 6000); return false; }))) return;
        run(API.post('purge', { t: x.id, pass: PASS }), '完全に削除しました').then(r => { if (r) homeView(); }); } });
  } else {
    root.replaceChildren(listBox, logoutRow);
    tournamentChooser(listBox, () => { resetView(); start(); }, PASS, { public: true, openLabel: STAFF ? ['ENTER RESULTS', ''] : '運営画面を開く' });
  }
}
// バックアップ：大会のデータを1つのファイルにして端末に保存する
async function saveBackup(x) {
  const [setup, state, pv] = await Promise.all([API.post('setup', { t: x.id, pass: PASS }, { quiet: true }), API.post('state', { t: x.id, pass: PASS }, { quiet: true }), API.post('private', { t: x.id, pass: PASS }, { quiet: true })]);
  if (!setup || !setup.meta) throw new Error('大会のデータを読めませんでした');
  const b = { kind: 'AWTM-backup', v: 1, saved: new Date().toISOString(), id: x.id, setup, state, priv: pv.priv, apps: pv.apps };
  const name = 'AWTM_backup_' + (x.date || '').replace(/[^0-9]/g, '') + '_' + x.id + '.json'; // 端末によって日本語のファイル名が化けるので英数字だけ
  const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// バックアップファイルから大会を戻す（新しい大会として作る）
function restoreBox() {
  const f = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onchange: async () => {
    const file = f.files[0]; f.value = ''; if (!file) return;
    let b; try { b = JSON.parse(await file.text()); } catch (e) { return toast('ファイルを読めませんでした', 5000); }
    if (!b || b.kind !== 'AWTM-backup' || !b.setup) return toast('バックアップファイルではありません', 5000);
    if (!await askOk('バックアップから戻します', h('p', null, '「' + ((b.setup.meta || {}).name || '') + '」を新しい大会として作ります。'), 'RESTORE')) return;
    const r = await run(API.post('restore', { pass: PASS, backup: b }), '戻しました');
    if (r && r.id) { history.replaceState(history.state, '', location.pathname); setTid(r.id); tab = 'setup'; start(); }
  } });
  return h('div', { class: 'box' }, h('h2', null, ej('RESTORE', 'バックアップから戻す')), f, h('div', { class: 'row' }, h('button', { onclick: () => f.click() }, 'SELECT FILE')));
}
// 新しい大会を作るページ（運営のHOMEとは別ページ）
let newFromHome = false;
function newEventView() {
  $('#ev').textContent = ''; pubSwitch(false); document.querySelector('header h1').replaceChildren(ej('NEW EVENT', '新規大会登録'));
  $('#root').replaceChildren(h('div', { class: 'tabs' }, h('button', { onclick: () => { if (newFromHome) history.back(); else { history.replaceState(history.state, '', location.pathname); start(); } } }, tabLab('← EVENTS', '大会一覧'))), newTournamentBox(), restoreBox());
}
async function start() {
  const root = $('#root');
  if (isAdm() && new URLSearchParams(location.search).get('new')) return newEventView();
  if (!pickTid()) return homeView();
  if (viewSaved) {
    if (viewSaved.tid === TID) {
      tab = viewSaved.tab || tab; fixCls = viewSaved.fixCls || ''; if (typeof preview !== 'undefined') preview = viewSaved.preview || null;
      if (fixCls) { bkPage[fixCls] = viewSaved.pg || 0; bkLastCls = fixCls; }
      viewScroll = { sy: viewSaved.sy, sx: viewSaved.sx };
    }
    viewSaved = null;
  }
  document.querySelector('header h1').textContent = STAFF ? 'トーナメント進行管理' : isAdm() ? '大会情報（管理）' : '運営画面';
  root.replaceChildren(h('div', { class: 'muted' }, '読み込み中…'));
  const cs = cacheGet('setup');
  try { if (cs) { buildT(cs); loadSetup().then(() => { if (S) { recompute(); render(true); } }).catch(() => { }); } else await withBusy(loadSetup); }
  catch (e) { root.replaceChildren(h('div', { class: 'box err' }, '大会を開けませんでした：' + e.message), h('button', { onclick: goHome }, '大会の一覧へ')); return; }
  $('#ev').textContent = evTitle();
  if (!isAdm()) { STAFF_HIDDEN = false; fetchTours(PASS).then(l => { const x = l.find(y => y.id === TID); STAFF_HIDDEN = !x || !!x.hidden || !!x.deleted; if (STAFF_HIDDEN) render(true); }).catch(() => { }); }
  if (isAdm() && !T.classes.length && tab === 'input' && !viewScroll) tab = SETUP.players.length ? 'brackets' : 'setup';
  S = null; render(true);
  if (isAdm() && typeof deAutoTeams === 'function') deAutoTeams();
  if (!poll) poll = startPolling(() => { $('#ev').textContent = evTitle(); render(false); }, 4000);
  else poll(true);
}
(async () => {
  // ログアウト後に「戻る」でログイン中の画面へ戻ったときは、ログイン画面へ
  if (!PASS && history.state && (history.state.awBase || history.state.awGuard || history.state.aw)) { location.replace('login/'); return; }
  backGuard();
  if (PASS) {
    // 前回ログインしたときの権限ですぐ開き、パスワードの確認は後ろで行う
    const r0 = lsGet('role', '');
    const chk = API.post('checkPass', { pass: PASS }).then(j => { if (j.role !== ROLE) { ROLE = j.role; lsSet('role', ROLE || ''); if (!ROLE) { PASS = ''; lsSet('pass', ''); } render(true); if (ROLE) start(); } });
    if (r0) { ROLE = r0; start(); chk.catch(() => { }); return; }
    try { await chk; } catch (e) { $('#root').replaceChildren(h('div', { class: 'box err' }, '通信できません：' + e.message)); return; }
    if (!ROLE) render(true);
    return;
  }
  if (ROLE) start(); else render(true);
})();
