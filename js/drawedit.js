'use strict';
// ===== 当日の組み合わせ変更（確定済みのクラス）=====
// 1回戦の選手をタップ → EDIT NAME／SWAP／MOVE CLASS／REMOVE、BYEは＋ADD。
// 変更はためておき、UPDATE でまとめて保存（試合順の番号は、変えたクラスだけ決まりで振り直す）。
// 結果が出た試合・試合中の試合と、その先につながる試合が終わっている枠は変えられない。
// 12/20 MUSCLE GATE のチーム一覧（12/12 Reiさんのメッセージ＋その後の追加）。大会の設定にチームがないときに使う
const DE_TEAMS_1220 = {"剛腕一族": ["高田明彦", "鈴木健太", "鈴木貴紀", "片山太郎", "村澤智樹", "江原航平", "佐藤真也"], "WARRIORS": ["稲村健一", "黄暁栄", "朱廷桓", "竹中絢音", "沢村亮汰", "三田村龍志", "木下和可子"], "モンスター道場": ["山下智理", "山本メイン", "新井宏幸"], "真青同盟": ["西山皓平", "高久政弘", "熊谷健人", "鈴木菫", "鈴木恵翔"], "シャボンディ湘南": ["稲村健一", "近藤悠太郎", "木下和可子", "清水通泰", "竹中絢音", "住田祐輔", "松田圭一", "飯島浩二", "小出勝也", "山中香樹", "芝岡美津穂", "浅野優介", "牧田聖", "園田訓弘"], "雷腕": ["請園大起", "牧田聖", "小出勝也", "浅野優介"], "S腕": ["塚尾昌大", "倉中宏昌", "古場凜太郎", "永谷秀勝", "江村剛志"], "豪傑": ["倉中宏昌", "ベラールダニエル"], "FAVELA": ["白井秀", "堀米広輝"], "じょん": ["中田摩可也", "岩佐潤一"], "USK": ["吉田慎"], "猛獣": ["羽沢龍弘"], "UAG": ["新津堅斗", "中野雲雀", "小岩皇晴", "笹尾優太", "笹尾浩行", "齋藤有途", "荒井隆男", "弘光竜星", "米來大和", "竹中絢音", "米來武尊", "小野海晴", "堤正幸", "内山貴弘", "田村政虎", "平野皓大", "マッコンネビン", "後藤祐也", "佐藤正男", "江村剛志", "山内弥生", "佐藤茉純", "木之内優佳", "沢村亮汰"]};
let DE = null;          // ためている変更 { rev, ed: 設定のコピー, ops: [文], divs: Set(変えたクラス) }
let deSwap = null;      // SWAP の1人目 { div, mid, i, name }

