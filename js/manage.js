'use strict';
// ===== 管理（大会設定・選手登録・トーナメント作成・結果と印刷） =====
let mBusy = false, imp = null, pSearch = '', preview = null, swapSel = null;
let PRIV = null, APPS = [], privLoading = false;
let privAt = 0;
async function loadPrivate(force, quiet) {
  if ((PRIV && !force) || privLoading || ROLE !== 'admin') return;
  privLoading = true;
  try { const j = await API.post('private', { t: TID, pass: PASS }, quiet ? { quiet: true } : undefined); privAt = Date.now(); PRIV = j.priv || { players: {} }; if (!PRIV.players) PRIV.players = {}; APPS = j.apps || []; render(true); }
  catch (e) { toast('管理用データを読み込めませんでした：' + e.message, 5000); }
  privLoading = false;
}
function manageBusy() { return mBusy || !!imp; }
const clone = o => JSON.parse(JSON.stringify(o));
const HANDS = ['ライト', 'レフト'];
const jpRe = /[぀-ヿ㐀-鿿]/;

async function saveSetup(mut, msg, opt) {
  opt = opt || {};
  if (isLocked() && !opt.lockOk) { lockedToast(); return false; }
  if (mBusy) { toast('保存中です。少し待ってください'); return false; }
  const ed = clone(SETUP); const pv = PRIV ? clone(PRIV) : null;
  const r0 = mut(ed, pv);
  if (r0 === false) return false;
  const ids = new Set(ed.players.map(p => p.id)); ed.players.forEach(p => { if (p.avoid) { p.avoid = p.avoid.filter(x => ids.has(x)); if (!p.avoid.length) delete p.avoid; } }); // いなくなった選手は「初戦で当てない」からも外す
  syncDivs(ed);
  mBusy = true; toast('保存中…', 1200);
  try {
    const j = await API.post('saveSetup', { t: TID, pass: PASS, by: me.name || '管理', msg, baseRev: SETUP.rev, setup: { meta: ed.meta, players: ed.players, divisions: ed.divisions }, priv: pv || undefined, appsDone: opt.appsDone });
    if (pv) PRIV = pv;
    if (opt.appsDone) opt.appsDone.forEach(x => { const a = APPS.find(y => y.id === x.id); if (a) a.st = x.st; });
    ed.rev = j.rev; buildT(ed); cacheSet('setup', ed); if (S) { S.setupRev = j.rev; S.version = j.version; recompute(); }
    mBusy = false; toast('保存しました'); $('#ev').textContent = evTitle(); render(true); return true;
  } catch (e) { mBusy = false; toast('保存できませんでした：' + e.message, 6000); render(true); return false; }
}
// 大会設定の「クラス・階級」から、レフト・ライトのトーナメント（区分）をそろえる
function catsOf(ed) { const m = (ed || SETUP).meta; if (!m.categories) m.categories = []; return m.categories; }
function syncDivs(ed) {
  const cats = catsOf(ed);
  cats.forEach(c => HANDS.forEach(hd => {
    if (!ed.divisions.some(d => d.group === c.group && d.hand === hd)) { const d = { id: nextId(ed.divisions, 'c', 2), group: c.group, hand: hd, blocks: 1, entrants: [], bracket: null, fixed: false }; d.title = divTitle(d); ed.divisions.push(d); }
  }));
  // 区分の並び：クラス・階級の順 → レフト・ライト
  const ci = g => { const i = cats.findIndex(c => c.group === g); return i < 0 ? 999 : i; };
  const prev = new Map(ed.divisions.map((d, i) => [d.id, i]));
  ed.divisions.sort((a, b) => ci(a.group) - ci(b.group) || prev.get(a.id) - prev.get(b.id));
  // クラスから外れて、選手もいない区分は消す
  ed.divisions = ed.divisions.filter(d => ci(d.group) < 999 || d.entrants.length || d.fixed);
}
const handNorm = v => /ライト|右|R/i.test(v) ? 'ライト' : 'レフト';
function nextId(list, prefix, width) { let mx = 0; list.forEach(x => { const n = parseInt(String(x.id).slice(prefix.length), 10); if (n > mx) mx = n; }); return prefix + String(mx + 1).padStart(width, '0'); }
function divTitle(d) { return d.group + '　' + d.hand + 'ハンド'; }
function divsSorted(ed) { return (ed || SETUP).divisions; }
function playerById(id, ed) { return (ed || SETUP).players.find(p => p.id === id); }
function hasResults(divId) { return Object.keys(S.results).some(k => k.startsWith(divId + '|')) || Object.keys(S.walkins).some(k => k.startsWith(divId + '|')); }

// ---------- 新しい大会 ----------
function newTournamentBox() {
  const nm = h('input', { type: 'text', placeholder: '大会名（例：MUSCLE GATE アームレスリングトーナメント＋）', style: 'flex:1;min-width:260px' });
  const dt = h('input', { type: 'date', style: 'width:180px' });
  const vn = h('input', { type: 'text', placeholder: '会場', style: 'flex:1;min-width:200px' });
  const tb = h('select', null, [1, 2, 3, 4, 5, 6, 7, 8].map(n => h('option', { value: n, selected: n === 4 }, 'テーブル' + n + '台')));
  return h('div', { class: 'box' }, h('div', { class: 'row' }, nm), h('div', { class: 'row' }, dt), h('div', { class: 'row' }, vn),
    h('div', { class: 'row' }, h('button', { class: 'pri en', onclick: async () => {
      if (!nm.value.trim()) return toast('大会名を入れてください');
      try { tab = 'setup'; const j = await API.post('createTournament', { pass: PASS, name: nm.value.trim(), date: dt.value ? dt.value.replace(/-/g, '.') : '', venue: vn.value.trim(), tables: +tb.value, hidden: true });
        // 新しい大会は HIDDEN で作る（Code.gs が古く HIDDEN にならなかったときは、すぐに HIDDEN へ直す）
        const x = (j.list || []).find(y => y.id === j.id); if (!x || !x.hidden) await API.post('updateIndex', { t: j.id, pass: PASS, hidden: true });
        history.replaceState(history.state, '', location.pathname); setTid(j.id); tab = 'setup'; start(); }
      catch (e) { toast('作れませんでした：' + e.message, 5000); }
    } }, 'CREATE')));
}

