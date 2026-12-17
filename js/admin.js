'use strict';
// スタッフ用（staff.html）：結果入力だけ
const STAFF = !!window.STAFF_ONLY;
function isAdm() { return ROLE === 'admin' && !STAFF; }
// ===== 運営・管理画面 =====
let me = Object.assign({ n: 1, name: '' }, JSON.parse(lsGet('adminMe', '{}') || '{}'));
let PASS = lsGet('pass', ''), ROLE = null;
let tab = 'input', filterCls = '', fixCls = '', walkCls = '', finCls = '', logData = null;
const draft = { walk: {}, fin: {} };
const saveMe = () => lsSet('adminMe', JSON.stringify(me));
let poll = null;

let PENDING = 0, saveQ = Promise.resolve(), savingEl = null;
const SAVING = new Set(); // 保存中の試合（同じ試合の二度押しを防ぐ）
function savingShow() {
  if (PENDING > 0) { if (!savingEl) { savingEl = h('div', { class: 'saving-pill' }, h('span', { class: 'spin' }), h('b')); document.body.append(savingEl); } savingEl.querySelector('b').textContent = '保存中…' + (PENDING > 1 ? '（' + PENDING + '件）' : ''); }
  else if (savingEl) { savingEl.remove(); savingEl = null; }
}
async function api(fn, body) {
  // 結果・開始は、Googleの返事を待たずに画面へすぐ反映（失敗したら最新の状態に戻す）
  // 画面を止めずに、裏で順番に保存する（初期化だけは画面を止めて待つ）
  const quick = (fn === 'result' || fn === 'start') && S && body && body.c && !body.clear;
  if (quick) {
    if (fn === 'result') { const k = body.c + '|' + body.id; if (body.w) S.results[k] = { w: body.w, t: Math.floor(Date.now() / 1000), by: me.name || '運営' }; else delete S.results[k]; }
    else { S.started = S.started || {}; const sk = body.c + (body.u ? ':' + body.u : ''); if (body.off) delete S.started[sk]; else S.started[sk] = Math.floor(Date.now() / 1000);
      if (body.off && body.clear) Object.keys(S.started).forEach(k => { if (k === body.c || k.startsWith(body.c + ':')) delete S.started[k]; });
      if (body.off && body.clear) Object.keys(S.results).forEach(k => { if (k.startsWith(body.c + '|')) delete S.results[k]; }); }
    recompute(); render(true);
  }
  PENDING++; const sk = fn === 'result' && body ? body.c + '|' + body.id : '';
  if (quick) { if (sk) SAVING.add(sk); savingShow(); if (sk) render(true); }
  const send = () => API.post(fn, Object.assign({ t: TID, pass: PASS, by: me.name || '運営' }, body), { quiet: quick });
  const done = () => { PENDING--; if (sk) SAVING.delete(sk); if (quick) savingShow(); };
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
// すぐ反映する操作は、お知らせもすぐ出す
function runQuick(p, okMsg) { if (okMsg) toast(okMsg); return p.then(r => r, e => { toast('送れませんでした：' + e.message + '（もう一度お試しください）', 6000); }); }
async function run(p, okMsg) { try { const r = await p; if (okMsg) toast(okMsg); return r; } catch (e) { toast('失敗：' + e.message, 5000); } }
function modal(build) {
  return new Promise(res => {
    const close = v => { ov.remove(); res(v); };
    const ov = h('div', { class: 'modal', onclick: e => { if (e.target === ov) close(null); } }, h('div', { class: 'm' }, build(close)));
    document.body.append(ov);
  });
}
const askOk = (title, body, ok, danger) => modal(close => [h('h3', null, title), body, h('div', { class: 'row', style: 'margin-top:12px' },
  h('button', { class: danger ? 'dangerfill' : 'pri', onclick: () => close(true) }, ok || '確定'), h('button', { onclick: () => close(false) }, 'やめる'))]);
const askText = (title, label, val) => modal(close => { const i = h('input', { type: 'text', value: val || '', style: 'width:100%' }); setTimeout(() => i.focus(), 50); return [h('h3', null, title), h('div', { class: 'muted' }, label), i, h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => close(i.value.trim()) }, 'OK'), h('button', { onclick: () => close(null) }, 'やめる'))]; });
const tableNos = () => Array.from({ length: TABLES }, (_, i) => i + 1);