// 試合ID（NOVICEは「Aブロック W1」のようにブロック名も）
function deMid(id, d) {
  if (d && d.bracket && d.bracket.noBye) { const c = Object.assign({ id: d.id }, d.bracket), s = slimOf(c), pre = /^[AB]-/.test(id) ? id[0] + 'ブロック ' : ''; if (s.id[id]) return pre + s.id[id]; const nx = c.matches.find(m => s.show(m.id) && m.slots.some((x, i) => (s.seat(m.id, i) || [])[0] === id)); return nx ? pre + (s.id[nx.id] || nx.id) : pre + '1回戦'; }
  return String(id).replace(/^([AB])-/, '$1ブロック ');
}
function deStart() { if (!DE) DE = { rev: SETUP.rev, ed: clone(SETUP), ops: [], divs: new Set() }; return DE; }
function deDiv(id) { return (DE ? DE.ed : SETUP).divisions.find(x => x.id === id); }
function deMatch(d, mid) { return d.bracket.matches.find(m => m.id === mid); }
// この1回戦の試合の枠を変えてよいか（理由を返す。空なら変えてよい）
function deLock(divId, mid) {
  const c = T.byId[divId], R = RS[divId];
  if (!c || !R || !R[mid]) return '';
  const r = R[mid];
  if (r.status === 'done') return 'この試合は結果が出ています';
  if (tableOf(divId, mid)) return 'この試合は試合中です';
  if (S && S.walkins[divId + '|' + mid]) return 'この試合には、あとから追加した選手が入っています';
  for (const m of c.matches) if (m.slots.some(s => (s[0] === 'w' || s[0] === 'l') && s[1] === mid)) {
    const x = R[m.id];
    if (x && (x.status === 'done' || tableOf(divId, m.id))) return 'この試合から進む ' + deMid(m.id) + ' がもう始まっています';
  }
  return '';
}
// 選手の名前で、結果がもう出ているか
function deHasResult(name) {
  for (const c of T.classes) { const R = RS[c.id]; if (R) for (const id in R) { const r = R[id]; if (r.status === 'done' && r.parts.some(p => p.k === 'n' && p.name === name)) return true; } }
  return false;
}
// 1回戦の名前から、クラスの選手一覧・人数・かなをそろえる。試合順の番号（印刷の番号）は外して、決まりで振り直す
function deSync(ed, d) {
  const b = d.bracket, names = [];
  b.matches.filter(m => m.br === 'W' && m.rnd === 1).forEach(m => m.slots.forEach(s => { if (s[0] === 'n' && !names.includes(s[1])) names.push(s[1]); }));
  b.names = names; b.N = names.length;
  b.kana = b.kana || {};
  names.forEach(n => { const p = ed.players.find(x => x.name === n); if (p && p.kana && !b.kana[n]) b.kana[n] = p.kana; });
  Object.keys(b.kana).forEach(n => { if (!names.includes(n)) delete b.kana[n]; });
  d.entrants = names.map(n => { let p = ed.players.find(x => x.name === n); if (!p) { p = { id: nextId(ed.players, 'p', 4), name: n, kana: '', team: '' }; ed.players.push(p); } return p.id; });
  // 試合順の番号（印刷の番号）は残す。試合の組み方が変わったブロックだけ、表示のときに決まりで振り直す（bkOrder）
  b.edited = Date.now();
}
// ツールで組み合わせを作ったクラス（noBye）への追加：入れる場所は抽選の決まりで選ぶ。枠が埋まっていれば表を大きくする。入れた試合IDを返す（入れられなければ空）
function deSeat(d, name) {
  if (deNoAdd(d.id)) return '';
  const o = DE.ed.divisions.find(x => x.group === d.group && x.hand !== d.hand && x.bracket);
  const r = Bracket.addPlayer(d.bracket, name, o && o.bracket, n => deInfo(n), mid => !deLock(d.id, mid));
  return r ? r.mid : '';
}
const deRoom = d => d.bracket.noBye ? !deNoAdd(d.id) : deOpenByes(d).length > 0;
function deOp(d, msg) { DE.divs.add(d.id); DE.ops.push(msg); }
// 一覧（ENTRIES の CHANGES）用の記録。UPDATE でクラスと一緒に保存される（CANCEL・UNDO なら消える）
function deEv(d, rec) { (d.events = d.events || []).push(Object.assign({ t: Date.now() }, rec)); }
function deKana(d, name) { const p = DE.ed.players.find(x => x.name === name); return (p && p.kana) || ((d.bracket || {}).kana || {})[name] || ''; }
function deTitle(d) { return d.title.replace(/(ライト|レフト)$/, '$1ハンド'); }