// ---------- タブ：大会設定 ----------
function tabSetup() {
  const m = SETUP.meta;
  const nm = h('input', { type: 'text', value: m.name || '' });
  const dt = h('input', { type: 'date', value: (m.date || '').replace(/\./g, '-'), style: 'max-width:200px' });
  const vn = h('input', { type: 'text', value: m.venue || '' });
  const gu = h('input', { type: 'url', value: m.guideUrl || '', placeholder: 'https://…（大会要綱のページやPDFのURL）' });
  const df = h('input', { type: 'checkbox', checked: m.doubleFinal !== false });
  const tb = h('select', { style: 'max-width:200px' }, [1, 2, 3, 4, 5, 6, 7, 8].map(n => h('option', { value: n, selected: n === ((+m.tables) || 4) }, n + '台')));
  const cats = catsOf();
  const cIn = h('input', { type: 'text', placeholder: 'クラス（例：Cクラス）', style: 'flex:1;min-width:120px' });
  const wIn = h('input', { type: 'text', placeholder: '階級（例：75kg以下級）', style: 'flex:1;min-width:120px' });
  const usedIn = g => SETUP.divisions.filter(d => d.group === g);
  const catMenu = async (c, i) => {
    const locked = usedIn(c.group).some(d => d.fixed), hasPl = usedIn(c.group).some(d => d.entrants.length || d.fixed);
    const k = await menu(c.group, [['rename', '名前を変更', locked], ['del', '削除', hasPl, true]]);
    if (k === 'rename') { const g = await askText('クラス・階級の名前を変更', '例：Cクラス　75kg以下級', c.group); if (g && g !== c.group) saveSetup(ed => { const ng = g.replace(/\s+/g, '　'); catsOf(ed)[i].group = ng; ed.divisions.forEach(d => { if (d.group === c.group) { d.group = ng; d.title = divTitle(d); } }); }, 'クラス名を変更：' + g); }
    if (k === 'del' && await askOk('クラスを削除', h('p', null, c.group + ' を削除します。'), 'DELETE', true)) saveSetup(ed => { catsOf(ed).splice(i, 1); ed.divisions = ed.divisions.filter(d => d.group !== c.group); }, 'クラスを削除：' + c.group);
  };
  const lk = isLocked();
  if (lk) [nm, dt, vn, gu, df, tb, cIn, wIn].forEach(x => { x.disabled = true; });
  return [
    secH('EVENT INFO', '大会の基本情報'),
    h('div', { class: 'box' }, h('div', { class: 'fgrid' }, h('b', null, '大会名'), nm, h('b', null, '開催日'), dt, h('b', null, '会場'), vn, h('b', null, '大会要綱'), gu, h('b', null, 'テーブル'), tb),
      h('label', { class: 'row', style: 'margin-top:12px' }, df, '決勝で1敗の選手が勝ったら F2 を行う'),
      lk ? null : h('div', { class: 'row' }, h('button', { class: 'pri', onclick: () => saveSetup(ed => { ed.meta.name = nm.value.trim(); ed.meta.date = dt.value ? dt.value.replace(/-/g, '.') : ''; ed.meta.venue = vn.value.trim(); { const g = gu.value.trim(); if (g && !/^https?:\/\//i.test(g)) { toast('大会要綱は https:// から始まるURLを入れてください', 5000); return false; } ed.meta.guideUrl = g; } ed.meta.doubleFinal = df.checked; ed.meta.tables = +tb.value; applyFinalsRule(ed); }, '大会の基本情報を変更') }, 'SAVE'))),
    secH('CLASSES', 'クラス・階級'),
    h('div', { class: 'box crows' + (lk ? ' lk' : '') }, cats.map((c, i) => h('div', { class: 'crow' }, h('div', { class: 'nm' }, h('b', null, c.group), h('div', { class: 't' }, usedIn(c.group).map(d => (d.hand === 'レフト' ? 'LEFT ' : d.hand === 'ライト' ? 'RIGHT ' : d.hand + ' ') + d.entrants.length + '名').join('・'))),
        h('button', { class: 'ib', disabled: i === 0, onclick: () => saveSetup(ed => { const a = catsOf(ed); [a[i - 1], a[i]] = [a[i], a[i - 1]]; }, 'クラスの並びを変更') }, '↑'),
        h('button', { class: 'ib', disabled: i === cats.length - 1, onclick: () => saveSetup(ed => { const a = catsOf(ed); [a[i + 1], a[i]] = [a[i], a[i + 1]]; }, 'クラスの並びを変更') }, '↓'),
        h('button', { class: 'ib more', onclick: () => catMenu(c, i) }, '⋯'))),
      h('div', { class: 'row crow-add' }, cIn, wIn, h('button', { class: 'pri', onclick: () => {
        const g = [cIn.value.trim(), wIn.value.trim()].filter(Boolean).join('　').replace(/\s+/g, '　'); if (!g) return toast('クラスを入れてください');
        if (cats.some(c => c.group === g)) return toast('同じクラス・階級があります');
        saveSetup(ed => { catsOf(ed).push({ group: g }); }, 'クラスを追加：' + g);
      } }, 'ADD'))),
    linksBox(), entryFormBox(),
    isLocked() ? null :
    h('div', { class: 'dz' }, secH('DANGER ZONE', '初期化・削除'),
      dzRow('トーナメントを試合前に戻す', '全クラスの結果を消して、試合前の状態に戻す（選手・トーナメント表はそのまま）', 'RESET RESULTS', async () => {
        if (!await askOk('トーナメントを試合前に戻します', h('p', null, '全クラスの結果を消して、試合前の状態に戻します。選手・トーナメント表はそのままです。'), 'RESET RESULTS')) return;
        if (!await askOk('本当に消しますか？', h('p', { class: 'err' }, '入力した結果はすべて消え、元に戻せません。'), 'YES, RESET')) return;
        Object.keys(localStorage).forEach(k => { if (k.startsWith('start_' + TID + '_')) lsSet(k, ''); });
        run(api('reset', { confirm: 'RESET', msg: '全クラスの結果を初期化' }), '結果を消しました');
      }),
      dzRow('大会名・日付・会場だけ残す', 'クラス・選手・トーナメント表・結果をすべて消す', 'RESET ALL', resetEventAll),
      dzRow('大会を削除する', 'この大会を一覧から消す（あとで元に戻せる）', 'DELETE EVENT', async () => {
        const nm = await askText('この大会を削除します', '確認のため、大会名「' + SETUP.meta.name + '」をそのまま入力してください');
        if (nm === null) return;
        if (nm !== SETUP.meta.name) return toast('大会名が一致しないため、削除しませんでした', 4000);
        const r = await run(API.post('updateIndex', { t: TID, pass: PASS, deleted: true }), '削除しました（EVENTS から元に戻せます）');
        if (r) goHome();
      })),
  ];
}
// 見出し（英語を大きく・下に小さく日本語）
function secH(en, ja, right) { return h('div', { class: 'sech' }, ej(en, ja), right || null); }
function dzRow(t, sub, btn, fn) { return h('div', { class: 'dzr' }, h('div', null, h('b', null, t), h('span', null, sub)), h('button', { class: 'danger', onclick: fn }, btn)); }
// 「⋯」のメニュー：[key, 名前, 押せない, 赤字]
function menu(title, items) {
  return modal(close => [h('h3', null, title), h('div', { class: 'mlist' }, items.filter(Boolean).map(([k, label, dis, red]) => h('button', { class: 'mi' + (red ? ' r' : ''), disabled: !!dis, onclick: () => close(k) }, label))),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { onclick: () => close(null) }, 'CLOSE'))]);
}
// 大会情報だけ残して、ほかをすべて消す（テスト大会のやり直し用）
async function resetEventAll() {
  const n = SETUP.players.length, k = SETUP.divisions.length;
  if (!await askOk('大会名・日付・会場だけ残します', h('div', null, h('p', null, '次のものをすべて消します。'),
    h('ul', null, h('li', null, 'クラス・階級（' + k + '）'), h('li', null, '選手・申し込み（' + n + '名）'), h('li', null, 'トーナメント表'), h('li', null, '結果')),
    h('p', { class: 'err' }, '元に戻せません。')), 'RESET ALL')) return;
  if (!await askOk('本当に消しますか？', h('p', { class: 'err' }, 'エントリーとトーナメントがすべて消え、元に戻せません。'), 'YES, RESET ALL')) return;
  const appsDone = APPS.filter(a => a.st === 'new').map(a => ({ id: a.id, st: 'ng' }));
  await loadPrivate();
  const ok = await saveSetup((ed, pv) => {
    ed.players = []; ed.divisions = []; ed.meta.categories = []; ed.meta.entryOpen = false; ed.meta.published = false; delete ed.meta.teams; delete ed.meta.kitPlan; delete ed.meta.kitSplit;
    if (pv) pv.players = {};
  }, 'エントリー・トーナメントをすべて消去', { appsDone });
  if (!ok) return;
  if (typeof kitReset === 'function') kitReset();
  Object.keys(localStorage).forEach(k => { if (k.startsWith('start_' + TID + '_') || k === 'deUndo_' + TID) lsSet(k, ''); });
  await run(api('reset', { confirm: 'RESET', msg: 'エントリー・トーナメントをすべて消去' }), 'すべて消しました'); await ciClear().catch(() => { }); // 選手の番号が変わるので、受付の記録も消す
}
// 決勝に進む2試合（全勝側・1敗側）を、表の形から決める（古い形式のデータ用）
function guessQual(b) {
  if (b.mCols || (b.matches || []).some(m => m.id === 'M1')) return { all: 'M1', one: 'M3' };
  const bl = (b.blocks && b.blocks[0]) || b, wb = bl.wbCols, lb = bl.lbCols;
  return { all: wb[wb.length - 1][0], one: lb[lb.length - 1][0] };
}
function applyFinalsRule(ed) {
  const dbl = ed.meta.doubleFinal !== false;
  ed.divisions.forEach(d => {
    if (!d.bracket) return;
    const b = d.bracket;
    b.matches = b.matches.filter(m => m.br !== 'F');
    if (!b.qual || !b.qual.all) b.qual = guessQual(b);
    b.matches.push(...Bracket.finalsMatches(b.qual, dbl));
    b.fCols = dbl ? [['F1', 'F2']] : [['F1']];
  });
}

// 以前の形式（tournaments.json）を取り込む
async function importOldJson(file) {
  if (!file) return;
  let j; try { j = JSON.parse(await new Response(file).text()); } catch (e) { return toast('読み込めませんでした（JSONではありません）', 5000); }
  if (!j || !j.classes) return toast('トーナメント表のデータではありません（選んだファイル：' + file.name + '）', 6000);
  const had = hasAnyResults() || (S && (Object.keys(S.started || {}).length || Object.keys(S.tables || {}).length || Object.keys(S.finals || {}).length));
  const ok = await askOk('トーナメント表を取り込みます', h('div', null, h('p', null, j.classes.length + 'クラスを取り込み、確定済みの状態にします。'), h('p', { class: 'err' }, '現在のトーナメント（クラス・選手・組み合わせ）は初期化され、取り込んだ内容に置き換わります。' + (had ? '入力済みの結果・開始の記録もすべて消えます。' : '')), h('p', null, 'よろしいですか？')), '取り込む');
  if (!ok) return;
  if (had && !await askOk('本当に取り込みますか？', h('p', { class: 'err' }, '入力した結果はすべて消え、元に戻せません。'), 'YES, IMPORT', true)) return;
  await loadPrivate(); // 選手が入れ替わるので、前の選手の個人情報（生年月日・連絡先）も消す
  const done = await saveSetup((ed, pv) => {
    if (pv) pv.players = {};
    if (j.event && !ed.meta.name) { ed.meta.name = j.event.name; ed.meta.date = j.event.date; }
    if (j.teams) ed.meta.teams = j.teams; // チーム（組み合わせ変更のときの確認に使う）
    const players = [], byName = {};
    const pid = name => { if (!byName[name]) { const p = { id: 'p' + String(players.length + 1).padStart(4, '0'), name, kana: '', team: '' }; players.push(p); byName[name] = p; } return byName[name]; };
    ed.divisions = j.classes.map(c => {
      c.names.forEach(n => { const p = pid(n); if (c.kana && c.kana[n] && c.kana[n].length > p.kana.length) p.kana = c.kana[n]; if (c.team && c.team[n]) p.team = c.team[n]; });
      const b = clone(c); delete b.byId;
      if (!b.blocks) b.blocks = [{ name: '', P: b.P, wbCols: b.wbCols, lbCols: b.lbCols }];
      const title = c.title.replace(/（\d+名）$/, '');
      if (!catsOf(ed).some(x => x.group === c.group)) catsOf(ed).push({ group: c.group });
      return { id: c.id, group: c.group, hand: handNorm(c.hand), title, blocks: b.blocks.length, entrants: c.names.map(n => byName[n].id), bracket: b, fixed: true };
    });
    ed.players = players;
    if (typeof deFillTeams === 'function') deFillTeams(ed); // 所属チーム（チーム一覧から）
    ed.meta.categories = catsOf(ed).filter(x => ed.divisions.some(d => d.group === x.group));
    applyFinalsRule(ed);
  }, 'トーナメント表を取り込み（' + j.classes.length + 'クラス）');
  // 組み合わせが変わるので、結果・開始の記録・あとから追加した選手も消す
  if (done) { if (typeof kitReset === 'function') kitReset(); lsSet('deUndo_' + TID, ''); }
  if (done && typeof ciClear === 'function') await ciClear().catch(() => { }); // 選手の番号が変わるので、受付の記録も消す
  if (done && had) {
    Object.keys(localStorage).forEach(k => { if (k.startsWith('start_' + TID + '_')) lsSet(k, ''); });
    await run(api('reset', { confirm: 'RESET', msg: 'トーナメント表の取り込みに合わせて進行データを初期化' }), '結果を初期化しました');
  }
}
function hasAnyResults() { return S && (Object.keys(S.results).length || Object.keys(S.walkins).length); }

// ---------- タブ：選手登録 ----------
function age(birth) { if (!birth || !SETUP.meta.date) return ''; const d = SETUP.meta.date.replace(/\./g, '-'); const [y, m, dd] = birth.split('-').map(Number); const [Y, M, D] = d.split('-').map(Number); if (!y || !Y) return ''; return (Y - y - ((M < m || (M === m && D < dd)) ? 1 : 0)) + '歳'; }
let pView = 'class'; const pOpen = new Set();
function tabPlayers() {
  if (imp) return importView();
  if (PRIV && Date.now() - privAt > 60000) loadPrivate(true, true); else loadPrivate(); // 新しい申し込みは、ENTRIES を開いたときに裏で読み直す（1分ごと）
  const file = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.pdf', style: 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0', onchange: e => { const f = e.target.files[0]; e.target.value = ''; startImport(f); } });
  const pend = APPS.filter(a => a.st === 'new');
  const addCards = () => h('div', { class: 'big3 addc' }, file,
    h('button', { class: 'card2', onclick: () => importMenu(file) }, ej('IMPORT', 'エントリーデータの入ったファイルを読み込む'), h('span', { class: 'cd' }, 'Excel・CSV・PDF・Googleスプレッドシート')),
    h('button', { class: 'card2', onclick: () => editPlayer(null) }, ej('＋ ADD', '1人ずつ追加'), h('span', { class: 'cd' }, '名前を入力して登録（当日の追加もここ）')));
  if (isLocked()) return [playerList()];
  return [
    pend.length ? appsBox(pend) : null, // 確認待ちの申し込みがあるときだけ、一番上に出す
    secH('ADD PLAYERS', '選手を登録する'), addCards(),
    playerList(),
  ];
}
// 申し込みフォームの受付（OPEN/CLOSED）とURL
function entryFormBox() {
  const eon = !!SETUP.meta.entryOpen, u = siteBase() + 'entry.html?t=' + TID;
  return [secH('ENTRY FORM', '申し込みフォーム'),
    h('div', { class: 'box eform' }, h('div', { class: 'seg' }, h('button', { class: eon ? 'on' : '', onclick: () => !eon && setEntry(true) }, 'OPEN'), h('button', { class: eon ? '' : 'on', onclick: () => eon && setEntry(false) }, 'CLOSED')),
      h('a', { class: 'ulink', href: u, target: '_blank', rel: 'noopener' }, h('code', null, u.replace(/^https?:\/\//, ''))),
      h('button', { class: 'ib', onclick: () => copyText(u) }, 'COPY'), h('button', { class: 'ib', onclick: () => showQr('エントリーフォーム', u) }, 'QR'))];
}
const handEn = d => /レフト/.test(d.hand) ? 'LEFT' : /ライト/.test(d.hand) ? 'RIGHT' : d.hand;
// 出場のしかたの印：DOUBLE ENTRY＝同じ腕で2クラス以上／SPLIT＝左右でクラスが違う／LEFT ONLY・RIGHT ONLY＝片腕だけ
function pFlags(p) {
  const ds = SETUP.divisions.filter(d => d.entrants.includes(p.id));
  const L = ds.filter(d => /レフト/.test(d.hand)).map(d => d.group), R = ds.filter(d => /ライト/.test(d.hand)).map(d => d.group);
  const f = [];
  if (L.length > 1 || R.length > 1) f.push('W');
  if (L.length && R.length && (L.length !== R.length || L.some(g => !R.includes(g)))) f.push('S');
  if (L.length && !R.length) f.push('L'); else if (R.length && !L.length) f.push('R');
  return f;
}
const P_FLAG = { W: ['DOUBLE ENTRY', '同じ腕で2クラス以上'], S: ['SPLIT', '左右でクラスが違う'], L: ['LEFT ONLY', 'レフトだけ'], R: ['RIGHT ONLY', 'ライトだけ'] };
let pFlag = '';
function pMatch(p) { return (!pSearch || [p.name, p.kana, p.team, ...(p.sub || [])].some(x => (x || '').includes(pSearch))) && (!pFlag || pFlags(p).some(f => pFlag === 'ONE' ? f === 'L' || f === 'R' : f === pFlag)); }
// 印をタップ：その選手が出ているクラスを全部見せる
function pFlagPop(p) {
  const ds = leftFirst(SETUP.divisions.filter(d => d.entrants.includes(p.id)));
  return modal(close => [h('h3', null, p.name), h('div', { class: 'pfl' }, pFlags(p).map(f => h('span', { class: 'pfm f-' + f }, P_FLAG[f][0], h('small', null, P_FLAG[f][1])))),
    h('div', { class: 'list' }, ds.map(d => h('div', { class: 'it' }, h('div', null, h('b', null, d.group), h('div', { class: 't' }, d.hand + 'ハンド'))))),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { onclick: () => close() }, 'CLOSE'))]);
}
function pRow(p, cls) {
  const fl = pFlags(p);
  return h('div', { class: 'pr' + (isLocked() ? ' ro' : ''), role: 'button', tabindex: '0', onclick: () => isLocked() ? pFlagPop(p) : editPlayer(p) },
    h('span', { class: 'pn' }, h('b', null, p.name), p.kana ? h('small', null, p.kana) : null),
    h('span', { class: 'pt' }, h('span', { class: 'tm' }, p.team || '無所属'), fl.length ? h('span', { class: 'pfs', onclick: e => { e.stopPropagation(); pFlagPop(p); } }, fl.map(f => h('span', { class: 'pfm f-' + f }, P_FLAG[f][0]))) : null),
    (p.sub || []).length ? h('span', { class: 'pt' }, h('span', { class: 'tm' }, '練習：' + p.sub.join('、'))) : null,
    (p.avoid || []).length ? h('span', { class: 'pt av' }, h('span', { class: 'tm' }, '初戦で当てない：' + p.avoid.map(id => (playerById(id) || {}).name).filter(Boolean).join('、'))) : null, cls || null);
}
function playerList() {
  const divs = leftFirst(SETUP.divisions.slice()), nEnt = divs.reduce((t, d) => t + d.entrants.length, 0);
  const q = h('input', { type: 'search', placeholder: '名前・フリガナ・チームで探す', value: pSearch, oninput: e => { pSearch = e.target.value; const pos = e.target.selectionStart; render(true); const i = $('#psearch'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, id: 'psearch' });
  const vb = (k, en) => h('button', { class: pView === k ? 'on' : '', onclick: () => { pView = k; render(true); } }, en);
  const cnt = k => SETUP.players.filter(p => pFlags(p).some(f => k === 'ONE' ? f === 'L' || f === 'R' : f === k)).length;
  const fb = (k, mk, ja) => h('button', { class: 'pff' + (pFlag === k ? ' on' : ''), onclick: () => { pFlag = pFlag === k ? '' : k; render(true); } }, h('span', { class: 'pfm f-' + k }, mk), h('b', null, cnt(k)));
  const flt = h('div', { class: 'pfbar' }, fb('W', 'DOUBLE ENTRY', ''), fb('S', 'SPLIT', ''), fb('L', 'LEFT ONLY', ''), fb('R', 'RIGHT ONLY', ''));
  const bar = (...x) => [h('div', { class: 'pbar' }, q, h('div', { class: 'seg' }, vb('class', 'BY CLASS'), vb('all', 'ALL')), ...x), flt];
  const head = secH('PLAYERS', SETUP.players.length + '名・エントリー ' + nEnt + '件');
  if (!SETUP.players.length) return [head, h('div', { class: 'box muted' }, 'まだ選手がいません')];
  if (pView === 'all') {
    const list = SETUP.players.filter(pMatch).slice().sort((a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja'));
    const ent = p => { const g = {}; divs.filter(d => d.entrants.includes(p.id)).forEach(d => { (g[d.group] = g[d.group] || []).push(d); });
      return h('span', { class: 'chips' }, Object.keys(g).map(k => h('span', { class: 'chip' + (g[k].every(d => d.fixed) ? ' fx' : '') }, k.replace('　', ' ') + '　' + g[k].map(d => handEn(d)[0]).join('・')))); };
    return [head, bar(), list.length ? h('div', { class: 'plist all' }, list.map(p => pRow(p, ent(p)))) : h('div', { class: 'box muted' }, '見つかりません')];
  }
  const by = id => playerById(id);
  const groups = divs.map(d => ({ k: d.id, d, ps: d.entrants.map(by).filter(Boolean) }));
  const none = SETUP.players.filter(p => !divs.some(d => d.entrants.includes(p.id)));
  if (none.length) groups.push({ k: '_none', ps: none });
  const allOpen = groups.every(g => pOpen.has(g.k));
  const tog = h('button', { class: 'ib', onclick: () => { if (allOpen) pOpen.clear(); else groups.forEach(g => pOpen.add(g.k)); render(true); } }, allOpen ? 'CLOSE ALL' : 'OPEN ALL');
  let lastG = '';
  const out = [];
  groups.forEach(g => {
    const ps = g.ps.filter(pMatch), narrow = pSearch || pFlag; if (narrow && !ps.length) return;
    const open = narrow ? true : pOpen.has(g.k);
    if (g.d && g.d.group !== lastG) { lastG = g.d.group; out.push(h('div', { class: 'pgrp' }, g.d.group)); }
    if (!g.d) out.push(h('div', { class: 'pgrp' }, 'クラス未登録'));
    out.push(h('div', { class: 'pcls' + (open ? ' open' : '') },
      h('button', { class: 'pch', onclick: () => { if (pSearch || pFlag) return; pOpen.has(g.k) ? pOpen.delete(g.k) : pOpen.add(g.k); render(true); } },
        h('span', { class: 'ar', 'aria-hidden': 'true' }, '▸'),
        h('span', { class: 'hn' }, g.d ? handEn(g.d) : 'NO CLASS', g.d ? h('small', null, g.d.hand + 'ハンド') : null),
        g.d && g.d.fixed ? h('span', { class: 'chip fx' }, '確定') : null,
        h('span', { class: 'cnt' }, (pSearch || pFlag ? ps.length + ' / ' : '') + g.ps.length, h('small', null, '名'))),
      open ? h('div', { class: 'plist' }, ps.map(p => pRow(p))) : null));
  });
  return [head, bar(pSearch || pFlag ? null : tog), out.length ? out : h('div', { class: 'box muted' }, '見つかりません')];
}
async function importMenu(file) {
  const it = (k, t, d) => h('button', { class: 'mi', onclick: () => { if (k === 'file') { close0(null); file.click(); } else close0(k); } }, h('b', null, t), h('span', { class: 'cd' }, d));
  let close0;
  const k = await modal(close => { close0 = close; return [h('h3', null, 'IMPORT'), h('div', { class: 'mlist' },
    it('file', 'ファイルを選ぶ', 'Excel・CSV・PDF'),
    it('url', 'Googleスプレッドシート', 'URLを貼る')),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { onclick: () => close(null) }, 'CLOSE'))]; });
  if (k === 'url') importFromUrl();
}
// 申し込みの確認
function appsBox(pend, bar) {
  const head = (n, extra) => secH('REQUESTS', '申し込みの確認待ち ' + n + '件', h('div', { class: 'row', style: 'margin:0 0 0 auto' }, extra || null, h('button', { class: 'ib', onclick: () => loadPrivate(true) }, 'REFRESH')));
  if (!PRIV) return h('div', { class: 'box muted' }, '申し込みを読み込み中…');
  if (!pend.length) return h('div', null, head(0), bar || null);
  const dup = a => SETUP.players.find(p => p.name.replace(/\s/g, '') === a.name.replace(/\s/g, ''));
  const all = h('button', { class: 'pri ib', onclick: async () => { if (await askOk('まとめて承認', h('p', null, pend.length + '件を承認して、選手として登録します。'), 'APPROVE')) approveApps(pend); } }, 'APPROVE ALL');
  return h('div', null, bar ? [head(pend.length), bar, h('div', { class: 'row', style: 'justify-content:flex-end' }, all)] : head(pend.length, all),
    h('div', { class: 'list' }, pend.map(a => h('div', { class: 'it' },
      h('div', null, h('b', null, a.name), h('span', { class: 'kn' }, '　' + a.kana), h('div', { class: 't' }, [a.team, a.birth ? a.birth + '（' + age(a.birth) + '）' : '', a.tel, a.mail].filter(Boolean).join('　') + '　受付 ' + new Date(a.ts).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })),
        h('div', { class: 'chips' }, a.entries.map(e => h('span', { class: 'chip' }, e.group + '　' + e.hand))), appSubs(a).length ? h('div', { class: 't' }, 'よく練習に行くチーム：' + appSubs(a).join('、')) : a.note ? h('div', { class: 't' }, '備考：' + a.note) : null,
        dup(a) ? h('div', { class: 'err' }, '同じ名前の選手が登録済みです（承認すると、その選手のエントリーに追加します）') : null),
      h('div', { class: 'row', style: 'margin:0' }, h('button', { class: 'danger', onclick: async () => { if (await askOk('申し込みを見送る', h('p', null, a.name + ' の申し込みを見送ります（登録しません）。'), '見送る')) saveSetup(() => { }, '申し込みを見送り：' + a.name, { appsDone: [{ id: a.id, st: 'ng' }] }); } }, '見送る'),
        h('button', { class: 'pri', onclick: () => approveApps([a]) }, 'APPROVE'))))));
}
// ---------- 確定済みのトーナメントに、あとから選手を入れる（空いている枠＝BYEに入る） ----------
function walkinOf(divId, name) { for (const k in S.walkins) if (k.startsWith(divId + '|') && S.walkins[k] === name) return k.split('|')[1]; return null; }
function openByes(divId) {
  const c = T.byId[divId]; if (!c || !S) return [];
  const R = RS[divId];
  return firstRoundIds(c).map(id => matchById(c, id)).filter(m => m.slots.some(x => x[0] === 'b') && !S.walkins[divId + '|' + m.id]).filter(m => {
    const nx = c.matches.find(x => x.slots.some(y => y[0] === 'w' && y[1] === m.id));
    return !nx || (R[nx.id].status !== 'done' && !tableOf(divId, nx.id));
  });
}
function pickBye(divId, team) {
  const c = T.byId[divId], list = openByes(divId);
  if (!list.length) return null;
  const tm = t => (t && t !== '無所属') ? t : '';
  const holderTeam = m => { const n = m.slots.find(x => x[0] === 'n'); return n ? tm((c.team && c.team[n[1]]) || (SETUP.players.find(pl => pl.name === n[1]) || {}).team) : ''; };
  return (list.find(m => !tm(team) || !sameTeam(holderTeam(m), team)) || list[0]).id;
}
// 確定済みのクラスへの追加は、DRAW の EDIT と同じ形にする：組み合わせの BYE 枠に入れて UPDATE（START後は入れない・CHANGED/REPRINT/記録/色分け）
function drawFree(divId) { const d = SETUP.divisions.find(x => x.id === divId); return d && d.bracket && typeof deOpenByes === 'function' && !deNoAdd(divId) ? (d.bracket.noBye ? 1 : deOpenByes(d).length) : 0; }
async function placeWalkins(items) {
  if (typeof deStart !== 'function') return;
  DE = null; deSwap = null; deStart(); const skip = [];
  items.forEach(it => {
    const d = deDiv(it.divId); if (!d || !d.bracket || (d.bracket.names || []).includes(it.name)) return;
    if (d.bracket.noBye) { // ツールで作った表：場所は抽選の決まりで選ぶ
      const q = DE.ed.players.find(x => x.name === it.name), mid = deSeat(d, it.name); if (!mid) { skip.push(deTitle(d)); return; }
      if (q && q.kana) { d.bracket.kana = d.bracket.kana || {}; d.bracket.kana[it.name] = q.kana; }
      deEv(d, { k: 'add', name: it.name, kana: (q && q.kana) || '' });
      deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + it.name + ' を追加（' + deMid(mid, d) + '）'); return;
    }
    const list = deNoAdd(d.id) ? [] : deOpenByes(d); if (!list.length) { skip.push(deTitle(d)); return; }
    const holder = m => (m.slots.find(x => x[0] === 'n') || [])[1];
    const m = list.find(x => !teamList(it.team).length || !sameTeam(deTeams(holder(x)).join('・'), it.team)) || list[0]; // 同じチームの選手とは1回戦で当てない
    const i = m.slots.findIndex(x => x[0] === 'b'), q = DE.ed.players.find(x => x.name === it.name);
    if (q && q.kana) { d.bracket.kana = d.bracket.kana || {}; d.bracket.kana[it.name] = q.kana; }
    deEv(d, { k: 'add', name: it.name, kana: (q && q.kana) || '' });
    deSet(d, m.id, i, ['n', it.name]); deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + it.name + ' を追加（' + deMid(m.id) + '）');
  });
  if (skip.length) toast('空いている枠がない（または試合が始まっている）ため入れられなかったクラス：' + skip.join('、'), 8000);
  let done = false;
  if (DE.ops.length) { await deUpdate(); done = !DE; }
  if (DE) { DE = null; deSwap = null; render(true); }
  return done; // UPDATE したか
}
async function removeWalkins(items) {
  for (const it of items) { const c = T.byId[it.divId]; await run(api('walkin', { c: it.divId, id: it.id, name: '', msg: shortTitle(c) + ' ' + it.id + '：' + it.name + ' を取り消し' })); }
}
function addEntry(ed, q, group, hand, pend) {
  const hands = hand === '両方' ? HANDS : [handNorm(hand)];
  if (!catsOf(ed).some(c => c.group === group)) catsOf(ed).push({ group });
  syncDivs(ed);
  hands.forEach(hd => {
    const d = ed.divisions.find(x => x.group === group && x.hand === hd);
    if (!d || d.entrants.includes(q.id)) return;
    if (!d.fixed) { d.entrants.push(q.id); d.bracket = null; return; }
    // 確定済み：空き枠があれば、あとから追加
    if (pend && drawFree(d.id) > pend.filter(x => x.divId === d.id).length) pend.push({ divId: d.id, name: q.name, team: q.team });
    else if (pend) pend.full.push(d.title);
  });
}
// 申し込みの「よく練習に行くチーム」（備考の欄で届く。entry.html の send）
const APP_SUB = '練習：';
function appSubs(a) { const n = String(a.note || ''); return n.startsWith(APP_SUB) ? n.slice(APP_SUB.length).split('／').map(x => x.trim()).filter(Boolean) : []; }
async function approveApps(list) {
  const pend = []; pend.full = [];
  const ok = await saveSetup((ed, pv) => {
    list.forEach(a => {
      const nm = a.name.replace(/\s+/g, '');
      let disp = nm; if (!jpRe.test(nm) && a.kana && jpRe.test(a.kana)) disp = a.kana.replace(/\s/g, '');
      let q = ed.players.find(p => p.name === disp);
      if (!q) { q = { id: nextId(ed.players, 'p', 4), name: disp, kana: a.kana.replace(/\s/g, ''), team: a.team || '無所属', sub: appSubs(a) }; ed.players.push(q); }
      if (pv) pv.players[q.id] = Object.assign(pv.players[q.id] || {}, { birth: a.birth, fullName: a.name, app: a.id }, a.mail ? { zip: a.zip, addr: a.addr, tel: a.tel, mail: a.mail } : {});
      a.entries.forEach(e => addEntry(ed, q, e.group, e.hand, pend));
    });
  }, '申し込みを承認（' + list.length + '件）', { appsDone: list.map(a => ({ id: a.id, st: 'ok' })) });
  if (ok && pend.length) await placeWalkins(pend);
  if (pend.full.length) toast('空き枠がないため入れられなかったクラス：' + [...new Set(pend.full)].join('、'), 8000);
}
// よく練習に行くチーム：1つずつ入れる欄（＋ADDで増やす）
function subTeamInputs(list, dl) {
  const el = h('div', { class: 'subt' }), rows = h('div'), add = v => { const i = h('input', { type: 'text', value: v || '', list: dl }); const r = h('div', { class: 'subr' }, i, h('button', { type: 'button', class: 'ib', 'aria-label': '消す', onclick: () => r.remove() }, '×')); rows.append(r); return i; };
  list.forEach(add);
  el.append(rows, h('button', { type: 'button', class: 'ib', onclick: () => add('').focus() }, '＋ADD'));
  return { el, get: () => [...new Set([...rows.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean))] };
}
// 初戦で当てない選手：選ぶと札が増える（同じクラスの選手を先に出す）
function avoidPicker(p) {
  const ids = (p.avoid || []).filter(id => playerById(id)), chips = h('div', { class: 'avc' }), srt = l => l.slice().sort((a, b) => (a.kana || a.name).localeCompare(b.kana || b.name, 'ja'));
  const mine = SETUP.divisions.filter(d => d.entrants.includes(p.id)), same = new Set(mine.flatMap(d => d.entrants)), all = SETUP.players.filter(x => x.id !== p.id);
  const sel = h('select', { style: 'width:100%' }), val = h('input', { type: 'text', hidden: true });
  const paint = () => {
    val.value = ids.join(',');
    chips.replaceChildren(...ids.map(id => h('span', { class: 'chip' }, playerById(id).name, h('button', { type: 'button', 'aria-label': '外す', onclick: () => { ids.splice(ids.indexOf(id), 1); paint(); } }, '×'))));
    const opt = l => srt(l).filter(x => !ids.includes(x.id)).map(x => h('option', { value: x.id }, x.name + (x.kana ? '（' + x.kana + '）' : '')));
    const a = opt(all.filter(x => same.has(x.id))), b = opt(all.filter(x => !same.has(x.id)));
    sel.replaceChildren(h('option', { value: '' }, '選手を選ぶ'), ...[a.length ? h('optgroup', { label: '同じクラスの選手' }, a) : null, b.length ? h('optgroup', { label: 'ほかの選手' }, b) : null].filter(Boolean)); sel.value = '';
  };
  sel.addEventListener('change', () => { if (sel.value) { ids.push(sel.value); paint(); } }); paint();
  return { el: h('div', null, chips, sel, val), get: () => ids.slice() };
}
async function editPlayer(p) {
  const isNew = !p; p = p ? clone(p) : { id: '', name: '', kana: '', team: '' };
  const pv0 = (PRIV && PRIV.players[p.id]) || {};
  const divs = SETUP.divisions;
  const cur = new Set(divs.filter(d => d.entrants.includes(p.id)).map(d => d.id));
  const inUse = divs.filter(d => d.fixed && cur.has(d.id));
  const wk = d => walkinOf(d.id, p.name);           // あとから追加した分（その試合の番号）
  const wkPlayed = d => { const id = wk(d); return id && RS[d.id] && RS[d.id][id] && RS[d.id][id].status === 'done'; };
  const fixedOrig = inUse.filter(d => !wk(d));       // 最初から表にいる分（外せない）
  const res = await modal(close => {
    const nm = h('input', { type: 'text', value: p.name, placeholder: '氏名（表に出る表記）', style: 'width:100%', disabled: inUse.length > 0 });
    const kn = h('input', { type: 'text', value: p.kana, placeholder: 'フリガナ', style: 'width:100%' });
    const bd = h('input', { type: 'date', value: pv0.birth || '', style: 'width:100%' });
    const names = [...new Set(SETUP.players.flatMap(x => [teamMain(x), ...teamSubs(x)]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ja'));
    const dl = h('datalist', { id: 'teamdl' }, names.map(n => h('option', { value: n })));
    const tm = h('input', { type: 'text', value: teamMain(p), list: 'teamdl', placeholder: 'なければ空欄', style: 'width:100%' });
    const subs = subTeamInputs(teamSubs(p), 'teamdl'), av = avoidPicker(p);
    const cats = catsOf();
    const boxes = [];
    const rows = cats.map(c => h('div', { class: 'row' }, h('span', { style: 'min-width:150px' }, c.group), HANDS.map(hd => { const d = divs.find(x => x.group === c.group && x.hand === hd); if (!d) return null; const has = cur.has(d.id), free = d.fixed && !has ? drawFree(d.id) : 0;
      const dis = d.fixed && (has ? (!wk(d) || wkPlayed(d)) : free === 0);
      const note = !d.fixed ? '' : has ? (wk(d) ? '（追加・' + wk(d) + '）' : '（確定）') : (free ? '（確定・空き' + free + '）' : typeof deNoAdd === 'function' && deNoAdd(d.id) ? '（開始済み）' : '（確定・空きなし）');
      const cb = h('input', { type: 'checkbox', checked: has, disabled: dis, 'data-id': d.id }); boxes.push(cb); return h('label', { class: 'ck' }, cb, hd + note); })));
    return [h('h3', null, isNew ? '選手を追加' : '選手を編集'), h('div', { class: 'muted' }, '氏名'), nm, inUse.length ? h('div', { class: 'muted' }, '確定済みのクラスに出ているため、氏名は変えられません。') : null,
      h('div', { class: 'muted' }, 'フリガナ'), kn, h('div', { class: 'muted' }, '生年月日（管理者だけが見られます）'), bd, dl, h('div', { class: 'sec-h' }, '所属チーム'), tm, h('div', { class: 'sec-h' }, 'よく練習に行くチーム'), subs.el, h('div', { class: 'sec-h' }, '初戦で当てない選手'), av.el,
      pv0.mail ? h('div', { class: 'box muted', style: 'margin-top:8px;line-height:1.7' }, '〒' + (pv0.zip || '') + '　' + (pv0.addr || ''), h('br'), (pv0.tel || '') + '　' + pv0.mail) : null,
      h('div', { class: 'sec-h' }, '出場するクラス・階級と左右'), cats.length ? h('div', null, rows) : h('div', { class: 'muted' }, '先に「大会設定」でクラス・階級を登録してください。'),
      divs.some(d => d.fixed) ? h('div', { class: 'muted' }, 'トーナメント確定後のクラスに入れると、空いている枠（BYE）に自動で入ります。') : null,
      h('div', { class: 'row', style: 'margin-top:12px' },
        h('button', { class: 'pri', onclick: () => close({ name: nm.value.trim().replace(/\s+/g, ''), kana: kn.value.trim().replace(/\s/g, ''), birth: bd.value, team: tm.value.trim() || '無所属', sub: subs.get(), avoid: av.get(), divs: boxes.filter(i => i.checked).map(i => i.dataset.id) }) }, 'SAVE'),
        h('button', { onclick: () => close(null) }, 'CANCEL'),
        !isNew ? h('button', { class: 'danger', onclick: () => close({ del: true }), style: 'margin-left:auto' }, 'DELETE') : null)];
  });
  if (!res) return;
  if (res.del) {
    if (fixedOrig.length || inUse.some(wkPlayed)) return toast('確定済みのトーナメントで試合がある（または終わった）ため削除できません', 5000);
    // 欠場（締切後のキャンセルも）は CHANGES の一覧に残す（登録ミスなどは残さない）
    const how = await modal(close => { const rs = ['absent', 'none'].map((k, j) => h('input', { type: 'radio', name: 'delk', value: k, checked: !j }));
      return [h('h3', null, '選手を削除します'), h('p', null, p.name + ' を削除します。'),
        h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('label', { class: 'ck' }, rs[0], ej('ABSENT', '欠場として一覧に残す')), h('label', { class: 'ck' }, rs[1], ej('DELETE ONLY', '残さない（登録ミスなど）'))),
        h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'pri', onclick: () => close(rs.find(r => r.checked).value) }, 'DELETE'), h('button', { onclick: () => close(null) }, 'CANCEL'))]; });
    if (!how) return;
    await removeWalkins(inUse.map(d => ({ divId: d.id, id: wk(d), name: p.name })));
    return saveSetup((ed, pv) => { if (how === 'absent') ed.divisions.forEach(d => { if (d.entrants.includes(p.id)) (d.events = d.events || []).push({ t: Date.now(), k: 'absent', name: p.name, kana: p.kana || '' }); }); ed.players = ed.players.filter(x => x.id !== p.id); if (pv) delete pv.players[p.id]; ed.divisions.forEach(d => { if (d.entrants.includes(p.id)) { d.entrants = d.entrants.filter(x => x !== p.id); d.bracket = null; } }); }, '選手を削除：' + p.name);
  }
  if (!res.name) return toast('氏名を入れてください');
  if (SETUP.players.some(x => x.name === res.name && x.id !== p.id)) return toast('同じ氏名の選手がいます。区別できる表記にしてください', 5000);
  const addFixed = divs.filter(d => d.fixed && !cur.has(d.id) && res.divs.includes(d.id));
  const remFixed = divs.filter(d => d.fixed && cur.has(d.id) && !res.divs.includes(d.id) && wk(d) && !wkPlayed(d));
  const nameNow = inUse.length ? p.name : res.name;
  const ok = await saveSetup((ed, pv) => {
    let q = ed.players.find(x => x.id === p.id);
    if (!q) { q = { id: nextId(ed.players, 'p', 4) }; ed.players.push(q); }
    if (!inUse.length) q.name = res.name; q.kana = res.kana; q.team = res.team; q.sub = res.sub;
    // 「初戦で当てない」は2人の両方に残す
    q.avoid = res.avoid; ed.players.forEach(x => { if (x === q) return; const on = res.avoid.includes(x.id), l = (x.avoid || []).filter(i => i !== q.id); if (on) l.push(q.id); if (l.length) x.avoid = l; else delete x.avoid; });
    if (pv) pv.players[q.id] = Object.assign(pv.players[q.id] || {}, { birth: res.birth });
    ed.divisions.forEach(d => {
      if (d.fixed) {
        if (remFixed.some(x => x.id === d.id)) d.entrants = d.entrants.filter(x => x !== q.id);
        return;
      }
      const want = res.divs.includes(d.id), has = d.entrants.includes(q.id);
      if (want && !has) { d.entrants.push(q.id); d.bracket = null; }
      if (!want && has) { d.entrants = d.entrants.filter(x => x !== q.id); d.bracket = null; }
      if (d.bracket && d.entrants.includes(q.id)) d.bracket = null; // 名前などが変わったら作り直し
    });
  }, (isNew ? '選手を追加：' : '選手を編集：') + res.name);
  if (!ok) return;
  if (remFixed.length) await removeWalkins(remFixed.map(d => ({ divId: d.id, id: wk(d), name: p.name })));
  if (addFixed.length && !await placeWalkins(addFixed.map(d => ({ divId: d.id, name: nameNow, team: res.team }))) && isNew && res.divs.every(id => addFixed.some(d => d.id === id))) {
    // 新しく登録した選手を、確定済みのクラスに入れなかった（UPDATE を CANCEL など）ときは、登録も取り消して何も残さない
    await saveSetup((ed, pv) => { const q = ed.players.find(x => x.name === nameNow && !ed.divisions.some(d => d.entrants.includes(x.id))); if (!q) return; ed.players = ed.players.filter(x => x !== q); if (pv) delete pv.players[q.id]; }, '選手の追加を取り消し：' + nameNow);
  }
}
// ---------- ファイルの読み込み ----------
function normHand(v) {
  v = String(v || '').trim();
  if (!v) return [];
  if (/両|左右|ＲＬ|RL|LR|both/i.test(v)) return ['レフト', 'ライト'];
  const out = [];
  if (/左|レフト|^L$|left/i.test(v)) out.push('レフト');
  if (/右|ライト|^R$|right/i.test(v)) out.push('ライト');
  return out;
}
function normDate(v) {
  v = String(v || '').trim(); if (!v) return '';
  if (/^\d{5}$/.test(v)) { const d = new Date(Math.round((+v - 25569) * 86400000)); return d.toISOString().slice(0, 10); } // Excelの日付の数値
  const m = v.replace(/[年月\/\.]/g, '-').replace(/日/, '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  const u = v.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})$/); // 月/日/年 の形（Excelの表示）
  if (u) { let y = +u[3]; if (y < 100) y += y > 30 ? 1900 : 2000; return y + '-' + u[1].padStart(2, '0') + '-' + u[2].padStart(2, '0'); }
  return v;
}
const isOn = v => { v = String(v == null ? '' : v).trim(); return !!v && !/^(0|false|×|✕|x|-|―|なし|無)$/i.test(v); };
async function startImport(file, url) {
  if (!file && !url) return;
  try {
    const wb = await withBusy(() => url ? XL.readUrl(url) : XL.read(file));
    if (!wb.SheetNames.length) throw new Error('シートが見つかりません');
    imp = { file: url ? 'スプレッドシート' : file.name, wb, sheet: wb.SheetNames[0], hdr: 0, map: {}, mode: 'add', defHands: ['レフト', 'ライト'] };
    loadSheet(); render(true);
  } catch (e) { toast('読み込めませんでした：' + e.message, 7000); }
}
async function importFromUrl() {
  const u = await askText('Googleスプレッドシート', 'URLを貼り付けてください（共有は「リンクを知っている全員」）');
  if (u) startImport(null, u);
}
function loadSheet() {
  imp.rows = (imp.wb.rows[imp.sheet] || []).filter(r => r.some(c => String(c).trim()));
  // 見出しの行を探す（「名前」「氏名」がある行）
  const hi = imp.rows.findIndex(r => r.some(c => /氏名|名前|選手名|なまえ/.test(String(c))));
  imp.hdr = hi >= 0 ? hi : 0;
  findSections();
  guessMap();
}
// 表が「クラス名の見出し → 見出しの行 → 選手」の形でいくつも並んでいるとき、各選手の上の見出し（クラス名）を覚える
function findSections() {
  const rows = imp.rows, H = rows[imp.hdr] || [];
  const hn = H.findIndex(c => /氏名|名前|選手名|なまえ/.test(String(c)));
  if (hn < 0) { imp.sec = null; return; }
  const hv = String(H[hn]).replace(/\s/g, ''), one = r => r.filter(c => String(c).trim()).length === 1;
  const reps = rows.map((r, i) => i >= imp.hdr && String(r[hn] == null ? '' : r[hn]).replace(/\s/g, '') === hv ? i : -1).filter(i => i >= 0);
  imp.sec = null;
  if (reps.length < 2) return;
  const sec = []; let cur = '';
  rows.forEach((r, i) => {
    if (reps.includes(i + 1) && one(r)) cur = String(r.find(c => String(c).trim())).trim();
    sec[i] = cur;
  });
  if (reps.some(i => sec[i])) imp.sec = sec;
}
// 見出し（例：ノービスライトハンド70㎏以下級（28名））から、クラス・階級と左右を取り出す
function secParse(t) {
  t = String(t || '').replace(/[（(]\s*\d+\s*名\s*[)）]/g, '');
  const hands = normHand((t.match(/ライト|レフト|右|左/g) || []).join(''));
  let g = t.replace(/[（(]\s*(ライト|レフト)(ハンド)?\s*[)）]/g, '').replace(/(ライト|レフト)(ハンド)?/g, '').replace(/㎏|ｋｇ|KG/g, 'kg').replace(/[（()）]/g, '').trim();
  g = g.replace(/^ノービス/, 'NOVICE').replace(/^(女子クラス|女子)/, 'WOMEN').replace(/([^\d\s　.])\s*(\d+(\.\d+)?kg)/, '$1　$2').replace(/\s+/g, '　');
  return { group: g, hands };
}
function guessMap() {
  const H = (imp.rows[imp.hdr] || []).map(x => String(x).trim());
  const find = re => H.findIndex(x => re.test(x));
  const m = { name: find(/^(氏名|名前|選手名|お名前|なまえ)/), kana: find(/フリガナ|ふりがな|カナ|読み/), team: H.findIndex(x => /チーム|所属|ジム|団体/.test(x) && !/練習/.test(x)), sub: find(/練習/), birth: find(/生年月日|誕生日|生まれ/),
    cls: find(/クラス|カテゴリ|部門|種目/), wt: find(/階級|体重/), hand: find(/左右|利き|右.*左|左.*右|^手|レフト.*ライト|ライト.*レフト/), left: -1, right: -1 };
  if (m.name < 0) m.name = find(/名/);
  if (m.kana === m.name) m.kana = -1;
  // 「レフト」「ライト」が別々の列（クラス名が入る・○が入る）になっている形
  const l = find(/^(レフト|左|左手|左腕)/), r = find(/^(ライト|右|右手|右腕)/);
  if (l >= 0 && r >= 0 && l !== r) { m.left = l; m.right = r; if (m.hand === l || m.hand === r) m.hand = -1; }
  if (imp.sec && m.cls < 0 && m.wt < 0) m.cls = -2;
  imp.map = m;
}
// 読み込み結果を計算する
function importPlan() {
  const m = imp.map, rows = imp.rows.slice(imp.hdr + 1);
  const cell = (r, i) => i >= 0 ? String(r[i] == null ? '' : r[i]).trim().replace(/\s+/g, ' ') : '';
  const out = { players: [], entries: [], warn: [] };
  const seen = {};
  const hName = cell(imp.rows[imp.hdr] || [], m.name);
  rows.forEach((r, ri) => {
    let name = cell(r, m.name); if (!name || (hName && name === hName)) return;
    const sp = m.cls === -2 && imp.sec ? secParse(imp.sec[ri + imp.hdr + 1]) : null;
    const kana = cell(r, m.kana).replace(/\s/g, '');
    let disp = name.replace(/\s+/g, '');
    if (!jpRe.test(name) && kana && jpRe.test(kana)) disp = kana; // 日本語以外の名前は、フリガナの表記を使う
    if (disp.length > 10) out.warn.push('名前が長い：' + disp + '（あとで「選手登録」で短くできます）');
    const team = cell(r, m.team) || '無所属', sub = m.sub >= 0 ? teamList(cell(r, m.sub)) : null;
    const birth = normDate(cell(r, m.birth));
    let group = [sp ? sp.group : cell(r, m.cls), cell(r, m.wt)].filter(Boolean).join('　').replace(/ /g, '　');
    let hands = [];
    if (m.left >= 0 || m.right >= 0) {
      // レフト・ライト別の列：中身がクラス名ならそのクラス、○などなら「クラス」列のクラス
      [['レフト', m.left], ['ライト', m.right]].forEach(([hd, i]) => {
        const v = cell(r, i); if (!isOn(v)) return;
        const g = /^(○|〇|◯|●|✓|✔|1|あり|有|出場|true|yes|y)$/i.test(v) ? group : [v, group && !v.includes(group) ? '' : ''].join('');
        out.entries.push({ key: disp, group: (g || group || '（クラス未設定）').replace(/ /g, '　'), hand: hd });
      });
    } else {
      hands = m.hand >= 0 ? normHand(cell(r, m.hand)) : sp && sp.hands.length ? sp.hands : imp.defHands;
      if (m.hand >= 0 && !hands.length && cell(r, m.hand)) out.warn.push((ri + imp.hdr + 2) + '行目：左右が読めません「' + cell(r, m.hand) + '」');
      hands.forEach(hd => out.entries.push({ key: disp, group: group || '（クラス未設定）', hand: hd }));
    }
    if (!seen[disp]) { seen[disp] = Object.assign({ name: disp, kana, team, birth }, sub ? { sub } : {}); out.players.push(seen[disp]); }
    else { if (kana && !seen[disp].kana) seen[disp].kana = kana; if (birth && !seen[disp].birth) seen[disp].birth = birth; }
  });
  // 同じ選手・同じクラスの重複を除く
  const k = new Set(); out.entries = out.entries.filter(e => { const s = e.key + '|' + e.group + '|' + e.hand; if (k.has(s)) return false; k.add(s); return true; });
  return out;
}
function importView() {
  const H = (imp.rows[imp.hdr] || []).map((x, i) => String(x).trim() || ('列' + (i + 1)));
  const body = imp.rows.slice(imp.hdr + 1);
  // 選んだ列の中身の例（最初に値が入っている行）
  const sample = key => {
    const i = imp.map[key];
    if (i === -2) { const t = (imp.sec || []).find(Boolean); return t || ''; }
    if (i == null || i < 0) return '';
    const r = body.find(r => String(r[i] == null ? '' : r[i]).trim() && String(r[i]).trim() !== H[i]);
    return r ? String(r[i]).trim().slice(0, 24) : '';
  };
  const colSel = (key, label) => {
    const s = h('select', { onchange: e => { imp.map[key] = +e.target.value; render(true); } }, h('option', { value: -1 }, '（なし）'), key === 'cls' && imp.sec ? h('option', { value: -2, selected: imp.map.cls === -2 }, '表の上のクラス名') : null, H.map((x, i) => h('option', { value: i, selected: imp.map[key] === i }, x)));
    const ex = sample(key);
    return h('div', { class: 'mrow' }, h('b', null, label), s, h('span', { class: 'muted ex' }, ex ? '例：' + ex : ''));
  };
  const plan = importPlan();
  const groups = {};
  plan.entries.forEach(e => { const t = e.group + '　' + e.hand; groups[t] = (groups[t] || 0) + 1; });
  const shSel = h('select', { onchange: e => { imp.sheet = e.target.value; loadSheet(); render(true); } }, imp.wb.SheetNames.map(n => h('option', { value: n, selected: n === imp.sheet }, n)));
  const hdrSel = h('select', { onchange: e => { imp.hdr = +e.target.value; guessMap(); render(true); } }, imp.rows.slice(0, 15).map((r, i) => h('option', { value: i, selected: i === imp.hdr }, (i + 1) + '行目：' + r.filter(Boolean).slice(0, 4).join(' / '))));
  const sepMode = imp.map.left >= 0 || imp.map.right >= 0;
  const bad = !plan.players.length || imp.map.name < 0;
  return [
    secH('IMPORT', imp.file),
    h('div', { class: 'box' },
      h('div', { class: 'isum' }, h('div', null, h('b', null, plan.players.length), h('span', null, '選手')), h('div', null, h('b', null, plan.entries.length), h('span', null, 'エントリー')), h('div', null, h('b', null, Object.keys(groups).length), h('span', null, 'クラス'))),
      bad ? h('p', { class: 'err' }, '選手が読み取れませんでした。下の「読み取りを直す」で「氏名」の列を選んでください。') : null,
      h('div', { class: 'glist' }, Object.keys(groups).map(g => h('div', null, h('span', null, g), h('b', null, groups[g] + '名')))),
      plan.warn.length ? h('details', null, h('summary', { class: 'err' }, '確認が必要な点 ' + plan.warn.length + '件'), h('ul', null, plan.warn.map(w => h('li', { class: 'muted' }, w)))) : null,
      plan.players.length ? h('div', { class: 'muted', style: 'margin-top:8px' }, '最初の選手：' + plan.players.slice(0, 3).map(p => p.name + (p.kana ? '（' + p.kana + '）' : '')).join('、') + (plan.players.length > 3 ? ' ほか' : '')) : null),
    h('div', { class: 'box' },
      h('label', { class: 'row rad' }, h('input', { type: 'radio', name: 'impmode', checked: imp.mode === 'add', onchange: () => { imp.mode = 'add'; } }), h('span', null, h('b', null, '今の選手に追加する'), h('small', null, '同じ名前の選手は1人にまとめます'))),
      h('label', { class: 'row rad' }, h('input', { type: 'radio', name: 'impmode', checked: imp.mode === 'replace', onchange: () => { imp.mode = 'replace'; } }), h('span', null, h('b', null, '全部入れ替える'), h('small', null, '今の選手を消して、この内容にします（組み合わせ確定済みのクラスは残します）')))),
    h('div', { class: 'row' }, h('button', { class: 'pri', disabled: bad, onclick: () => doImport(plan) }, 'REGISTER'), h('button', { onclick: () => { imp = null; render(true); } }, 'CANCEL')),
    h('details', { class: 'box fix', open: bad }, h('summary', null, '読み取りを直す（人数やクラスが違うとき）'),
      imp.wb.SheetNames.length > 1 ? h('div', { class: 'mrow' }, h('b', null, 'シート'), shSel, h('span')) : null,
      h('div', { class: 'mrow' }, h('b', null, '見出しの行'), hdrSel, h('span')),
      colSel('name', '氏名'), colSel('kana', 'フリガナ'), colSel('birth', '生年月日'), colSel('team', '所属チーム'), colSel('sub', '練習に行くチーム'), colSel('cls', 'クラス'), colSel('wt', '階級'),
      colSel('hand', '左右'), colSel('left', 'レフトの列'), colSel('right', 'ライトの列'),
      !sepMode && imp.map.hand < 0 && imp.map.cls !== -2 ? h('div', { class: 'mrow' }, h('b', null, '左右の列がないとき'),
        h('select', { onchange: e => { imp.defHands = JSON.parse(e.target.value); render(true); } }, [['["レフト","ライト"]', '全員 両方'], ['["ライト"]', '全員 ライトだけ'], ['["レフト"]', '全員 レフトだけ']].map(([v, l]) => h('option', { value: v, selected: JSON.stringify(imp.defHands) === v }, l))), h('span')) : null),
  ];
}
async function doImport(plan) {
  const mode = imp.mode;
  imp = null;
  await saveSetup((ed, pv) => {
    if (mode === 'replace') {
      const keepDiv = ed.divisions.filter(d => d.fixed);
      const keepP = new Set(keepDiv.flatMap(d => d.entrants));
      ed.players = ed.players.filter(p => keepP.has(p.id));
      ed.divisions = keepDiv;
    }
    const byName = {}; ed.players.forEach(p => byName[p.name] = p);
    plan.players.forEach(p => {
      let q = byName[p.name];
      if (!q) { q = { id: nextId(ed.players, 'p', 4), name: p.name, kana: p.kana, team: p.team }; ed.players.push(q); byName[p.name] = q; }
      if (p.sub) q.sub = p.sub;
      else { if (p.kana) q.kana = p.kana; if (p.team) q.team = p.team; }
      if (pv && p.birth) pv.players[q.id] = Object.assign(pv.players[q.id] || {}, { birth: p.birth });
    });
    // 大会設定にないクラス・階級は追加する
    // クラスの並び：NOVICE→C→B→A→S→WOMEN→その他
    const rank = g => { const s = g.toUpperCase(); const order = ['NOVICE', 'ノービス', 'C', 'B', 'A', 'S', 'WOMEN', '女子']; for (let i = 0; i < order.length; i++) { const o = order[i]; if (s.startsWith(o + 'クラス') || s.startsWith(o + '　') || s.startsWith(o + ' ') || s === o || (o.length > 1 && s.startsWith(o))) return i; } return 50; };
    const newCats = [...new Set(plan.entries.map(e => e.group))].filter(g => !catsOf(ed).some(c => c.group === g));
    newCats.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'ja', { numeric: true })).forEach(g => catsOf(ed).push({ group: g }));
    plan.entries.forEach(e => {
      let d = ed.divisions.find(x => x.group === e.group && x.hand === e.hand);
      if (!d) { d = { id: nextId(ed.divisions, 'c', 2), group: e.group, hand: e.hand, blocks: 1, entrants: [], bracket: null, fixed: false }; d.title = divTitle(d); ed.divisions.push(d); }
      if (d.fixed) return;
      const p = byName[e.key];
      if (!d.entrants.includes(p.id)) { d.entrants.push(p.id); d.bracket = null; }
    });
  }, 'ファイルから選手を登録（' + plan.players.length + '名）');
}

// ---------- タブ：トーナメント作成 ----------
function entrantsOf(d, ed) { return d.entrants.map(id => playerById(id, ed)).filter(Boolean).map(p => ({ name: p.name, kana: p.kana, team: p.team, info: drawInfo(p, (ed || SETUP).players) })); }
function otherHand(d, ed) { return (ed || SETUP).divisions.find(x => x.group === d.group && x.hand !== d.hand); }
function genOne(ed, d) {
  const o = otherHand(d, ed);
  // レフトを先に作る。ライトはレフトを見て配慮する
  const ref = d.hand === 'ライト' && o && o.bracket ? o.bracket : (d.hand !== 'ライト' && o && o.fixed && o.bracket ? o.bracket : null);
  d.bracket = Bracket.generate(d, entrantsOf(d, ed), ref, { doubleFinal: ed.meta.doubleFinal !== false });
}
function genMany(ed, ids) {
  const sel = ed.divisions.filter(d => ids.includes(d.id) && !d.fixed);
  sel.filter(d => d.hand !== 'ライト').forEach(d => genOne(ed, d));
  sel.filter(d => d.hand === 'ライト').forEach(d => genOne(ed, d));
}
function byeCount(b) { return b.matches.filter(m => m.br === 'W' && m.rnd === 1 && m.slots.some(x => x[0] === 'b')).length; }
function issues(d) {
  const out = [];
  if (!d.bracket) return out;
  const o = otherHand(d);
  if (o && o.bracket && d.hand === 'ライト') {
    const r = Bracket.checkLR(o.bracket, d.bracket);
    if (r.same.length) out.push('左右とも1回戦で対戦：' + r.same.join('、'));
    if (r.bothBye.length) { const minBye = Math.max(0, byeCount(o.bracket) + byeCount(d.bracket) - d.bracket.N); out.push('左右ともシード：' + r.bothBye.length + '名' + (r.bothBye.length <= minBye ? '（人数の都合で避けられない分です）' : '') + '　' + r.bothBye.slice(0, 6).join('、') + (r.bothBye.length > 6 ? ' ほか' : '')); }
  }
  if (d.bracket.noBye) { out.push(...Bracket.warns(d.bracket, n => drawInfo(SETUP.players.find(p => p.name === n) || { name: n }, SETUP.players))); return out; }
  const t = Bracket.checkTeam(d.bracket); if (t.length) out.push('同じチームが1回戦で対戦：' + t.join('、'));
  return out;
}
function tabBrackets() {
  if (preview) return previewView();
  const divs = SETUP.divisions;
  if (!divs.length) return [h('div', { class: 'big3' }, jsonBtn())];
  const notMade = divs.filter(d => !d.fixed && d.entrants.length >= 2);
  const target = divs.filter(d => d.fixed || d.entrants.length >= 2), nFix = divs.filter(d => d.fixed).length;
  const drafts = divs.filter(d => !d.fixed && d.bracket);
  if (isLocked()) return [secH('CLASSES', 'クラスごと'), h('div', null, divs.filter(d => d.bracket).map(d => h('div', { class: 'drow fx' }, h('div', { class: 'nm' }, h('b', null, d.title), h('div', { class: 't' }, d.entrants.length + '名')),
    h('span', { class: 'st fx' }, 'FIXED'), h('button', { class: 'main', onclick: () => { preview = d.id; swapSel = null; render(true); window.scrollTo(0, 0); } }, 'VIEW'))))];
  return [
    h('div', { class: 'box stat' }, h('b', { class: 'progn' }, nFix + ' / ' + target.length + ' FIXED'), h('div', { class: 'prog' }, h('i', { style: 'width:' + (target.length ? Math.round(nFix / target.length * 100) : 0) + '%' }))),
    h('div', { class: 'big3' },
      h('button', { class: 'pri', disabled: !notMade.length, onclick: async () => { if (await askOk('まとめて作成', h('p', null, '確定していない ' + notMade.length + ' クラスの組み合わせを作ります（作成済みのものも組み直します）。'), 'CREATE')) saveSetup(ed => genMany(ed, notMade.map(d => d.id)), 'トーナメントをまとめて作成'); } }, ej('CREATE ALL', '未確定をまとめて作る')),
      h('button', { disabled: !drafts.length, onclick: async () => { const ids = drafts.map(d => d.id); if (await askOk('まとめて確定', h('p', null, ids.length + ' クラスを確定します。申し込みの受付は停止します。'), 'FIX')) saveSetup(ed => { ed.divisions.forEach(d => { if (ids.includes(d.id)) d.fixed = true; }); ed.meta.entryOpen = false; }, 'トーナメントをまとめて確定（申し込みの受付を停止）'); } }, ej('FIX ALL', '作成済みをまとめて確定')),
      jsonBtn()),
    secH('CLASSES', 'クラスごと'),
    h('div', null, divs.map(d => {
      const st = d.fixed ? ['fx', 'FIXED'] : d.bracket ? ['mk', 'DRAFT'] : d.entrants.length < 2 ? ['no', '2名未満'] : ['no', 'NOT YET'];
      const iss = issues(d);
      const open = () => { preview = d.id; swapSel = null; render(true); window.scrollTo(0, 0); };
      const main = d.fixed ? h('button', { class: 'main', onclick: open }, 'EDIT')
        : d.bracket ? h('button', { class: 'main pri', onclick: open }, 'CHECK')
          : h('button', { class: 'main pri', disabled: d.entrants.length < 2, onclick: () => saveSetup(ed => genOne(ed, ed.divisions.find(y => y.id === d.id)), d.title + '：作成') }, 'CREATE');
      return h('div', { class: 'drow' + (d.fixed ? ' fx' : '') + (d.changes && d.changes.length ? ' chg' : '') },
        h('div', { class: 'nm' }, h('b', null, d.title), h('div', { class: 't' }, d.entrants.length + '名' + (d.bracket && d.bracket.blocks && d.bracket.blocks.length > 1 ? '・A/Bブロック' : d.blocks === 2 ? '・A/Bブロック' : ''), d.changes && d.changes.length ? h('span', { class: 'badge chg' }, 'CHANGED') : null, d.reprint ? h('span', { class: 'badge warn' }, 'REPRINT') : null),
          iss.map(x => h('div', { class: 'err' }, x))),
        h('span', { class: 'st ' + st[0] }, st[1]), main, h('button', { class: 'more', onclick: () => drawMenu(d) }, '⋯'));
    })),
  ];
}
// 作成済みのトーナメント表（tournaments.json）を取り込むボタン
function jsonBtn() {
  const f = h('input', { type: 'file', accept: '.json,application/json', style: 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0', onchange: async e => { const x = e.target.files[0]; e.target.value = ''; if (!x) return; toast('読み込み中…（' + x.name + '）'); try { await importOldJson(x); } catch (err) { toast('読み込めませんでした：' + err.message, 6000); } } });
  return h('label', { class: 'fbtn bigb' }, ej('LOAD JSON', '作成済みの表を読み込む'), f);
}
// クラスの「⋯」
async function drawMenu(d) {
  const k = await menu(d.title, [
    d.bracket && !d.fixed ? ['view', '表を見る・入れ替え'] : null,
    !d.fixed && d.bracket ? ['fix', '確定する（FIX）'] : null,
    !d.fixed && d.bracket ? ['redraw', '組み直す（RE-DRAW）', d.entrants.length < 2] : null,
    !d.fixed ? ['blocks', d.blocks === 2 ? '1ブロックにする' : 'A・Bの2ブロックにする'] : null,
    d.fixed ? ['unfix', '確定を解除', false, true] : null,
  ]);
  if (k === 'view') { preview = d.id; swapSel = null; render(true); window.scrollTo(0, 0); }
  if (k === 'fix') fixDiv(d);
  if (k === 'redraw' && await askOk('組み直します', h('p', null, d.title + ' の組み合わせを、もう一度作り直します。'), 'RE-DRAW')) saveSetup(ed => genOne(ed, ed.divisions.find(y => y.id === d.id)), d.title + '：組み直し');
  if (k === 'blocks') saveSetup(ed => { const x = ed.divisions.find(y => y.id === d.id); x.blocks = d.blocks === 2 ? 1 : 2; x.bracket = null; }, d.title + '：ブロック数を変更');
  if (k === 'unfix') {
    const warn = hasResults(d.id);
    if (await askOk('確定を解除', h('div', null, h('p', null, d.title + ' の確定を解除します。運営・一般ユーザーの画面から消えます。'), warn ? h('p', { class: 'err' }, 'このクラスには入力済みの結果があります。組み直すと結果が合わなくなります。') : null), 'UNFIX', true))
      saveSetup(ed => { ed.divisions.find(y => y.id === d.id).fixed = false; }, d.title + '：確定を解除');
  }
}
function fixDiv(d) { return saveSetup(ed => { ed.divisions.find(y => y.id === d.id).fixed = true; ed.meta.entryOpen = false; }, d.title + '：確定（申し込みの受付を停止）'); }
// 表の確認（1回戦の選手をタップして入れ替えられる）
function previewView() {
  const d = SETUP.divisions.find(x => x.id === preview);
  if (!d || !d.bracket) { preview = null; return tabBrackets(); }
  if (isLocked() && T.byId[d.id]) return [h('div', { class: 'row' }, h('button', { onclick: () => { preview = null; render(true); } }, '← 一覧に戻る'), h('b', null, d.title)), classView(T.byId[d.id], null)];
  if (d.fixed) return deView(d); // 確定済み：当日の組み合わせ変更（drawedit.js）
  const c = Object.assign({}, d.bracket, { id: '__pv', title: d.title + '（' + d.bracket.N + '名）', group: d.group, hand: d.hand });
  RS.__pv = resolve(c, normState({}));
  const iss = issues(d);
  const onclick = d.fixed ? null : (cc, m) => {
    const sl = slimOf(cc), sm = sl ? { id: dispId(cc, m.id), slots: m.br === 'W' ? m.slots.map(sl.via) : [] } : m;
    if (sl ? !sm.slots.some(s => s[0] === 'n') : !(m.br === 'W' && m.rnd === 1)) return toast('入れ替えは1回戦の選手だけです');
    pickSwap(d, sm);
  };
  return [h('div', { class: 'row' }, h('button', { onclick: () => { preview = null; swapSel = null; render(true); } }, '← 一覧に戻る'), h('b', null, d.title + '（' + d.bracket.N + '名）'), d.fixed ? h('span', { class: 'badge' }, '確定済み') : h('button', { class: 'pri', style: 'margin-left:auto', onclick: async () => { if (await fixDiv(d)) { preview = null; swapSel = null; render(true); } } }, 'FIX')),
    iss.map(x => h('div', { class: 'err' }, x)),
    d.fixed ? null : h('p', { class: 'muted' }, '1回戦のカードをタップすると、選手を入れ替えられます（1人目→2人目の順にタップ）。' + (swapSel ? '　選択中：' + swapSel.name : '')),
    classView(c, onclick ? { onclick } : null)];
}
async function pickSwap(d, m) {
  const names = m.slots.filter(s => s[0] === 'n').map(s => s[1]);
  const name = names.length === 1 ? names[0] : await modal(close => [h('h3', null, m.id + '：どちらの選手？'), names.map(n => h('div', { class: 'win-tap', onclick: () => close(n) }, h('div', { class: 'wn' }, n))), h('button', { onclick: () => close(null) }, 'CANCEL')]);
  if (!name) return;
  if (!swapSel) { swapSel = { name }; render(true); return; }
  if (swapSel.name === name) { swapSel = null; render(true); return; }
  const a = swapSel.name, b = name; swapSel = null;
  await saveSetup(ed => {
    const x = ed.divisions.find(y => y.id === d.id);
    x.bracket.matches.forEach(mm => { if (mm.br === 'W' && mm.rnd === 1) mm.slots.forEach(s => { if (s[0] === 'n') { if (s[1] === a) s[1] = b; else if (s[1] === b) s[1] = a; } }); });
  }, d.title + '：' + a + ' と ' + b + ' を入れ替え');
}

// ---------- タブ：公開（観客にどこまで見せるか・URL） ----------
let pubIdx = null;
function pubLevel() { const hid = pubIdx && pubIdx.hidden; return hid ? (SETUP.meta.test ? 'test' : 'hidden') : SETUP.meta.published ? 'live' : 'listed'; }
// 公開範囲の切り替え：大会名の横（ヘッダー）に常に出す
function pubLoad() { if (pubIdx || pubLoad.busy) return; pubLoad.busy = true; API.post('list', { pass: PASS }, { quiet: true }).then(j => { pubIdx = (j.tournaments || []).find(x => x.id === TID) || { hidden: false }; render(true); }).catch(() => { }).finally(() => { pubLoad.busy = false; }); }
function pubSwitch(on) {
  const hd = document.querySelector('header.top'); if (!hd) return;
  let el = hd.querySelector('.pubrow');
  if (!SETUP || (!on && !isLocked())) { if (el) el.remove(); return; }
  if (!on) { const nw = h('div', { class: 'pubrow' }, h('span', { class: 'lockb on' }, h('span', { class: 'li', 'aria-hidden': 'true' }, '🔒'), 'LOCKED')); if (el) el.replaceWith(nw); else hd.append(nw); return; } // スタッフ：ロック中の印だけ
  pubLoad();
  const lv = pubIdx ? pubLevel() : null;
  const b = (k, en) => h('button', { class: 'ps-' + k + (lv === k ? ' on' : ''), disabled: !lv, onclick: () => lv && lv !== k && setLevel(k) }, k === 'live' ? h('i', { 'aria-hidden': 'true' }) : null, en);
  const lk = isLocked();
  const lb = h('button', { class: 'lockb' + (lk ? ' on' : ''), onclick: toggleLock }, h('span', { class: 'li', 'aria-hidden': 'true' }, lk ? '🔒' : '🔓'), lk ? 'LOCKED' : 'UNLOCKED');
  const nw = h('div', { class: 'pubrow' }, h('div', { class: 'pubsw' }, b('hidden', 'HIDDEN'), b('listed', 'LISTED'), b('live', 'LIVE'), b('test', 'TEST')), lb);
  if (el) el.replaceWith(nw); else hd.append(nw);
}
// ロックの切り替え（運営だけ）：ロックはすぐ、解除は確認してから
async function toggleLock() {
  if (!isLocked()) return saveSetup(ed => { ed.meta.locked = true; }, '大会をロック');
  const ok = await modal(close => [h('h3', null, 'ロックを解除します'), h('p', null, '選手・組み合わせ・結果を、また変更できるようになります。'),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => close(true) }, 'OK'), h('button', { onclick: () => close(false) }, 'BACK'))]);
  if (ok) saveSetup(ed => { ed.meta.locked = false; }, '大会のロックを解除', { lockOk: true });
}
function linksBox() {
  const lv = pubIdx ? pubLevel() : null, base = siteBase();
  const urls = [['一般ユーザー用URL', base + '?t=' + TID], ['スタッフ用URL', base + 'login/' + (lv === 'test' ? '?t=' + TID : '')], ['会場モニター画面', base + 'display.html?t=' + TID]];
  return [secH('LINKS', 'URL・QRコード'), h('div', { class: 'box urls' }, urls.map(([l, u]) => urlRow(l, u)))];
}
function urlRow(l, u) {
  return h('div', { class: 'url' }, h('div', null, h('b', null, l), h('a', { class: 'ulink', href: u, target: '_blank', rel: 'noopener' }, h('code', null, u.replace(/^https?:\/\//, '')))),
    h('button', { class: 'ib', onclick: () => copyText(u) }, 'COPY'), h('button', { class: 'ib', onclick: () => showQr(l, u) }, 'QR'));
}
async function setEntry(v) {
  if (v && !catsOf().length) return toast('先に SETUP でクラス・階級を登録してください', 4000);
  if (!await askOk('申し込みフォーム', h('p', null, v ? '申し込みの受付を始めます。' : '申し込みの受付を止めます。'), 'OK')) return;
  await saveSetup(ed => { ed.meta.entryOpen = v; }, v ? '申し込みの受付を開始' : '申し込みの受付を停止');
}
async function setLevel(k) {
  const nm = { hidden: 'HIDDEN（大会一覧に出さない）', test: 'TEST（スタッフだけ入れる）', listed: 'LISTED（大会名だけ一覧に出す）', live: 'LIVE（トーナメント表と結果も見られる）' }[k];
  if (!await askOk('公開範囲を変更', h('p', null, nm + ' にします。'), 'OK')) return;
  const hid = k === 'hidden' || k === 'test', pub = k === 'live', tst = k === 'test';
  if (!!pubIdx.hidden !== hid) { const r = await run(API.post('updateIndex', { t: TID, pass: PASS, hidden: hid })); if (!r) return; pubIdx.hidden = hid; }
  if (!!SETUP.meta.published !== pub || !!SETUP.meta.test !== tst) { if (!await saveSetup(ed => { ed.meta.published = pub; ed.meta.test = tst; }, pub ? 'トーナメントを公開' : tst ? 'テスト用（スタッフだけ）に変更' : 'トーナメントを非公開に', { lockOk: true })) return; }
  toast('変更しました'); render(true);
}
function copyText(u) {
  const ok = () => toast('コピーしました');
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(u).then(ok, () => fallback());
  fallback();
  function fallback() { const t = h('textarea', { style: 'position:fixed;left:-9999px' }); t.value = u; document.body.append(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('コピーできませんでした'); } t.remove(); }
}
function showQr(label, u) {
  const q = qrcode(0, 'M'); q.addData(u); q.make();
  const svg = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  const box = h('div', { class: 'qrbig' }); box.innerHTML = svg;
  const save = () => { const a = h('a', { href: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), download: 'QR_' + TID + '_' + ({ '一般ユーザー用URL': 'view', '会場モニター画面': 'monitor', 'スタッフ用URL': 'login', 'エントリーフォーム': 'entry' }[label] || 'link') + '.svg' }); document.body.append(a); a.click(); a.remove(); };
  modal(close => [h('h3', null, label), box, h('div', { class: 'muted', style: 'word-break:break-all;text-align:center' }, u), h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: save }, 'SAVE'), h('button', { onclick: () => close(null) }, 'CLOSE'))]);
}