// ---------- ログイン ----------
function viewLogin() {
  const pin = h('input', { type: 'password', placeholder: 'パスワード', autocomplete: 'current-password' });
  const nm = h('input', { type: 'text', placeholder: 'お名前（任意）', value: me.name });
  const err = h('div', { class: 'err' });
  const go = async () => {
    me.name = STAFF ? '' : nm.value.trim(); saveMe(); err.textContent = '確認中…';
    try {
      const j = await withBusy(() => API.post('checkPass', { pass: pin.value }));
      if (!j.role) { err.textContent = 'パスワードが違います'; return; }
      PASS = pin.value; ROLE = j.role; lsSet('pass', PASS); lsSet('role', ROLE); err.textContent = '';
      start();
    } catch (e) { err.textContent = e.message; }
  };
  pin.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  return h('div', { class: 'box' }, h('h2', null, 'ログイン'), h('div', { class: 'row' }, pin), STAFF ? null : h('div', { class: 'row' }, nm),
    h('div', { class: 'row' }, h('button', { class: 'pri', onclick: go }, '入る')), err,
    h('p', { class: 'muted' }, STAFF ? '運営パスワードを入れてください。この画面では、試合の結果の入力だけができます。' : '運営パスワード：結果の入力ができます。管理パスワード：大会の作成・選手登録・トーナメント作成もできます。'));
}

// ---------- 共通：試合の操作 ----------
const other = (r, name) => r.parts.map(p => p.k === 'n' ? p.name : null).find(x => x && x !== name) || '';
async function setResult(c, m, name, clearTable) {
  const r = RS[c.id][m.id];
  const ok = await askOk(shortTitle(c) + '　' + m.id, h('p', { style: 'font-size:18px' }, '勝者： ', h('b', null, name), h('div', { class: 'muted' }, 'この内容で記録しますか？')), '記録する');
  if (!ok) return;
  await runQuick(api('result', { c: c.id, id: m.id, w: name, clearTable: !!clearTable, msg: shortTitle(c) + ' ' + m.id + '：' + name + ' 勝ち（vs ' + other(r, name) + '）' }), '記録しました');
}
function startMatch(c, m, n) { return run(api('table', { n, c: c.id, id: m.id, msg: 'テーブル' + n + '：' + shortTitle(c) + ' ' + m.id + ' 開始' }), 'テーブル' + n + 'に入れました'); }
function freeTable(n) { return run(api('table', { n, msg: 'テーブル' + n + 'を空けました' }), '空けました'); }
async function editMatch(c, m, r) {
  if (SAVING.has(c.id + '|' + m.id)) { toast('この試合は保存中です。少しお待ちください'); return; }
  await modal(close => {
    const kids = [h('h3', null, shortTitle(c) + '　' + m.id)];
    const names = r.parts.map(p => p.k === 'n' ? p.name : null);
    kids.push(h('div', null, r.parts.map(p => h('div', { class: 'row' }, p.k === 'n' ? h('b', null, p.name) : h('span', { class: 'muted' }, p.k === 'p' ? p.src + ' の' + (p.t === 'w' ? '勝者' : '敗者') + '待ち' : (p.k === 'e' ? '相手なし' : ''))))));
    if (r.status === 'ready' || r.status === 'done') {
      kids.push(h('div', { class: 'sec-h' }, '勝った選手をタップ（訂正もここ）'));
      names.filter(Boolean).forEach(nm => kids.push(h('div', { class: 'win-tap' + (r.winner === nm ? ' cur' : ''), onclick: async () => { close(); await setResult(c, m, nm, true); } }, h('div', { class: 'wn' }, nm), r.winner === nm ? h('div', { class: 'wk' }, '現在の勝者') : null)));
      if (S.results[c.id + '|' + m.id]) kids.push(h('div', { class: 'row' }, h('button', { onclick: async () => { close(); const ok = await askOk('結果を取り消します', h('p', null, shortTitle(c) + ' ' + m.id + ' の結果を消します。この試合より後の結果は、自動で「要確認」になる場合があります。'), '取り消す'); if (ok) runQuick(api('result', { c: c.id, id: m.id, w: null, msg: shortTitle(c) + ' ' + m.id + '：結果を取り消し' }), '取り消しました'); } }, '結果を取り消す')));
    }
    if (!['ready', 'done'].includes(r.status)) kids.push(h('p', { class: 'muted' }, r.status === 'wait' ? 'この試合は、前の試合の結果待ちです。' : r.status === 'bye' ? '対戦相手がいないため、自動で勝ち上がりです。' : r.status === 'skip' ? '全勝の選手がF1に勝ったため、2戦目はありません。' : '選手がいない枠です。'));
    kids.push(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: () => close() }, '閉じる')));
    return kids;
  });
}