// ---------- 操作 ----------
function deSet(d, mid, i, slot) { deMatch(d, mid).slots[i] = slot; }
async function deRename(d, mid, i) {
  const old = deMatch(d, mid).slots[i][1];
  if (deHasResult(old)) return toast('結果が出ている選手の名前は変えられません', 4000);
  const p = DE.ed.players.find(x => x.name === old) || {};
  const r = await modal(close => {
    const nm = h('input', { type: 'text', value: old, style: 'width:100%' }), kn = h('input', { type: 'text', value: p.kana || (d.bracket.kana || {})[old] || '', placeholder: 'カタカナ', style: 'width:100%' });
    setTimeout(() => nm.focus(), 50);
    return [h('h3', { class: 'en-h' }, 'EDIT NAME'), h('div', { class: 'muted' }, '名前'), nm, h('div', { class: 'muted', style: 'margin-top:8px' }, 'よみがな'), kn,
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: () => close({ name: nm.value.replace(/\s+/g, ''), kana: kn.value.replace(/\s+/g, '') }) }, 'OK'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (!r || !r.name) return;
  if (r.name !== old && DE.ed.players.some(x => x.name === r.name)) return toast(r.name + ' はもう登録されています', 4000);
  // 両手に出ている選手もいるので、全クラスの名前を変える
  const hitDivs = [];
  DE.ed.divisions.forEach(x => {
    if (!x.bracket) return; let hit = false;
    x.bracket.matches.forEach(m => m.slots.forEach(s => { if (s[0] === 'n' && s[1] === old) { s[1] = r.name; hit = true; } }));
    if (hit) { hitDivs.push(x); if (x.bracket.kana) { delete x.bracket.kana[old]; x.bracket.kana[r.name] = r.kana; } if (x.bracket.team && x.bracket.team[old]) { x.bracket.team[r.name] = x.bracket.team[old]; delete x.bracket.team[old]; } }
  });
  if (p.name) { p.name = r.name; p.kana = r.kana; }
  if (old !== r.name) { (DE.renames = DE.renames || []).push([old, r.name]); DE.ed.divisions.forEach(x => { if (x.base && old in x.base) { x.base[r.name] = x.base[old]; delete x.base[old]; } }); }
  if (old !== r.name && hitDivs[0]) deEv(hitDivs[0], { k: 'rename', name: r.name, kana: r.kana, old });
  hitDivs.forEach(x => { deSync(DE.ed, x); deOp(x, deTitle(x) + '：' + (old === r.name ? r.name + ' のよみがなを変更' : old + ' → ' + r.name)); });
}
function deRemove(d, mid, i) {
  const m = deMatch(d, mid), name = m.slots[i][1];
  deEv(d, { k: 'absent', name, kana: deKana(d, name) });
  deSet(d, mid, i, ['b']); const f = deFill(d, mid); deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + name + ' を外す・欠場' + (d.bracket.noBye ? '' : '（' + deMid(mid) + ' はBYE）')); if (f) deOp(d, f);
  return name;
}
// 1回戦で相手がいなくなった選手（相手BYE）の隣の試合がシード（相手BYE）なら、そのシードを空いた枠へ移す
// （2人とも1回戦をBYEで上がって2回戦で当たると、負けた方が敗者復活を1試合少なく進めてしまうため）。
// シードが抜けて「BYE 対 BYE」になったときは何もしない（隣の試合はそのまま行い、勝者は2回戦が不戦勝）。移したときは操作の説明を返す
function deFill(d, mid) {
  const b = d.bracket, m = deMatch(d, mid);
  if (!m || !(m.br === 'W' && m.rnd === 1) || m.slots.filter(x => x[0] === 'n').length !== 1) return '';
  const nx = b.matches.find(x => x.br === 'W' && x.slots.some(y => y[0] === 'w' && y[1] === mid)); if (!nx) return '';
  const sw = nx.slots.find(y => y[0] === 'w' && y[1] !== mid); const sm = sw && deMatch(d, sw[1]);
  if (!sm || !(sm.br === 'W' && sm.rnd === 1) || sm.slots.filter(x => x[0] === 'n').length !== 1 || deLock(d.id, sm.id)) return '';
  const k = sm.slots.findIndex(x => x[0] === 'n'), who = sm.slots[k][1], vi = m.slots.findIndex(x => x[0] === 'b');
  m.slots[vi] = sm.slots[k]; sm.slots[k] = ['b'];
  if (d.bracket.noBye) return ''; // 表の上では動いて見えない（どちらも2回戦から）
  deEv(d, { k: 'pos', name: who, kana: deKana(d, who), from: deMid(sm.id), at: deMid(mid) });
  return deTitle(d) + '：' + who + ' を ' + deMid(sm.id) + ' から ' + deMid(mid) + ' へ移す（空いた枠に入れる）';
}
// 空いているBYEを探す（同じチームの選手と1回戦で当たらない枠を優先）
function deOpenByes(d) {
  return d.bracket.matches.filter(m => m.br === 'W' && m.rnd === 1 && m.slots.some(s => s[0] === 'b') && m.slots.some(s => s[0] === 'n') && !deLock(d.id, m.id) && !deNoAdd(d.id));
}
// START を押したクラス（A・Bブロックはどちらかが始まったらクラス全体）には、選手を追加しない（理由を返す。空なら追加してよい）
function deNoAdd(divId) {
  const c = T.byId[divId]; if (!c || !S || !clsStarted(c)) return '';
  return 'このクラスは試合が始まっているので、選手を追加できません';
}
// START を押したクラスでは、試合の組み方が変わる操作（REMOVE・MOVE CLASS・BYEとのSWAP）もしない（試合順の番号が変わるため。開始後の欠場は棄権＝相手を勝ちに）
function deNoChange(divId) {
  const c = T.byId[divId]; if (!c || !S || !clsStarted(c)) return '';
  return 'このクラスは試合が始まっているので、組み合わせを変えられません（欠場は相手の勝ちとして入力してください）';
}
function deInfo(name) { const ed = DE ? DE.ed : SETUP, p = ed.players.find(x => x.name === name); return drawInfo(p || { name }, ed.players); }
function deTeams(name) {
  const ed = DE ? DE.ed : SETUP;
  const p = ed.players.find(x => x.name === name);
  if (p && (teamList(p.team).length || (p.sub || []).length)) return teamList(p.team).concat(p.sub || []); // エントリーの所属チーム（複数可）を使う
  const t = deTeamSrc(ed) || {}, out = [];
  for (const k in t) if (t[k].includes(name)) out.push(k);
  return out;
}
// チーム一覧（取り込んだもの。12/20 MUSCLE GATE は12/12にいただいた一覧）
function deTeamSrc(ed) { return (ed.meta && ed.meta.teams) || ((ed.meta && ed.meta.date) === '2026.12.20' ? DE_TEAMS_1220 : null); }
// 所属チームが空の選手に、チーム一覧から入れる（複数は「・」でつなぐ）。入れた人数を返す
function deFillTeams(ed) {
  const t = deTeamSrc(ed); if (!t) return 0; let n = 0;
  ed.players.forEach(p => { if (teamList(p.team).length) return; const ks = Object.keys(t).filter(k => t[k].includes(p.name)); if (ks.length) { p.team = ks.join('・'); n++; } });
  return n;
}
// 運営画面で大会を開いたとき、チームが空の選手がいれば一度だけ入れて保存する
let deTeamsDone = '';
async function deAutoTeams() {
  if (deTeamsDone === TID || !SETUP || ROLE !== 'admin' || isLocked()) return; deTeamsDone = TID;
  if (!deFillTeams(clone(SETUP))) return;
  try { await loadSetup(); } catch (e) { return; } // 最新の設定に入れる
  if (!deFillTeams(clone(SETUP))) return;
  let n = 0; await saveSetup(ed => { n = deFillTeams(ed); if (!n) return false; }, 'チーム一覧から所属チームを入れました');
}
const deSameTeam = (a, b) => { const A = deTeams(a); return deTeams(b).some(x => A.includes(x)); };
function dePickBye(d, name) {
  let list = deOpenByes(d); if (!list.length) return null;
  // A・Bブロックのクラスは、人数の少ないブロックを先に（人数差が開かないように）
  const cnt = pre => d.bracket.matches.filter(m => m.br === 'W' && m.rnd === 1 && m.id.startsWith(pre)).reduce((a, m) => a + m.slots.filter(s => s[0] === 'n').length, 0);
  if (list.some(m => /^[AB]-/.test(m.id))) { const a = cnt('A-'), b = cnt('B-'); if (a !== b) { const pre = a < b ? 'A-' : 'B-'; const l2 = list.filter(m => m.id.startsWith(pre)); if (l2.length) list = l2; } }
  return list.find(m => !m.slots.some(s => s[0] === 'n' && deSameTeam(s[1], name))) || list[0];
}
async function deAdd(d, mid, i) {
  const others = DE.ed.divisions.filter(x => x.id !== d.id && x.fixed && x.bracket && !deNoChange(x.id)).sort((a, b) => (a.hand !== d.hand) - (b.hand !== d.hand)); // 同じ腕のクラスを先に（反対の腕からも移せる）
  const r = await modal(close => {
    const nm = h('input', { type: 'text', placeholder: '名前', style: 'width:100%' }), kn = h('input', { type: 'text', placeholder: 'よみがな（カタカナ）', style: 'width:100%;margin-top:6px' }),
      tm = h('input', { type: 'text', placeholder: 'チーム（なければ空）', style: 'width:100%;margin-top:6px' });
    const mv = h('select', { style: 'width:100%' }, h('option', { value: '' }, '―'), others.map(x => h('optgroup', { label: deTitle(x) }, (x.bracket.names || []).map(n => h('option', { value: x.id + '|' + n }, n)))));
    setTimeout(() => nm.focus(), 50);
    return [h('h3', { class: 'en-h' }, 'ADD'), h('div', { class: 'muted' }, deTitle(d) + (mid ? '　' + deMid(mid) + ' のBYEに入れます' : '')),
      h('div', { class: 'muted', style: 'margin-top:10px' }, '新しい選手（飛び入りなど）'), nm, kn, tm,
      others.length ? h('div', { class: 'muted', style: 'margin-top:12px' }, 'ほかのクラスから移す（検量・クラス間違いなど）') : null, others.length ? mv : null,
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri en', onclick: () => close({ name: nm.value.replace(/\s+/g, ''), kana: kn.value.replace(/\s+/g, ''), team: tm.value.trim(), from: mv.value }) }, 'ADD'), h('button', { onclick: () => close(null) }, 'CANCEL'))];
  });
  if (!r) return;
  if (r.from) {
    const [fid, name] = r.from.split('|'), f = deDiv(fid);
    const fm = f.bracket.matches.find(m => m.br === 'W' && m.rnd === 1 && m.slots.some(s => s[0] === 'n' && s[1] === name));
    const lk = fm && deLock(fid, fm.id); if (lk) return toast(deTitle(f) + '：' + lk, 5000);
    if (!fm) return;
    if ((d.bracket.names || []).includes(name)) return toast(name + ' はこのクラスにもう入っています', 4000);
    const fi = fm.slots.findIndex(s => s[0] === 'n' && s[1] === name);
    deEv(f, { k: 'move', name, kana: deKana(f, name), to: d.id });
    fm.slots[fi] = ['b']; const fl = deFill(f, fm.id); deSync(DE.ed, f); deOp(f, deTitle(f) + '：' + name + ' を ' + deTitle(d) + ' へ移す'); if (fl) deOp(f, fl);
    if (mid) deSet(d, mid, i, ['n', name]); else mid = deSeat(d, name);
    deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + name + ' を ' + deTitle(f) + ' から移す（' + deMid(mid, d) + '）');
    return;
  }
  if (!r.name) return;
  if ((d.bracket.names || []).includes(r.name)) return toast(r.name + ' はこのクラスにもう入っています', 4000);
  let p = DE.ed.players.find(x => x.name === r.name);
  if (!p) { p = { id: nextId(DE.ed.players, 'p', 4), name: r.name, kana: r.kana, team: r.team }; DE.ed.players.push(p); }
  else { if (r.kana) p.kana = r.kana; if (r.team) p.team = r.team; }
  d.bracket.kana = d.bracket.kana || {}; if (r.kana) d.bracket.kana[r.name] = r.kana;
  deEv(d, { k: 'add', name: r.name, kana: r.kana || p.kana || '' });
  if (mid) deSet(d, mid, i, ['n', r.name]); else mid = deSeat(d, r.name);
  deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + r.name + ' を追加（' + deMid(mid, d) + '）');
}
async function deMove(d, mid, i) {
  const name = deMatch(d, mid).slots[i][1];
  // 移し先：同じ腕のクラスを先に、反対の腕のクラスはその下（申し込みの左右間違いにも対応）
  const all = DE.ed.divisions.filter(x => x.id !== d.id && x.fixed && x.bracket), same = all.filter(x => x.hand === d.hand), opp = all.filter(x => x.hand !== d.hand);
  const btn = x => { const n = deOpenByes(x).length, ok = deRoom(x); return h('button', { disabled: !ok, style: 'width:100%;text-align:left;margin:3px 0', onclick: () => close0(x.id) }, deTitle(x) + '　', h('small', { class: 'muted' }, x.bracket.noBye ? (ok ? '' : '開始済み') : n ? '空き' + n : '空きなし')); };
  let close0 = null;
  const r = await modal(close => { close0 = close; return [h('h3', { class: 'en-h' }, 'MOVE CLASS'), h('div', { class: 'muted' }, name + ' を移すクラス'),
    h('div', { class: 'list' }, same.map(btn), opp.length ? h('div', { class: 'muted', style: 'margin:12px 0 2px' }, (d.hand === 'ライト' ? 'レフト' : 'ライト') + 'ハンドのクラス') : null, opp.map(btn)),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { onclick: () => close(null) }, 'CANCEL'))]; });
  if (!r) return;
  const t = deDiv(r);
  if ((t.bracket.names || []).includes(name)) return toast(name + ' は ' + deTitle(t) + ' にもう入っています', 4000);
  const slim = t.bracket.noBye, bm = slim ? null : dePickBye(t, name); if (!slim && !bm) return toast(deTitle(t) + ' に空いている枠がありません（組み直しが必要です）', 6000);
  deEv(d, { k: 'move', name, kana: deKana(d, name), to: t.id });
  deSet(d, mid, i, ['b']); const fl = deFill(d, mid); deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + name + ' を ' + deTitle(t) + ' へ移す'); if (fl) deOp(d, fl);
  let at = bm && bm.id; if (bm) bm.slots[bm.slots.findIndex(s => s[0] === 'b')] = ['n', name]; else at = deSeat(t, name);
  deSync(DE.ed, t); deOp(t, deTitle(t) + '：' + name + ' を ' + deTitle(d) + ' から移す（' + deMid(at, t) + '）');
}
function deDoSwap(d, mid, i) {
  const a = deSwap; deSwap = null;
  const A = deDiv(a.div), am = deMatch(A, a.mid), bm = deMatch(d, mid);
  const sa = am.slots[a.i], sb = bm.slots[i];
  if (sa[0] !== sb[0]) { const nc = deNoChange(A.id) || deNoChange(d.id); if (nc) return toast(nc, 5000); } // 選手とBYEの入れ替えは、試合の組み方が変わる
  if (A !== d && (A.hand !== d.hand || (sa[0] === 'n' && (d.bracket.names || []).includes(sa[1])) || (sb[0] === 'n' && (A.bracket.names || []).includes(sb[1])))) return toast('このクラスとは入れ替えられません', 4000);
  am.slots[a.i] = sb; bm.slots[i] = sa;
  deSync(DE.ed, d); if (A !== d) deSync(DE.ed, A);
  const nb = sb[0] === 'n' ? sb[1] : 'BYE';
  deEv(A, { k: 'swap', name: a.name, kana: deKana(A, a.name), with: nb, to: A !== d ? d.id : undefined });
  deOp(d, deTitle(d) + '：' + a.name + ' と ' + nb + ' を入れ替え');
}