// ---------- タブ：結果・印刷 ----------
function tabOutputs() {
  const base = siteBase() + 'results.html?t=' + TID;
  const tile = (v, ic, en, ja) => h('a', { class: 'tile', href: base + '&view=' + v, target: '_blank', rel: 'noopener' }, h('div', { class: 'ic' }, ic), ej(en, ja), h('span', { class: 'go' }, 'OPEN ›'));
  return [h('div', { class: 'tiles' },
    tile('sheets', '🖨', 'BLANK SHEETS', '印刷用トーナメント表（A3）'),
    tile('sheets&filled=1', '🏆', 'RESULT SHEETS', '結果入りトーナメント表（A3）'),
    tile('official', '📋', 'OFFICIAL RESULTS', '成績表（本部提出用）'),
    tile('sns', '📷', 'INSTAGRAM', 'インスタ用の結果画像'))];
}

// ---------- 欠場・キャンセル・変更の一覧（CHANGES）----------
// 記録は各クラスの division.events。DRAW の EDIT（REMOVE・MOVE CLASS・ADD・EDIT NAME・SWAP）と、ENTRIES の選手削除で自動で残る。ここで手で足すこともできる
function evAll() {
  const out = []; (SETUP.divisions || []).forEach(d => (d.events || []).forEach(e => out.push(Object.assign({ div: d }, e, e.k === 'noshow' || e.k === 'cancel' ? { k: 'absent', k0: e.k } : {})))); // 古い種類（当日欠場・締切後キャンセル）も欠場にまとめる
  // MATCHES で W.O.（棄権・相手の不戦勝）にした試合も入れる
  if (S && S.results) Object.keys(S.results).forEach(k => { const x = S.results[k]; if (!x || !x.wo) return; const [cid, mid] = k.split('|'), d = (SETUP.divisions || []).find(y => y.id === cid), r = RS[cid] && RS[cid][mid];
    if (d && r && r.loser) out.push({ div: d, k: 'forfeit', name: r.loser, kana: kanaOf(T.byId[cid], r.loser), t: (x.t || 0) * 1000, wo: mid }); });
  return out.sort((a, b) => a.t - b.t);
}
function evTime(t) { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
function evDivTitle(id) { const d = (SETUP.divisions || []).find(x => x.id === id); return d ? d.title : ''; }
// 運営画面 EVENT DAY の CHANGES タブ：上に種類ごとの人数（タップで絞り込み）、下に新しい順の表
let evFilter = '';
const EV_GROUPS = [['absent', ['absent']], ['forfeit', ['forfeit']], ['move', ['move']], ['add', ['add']], ['other', ['rename', 'swap', 'pos']]];
function evGroup(k) { const g = EV_GROUPS.find(x => x[1].includes(k)); return g ? g[0] : 'other'; }
function evDetail(e) {
  if (e.k === 'move') return h('span', { class: 'ev-to' }, '→ ' + evDivTitle(e.to));
  if (e.wo) return 'W.O.（' + e.wo.replace(/^([AB])-/, '$1ブロック ') + '）';
  if (e.k === 'rename' && e.old) return e.old + ' → ' + e.name;
  if (e.k === 'swap' && e.with) return e.with + ' と入れ替え';
  if (e.k === 'pos' && e.at) return e.from + ' → ' + e.at;
  return '';
}
function tabChanges() {
  const all = evAll().reverse(), cnt = g => all.filter(e => evGroup(e.k) === g);
  const card = (g, en, ja) => { const xs = cnt(g), n = g === 'other' ? xs.length + '件' : new Set(xs.map(e => e.name + '|' + e.div.id)).size + '名';
    return h('button', { class: 'ev-card ev-' + g + (evFilter === g ? ' on' : '') + (evFilter && evFilter !== g ? ' dim' : ''), onclick: () => { evFilter = evFilter === g ? '' : g; render(true); } }, h('b', { class: 'ev-n' }, n), ej(en, ja)); };
  const list = evFilter ? all.filter(e => evGroup(e.k) === evFilter) : all;
  return [
    h('div', { class: 'ev-top' }, card('absent', 'ABSENT', '欠場'), card('forfeit', 'WITHDREW', '途中棄権'), card('move', 'CLASS CHANGE', 'クラス変更'), card('add', 'ADDED', '当日追加'), card('other', 'OTHER', '名前・位置')),
    isLocked() ? null : h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { class: 'ib', onclick: evAddRec }, '＋ ADD')),
    !list.length ? h('div', { class: 'box muted' }, 'まだありません') :
      h('div', { class: 'ev-tbl' }, h('div', { class: 'ev-tr ev-th' }, h('span', null, '日時'), h('span', null, '種類'), h('span', null, '選手'), h('span', null, 'クラス'), h('span', null, '内容')),
        list.map(e => { const g = evGroup(e.k), abs = EV_ABS.includes(e.k);
          return h('div', { class: 'ev-tr', onclick: () => isLocked() ? null : evEdit(e) }, h('span', { class: 'ev-tm' }, evTime(e.t)), h('span', null, h('span', { class: 'ev-b ev-' + g }, EV_KINDS[e.k][1])),
            h('span', { class: 'ev-pl' }, h('b', { class: abs ? 'stk' : '' }, e.name), e.kana ? h('small', null, e.kana) : null), h('span', { class: 'ev-cl' }, e.div.title), h('span', { class: 'ev-dt' }, evDetail(e)));
        })),
  ];
}
// 記録の種類を直す・一覧から消す（表の組み合わせは変わらない）
async function evEdit(e) {
  if (e.wo) return toast('MATCHES の ' + e.wo + ' で訂正できます', 4000);
  const abs = EV_ABS.includes(e.k);
  const r = await modal(close => {
    const rs = abs ? EV_ABS.map(k => h('input', { type: 'radio', name: 'evk2', value: k, checked: k === e.k })) : [];
    return [h('h3', null, e.name), h('div', { class: 'muted' }, e.div.title + '　' + evTime(e.t)),
      abs ? h('div', { style: 'margin-top:10px;display:flex;flex-direction:column;gap:8px' }, EV_ABS.map((k, j) => h('label', { class: 'ck' }, rs[j], ej(EV_KINDS[k][0], EV_KINDS[k][1])))) : h('p', null, ej(EV_KINDS[e.k][0], EV_KINDS[e.k][1])),
      h('div', { class: 'row', style: 'margin-top:14px' }, abs ? h('button', { class: 'pri', onclick: () => close({ k: rs.find(x => x.checked).value }) }, 'SAVE') : null, h('button', { onclick: () => close(null) }, abs ? 'CANCEL' : 'CLOSE'),
        h('button', { class: 'danger', style: 'margin-left:auto', onclick: () => close({ del: true }) }, 'DELETE'))];
  });
  if (!r) return;
  if (r.del && !await askOk('一覧から消します', h('p', null, e.name + '（' + EV_KINDS[e.k][1] + '）の記録を一覧から消します。'), 'DELETE')) return;
  if (!r.del && r.k === e.k) return;
  saveSetup(ed => { const d = ed.divisions.find(x => x.id === e.div.id); if (!d || !d.events) return; const j = d.events.findIndex(x => x.t === e.t && x.k === (e.k0 || e.k) && x.name === e.name); if (j < 0) return;
    if (r.del) d.events.splice(j, 1); else d.events[j].k = r.k; }, (r.del ? '欠場・変更の記録を削除：' : '欠場の種類を変更：') + e.name);
}
// 手で足す（試合が始まってからの棄権など。表の組み合わせは変えずに、運営・スタッフの表で名前に棒線を引く）
async function evAddRec() {
  const divs = (SETUP.divisions || []).filter(d => d.entrants.length || (d.bracket && (d.bracket.names || []).length));
  const nameOf = id => (SETUP.players.find(p => p.id === id) || {}).name;
  const namesIn = d => [...new Set(((d.bracket && d.bracket.names) || []).concat(d.entrants.map(nameOf)).filter(Boolean))];
  const r = await modal(close => {
    const cs = h('select', { style: 'width:100%' }, h('option', { value: '' }, 'クラスを選ぶ'), divs.map(d => h('option', { value: d.id }, d.title)));
    const ps = h('select', { style: 'width:100%;margin-top:6px', disabled: true }, h('option', { value: '' }, '選手を選ぶ'));
    cs.onchange = () => { ps.innerHTML = ''; ps.append(h('option', { value: '' }, '選手を選ぶ')); const d = divs.find(x => x.id === cs.value); ps.disabled = !d; if (d) namesIn(d).forEach(n => ps.append(h('option', { value: n }, n))); };
    const rs = EV_ABS.map((k, j) => h('input', { type: 'radio', name: 'evk3', value: k, checked: k === 'absent' }));
    return [h('h3', { class: 'en-h' }, 'ADD'), cs, ps,
      h('div', { style: 'margin-top:10px;display:flex;flex-direction:column;gap:8px' }, EV_ABS.map((k, j) => h('label', { class: 'ck' }, rs[j], ej(EV_KINDS[k][0], EV_KINDS[k][1])))),
      h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'pri en', onclick: () => close(cs.value && ps.value ? { div: cs.value, name: ps.value, k: rs.find(x => x.checked).value } : 'x') }, 'ADD'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (r === 'x') return toast('クラスと選手を選んでください');
  if (!r) return;
  const p = SETUP.players.find(x => x.name === r.name) || {};
  saveSetup(ed => { const d = ed.divisions.find(x => x.id === r.div); if (d) (d.events = d.events || []).push({ t: Date.now(), k: r.k, name: r.name, kana: p.kana || '' }); }, EV_KINDS[r.k][1] + '：' + r.name);
}