// ---------- タブ：試合入力（クラスを選んで、勝者をタップ） ----------
function noClasses() { return h('div', { class: 'box' }, '確定したトーナメントがまだありません。', isAdm() ? '「トーナメント作成」で作成・確定してください。' : '管理者がトーナメントを確定すると、ここに表示されます。'); }
function curCls(v) { return T.byId[v] ? v : (T.classes[0] && T.classes[0].id); }
function tabInput() {
  if (!T.classes.length) return [noClasses()];
  fixCls = curCls(fixCls || lsGet('inCls', ''));
  const c = T.byId[fixCls];
  const sel = classSelect(v => { fixCls = v; lsSet('inCls', v); render(true); window.scrollTo(0, 0); }); sel.value = fixCls; sel.classList.add('clsel');
  const pl = placings(c), anyRes = Object.keys(S.results).some(k => k.startsWith(c.id + '|'));
  return [h('div', { class: 'row' }, sel),
    pl.first ? h('div', { class: 'box muted' }, 'このクラスはすべて終了しました。') : null,
    classView(c, { onclick: editMatch, staff: true, unitCtl }),
    anyRes ? h('div', { class: 'row', style: 'margin-top:40px;padding-top:16px;border-top:1px solid var(--line)' }, h('button', { class: 'danger', onclick: async () => {
      const n = Object.keys(S.results).filter(k => k.startsWith(c.id + '|')).length;
      if (!await askOk('トーナメントを初期状態に戻します', h('p', null, shortTitle(c) + ' の結果 ' + n + ' 試合分をすべて消して、「開始前」に戻します。'), '初期状態に戻す')) return;
      if (!await askOk('本当に戻しますか？', h('p', { class: 'err' }, '入力した結果はすべて消え、元に戻せません。'), 'はい、すべて消す', true)) return;
      resetClass(c);
    } }, '↺ トーナメントを初期状態に戻す')) : null];
}
// 単位（ブロック・AB決・決勝）ごとの「開始する」「中止する」
function unitCtl(c, u) {
  const R = RS[c.id], lane = unitLane(c, u);
  if (!lane.length || lane.every(id => !R[id] || !['ready', 'wait'].includes(R[id].status))) return null; // 終わった単位
  const nm = unitName(u);
  if (!unitStarted(c, u) && (u === 'M' || u === 'F') && !lane.some(id => R[id] && R[id].status === 'ready')) return null; // 対戦相手が決まってから出す
  if (!unitStarted(c, u)) return h('button', { class: 'startbig' + (u === 'F' || u === 'M' ? ' sub' : ''), onclick: () => startUnit(c, u) }, h('span', { class: 'sb-i' }, '▶'), h('span', null, (u === 'main' ? 'このクラス' : nm) + 'を開始する'));
  if (!unitHasResults(c, u)) return h('div', { class: 'row' }, h('button', { class: 'danger', onclick: async () => {
    const ok = await askOk('開始を中止します', h('p', null, shortTitle(c) + '　' + (u === 'main' ? '' : nm) + ' を「開始前」に戻します。まだ結果は入っていないので、何も消えません。'), '中止する');
    if (ok) stopUnit(c, u);
  } }, '× 中止する' + (u === 'main' ? '' : '（' + nm + '）')));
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
        delete draft.walk[key]; run(api('walkin', { c: c.id, id: m.id, name: v, msg: shortTitle(c) + ' ' + m.id + '：飛び入り ' + v + ' を登録' }), '登録しました');
      } }, cur ? '変更' : '登録'),
      cur ? h('button', { onclick: async () => { if (await askOk('飛び入りを取り消します', h('p', null, cur + ' を削除して、BYEに戻します。'), '取り消す')) { delete draft.walk[key]; run(api('walkin', { c: c.id, id: m.id, name: '', msg: shortTitle(c) + ' ' + m.id + '：飛び入り ' + cur + ' を取り消し' }), '取り消しました'); } } }, '取り消す') : null)));
  }
  return out;
}
// ---------- タブ：最終結果 ----------
function tabFinal() {
  if (!T.classes.length) return [noClasses()];
  finCls = curCls(finCls);
  const c = T.byId[finCls]; const sel = classSelect(v => { finCls = v; render(true); }); sel.value = finCls;
  const f = S.finals[c.id] || {}; const d = draft.fin[c.id] || (draft.fin[c.id] = { first: f.first || '', second: f.second || '', third: f.third || '' });
  const pl = placings(c);
  const names = playersOf(c);
  const mk = (k, label) => { const s = h('select', { onchange: e => { d[k] = e.target.value; } }, h('option', { value: '' }, '（自動：' + (pl.auto[k] || '未決定') + '）'), names.map(n => h('option', { value: n }, n))); s.value = d[k]; return h('div', { class: 'row' }, h('b', { style: 'width:70px' }, label), s); };
  return [h('div', { class: 'row' }, sel), resultBox(c),
    h('p', { class: 'muted' }, '順位は、決勝（F1・F2）と敗者復活決勝の結果から自動で決まります。決勝を別の方法で行った場合など、手で直したいときだけ下で選んで保存してください。'),
    h('div', { class: 'box' }, mk('first', '優勝'), mk('second', '準優勝'), mk('third', '3位'),
      h('div', { class: 'row' }, h('button', { class: 'pri', onclick: () => { run(api('finals', { c: c.id, first: d.first, second: d.second, third: d.third, msg: shortTitle(c) + '：最終結果を保存' }), '保存しました').then(() => { delete draft.fin[c.id]; render(true); }); } }, '保存する'),
        pl.manual ? h('button', { onclick: () => { run(api('finals', { c: c.id, first: '', second: '', third: '', msg: shortTitle(c) + '：最終結果を自動に戻す' }), '自動に戻しました').then(() => { delete draft.fin[c.id]; render(true); }); } }, '自動に戻す') : null))];
}
// ---------- タブ：履歴・設定 ----------
function tabLog() {
  if (!logData) { API.post('log', { t: TID, pass: PASS }).then(j => { logData = j.log || []; render(true); }).catch(() => { }); }
  const nm = h('input', { type: 'text', value: me.name, placeholder: 'お名前（記録に残ります）' });
  return [h('div', { class: 'box' }, h('div', { class: 'row' }, nm, h('button', { onclick: () => { me.name = nm.value.trim(); saveMe(); toast('保存しました'); } }, '保存'))),
    h('div', { class: 'row' }, h('button', { onclick: () => { logData = null; render(true); } }, '履歴を更新'),
      
      h('button', { onclick: () => { PASS = ''; ROLE = null; lsSet('pass', ''); render(true); } }, 'ログアウト')),
    h('h2', null, '操作の履歴'), h('div', { class: 'list' }, (logData || []).slice().reverse().slice(0, 150).map(e => h('div', { class: 'it' }, h('div', null, h('div', { class: 't' }, fmtTime(e.t) + '　' + (e.by || '')), e.msg || e.k))))];
}