// ---------- ルールの確認（警告だけ。止めはしない）----------
function deWarn(d) {
  const out = [], b = d.bracket, M = {}; b.matches.forEach(m => M[m.id] = m);
  const r1 = b.matches.filter(m => m.br === 'W' && m.rnd === 1);
  const nm = m => m.slots.filter(s => s[0] === 'n').map(s => s[1]);
  if (b.noBye) out.push(...Bracket.warns(b, deInfo));
  else r1.forEach(m => { const n = nm(m); if (n.length === 2 && deSameTeam(n[0], n[1])) out.push('同じチームが1回戦で対戦：' + n.join(' と ')); });
  // 反対の手：1回戦の相手が同じ・両方シード
  const o = (DE ? DE.ed : SETUP).divisions.find(x => x.group === d.group && x.hand !== d.hand && x.bracket);
  if (o) {
    const pairs = new Set(), byes = new Set();
    o.bracket.matches.filter(m => m.br === 'W' && m.rnd === 1).forEach(m => { const n = nm(m); if (n.length === 2) pairs.add(n.slice().sort().join('|')); if (n.length === 1) byes.add(n[0]); });
    r1.forEach(m => { const n = nm(m); if (n.length === 2 && pairs.has(n.slice().sort().join('|'))) out.push('左右とも1回戦で対戦：' + n.join(' と ')); });
  }
  // 敗者復活1回戦で同じチームが当たる
  const lb1 = b.matches.filter(m => m.br === 'L' && m.slots.every(s => s[0] === 'l'));
  lb1.forEach(m => { const ns = m.slots.map(s => M[s[1]] ? nm(M[s[1]]) : []); if (ns[0].length === 2 && ns[1].length === 2) { ns[0].forEach(x => ns[1].forEach(y => { if (b.noBye ? Bracket.tieOf(Object.assign({ opp: new Set() }, deInfo(x)), Object.assign({ opp: new Set() }, deInfo(y))) & 1 : deSameTeam(x, y)) out.push('同じチームが敗者復活1回戦で当たる可能性：' + x + ' と ' + y); })); } });
  return [...new Set(out)];
}