// ---------- 描画 ----------
const STAFF_TABS = [['input', '試合の結果入力'], ['final', '最終結果']];
const ADMIN_TABS = [['setup', '大会設定'], ['players', 'エントリー一覧'], ['brackets', 'トーナメント作成'], ['outputs', '結果・印刷']];
function render(force) {
  const root = $('#root');
  if (!ROLE) { root.replaceChildren(viewLogin()); return; }
  if (!TID) return;
  if (!T || !S) { root.replaceChildren(h('div', { class: 'muted' }, '読み込み中…')); return; }
  const ae = document.activeElement;
  if (!force && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT') && root.contains(ae)) return;
  if (typeof manageBusy === 'function' && manageBusy() && !force) return;
  if (cselOpen && !force) return;
  const tabs = STAFF ? [['input', '試合の結果入力']] : isAdm() ? STAFF_TABS.concat(ADMIN_TABS) : STAFF_TABS;
  if (!tabs.some(t => t[0] === tab)) tab = 'input';
  const fns = { input: tabInput, final: tabFinal, log: tabLog, setup: () => tabSetup(), players: () => tabPlayers(), brackets: () => tabBrackets(), outputs: () => tabOutputs() };
  renderKeep(root, () => [h('div', { class: 'row' }, h('span', { class: 'badge' }, (STAFF ? '進行スタッフ' : isAdm() ? '管理' : '運営') + (!STAFF && me.name ? '：' + me.name : ''))),
    h('div', { class: 'tabs' }, h('button', { onclick: goHome }, '← ' + (isAdm() ? 'ホーム' : '大会の一覧')), tabs.map(([k, l]) => h('button', { class: (k === tab ? 'act' : '') + (ADMIN_TABS.some(a => a[0] === k) ? ' adm' : ''), onclick: () => { tab = k; if (k === 'log') logData = null; render(true); window.scrollTo(0, 0); } }, l))), fns[tab]()]);
}
function goHome() { lsSet('tid', ''); TID = ''; T = null; S = null; SETUP = null; PRIV = null; APPS = []; preview = null; imp = null; history.replaceState(null, '', location.pathname); start(); }
function homeView() {
  const root = $('#root'); $('#ev').textContent = ''; document.querySelector('header h1').textContent = STAFF ? '大会を選ぶ' : '管理者ホーム';
  const listBox = h('div');
  const logout = h('div', { class: 'row' }, h('button', { onclick: () => { PASS = ''; ROLE = null; lsSet('pass', ''); render(true); } }, 'ログアウト'));
  if (isAdm()) {
    root.replaceChildren(h('div', { class: 'tabs' }, h('button', { class: 'act', onclick: () => listBox.scrollIntoView() }, '大会情報'), h('button', { onclick: () => $('#newt').scrollIntoView() }, '大会登録')),
      listBox, h('div', { id: 'newt' }, newTournamentBox()), logout);
    tournamentChooser(listBox, () => start(), PASS, { openLabel: '大会情報を開く', upTitle: '大会情報（開催予定・開催中）', pastTitle: '開催済みの大会（結果を見る・管理する）', deleted: x => run(API.post('updateIndex', { t: x.id, pass: PASS, deleted: false }), '元に戻しました').then(r => { if (r) homeView(); }) });
  } else {
    root.replaceChildren(listBox, logout);
    tournamentChooser(listBox, () => start(), '', { openLabel: STAFF ? '進行管理を開く' : '運営画面を開く' });
  }
}
async function start() {
  const root = $('#root');
  if (!pickTid()) return homeView();
  document.querySelector('header h1').textContent = STAFF ? 'トーナメント進行管理' : isAdm() ? '大会情報（管理）' : '運営画面';
  root.replaceChildren(h('div', { class: 'muted' }, '読み込み中…'));
  const cs = cacheGet('setup');
  try { if (cs) { buildT(cs); loadSetup().then(() => { if (S) { recompute(); render(true); } }).catch(() => { }); } else await withBusy(loadSetup); }
  catch (e) { root.replaceChildren(h('div', { class: 'box err' }, '大会を開けませんでした：' + e.message), h('button', { onclick: goHome }, '大会の一覧へ')); return; }
  $('#ev').textContent = evTitle();
  if (isAdm() && !T.classes.length && tab === 'input') tab = SETUP.players.length ? 'brackets' : 'setup';
  S = null; render(true);
  if (!poll) poll = startPolling(() => { $('#ev').textContent = evTitle(); render(false); }, 4000);
  else poll(true);
}
(async () => {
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