// ---------- UPDATE・DISCARD・UNDO ----------
async function deUpdate() {
  if (!DE) return;
  if (DE.rev !== SETUP.rev) { toast('ほかの画面で設定が変わりました。変更を取り消して、もう一度やり直してください', 7000); return; }
  const ids = [...DE.divs];
  // 最新の結果を読み直して、変えた枠がそのあと始まっていないか確かめる
  try { const st = await withBusy(() => fetchState(-1)); if (st) { S = st; recompute(); } } catch (e) { toast('通信できません：' + e.message, 5000); return; }
  const bad = [];
  ids.forEach(id => { const a = SETUP.divisions.find(x => x.id === id), b = deDiv(id); b.bracket.matches.forEach(m => { const o = a.bracket.matches.find(x => x.id === m.id); if (o && JSON.stringify(o.slots) !== JSON.stringify(m.slots)) { const lk = deLock(id, m.id); if (lk) bad.push(deTitle(b) + ' ' + deMid(m.id) + '：' + lk); } });
    // 始まったクラス・ブロックに、いなかった選手が入っていないか
    const sig = x => x.bracket.matches.filter(m => m.br === 'W' && m.rnd === 1).map(m => m.id + ':' + m.slots.map(s => s[0] === 'n' ? 'n' : 'b').join('')).join(',');
    const nc = deNoChange(id); if (nc && sig(a) !== sig(b)) bad.push(deTitle(b) + '：' + nc);
    const na = deNoAdd(id); if (na) { const before = new Set(a.bracket.names || []); const add = (b.bracket.names || []).filter(n => !before.has(n)); if (add.length) bad.push(deTitle(b) + '：' + add.join('・') + '　' + na); } });
  if (bad.length) { await askOk('UPDATE できません', h('ul', null, bad.map(x => h('li', null, x))), 'OK'); return; }
  const ok = await askOk('UPDATE', h('div', null, h('ul', null, DE.ops.map(x => h('li', null, x))), h('p', { class: 'muted' }, '試合の組み方が変わったクラスは、試合順の番号を振り直します。変えたクラスは印刷し直してください。')), 'UPDATE');
  if (!ok) return;
  const undo = { at: Date.now(), divs: {}, players: clone(SETUP.players), ops: DE.ops.slice() };
  ids.forEach(id => { undo.divs[id] = clone(SETUP.divisions.find(x => x.id === id)); });
  const src = DE;
  const done = await saveSetup(ed => {
    ed.players = clone(src.ed.players);
    ids.forEach(id => { const k = ed.divisions.findIndex(x => x.id === id), od = ed.divisions[k], nd = clone(src.ed.divisions.find(x => x.id === id)), tt = deTitle(nd) + '：';
      // 当日の変更の記録：最初の変更前の位置(base)と、変更の内容(changes)を残す（印刷し直した後も残る）
      nd.base = nd.base || deRenKeys(dePos(od), src.renames); nd.changes = (od.changes || []).concat(src.ops.filter(x => x.startsWith(tt)).map(x => ({ t: Date.now(), x: x.slice(tt.length) })));
      nd.reprint = true; ed.divisions[k] = nd; });
  }, '組み合わせ変更：' + src.ops.join('／'));
  if (done) { undo.rev = SETUP.rev; lsSet('deUndo_' + TID, JSON.stringify(undo)); DE = null; deSwap = null; render(true); }
}
function deDiscard() { DE = null; deSwap = null; render(true); }
// UNDO は、その UPDATE のあと組み合わせが変わっていないときだけ（取り込み・RESET ALL・ほかの端末の変更のあとは出さない）
function deUndoData() { try { const u = JSON.parse(lsGet('deUndo_' + TID, '') || 'null'); return u && u.rev && SETUP && u.rev === SETUP.rev ? u : null; } catch (e) { return null; } }
async function deUndo() {
  const u = deUndoData(); if (!u) return;
  const ids = Object.keys(u.divs);
  const lk = ids.some(id => { const R = RS[id]; return R && Object.values(R).some(r => r.status === 'done' && r.parts.some(p => p.k === 'n')) && !hasResultsBefore(u, id); });
  const ok = await askOk('UNDO', h('div', null, h('p', null, '最後の UPDATE の前に戻します。'), h('ul', null, u.ops.map(x => h('li', null, x))), lk ? h('p', { class: 'err' }, 'UPDATE のあとに入った結果があります。戻すと結果が合わなくなる場合があります。') : null), 'UNDO');
  if (!ok) return;
  const done = await saveSetup(ed => { ed.players = clone(u.players); ids.forEach(id => { const k = ed.divisions.findIndex(x => x.id === id); if (k >= 0) ed.divisions[k] = clone(u.divs[id]); }); }, '組み合わせ変更を元に戻す');
  if (done) { lsSet('deUndo_' + TID, ''); render(true); }
}
function hasResultsBefore(u, id) { return false; }
function deClearReprint(id) { saveSetup(ed => { const x = ed.divisions.find(y => y.id === id); if (x) delete x.reprint; }, '印刷し直し済み'); }

// ---------- 画面 ----------
function deTap(d, m) {
  const D = deDiv(d.id), sl = slimOf(Object.assign({ id: D.id }, D.bracket));
  // この試合に最初から名前が出ている枠 [1回戦の試合ID, 上下]
  const seats = sl ? m.br === 'W' ? m.slots.map((_, i) => sl.seat(m.id, i)).filter(Boolean) : [] : m.br === 'W' && m.rnd === 1 ? [[m.id, 0], [m.id, 1]] : [];
  if (!seats.length) return toast(sl ? '変えられるのは、最初の試合の選手です' : '変えられるのは1回戦の枠です');
  const lk = seats.map(x => deLock(d.id, x[0])).find(Boolean); if (lk) return toast(lk, 4000);
  modal(close => {
    const act = (label, fn, cls) => h('button', { class: (cls || '') + ' en', onclick: async () => { close(); deStart(); const D2 = deDiv(d.id); await fn(D2); if (DE && !DE.ops.length) DE = null; render(true); } }, label);
    const rows = seats.map(([mid, i]) => {
      const s = deMatch(D, mid).slots[i];
      const nc = deNoChange(d.id);
      if (deSwap) return h('div', { class: 'de-row' }, h('b', null, s[0] === 'n' ? s[1] : 'BYE'), act('SWAP HERE', D2 => deDoSwap(D2, mid, i), 'pri'));
      if (s[0] === 'n') return h('div', { class: 'de-row' }, h('b', null, s[1]),
        h('div', { class: 'row', style: 'margin:4px 0 0' }, act('EDIT NAME', D2 => deRename(D2, mid, i)), act('SWAP', () => { deSwap = { div: d.id, mid, i, name: s[1] }; toast('入れ替える相手の枠をタップしてください', 4000); }),
          nc ? null : act('MOVE CLASS', D2 => deMove(D2, mid, i)), nc ? null : act('REMOVE', D2 => deRemove(D2, mid, i), 'danger')));
      const na = deNoAdd(d.id);
      return h('div', { class: 'de-row' }, h('b', { class: 'muted' }, 'BYE'), na ? null : h('div', { class: 'row', style: 'margin:4px 0 0' }, act('＋ADD', D2 => deAdd(D2, mid, i), 'pri')));
    });
    return [h('h3', null, deTitle(D) + '　' + deMid(m.id, D)), deSwap ? h('p', { class: 'muted' }, deSwap.name + ' と入れ替えます') : null, rows,
      h('div', { class: 'row', style: 'margin-top:12px' }, deSwap ? h('button', { onclick: () => { deSwap = null; close(); } }, 'STOP') : null, h('button', { onclick: () => close() }, 'CLOSE'))];
  });
}
// 確定済みクラスの表（変更中はためている内容で表示）
// 変更前と比べて、クラス移動してきた選手(mv)・同じクラス内で位置が変わった選手(pos)
// 変更中は UPDATE 前と比べる。UPDATE 後は、当日最初の変更の前（印刷表の状態）と比べる
function dePos(d) { return posOf(d.bracket); }
function deMarks(dd) {
  const o = SETUP.divisions.find(x => x.id === dd.id), mk = {};
  if (!dd.bracket) return mk;
  const A = DE ? (o && o.bracket ? deRenKeys(dePos(o), DE.renames) : null) : dd.base; if (!A) return mk;
  const B = dePos(dd);
  // 変更中：変更前（SETUP）のほかのクラスにいたか（名前の修正は新しい名前に直して比べる）。UPDATE後：各クラスの変更前の位置（base）で比べる
  const was = n => DE ? chgWasIn(deRenName(n, DE.renames, true), dd.id, SETUP.divisions, false) : chgWasIn(n, dd.id, SETUP.divisions, true);
  Object.keys(B).forEach(n => { if (!(n in A)) mk[n] = was(n) ? 'mv' : 'new'; else if (A[n] !== B[n]) mk[n] = 'pos'; });
  return mk;
}
// 名前の修正（[元の名前, 新しい名前] の順）を、位置の表のキーに当てる
function deRenName(n, rn, back) { (back ? (rn || []).slice().reverse() : (rn || [])).forEach(([a, b]) => { if (back ? n === b : n === a) n = back ? a : b; }); return n; }
function deRenKeys(pos, rn) { if (!rn || !rn.length) return pos; const out = {}; Object.keys(pos).forEach(n => { out[deRenName(n, rn)] = pos[n]; }); return out; }
function deLegend(mk) { return chgLegend(mk); }
function deView(d0) {
  const d = deDiv(d0.id) || d0;
  const cOf = dd => { const cc = splitBlocks(Object.assign({}, dd.bracket, { id: dd.id, title: deTitle(dd) + '（' + dd.bracket.N + '名）', group: dd.group, hand: dd.hand, events: dd.events || [] })); RS[dd.id] = resolve(cc, S || normState({})); return cc; };
  const c = cOf(d);
  const warn = deWarn(d), mine = DE && DE.divs.has(d.id), u = deUndoData();
  const others = DE ? [...DE.divs].filter(x => x !== d.id) : [];
  const out = [h('div', { class: 'row' }, h('button', { onclick: () => { preview = null; deSwap = null; render(true); } }, '← 一覧に戻る'), h('b', null, c.title), h('span', { class: 'badge' }, '確定済み'),
    d.changes && d.changes.length ? h('span', { class: 'badge chg' }, 'CHANGED') : null,
    d.reprint && !DE ? h('span', { class: 'badge warn' }, 'REPRINT') : null)];
  // 当日に変えた内容（UPDATE したもの）
  if (!DE && d.changes && d.changes.length) out.push(h('div', { class: 'box de-hist' }, h('b', null, ej('CHANGES', '当日の変更（' + d.changes.length + '）')),
    h('ul', null, d.changes.map(x => { const t = new Date(x.t); return h('li', null, h('span', { class: 'tm' }, t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0')), x.x); }))));
  if (DE) out.push(h('div', { class: 'box de-pend' }, h('b', null, '未反映の変更（' + DE.ops.length + '）'), h('ul', null, DE.ops.map(x => h('li', null, x))),
    others.length ? h('div', { class: 'row' }, h('span', { class: 'muted' }, 'ほかに変わるクラス：'), others.map(id => h('button', { onclick: () => { const e = document.getElementById('de-cls-' + id); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, deTitle(deDiv(id)) + ' ↓'))) : null,
    h('div', { class: 'row' }, h('button', { class: 'pri en', onclick: deUpdate }, 'UPDATE'), h('button', { class: 'en', onclick: deDiscard }, 'CANCEL'))));
  warn.forEach(x => out.push(h('div', { class: 'err' }, '⚠ ' + x)));
  if (deSwap) out.push(h('p', { class: 'muted' }, 'SWAP：' + deSwap.name + ' と入れ替える枠をタップ'));
  if (d.bracket.noBye && !deNoAdd(d.id)) out.push(h('div', { class: 'row' }, h('button', { class: 'pri en', onclick: async () => { deStart(); await deAdd(deDiv(d.id), null, 0); if (DE && !DE.ops.length) DE = null; render(true); } }, '＋ADD')));
  const mk0 = deMarks(d); out.push(deLegend(mk0));
  out.push(classView(c, { onclick: (cc, m) => deTap(d, m), preview: true, tapAll: true, mark: mk0 }));
  // MOVE CLASS などで一緒に変わるクラスの、変更後の表も下に並べる
  others.forEach(id => { const od = deDiv(id); if (!od || !od.bracket) return; const oc = cOf(od);
    out.push(h('div', { id: 'de-cls-' + id, class: 'row', style: 'margin-top:28px;scroll-margin-top:180px' }, h('b', null, oc.title), h('span', { class: 'badge warn' }, '変更後')));
    deWarn(od).forEach(x => out.push(h('div', { class: 'err' }, '⚠ ' + x)));
    const mk = deMarks(od); out.push(deLegend(mk));
    out.push(classView(oc, { onclick: (cc, m) => deTap(od, m), preview: true, tapAll: true, mark: mk })); });
  out.push(h('div', { class: 'row', style: 'margin-top:16px' },
    h('a', { class: 'btn en', href: 'results.html?t=' + TID + '&view=sheets&c=' + d.id, target: '_blank', rel: 'noopener', onclick: () => { if (d.reprint && !DE) setTimeout(() => deClearReprint(d.id), 500); } }, 'PRINT'),
    u && !DE ? h('button', { class: 'en', onclick: deUndo }, 'UNDO') : null));
  return out;
}
function deDiscardQuiet() { DE = null; deSwap = null; }
