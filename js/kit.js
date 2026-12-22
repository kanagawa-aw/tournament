'use strict';
// ===== EVENT KIT（大会運営キット）：大会で現地に持っていく紙を、大会データから作る =====
// 見た目は 2026.12.20 MUSCLE GATE で使った紙（大会資料一式zip）に合わせている。
const KMM = 72 / 25.4;
const A3L = [1190.55, 841.89], A3P = [841.89, 1190.55], A4P = [595.28, 841.89], A4L = [841.89, 595.28];

// ---------- 大会データの読み取り ----------
function kEv() {
  const m = (SETUP && SETUP.meta) || {};
  const name = m.name || '', lat = (name.match(/^[\x20-\x7e]+(?=\s|　|$)/) || [''])[0].trim();
  return { name, date: m.date || '', venue: m.venue || '', full: [m.date, name].filter(Boolean).join(' '), lat: lat || name, sub: lat ? name.slice(lat.length).trim() : '' };
}
const kHandJa = hd => /ライト/.test(hd) ? 'ライト' : 'レフト';
const kHandEn = hd => /ライト/.test(hd) ? 'RIGHT' : 'LEFT';
// 「NOVICE　70kg以下級」→ { cls: 'NOVICE', wt: '-70KG', code: 'NOVICE-70', limit: true }
function kGroup(g) {
  const s = String(g || '').replace(/[\s　]+/g, ' ').trim(), m = s.match(/(\d+)\s*kg\s*(以下|未満|超|以上)/i);
  const head = s.split(' ')[0].replace(/クラス$/, '');
  const sign = m ? (/以下|未満/.test(m[2]) ? '-' : '+') : '';
  return { cls: head, wt: m ? sign + m[1] + 'KG' : 'OPEN', code: head + (m ? sign + m[1] : ''), limit: sign === '-', text: s };
}
function kDivs() { return (SETUP.divisions || []).filter(d => (d.entrants || []).length); }
function kDivKey(d) { return kGroup(d.group).code + '|' + kHandJa(d.hand); }
function kDivTitle(d) { return String(d.group || '').replace(/[\s　]+/g, '　') + '　' + kHandJa(d.hand) + 'ハンド'; }
function kPlayers() { // 出場している選手と、出場クラス
  const byId = {}; (SETUP.players || []).forEach(p => byId[p.id] = p);
  const out = new Map();
  kDivs().forEach(d => d.entrants.forEach(id => {
    const p = byId[id]; if (!p) return;
    if (!out.has(id)) out.set(id, { p, groups: [] });
    const e = out.get(id), g = e.groups.find(x => x.group === d.group);
    if (g) g.hands.add(kHandJa(d.hand)); else e.groups.push({ group: d.group, hands: new Set([kHandJa(d.hand)]) });
  }));
  const cats = ((SETUP.meta || {}).categories || []).map(c => c.group);
  const ci = g => { const i = cats.indexOf(g); return i < 0 ? 99 : i; };
  out.forEach(e => e.groups.sort((a, b) => ci(a.group) - ci(b.group)));
  return [...out.values()];
}
// 読み（カタカナ）。無ければ名前がカナならそれを使う
const kToKata = s => String(s || '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
function kKana(p) { const k = (p.kana || '').replace(/\s/g, ''); if (k) return kToKata(k); return /^[ァ-ヺー・]+$/.test(p.name) ? p.name : ''; }
// 五十音の行
const KROWS = [['あ', 'あいうえお'], ['か', 'かきくけこ'], ['さ', 'さしすせそ'], ['た', 'たちつてと'], ['な', 'なにぬねの'], ['は', 'はひふへほ'], ['ま', 'まみむめも'], ['や', 'やゆよ'], ['ら', 'らりるれろ'], ['わ', 'わをん']];
function kRow(kana) {
  let c = (kana || '')[0]; if (!c) return -1;
  c = String.fromCharCode(c.charCodeAt(0) - (c >= 'ァ' && c <= 'ヶ' ? 0x60 : 0)).normalize('NFD')[0];
  if (c === 'ゔ' || c === 'う') return 0;
  const map = 'あいうえおぁぃぅぇぉ|かきくけこゕゖ|さしすせそ|たちつてとっ|なにぬねの|はひふへほ|まみむめも|やゆよゃゅょ|らりるれろ|わをんゎゐゑ'.split('|');
  return map.findIndex(r => r.includes(c));
}
// 姓と名の間のスペース（自動。違うときは meta.kitSplit で直す）
const K_ONE = '林森原東堀関辻南西北岡窪坂谷沢柳菅島泉';
const K_THREE = ['佐々木', '長谷川', '五十嵐', '久保田', '勅使河原', '小野寺', '宇都宮', '大久保', '小笠原', '日下部', '長谷部', '小田切', '武者小路', '阿久津', '比嘉', '我那覇'];
const K_CN = '陳張王周李劉黄呉楊趙孫胡朱高林何郭馬羅梁宋鄭謝韓唐馮于董蕭程曹袁鄧許傅沈曾彭呂蘇盧蔣蔡賈丁魏薛葉閻余潘杜戴夏鍾汪田任姜范方石姚譚廖鄒熊金陸郝孔白崔康毛邱秦江史顧侯邵孟龍萬段雷錢湯尹黎易常武喬賀賴龔文';
function kSplitAuto(name) {
  const n = String(name || '');
  if (/\s/.test(n)) return n.replace(/\s+/g, ' ');
  const m = n.match(/^([一-龥々ヶ]+)([ぁ-ゖ]+)$/); if (m) return m[1] + ' ' + m[2];
  if (!/^[一-龥々ヶ]+$/.test(n) || n.length < 3) return n;
  const three = K_THREE.find(s => n.startsWith(s) && n.length > s.length); if (three) return three + ' ' + n.slice(three.length);
  if (n.length === 3 && (K_CN.includes(n[0]) || K_ONE.includes(n[0]))) return n[0] + ' ' + n.slice(1);
  return n.slice(0, 2) + ' ' + n.slice(2);
}
function kNameSp(name) {
  const fix = ((SETUP.meta || {}).kitSplit || {})[name];
  if (fix === 0) return name;
  if (Array.isArray(fix)) return [0, ...fix].map((a, i, A) => name.slice(a, A[i + 1])).join(' '); // 区切りが2か所以上（成績表の EDIT NAME で入れたとき）
  if (fix) return name.slice(0, fix) + ' ' + name.slice(fix);
  return kSplitAuto(name);
}

// ---------- テーブル割り当て・決勝の順番・時間 ----------
// plan = { tables: { A: ['NOVICE+70|レフト|A', 'NOVICE+70|レフト|M', ...], ... }, final: ['NOVICE-70|レフト', ...], desks: 2,
//          time: { start: '11:00', right: '13:00', min: 2 } }
// 単位: ブロックなし 'C-75|レフト'、A・Bブロック 'NOVICE-70|レフト|A' / '|B' / '|M'（AB決 M1〜M3）
const K_LET = n => String.fromCharCode(65 + n);
const K_HANDS = ['レフト', 'ライト'];
function kUnits() { // 予選の単位
  const out = [];
  kDivs().forEach(d => { const k = kDivKey(d); if (kNBlocks(d) > 1) ['A', 'B', 'M'].forEach(b => out.push(k + '|' + b)); else out.push(k); });
  return out;
}
function kNBlocks(d) {
  const b = d.bracket;
  if (b && b.blocks && b.blocks.length > 1) return b.blocks.length;
  // 古い形式（blocksなし、A-/B-のIDが1つの表に混在）もA・Bブロックとして扱う
  const ids = ((b && b.matches) || []).map(m => m.id);
  if (ids.some(x => /^A-/.test(x)) && ids.some(x => /^B-/.test(x))) return 2;
  return b && b.blocks ? b.blocks.length : (+d.blocks || 1);
}
const K_TIME0 = { start: '11:00', right: '13:00', min: 2, final: '16:00' };
const K_PRESET_1220 = { // 12/20 MUSCLE GATE のタイムスケジュールどおり
  tables: {
    A: ['NOVICE+70|レフト|A', 'NOVICE-70|レフト|A', 'C-75|レフト', 'NOVICE+70|ライト|A', 'NOVICE-70|ライト|A', 'A+80|ライト'],
    B: ['NOVICE+70|レフト|B', 'NOVICE+70|レフト|M', 'NOVICE-70|レフト|B', 'NOVICE-70|レフト|M', 'B+75|レフト', 'NOVICE+70|ライト|B', 'NOVICE+70|ライト|M', 'NOVICE-70|ライト|B', 'NOVICE-70|ライト|M', 'S|ライト'],
    C: ['C+75|レフト', 'A-80|レフト', 'A+80|レフト', 'WOMEN|レフト', 'B-75|ライト', 'C-75|ライト', 'WOMEN|ライト'],
    D: ['B-75|レフト', 'S|レフト', 'C+75|ライト', 'B+75|ライト', 'A-80|ライト'],
  },
  final: K_HANDS.flatMap(hd => ['NOVICE-70', 'NOVICE+70', 'C-75', 'C+75', 'B-75', 'B+75', 'A-80', 'A+80', 'WOMEN', 'S'].map(c => c + '|' + hd)),
  time: { start: '11:00', right: '13:00', min: 2, final: '16:00' },
  // 紙の確定版どおりにする：A・Bブロックは開始をそろえない／NOVICEレフト70kg以下級Aブロックは11:40から
  sync: false, pins: { 'NOVICE-70|レフト|A': '11:40' },
  staff: { A: { ref: ['関谷', '小椎尾', '平野'], run: ['関谷'] }, B: { ref: ['加藤', '神野', '田中'], run: ['星野', '三郎'] }, C: { ref: ['花井', '河合', '政虎'], run: ['佐藤', '加藤'] }, D: { ref: ['佐藤', '金丸', '芝岡'], run: ['古屋'] } },
};
function kPlan() {
  const m = SETUP.meta || {}, n = Math.max(1, Math.min(12, +m.tables || TABLES || 4)), units = kUnits();
  const divKeys = kDivs().map(kDivKey);
  let src = m.kitPlan ? JSON.parse(JSON.stringify(m.kitPlan)) : null;
  const is1220 = /MUSCLE GATE/.test(m.name || '') && m.date === '2026.12.20';
  if (!src && is1220) src = JSON.parse(JSON.stringify(K_PRESET_1220));
  const staffSrc = (src && src.staff) || (is1220 ? K_PRESET_1220.staff : {}), staff = {};
  for (let i = 0; i < n; i++) { const t = K_LET(i), x = staffSrc[t] || {}; staff[t] = { ref: x.ref || '', run: x.run || '' }; }
  const time = Object.assign({}, K_TIME0, src && src.time);
  let tables;
  if (!src) tables = kAutoPlan(n, time).tables;
  else {
    tables = {}; for (let i = 0; i < n; i++) tables[K_LET(i)] = [];
    const used = new Set();
    Object.keys(src.tables || {}).forEach(t => (src.tables[t] || []).forEach(u => { if (!units.includes(u) || used.has(u)) return; used.add(u); (tables[t] || tables[K_LET(n - 1)]).push(u); }));
    // 保存後に増えたクラスは、終わりの早いテーブルの最後へ
    units.filter(u => !used.has(u)).forEach(u => {
      if (/\|M$/.test(u)) { // AB決は、ブロックのあるテーブルでブロックのすぐ後へ（Bブロック優先）
        const bk = ['B', 'A'].map(b => u.slice(0, -1) + b), t = bk.map(x => Object.keys(tables).find(k => tables[k].includes(x))).find(Boolean);
        if (t) { const L = tables[t], i = Math.max(...bk.map(x => L.indexOf(x))); L.splice(i + 1, 0, u); return; }
      }
      const hd = u.split('|')[1], sc = kSchedule({ tables, time }), blk = u.split('|')[2];
      let keys = Object.keys(tables);
      if (blk && keys.length > 1) { const pair = u.replace(/\|[ABM]$/, '|' + (blk === 'A' ? 'B' : 'A')); if (blk !== 'M') keys = keys.filter(t => !tables[t].includes(pair)); }
      const t = keys.slice().sort((a, b) => sc.end[hd][a] - sc.end[hd][b])[0];
      kPutUnit(tables[t], u);
    });
  }
  const final = ((src && src.final) || []).filter(k => divKeys.includes(k));
  const cats = (m.categories || []).map(c => kGroup(c.group).code);
  divKeys.filter(k => !final.includes(k)).sort((a, b) => { const [ca, ha] = a.split('|'), [cb, hb] = b.split('|'); return (ha === hb ? 0 : ha === 'レフト' ? -1 : 1) || cats.indexOf(ca) - cats.indexOf(cb); }).forEach(k => final.push(k));
  const out = { tables, final, desks: Math.max(1, Math.min(6, +((src && src.desks) || 2))), time, staff };
  if (src && src.sync === false) out.sync = false;
  if (src && src.pins) out.pins = src.pins;
  return out;
}
// 担当（1テーブル各4人まで）
const K_STAFF_N = 4;
function kStaff4(v) { const a = Array.isArray(v) ? v : String(v || '').split(/[、,，・\s]+/); const r = a.map(x => String(x || '').trim()).slice(0, K_STAFF_N); while (r.length < K_STAFF_N) r.push(''); return r; }
const kStaffTxt = (a, sep) => kStaff4(a).filter(Boolean).join(sep);
// レフトはレフトの最後、ライトはライトの最後へ
function kPutUnit(list, u) { const hd = u.split('|')[1]; if (hd === 'ライト') list.push(u); else { const i = list.findIndex(x => x.split('|')[1] === 'ライト'); list.splice(i < 0 ? list.length : i, 0, u); } }
function kUnitSize(u) { const i = kUnitInfo(u); return i ? i.n : 0; }
function kUnitLabel(u) { const [code, hd, b] = u.split('|'), d = kDivs().find(x => kDivKey(x) === code + '|' + hd); return (d ? String(d.group).replace(/[\s　]+/g, ' ') + ' ' + hd : code + ' ' + hd) + (b === 'M' ? '　AB決（M1〜M3）' : b ? '　' + b + 'ブロック' : ''); }
const kDivByKey = k => kDivs().find(d => kDivKey(d) === k);
// 単位ごとの人数・試合数・出る選手
let kInfoCache = null;
function kUnitInfo(u) {
  const sig = TID + '|' + (SETUP.rev || '') + '|' + kDivs().map(d => d.entrants.length).join(',');
  if (!kInfoCache || kInfoCache.sig !== sig) {
    const byName = {}; (SETUP.players || []).forEach(p => byName[p.name] = p.id);
    const map = {};
    kDivs().forEach(d => {
      const k = kDivKey(d), N = d.entrants.length, ms = (d.bracket && d.bracket.matches) || [];
      const qn = n => Math.max(0, 2 * n - 3); // 全勝と1敗が決まるまでの試合数（BYEは数えない）
      if (kNBlocks(d) > 1) {
        ['A', 'B'].forEach((b, i) => {
          const names = ms.filter(m => m.id.startsWith(b + '-') && m.br === 'W' && m.rnd === 1).flatMap(m => (m.slots || []).filter(x => x[0] === 'n').map(x => x[1]));
          const n = names.length || (i ? Math.floor(N / 2) : Math.ceil(N / 2));
          const ps = names.length ? names.map(x => byName[x]).filter(Boolean) : d.entrants.slice();
          map[k + '|' + b] = { div: k, hand: kHandJa(d.hand), blk: b, n, games: qn(n), ps };
        });
        map[k + '|M'] = { div: k, hand: kHandJa(d.hand), blk: 'M', n: 4, games: 3, ps: d.entrants.slice() };
      } else map[k] = { div: k, hand: kHandJa(d.hand), blk: '', n: N, games: qn(N), ps: d.entrants.slice() };
    });
    kInfoCache = { sig, map };
  }
  return kInfoCache.map[u] || null;
}
const kT2m = s => { const m = String(s || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const kM2t = m => Math.floor(m / 60) + ':' + String(Math.round(m) % 60).padStart(2, '0');
// 予定の時刻を計算する。各テーブルは上から順に、A・Bブロックは同時に始め、AB決は両ブロックの後、
// 同じ選手が出るほかのクラスとは時間を重ねない。ライトは全テーブルそろって始める。
function kSchedule(plan, onlyHand, leftEnd) {
  const tm = Object.assign({}, K_TIME0, plan.time), min = Math.max(0.5, +tm.min || 2);
  const keys = Object.keys(plan.tables), at = {}, end = {}, warn = [];
  let hEnd = {};
  K_HANDS.forEach(hd => {
    if (onlyHand && hd !== onlyHand) return;
    const t0 = hd === 'レフト' ? (kT2m(tm.start) ?? 660) : Math.max(kT2m(tm.right) ?? 0, hd === onlyHand && leftEnd != null ? leftEnd : (hEnd['レフト'] ?? 0));
    const q = {}, free = {}, idx = {}; keys.forEach(t => { q[t] = plan.tables[t].filter(u => u.split('|')[1] === hd && kUnitInfo(u)); free[t] = t0; idx[t] = 0; });
    const busy = []; // { s, e, ps:Set, div }
    const fitAfter = (est, list, by) => { // 同じ選手のクラスと重ならない時刻まで後ろへ
      for (let moved = true; moved;) { moved = false; for (const [inf, dur] of list) for (const b of busy) { if (b.div === inf.div || est >= b.e || est + dur <= b.s) continue; const sh = inf.ps.filter(p => b.ps.has(p)); if (sh.length) { est = b.e; moved = true; by.push({ u: b.u, ps: sh }); } } }
      return est;
    };
    const left = () => keys.some(t => idx[t] < q[t].length);
    while (left()) {
      let best = null;
      keys.forEach(t => {
        const u = q[t][idx[t]]; if (!u) return;
        const inf = kUnitInfo(u), dur = inf.games * min;
        let est = free[t], with2 = null; const why = { base: free[t] };
        if (plan.pins && plan.pins[u]) { const pm = kT2m(plan.pins[u]); if (pm != null) { est = Math.max(est, pm); why.pin = pm; } }
        if ((inf.blk === 'A' || inf.blk === 'B') && plan.sync !== false) {
          const pu = u.slice(0, -1) + (inf.blk === 'A' ? 'B' : 'A'), pt = keys.find(x => x !== t && q[x].includes(pu));
          if (pt && !at[pu]) { if (q[pt][idx[pt]] !== pu) return; with2 = [pt, pu]; est = Math.max(est, free[pt]); why.pair = est; }
        } else if (inf.blk === 'M') {
          const bs = ['A', 'B'].map(b => u.slice(0, -1) + b).filter(x => keys.some(k => q[k].includes(x)));
          if (bs.some(x => !at[x])) return;
          bs.forEach(x => est = Math.max(est, at[x].e)); why.m = est;
        }
        const list = [[inf, dur]]; if (with2) { const pi = kUnitInfo(with2[1]); list.push([pi, pi.games * min]); }
        why.by = []; est = fitAfter(est, list, why.by);
        if (!best || est < best.est) best = { t, u, est, dur, inf, with2, why };
      });
      if (!best) { // 並び方の都合で進めないとき：一番上を順番どおりに置く
        const t = keys.find(x => idx[x] < q[x].length), u = q[t][idx[t]], inf = kUnitInfo(u);
        best = { t, u, est: free[t], dur: inf.games * min, inf, with2: null, why: { base: free[t], by: [] } }; warn.push({ type: 'order', u });
      }
      const put = (t, u, inf, dur, why) => { at[u] = { t, s: best.est, e: best.est + dur, why: Object.assign({}, why, { base: free[t] }) }; free[t] = best.est + dur; idx[t]++; busy.push({ u, s: best.est, e: best.est + dur, ps: new Set(inf.ps), div: inf.div }); };
      put(best.t, best.u, best.inf, best.dur, best.why);
      if (best.with2) { const [pt, pu] = best.with2, pi = kUnitInfo(pu); put(pt, pu, pi, pi.games * min, best.why); }
    }
    end[hd] = {}; keys.forEach(t => end[hd][t] = free[t]);
    hEnd[hd] = Math.max(t0, ...keys.map(t => free[t]));
    hEnd[hd + '0'] = t0;
  });
  return { at, end, hEnd, warn, min };
}
// 同じ選手のクラスが続けて（間が短く）なる人
function kBackToBack(sc, gapMin) {
  const per = {}; Object.keys(sc.at).forEach(u => { const inf = kUnitInfo(u), a = sc.at[u]; if (!inf || a.e === a.s || inf.blk === 'M') return; inf.ps.forEach(p => (per[p] = per[p] || []).push({ u, div: inf.div, s: a.s, e: a.e, blk: inf.blk })); });
  const out = [];
  Object.keys(per).forEach(p => {
    const L = per[p].sort((a, b) => a.s - b.s);
    for (let i = 1; i < L.length; i++) { const x = L[i - 1], y = L[i]; if (x.div === y.div) continue; if (y.s - x.e < gapMin) out.push({ p, a: x.u, b: y.u, gap: y.s - x.e }); }
  });
  return out;
}
// 組み方のチェック（自動でも手で直したものでも）
function kCheck(plan, sc) {
  sc = sc || kSchedule(plan);
  const out = [], keys = Object.keys(plan.tables), nm = id => { const p = (SETUP.players || []).find(x => x.id === id); return p ? p.name : id; };
  const lb = u => kUnitLabel(u).replace(/^(\S+) (\S+) (\S+)/, '$1 $2 $3');
  // A・Bブロックが同じテーブル
  keys.length > 1 && kUnits().filter(u => /\|A$/.test(u)).forEach(u => { const tA = keys.find(t => plan.tables[t].includes(u)); if (tA && plan.tables[tA].includes(u.slice(0, -1) + 'B')) out.push({ lv: 2, t: tA, us: [u, u.slice(0, -1) + 'B'], msg: kUnitLabel(u.slice(0, -2)) + '：A・Bブロックが同じテーブルです' }); });
  sc.warn.forEach(w => out.push({ lv: 2, us: [w.u], msg: kUnitLabel(w.u) + '：この位置では進められません（AB決はA・Bブロックの後へ）' }));
  // ライトの開始が遅れる
  const tm = Object.assign({}, K_TIME0, plan.time), rs = kT2m(tm.right);
  if (rs != null && sc.hEnd['レフト'] > rs) out.push({ lv: 1, msg: 'レフトの終わり ' + kM2t(sc.hEnd['レフト']) + ' がライト開始 ' + tm.right + ' より遅れます（ライトは ' + kM2t(sc.hEnd['ライト0']) + ' 開始）' });
  // 待ち時間
  Object.keys(sc.at).forEach(u => {
    const a = sc.at[u], w = a.why || {}; if (a.s <= w.base) return;
    const head = 'TABLE ' + a.t + '　' + kM2t(w.base) + '〜' + kM2t(a.s) + ' 待ち（' + (a.s - w.base) + '分）：';
    if (w.by && w.by.length) { const b = w.by[w.by.length - 1]; out.push({ lv: 1, t: a.t, us: [u], msg: head + b.ps.map(nm).join('・') + ' が ' + kUnitLabel(b.u) + ' に出場中' }); }
    else if (w.m != null && a.s === w.m) out.push({ lv: 0, t: a.t, msg: head + kUnitLabel(u) + ' はA・Bブロックが終わってから' });
    else if (w.pair != null) out.push({ lv: 0, t: a.t, msg: head + kUnitLabel(u.slice(0, -2)) + ' A・Bブロックを同時に始めるため' });
  });
  // 続けて出場（間15分未満）
  kBackToBack(sc, 15).forEach(x => out.push({ lv: 1, us: [x.a, x.b], msg: nm(x.p) + '：' + kUnitLabel(x.a) + ' → ' + kUnitLabel(x.b) + (x.gap > 0 ? '（間 ' + x.gap + '分）' : '（続けて）') }));
  // 終わる時刻のずれ
  K_HANDS.forEach(hd => { const e = keys.filter(t => plan.tables[t].some(u => u.split('|')[1] === hd)).map(t => [t, sc.end[hd][t]]); if (e.length < 2) return;
    const mx = Math.max(...e.map(x => x[1])), mn = Math.min(...e.map(x => x[1]));
    if (mx - mn > 20) out.push({ lv: 1, msg: hd + 'の終わりがテーブルで ' + (mx - mn) + '分ずれています（' + e.map(x => x[0] + ' ' + kM2t(x[1])).join('／') + '）' }); });
  return out.sort((a, b) => b.lv - a.lv);
}
// 自動で組む：レフト→ライトの順に、終わる時刻がそろい、待ち時間が少なく、同じ選手が続けて出ないように
let kAutoCache = {};
function kAutoPlan(n, time) {
  const sig = [TID, SETUP.rev || '', n, time.start, time.right, time.min, kUnits().map(u => u + ':' + kUnitInfo(u).games).join(',')].join('/');
  if (!kAutoCache[sig]) kAutoCache[sig] = kAutoPlanRun(n, time);
  return JSON.parse(JSON.stringify(kAutoCache[sig]));
}
function kAutoPlanRun(n, time) {
  const keys = Array.from({ length: n }, (_, i) => K_LET(i)), all = kUnits().filter(u => kUnitInfo(u));
  const tables = {}; keys.forEach(t => tables[t] = []);
  let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
  let leftEnd = null; const fixed = {};
  K_HANDS.forEach(hd => {
    const units = all.filter(u => u.split('|')[1] === hd);
    const cost = tb => {
      const sc = kSchedule({ tables: tb, time }, hd, leftEnd), ends = keys.map(t => sc.end[hd][t]), mx = Math.max(...ends), t0 = sc.hEnd[hd + '0'];
      let c = (mx - t0) * 100 + keys.reduce((a, t, i) => a + (mx - ends[i]), 0) * 4 + sc.warn.length * 5000;
      // テーブルの空き時間
      keys.forEach(t => { let f = t0; tb[t].forEach(u => { const a = sc.at[u]; if (a) { c += (a.s - f) * 6; f = a.e; } }); });
      // A・Bブロックが同じテーブル
      units.forEach(u => { if (/\|A$/.test(u)) { const tA = keys.find(t => tb[t].includes(u)), tB = keys.find(t => tb[t].includes(u.slice(0, -1) + 'B')); if (n > 1 && tA === tB) c += 100000; } });
      const at = Object.assign({}, fixed, sc.at);
      c += kBackToBack({ at }, 15).length * 600;
      return c;
    };
    // はじめの形：試合数の多い順に、終わりの早いテーブルへ（A・Bは別々のテーブルへ同時に、AB決はその後）
    const init = () => {
      const tb = {}; keys.forEach(t => tb[t] = []);
      const load = {}; keys.forEach(t => load[t] = 0);
      const g = u => kUnitInfo(u).games;
      const items = units.filter(u => !/\|[BM]$/.test(u)).map(u => ({ u, w: /\|A$/.test(u) ? Math.max(g(u), g(u.slice(0, -1) + 'B')) + 3 : g(u), r: rnd() }));
      items.sort((a, b) => (b.w - a.w) || (a.r - b.r));
      items.forEach(({ u }) => {
        const ord = keys.slice().sort((a, b) => (load[a] - load[b]) || (rnd() - 0.5));
        if (/\|A$/.test(u) && n > 1) {
          const [t1, t2] = ord, gA = g(u), gB = g(u.slice(0, -1) + 'B'), m = Math.max(load[t1], load[t2]);
          tb[t1].push(u); tb[t2].push(u.slice(0, -1) + 'B'); load[t1] = m + gA; load[t2] = m + gB;
          const tm = load[t1] <= load[t2] ? t1 : t2; tb[tm].push(u.slice(0, -1) + 'M'); load[tm] = Math.max(load[t1], load[t2]) + 3;
        } else if (/\|A$/.test(u)) { const b = u.slice(0, -1); tb[ord[0]].push(u, b + 'B', b + 'M'); load[ord[0]] += g(u) + g(b + 'B') + 3; }
        else { tb[ord[0]].push(u); load[ord[0]] += g(u); }
      });
      return tb;
    };
    const clone = tb => { const o = {}; keys.forEach(t => o[t] = tb[t].slice()); return o; };
    let best = null, bestC = Infinity;
    for (let rs = 0; rs < 8; rs++) {
      let cur = init(), cc = cost(cur), bc = cur, bcc = cc;
      const IT = 1500;
      for (let it = 0; it < IT; it++) {
        const temp = 400 * Math.pow(0.005, it / IT);
        const nx = clone(cur), ts = keys.filter(t => nx[t].length);
        if (!ts.length) break;
        const t1 = ts[Math.floor(rnd() * ts.length)], i1 = Math.floor(rnd() * nx[t1].length), r = rnd();
        if (r < 0.4) { const u = nx[t1].splice(i1, 1)[0], t2 = keys[Math.floor(rnd() * n)]; nx[t2].splice(Math.floor(rnd() * (nx[t2].length + 1)), 0, u); }
        else if (r < 0.75) { const t2 = ts[Math.floor(rnd() * ts.length)], i2 = Math.floor(rnd() * nx[t2].length); [nx[t1][i1], nx[t2][i2]] = [nx[t2][i2], nx[t1][i1]]; }
        else { const i2 = Math.floor(rnd() * nx[t1].length); [nx[t1][i1], nx[t1][i2]] = [nx[t1][i2], nx[t1][i1]]; }
        const nc = cost(nx);
        if (nc <= cc || rnd() < Math.exp((cc - nc) / temp)) { cur = nx; cc = nc; if (cc < bcc) { bc = cur; bcc = cc; } }
      }
      if (bcc < bestC) { best = bc; bestC = bcc; }
    }
    keys.forEach(t => tables[t].push(...best[t]));
    const sc = kSchedule({ tables: best, time }, hd, leftEnd);
    Object.assign(fixed, sc.at); if (hd === 'レフト') leftEnd = sc.hEnd['レフト'];
  });
  return { tables };
}

// ---------- 1. エントリー一覧（A4縦） ----------
function kEntryRows() {
  const byId = {}; (SETUP.players || []).forEach(p => byId[p.id] = p);
  const cats = ((SETUP.meta || {}).categories || []).map(c => c.group);
  const divs = kDivs().slice().sort((a, b) => (cats.indexOf(a.group) - cats.indexOf(b.group)) || (kHandJa(a.hand) === 'ライト' ? -1 : 1));
  return divs.map(d => ({ d, title: kDivTitle(d), list: d.entrants.map(id => byId[id]).filter(Boolean) }));
}
async function kEntryPdf() {
  const ev = kEv(), D = await KP.doc(['R', 'B', 'K'], ev.full + ' エントリー一覧');
  const [W, H] = A4P, L = 28, R = W - 28, colX = [L, L + 30, L + 170, L + 300, R];
  let pg = null, y = 0, pno = 0;
  const newPage = () => {
    pg = D.page(W, H); pno++; y = 36;
    pg.text(L, y + 12, ev.full + '　エントリー一覧', { f: 'K', size: 13 });
    pg.text(R, y + 12, kPlayers().length + '名', { f: 'B', size: 10, a: 'end' });
    y += 26;
  };
  const head = () => {
    pg.rect(L, y, R - L, 15, { fill: '#e6e6e6', stroke: '#000', sw: 0.6 });
    ['No.', '氏名', 'フリガナ', '所属チーム'].forEach((s, i) => pg.textC(colX[i] + 4, y + 7.5, s, { f: 'B', size: 8 }));
    y += 15;
  };
  newPage();
  kEntryRows().forEach(sec => {
    if (y + 22 + 15 + 16 * Math.min(3, sec.list.length) > H - 30) newPage();
    pg.rect(L, y, R - L, 20, { fill: '#000' });
    pg.textC(L + 8, y + 10, sec.title + '（' + sec.list.length + '名）', { f: 'B', size: 11, fill: '#fff' });
    y += 20; head();
    sec.list.forEach((p, i) => {
      if (y + 16 > H - 30) { newPage(); pg.textC(L, y + 6, sec.title + '（つづき）', { f: 'B', size: 9 }); y += 14; head(); }
      if (i % 2) pg.rect(L, y, R - L, 16, { fill: '#f3f3f3' });
      pg.line(L, y + 16, R, y + 16, { sw: 0.4, stroke: '#999999' });
      pg.textC(colX[0] + 4, y + 8, i + 1, { size: 8.5 });
      pg.textC(colX[1] + 4, y + 8, kNameSp(p.name), { f: 'B', size: 10, maxW: colX[2] - colX[1] - 8 });
      pg.textC(colX[2] + 4, y + 8, kKana(p), { size: 8.5, maxW: colX[3] - colX[2] - 8 });
      pg.textC(colX[3] + 4, y + 8, p.team && p.team !== '無所属' ? p.team : '', { size: 8.5, maxW: colX[4] - colX[3] - 8 });
      y += 16;
    });
    pg.rect(L, y - 16 * sec.list.length - 15, R - L, 16 * sec.list.length + 15, { stroke: '#000', sw: 0.8 });
    y += 12;
  });
  return D.save();
}
// Excel（.xlsx）。シート1枚：クラス／No.／氏名／フリガナ／所属チーム
function kEntryXlsx() {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = [['クラス', 'No.', '氏名', 'フリガナ', '所属チーム']];
  kEntryRows().forEach(sec => sec.list.forEach((p, i) => rows.push([sec.title, i + 1, kNameSp(p.name), kKana(p), p.team && p.team !== '無所属' ? p.team : ''])));
  const colL = i => String.fromCharCode(65 + i);
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="36" customWidth="1"/><col min="2" max="2" width="6" customWidth="1"/><col min="3" max="4" width="22" customWidth="1"/><col min="5" max="5" width="24" customWidth="1"/></cols><sheetData>' +
    rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => typeof v === 'number' ? `<c r="${colL(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${colL(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t>${esc(v)}</t></is></c>`).join('') + '</row>').join('') +
    '</sheetData></worksheet>';
  const files = [
    { path: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { path: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { path: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="エントリー一覧" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { path: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { path: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Yu Gothic"/></font><font><b/><sz val="11"/><name val="Yu Gothic"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>' },
    { path: 'xl/worksheets/sheet1.xml', data: sheet },
  ];
  return KP.zip(files);
}

// ---------- 2. トーナメント表（A3横、印刷した表と同じ） ----------
async function kBracketPdf(ids) {
  const ev = kEv(), D = await KP.doc(['R', 'B'], ev.full + ' トーナメント表');
  const keep = window.shTW;
  window.shTW = (s, fs, wt) => D.F[(wt || 400) >= 700 ? 'B' : 'R'].widthOfTextAtSize(String(s), fs);
  try {
    T.classes.filter(c => !ids || ids.includes(c.id)).forEach(c => { const svg = sheetSVG2(c, { filled: false }); if (!svg) return; D.page(A3L[0], A3L[1]).svg(svg); });
  } finally { window.shTW = keep; }
  return D.save();
}
function kBracketFile(c, i) { return String(i + 1).padStart(2, '0') + '_' + KP.safeName(shTitle(c).replace(/（(\d+)名）/, '_$1名').replace(/[\s　]+/g, '_')) + '.pdf'; }

// ---------- 3. 予備の空欄トーナメント表（2〜48名、元の表の右上だけ大会名に差し替え） ----------
async function kBlankPdf() {
  const ev = kEv(), D = await KP.load('img/kit/blank_brackets.pdf', ['B']);
  D.pages.forEach(pg => { pg.rect(780, 18.5, 384, 25.5, { fill: '#000' }); pg.text(1160, 36.4, ev.full, { f: 'B', size: 13, a: 'end', fill: '#fff', maxW: 370 }); });
  D.pdf.setTitle(ev.full + ' 予備 空欄トーナメント表');
  return D.save();
}

// ---------- 4. 選手ネームホルダー（A3横に 98×63mm を16枚） ----------
function kLogos() {
  const pv = (typeof PRIV !== 'undefined' && PRIV && PRIV.kitLogos) || {};
  const m = SETUP.meta || {}, mg = /MUSCLE GATE/.test(m.name || '');
  return { top: pv.top || (mg ? 'img/kit/musclegate.png' : ''), bottom: pv.bottom || (mg ? 'img/kit/golds.png' : ''), jawa: 'img/jawa.png' };
}
async function kNamePdf(blankOnly, ids) {
  const ev = kEv(), D = await KP.doc(['R', 'K', 'CB', 'CM', 'RB'], ev.full + ' 選手ネームホルダー');
  const lg = kLogos(), imgTop = await D.img(lg.top), imgBot = await D.img(lg.bottom), imgJ = await D.img(lg.jawa);
  const [W, H] = A3L, CW = 98 * KMM, CH = 63 * KMM, X0 = (W - 4 * CW) / 2, Y0 = (H - 4 * CH) / 2, mm = KMM;
  const list = blankOnly ? [] : kPlayers().filter(e => !ids || ids.includes(e.p.id)).map(e => ({ e, k: kKana(e.p) || e.p.name })).sort((a, b) => a.k.localeCompare(b.k, 'ja')).map(x => x.e);
  const cards = blankOnly ? Array(16).fill(null) : list;
  const qrOn = !(SETUP.meta || {}).locked; // 終わってロックした大会の名札は、前のまま
  const marks = pg => {
    for (let i = 0; i <= 4; i++) {
      const x = X0 + i * CW, y = Y0 + i * CH;
      pg.line(x, 14.4 * mm, x, 20.3 * mm, { sw: 0.5 }); pg.line(x, H - 20.3 * mm, x, H - 14.4 * mm, { sw: 0.5 });
      pg.line(3.7 * mm, y, 11.9 * mm, y, { sw: 0.5 }); pg.line(W - 11.9 * mm, y, W - 3.7 * mm, y, { sw: 0.5 });
    }
  };
  const card = (pg, x, y, e) => {
    pg.rect(x, y, CW, CH, { stroke: '#8c8c8c', sw: 0.6 });
    pg.rect(x + 0.75 * mm, y + 0.75 * mm, CW - 1.5 * mm, CH - 1.5 * mm, { stroke: '#111111', sw: 3.4 });
    const X = v => x + v * mm, Y = v => y + v * mm;
    // 上：大会ロゴ＋ARMWRESTLING TOURNAMENT +
    if (imgTop) pg.fit(imgTop, X(13.9), Y(3.0), 28.4 * mm, 11 * mm);
    const tx = imgTop ? X(45.7) : X(49), ta = imgTop ? 'start' : 'middle';
    pg.text(tx, Y(7.6), 'ARMWRESTLING', { f: 'CB', size: 15.5, ls: 1.1, a: ta });
    pg.text(tx, Y(13.2), 'TOURNAMENT', { f: 'CB', size: 15.5, ls: 1.1, a: ta });
    const tw = pg.tw('TOURNAMENT', 15.5, 'CB', 1.1);
    pg.text(tx + (ta === 'start' ? tw + 4 : tw / 2 + 4), Y(13.2), '+', { f: 'CB', size: 15.5, fill: '#777777' });
    // 名前の枠
    pg.rect(X(4.1), Y(15.4), 89.7 * mm, 17.3 * mm, { stroke: '#111111', sw: 1.4, r: 1.6 * mm });
    pg.rect(X(4.1), Y(34.4), 89.7 * mm, 12.7 * mm, { stroke: '#111111', sw: 1.4, r: 1.6 * mm });
    pg.line(X(6.8), Y(38.1), X(91.1), Y(38.1), { sw: 0.4, stroke: '#9a9a9a' });
    const cxs = [20.8, 48.9, 76.9];
    ['CLASS', 'WEIGHT', 'ARM'].forEach((s, i) => pg.text(X(cxs[i]), Y(37.3), s, { f: 'CM', size: 6.2, ls: 1, a: 'middle', fill: '#333333' }));
    if (e) {
      const k = kKana(e.p), nx = qrOn ? 41.2 : 48.95, nw = (qrOn ? 69 : 84) * mm; // 受付用QRがあるときは、名前を左へ寄せる
      if (k && k !== e.p.name) { pg.text(X(nx), Y(19.6), k, { f: 'R', size: 6.6, a: 'middle', ls: 0.8 }); pg.text(X(nx), Y(29.9), e.p.name, { f: 'K', size: 28.5, a: 'middle', ls: 1, maxW: nw }); }
      else pg.text(X(nx), Y(28.2), e.p.name, { f: 'K', size: 28.5, a: 'middle', ls: 1, maxW: nw });
      if (qrOn) { // 受付（CHECK-IN）で読み取るQR
        const q = qrcode(0, 'M'); q.addData(ciCode(e.p.id)); q.make();
        const n = q.getModuleCount(), size = 14 * mm, c = size / n, qx = X(78.2), qy = Y(17.05);
        for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) if (q.isDark(r, i)) pg.rect(qx + i * c, qy + r * c, c + 0.05, c + 0.05, { fill: '#000' });
      }
      const rows = e.groups.map(g => { const G = kGroup(g.group); return [G.cls, G.wt, g.hands.size > 1 ? 'L/R' : g.hands.has('ライト') ? 'RIGHT' : 'LEFT']; });
      const sz = rows.length > 1 ? 13.5 : 20, base = rows.length > 1 ? [42.0, 46.1] : [44.9];
      rows.slice(0, 2).forEach((r, ri) => r.forEach((v, i) => pg.text(X(cxs[i]), Y(base[ri]), v, { f: 'CB', size: sz, a: 'middle', maxW: 26 * mm })));
    }
    // 下：スポンサーロゴ｜日付・会場｜JAWA
    pg.line(X(4.1), Y(52.1), X(93.8), Y(52.1), { sw: 0.4, stroke: '#cfcfcf' });
    if (imgBot) pg.fit(imgBot, X(11.7), Y(53.5), 24.5 * mm, 6.5 * mm);
    pg.line(X(40.3), Y(53.4), X(40.3), Y(60.1), { sw: 0.6, stroke: '#555555' });
    pg.text(X(51.3), Y(56.7), ev.date, { f: 'CB', size: 10, a: 'middle', ls: 0.6 });
    pg.text(X(51.3), Y(59.5), ev.venue, { f: 'CM', size: 5.8, a: 'middle', maxW: 19 * mm });
    pg.line(X(62.3), Y(53.4), X(62.3), Y(60.1), { sw: 0.6, stroke: '#555555' });
    if (imgJ) pg.fit(imgJ, X(66.2), Y(53.0), 20 * mm, 8 * mm);
  };
  const pages = Math.max(1, Math.ceil(cards.length / 16));
  for (let p = 0; p < pages; p++) {
    const pg = D.page(W, H); marks(pg);
    for (let i = 0; i < 16; i++) { const e = cards[p * 16 + i]; if (e === undefined) continue; card(pg, X0 + (i % 4) * CW, Y0 + Math.floor(i / 4) * CH, e); }
  }
  return D.save();
}

// ---------- 5. 受付（チェックシート A4縦・案内掲示 A4横） ----------
function kDeskSplit() {
  const plan = kPlan(), n = plan.desks;
  const rows = kPlayers().map(e => { const k = kKana(e.p); return { e, k, row: kRow(k) }; });
  const cnt = KROWS.map((_, i) => rows.filter(r => r.row === i).length);
  const other = rows.filter(r => r.row < 0);
  // 行の切れ目で、人数がなるべく同じになるように分ける
  const used = KROWS.map((_, i) => i).filter(i => cnt[i]);
  const total = rows.length, desks = [];
  let start = 0;
  for (let d = 0; d < n && start < used.length; d++) {
    if (d === n - 1) { desks.push(used.slice(start)); break; }
    const target = total * (d + 1) / n; let acc = desks.flat().reduce((a, i) => a + cnt[i], 0), best = start, bestDiff = Infinity;
    for (let j = start; j < used.length - (n - 1 - d); j++) { acc += cnt[used[j]]; const diff = Math.abs(acc - target); if (diff < bestDiff) { bestDiff = diff; best = j; } }
    desks.push(used.slice(start, best + 1)); start = best + 1;
  }
  // 行の範囲は、あ行〜わ行を切れ目なく分ける（人のいない行も含める）
  let from = 0;
  desks.forEach((rs, di) => { const to = di === desks.length - 1 ? 9 : rs[rs.length - 1]; desks[di] = []; for (let i = from; i <= to; i++) desks[di].push(i); from = to + 1; });
  return desks.map((rs, di) => {
    const list = rows.filter(r => rs.includes(r.row) || (di === desks.length - 1 && r.row < 0)).sort((a, b) => (a.k || a.e.p.name).localeCompare(b.k || b.e.p.name, 'ja'));
    const a = KROWS[rs[0]][0], b = KROWS[rs[rs.length - 1]][0];
    return { no: di + 1, rows: rs, label: rs.length > 1 ? a + '〜' + b + '行' : a + '行', list, other: di === desks.length - 1 ? other.length : 0 };
  });
}
const K_CIRC = '①②③④⑤⑥⑦⑧⑨';
const kClassText = g => String(g.group).replace(/[\s　]+/g, ' ') + '（' + ['ライト', 'レフト'].filter(h => g.hands.has(h)).map(h => h === 'ライト' ? '右' : '左').join('・') + '）';
async function kCheckPdf() {
  const ev = kEv(), D = await KP.doc(['R', 'B', 'K'], ev.full + ' 選手受付チェックシート');
  const [W, H] = A4P, mm = KMM, cx = [9.2, 19.6, 30.3, 71.8, 107.2, 184.8, 200.9].map(v => v * mm), RH = 7.6 * mm, GH = 5.5 * mm, HH = 6.2 * mm, BOT = H - 12 * mm;
  kDeskSplit().forEach(dk => {
    const items = []; let lastRow = null;
    dk.list.forEach(r => { const rr = r.row < 0 ? 'その他' : KROWS[r.row][0] + '行'; if (rr !== lastRow) { items.push({ g: rr }); lastRow = rr; } items.push({ r }); });
    // ページ分け
    const pages = []; let cur = [], y = 0;
    const top = 38.1 * mm + HH;
    items.forEach(it => { const hgt = it.g ? GH : RH; if (top + y + hgt > BOT || (it.g && top + y + GH + RH > BOT)) { pages.push(cur); cur = []; y = 0; } cur.push(it); y += hgt; });
    if (cur.length) pages.push(cur);
    pages.forEach((its, pi) => {
      const pg = D.page(W, H);
      pg.rect(cx[0], 7.9 * mm, cx[6] - cx[0], 15.2 * mm, { fill: '#000' });
      pg.textC(13.4 * mm, 15.5 * mm, '受付' + (K_CIRC[dk.no - 1] || dk.no) + '　名字が「' + dk.label + '」の方', { f: 'K', size: 21, fill: '#fff', cap: 0.38 });
      pg.text(cx[6] - 5 * mm, 14.2 * mm, dk.list.length + '名', { f: 'K', size: 14, a: 'end', fill: '#fff' });
      pg.text(cx[6] - 5 * mm, 20.4 * mm, (pi + 1) + ' / ' + pages.length + ' ページ', { f: 'R', size: 8.5, a: 'end', fill: '#fff' });
      pg.text(cx[0], 29.2 * mm, '選手受付チェックシート　' + ev.full, { size: 8.5 });
      pg.text(cx[0], 34.6 * mm, '受付したら「受付」に✓', { f: 'B', size: 8.5 });
      let y = 38.1 * mm;
      pg.rect(cx[0], y, cx[6] - cx[0], HH, { fill: '#dcdcdc' });
      ['受付', '検量', 'よみ', '氏名', '出場クラス（右＝ライト／左＝レフト）', 'メモ'].forEach((s, i) => pg.textC((cx[i] + cx[i + 1]) / 2, y + HH / 2, s, { f: 'B', size: 7.5, a: 'middle' }));
      const yTop = y; y += HH; let zebra = 0;
      const vlines = [];
      its.forEach(it => {
        if (it.g) { pg.rect(cx[0], y, cx[6] - cx[0], GH, { fill: '#333333' }); pg.textC(cx[0] + 3 * mm, y + GH / 2, it.g, { f: 'B', size: 9, fill: '#fff' }); y += GH; zebra = 0; return; }
        const r = it.r, e = r.e, multi = e.groups.length > 1;
        if (zebra++ % 2) pg.rect(cx[0], y, cx[6] - cx[0], RH, { fill: '#f2f2f2' });
        vlines.push([y, y + RH]);
        pg.rect(cx[0] + 2.6 * mm, y + 1.5 * mm, 4.6 * mm, 4.6 * mm, { stroke: '#000', sw: 1, fill: '#ffffff' });
        if (e.groups.some(g => kGroup(g.group).limit)) { pg.rect(cx[1] + 2.4 * mm, y + 1.8 * mm, 4.4 * mm, 4.2 * mm, { stroke: '#888888', sw: 0.9, fill: '#ffffff' }); pg.textC(cx[1] + 4.6 * mm, y + RH / 2, '検', { f: 'B', size: 7.5, a: 'middle', fill: '#888888' }); }
        pg.textC(cx[2] + 2 * mm, y + RH / 2, r.k, { f: 'B', size: 9.5, maxW: cx[3] - cx[2] - 4 * mm });
        pg.textC(cx[3] + 2 * mm, y + RH / 2, e.p.name, { size: 9.5, maxW: cx[4] - cx[3] - 4 * mm });
        if (multi) {
          pg.rect(cx[4] + 0.4, y + 0.4, cx[5] - cx[4] - 0.8, RH - 0.8, { fill: '#cfcfcf', stroke: '#000', sw: 1.4 });
          e.groups.slice(0, 2).forEach((g, gi) => pg.text(cx[4] + 2 * mm, y + (gi ? 6.2 : 3.4) * mm, kClassText(g), { f: 'B', size: 6.6, maxW: cx[5] - cx[4] - 16 * mm }));
          pg.rect(cx[5] - 11.5 * mm, y + 1.6 * mm, 9.5 * mm, 4.4 * mm, { fill: '#000' }); pg.textC(cx[5] - 6.75 * mm, y + RH / 2, 'W', { f: 'K', size: 9, a: 'middle', fill: '#fff' });
        } else pg.textC(cx[4] + 2 * mm, y + RH / 2, kClassText(e.groups[0]), { size: 8.5, maxW: cx[5] - cx[4] - 4 * mm });
        pg.line(cx[0], y + RH, cx[6], y + RH, { sw: 0.5 });
        y += RH;
      });
      pg.rect(cx[0], yTop, cx[6] - cx[0], y - yTop, { stroke: '#000', sw: 1 });
      pg.line(cx[0], yTop + HH, cx[6], yTop + HH, { sw: 0.8 });
      for (let i = 1; i < 6; i++) { pg.line(cx[i], yTop, cx[i], yTop + HH, { sw: 0.5 }); vlines.forEach(([a, b]) => pg.line(cx[i], a, cx[i], b, { sw: 0.5 })); }
    });
  });
  return D.save();
}
async function kDeskSignPdf() {
  const ev = kEv(), D = await KP.doc(['R', 'B', 'K'], ev.full + ' 受付案内掲示');
  const [W, H] = A3L, z = W / A4L[0], Z = v => v * z;
  kDeskSplit().forEach(dk => {
    const pg = D.page(W, H);
    pg.rect(Z(30), Z(30), W - Z(60), H - Z(60), { stroke: '#000', sw: Z(1.8) });
    pg.rect(Z(30), Z(30), W - Z(60), Z(106), { fill: '#000' });
    pg.textC(W / 2, Z(84), '選手受付 ' + (K_CIRC[dk.no - 1] || dk.no), { f: 'K', size: Z(46), a: 'middle', fill: '#fff' });
    pg.textC(W / 2, Z(172), 'お名前（名字）が', { f: 'K', size: Z(30), a: 'middle' });
    pg.textC(W / 2, Z(272), '「' + dk.label + '」の方', { f: 'K', size: Z(84), a: 'middle', maxW: W - Z(110) });
    const kana = []; for (let i = dk.rows[0]; i <= dk.rows[dk.rows.length - 1]; i++) kana.push(i === 9 ? 'わ' : KROWS[i][1]);
    const half = Math.floor(kana.length / 2), lines = kana.length > 3 ? [kana.slice(0, half), kana.slice(half)] : [kana];
    lines.forEach((ln, li) => pg.textC(W / 2, Z(383 + li * 49), ln.join('　'), { f: 'K', size: Z(25), a: 'middle', ls: Z(1.5) }));
    pg.textC(W / 2, Z(383 + (lines.length - 1) * 49 + 62), '外国籍の方は、カタカナ表記の最初の文字でお並びください', { f: 'B', size: Z(12.5), a: 'middle' });
    pg.textC(W / 2, Z(544), ev.full, { size: Z(8.5), a: 'middle', fill: '#444444' });
  });
  return D.save();
}

// ---------- 6. テーブル表示（予選・決勝、横・縦 A3）／進行台・受付表示 ----------
function kSignCls(key) { const [code, hd] = key.split('|'); return { code, en: kHandEn(hd) }; }
function kTableBox(pg, x, y, w, h, letter, aSize) {
  pg.rect(x, y, w, h, { stroke: '#000', sw: 10 });
  pg.text(x + 22, y + 62, 'TABLE', { f: 'K', size: 50 });
  pg.text(x + w / 2, y + h - 0.12 * h, letter, { f: 'K', size: aSize, a: 'middle' });
}
async function kTableSignPdf(kind, portrait) { // kind: 'qual' | 'final'
  const ev = kEv(), plan = kPlan(), D = await KP.doc(['K'], ev.full + (kind === 'final' ? ' テーブル表示 決勝' : ' テーブル表示 予選'));
  const [W, H] = portrait ? A3P : A3L;
  if (kind === 'qual') {
    Object.keys(plan.tables).forEach(t => {
      const seen = new Set();
      plan.tables[t].forEach(u => {
        const k = u.split('|').slice(0, 2).join('|'); if (seen.has(k)) return; seen.add(k);
        const s = kSignCls(k), pg = D.page(W, H);
        if (!portrait) { kTableBox(pg, 43, 91, 475, 643, t, 540); pg.text(853, 345, s.code, { f: 'K', size: 175, a: 'middle', maxW: 590 }); pg.text(853, 643, s.en, { f: 'K', size: 155, a: 'middle', maxW: 590 }); }
        else { kTableBox(pg, 54, 79, 731, 479, t, 468); pg.text(W / 2, 785, s.code, { f: 'K', size: 148, a: 'middle', maxW: 760 }); pg.text(W / 2, 1055, s.en, { f: 'K', size: 158, a: 'middle', maxW: 760 }); }
      });
    });
  } else {
    plan.final.forEach(k => {
      const s = kSignCls(k), pg = D.page(W, H);
      if (!portrait) { pg.rect(58, 60, 1070, 252, { stroke: '#000', sw: 7 }); pg.text(W / 2, 259, 'FINAL', { f: 'K', size: 211, a: 'middle' }); pg.text(W / 2, 545, s.code, { f: 'K', size: 210, a: 'middle', maxW: 1080 }); pg.text(W / 2, 744, s.en, { f: 'K', size: 138, a: 'middle' }); }
      else { pg.rect(54, 173, 727, 248, { stroke: '#000', sw: 7 }); pg.text(W / 2, 371, 'FINAL', { f: 'K', size: 207, a: 'middle', maxW: 640 }); pg.text(W / 2, 785, s.code, { f: 'K', size: 148, a: 'middle', maxW: 760 }); pg.text(W / 2, 1055, s.en, { f: 'K', size: 158, a: 'middle', maxW: 760 }); }
    });
  }
  return D.save();
}
async function kDeskPdf() { // 進行台（テーブルの数だけ）＋受付
  const ev = kEv(), plan = kPlan(), D = await KP.doc(['K'], ev.full + ' 進行台・受付表示');
  const [W, H] = A3L;
  Object.keys(plan.tables).forEach(t => { const pg = D.page(W, H); kTableBox(pg, 67, 168, 475, 509, t, 410); pg.text(852, 511, '進行', { f: 'K', size: 230, a: 'middle' }); });
  const pg = D.page(W, H); pg.text(W / 2, 596, '受付', { f: 'K', size: 410, a: 'middle' });
  return D.save();
}

// ---------- 7. 観客用QRポスター（A3縦・白黒） ----------
function kQrUrl() { if (/^(localhost|127\.)/.test(location.hostname)) return 'https://awtm.kanagawa-aw.com/'; return location.origin + location.pathname.replace(/[^/]*$/, '').replace(/login\/$/, ''); }
async function kQrPdf() {
  const ev = kEv(), D = await KP.doc(['B', 'K', 'BB'], ev.full + ' 観客用QRコード');
  const [W, H] = A3P, pg = D.page(W, H), url = kQrUrl();
  pg.rect(36, 36, W - 72, H - 72, { stroke: '#000', sw: 3, r: 24 });
  const lg = await D.img('img/kit/jawa_gray.png'); pg.fit(lg, W / 2 - 115, 90, 230, 87);
  // 1段目：日付、2段目：大会名
  // 大会名が長いときは、区切り（スペース）で2行にする
  const mw = W - 140, nm = ev.name, fits = (t, z) => pg.tw(t, z, 'BB', 3 * z / 50) <= mw;
  let lines = [nm];
  if (!fits(nm, 34)) {
    const sp = [...nm.matchAll(/[ 　]/g)].map(m => m.index);
    if (sp.length) { const mid = nm.length / 2, i = sp.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]; lines = [nm.slice(0, i).trim(), nm.slice(i + 1).trim()]; }
    else { const i = Math.ceil(nm.length / 2); lines = [nm.slice(0, i), nm.slice(i)]; }
  }
  if (lines.length === 1) {
    if (ev.date) pg.text(W / 2, 232, ev.date, { f: 'BB', size: 40, a: 'middle', ls: 4 });
    pg.text(W / 2, ev.date ? 292 : 270, nm, { f: 'BB', size: 50, a: 'middle', ls: 3, maxW: mw });
  } else {
    if (ev.date) pg.text(W / 2, 214, ev.date, { f: 'BB', size: 30, a: 'middle', ls: 3 });
    const z = Math.min(34, ...lines.map(t => { let k = 34; while (k > 14 && !fits(t, k)) k -= 0.5; return k; }));
    lines.forEach((t, k) => pg.text(W / 2, (ev.date ? 256 : 246) + k * (z + 9), t, { f: 'BB', size: z, a: 'middle', ls: 3 * z / 50 }));
  }
  pg.line(W / 2 - 212, 326, W / 2 + 212, 326, { sw: 2 });
  pg.text(W / 2, 418, 'BRACKET & RESULTS', { f: 'BB', size: 113, a: 'middle', ls: 3.5, maxW: W - 140 });
  pg.text(W / 2, 482, 'トーナメント表・試合結果', { f: 'K', size: 26, a: 'middle', ls: 8 });
  // ● LIVE リアルタイム更新
  const bw = 300, bx = W / 2 - bw / 2, by = 506;
  pg.rect(bx, by, bw, 47, { stroke: '#000', sw: 2.4, r: 23.5 });
  pg.circle(bx + 28, by + 23.5, 6.5, { fill: '#000' });
  pg.text(bx + 43, by + 37, 'LIVE', { f: 'BB', size: 36, ls: 2 });
  pg.text(bx + 114, by + 33, 'リアルタイム更新', { f: 'K', size: 18, ls: 1.5 });
  // QR
  const qr = qrcode(0, 'Q'); qr.addData(url); qr.make();
  const n = qr.getModuleCount(), size = 324, cell = size / n, qx = W / 2 - size / 2, qy = 626;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) pg.rect(qx + c * cell, qy + r * cell, cell + 0.3, cell + 0.3, { fill: '#000' });
  pg.text(W / 2, 1040, url.replace(/^https?:\/\//, '').replace(/\/$/, '').toUpperCase(), { f: 'BB', size: 34, a: 'middle', ls: 3 });
  return D.save();
}

// ---------- 9. タイムスケジュール（A3横・画面の図と同じもの） ----------
const K_TT_COL = { NOVICE: '#d9d9d9', C: '#9dc3e6', B: '#a9d18e', A: '#ffd966', WOMEN: '#f4a6a6', S: '#b4a7d6' };
const K_TT_MORE = ['#f8cbad', '#c5e0b4', '#bdd7ee', '#ffe699', '#d5a6bd', '#b7dee8'];
function kTTColor(cls) { if (K_TT_COL[cls]) return K_TT_COL[cls]; let h = 0; for (const c of cls) h = (h * 31 + c.charCodeAt(0)) >>> 0; return K_TT_MORE[h % K_TT_MORE.length]; }
const kEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kTW = (s, size) => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) < 0x2000 ? 0.58 : 1), 0) * size;
function kFinalTimes(P) {
  const tm = Object.assign({}, K_TIME0, P.time), min = Math.max(0.5, +tm.min || 2), n = P.final.length;
  const fs = kT2m(tm.final) ?? 960, fe = fs + Math.ceil(n * 1.5 * min / 10) * 10; // 決勝：1クラス平均1.5試合
  return { fs, fe, ae: fe + (+tm.award || 30) };
}
// 図（SVG文字列）。W=1190 / H は内容しだい。bad: 注意のある単位
function kTimelineSVG(P, sc, opt) {
  opt = opt || {};
  const ev = kEv(), keys = Object.keys(P.tables), W = 1190, L = 70, R = W - 40;
  const t0 = Math.floor(Math.min(sc.hEnd['レフト0'] ?? 660, ...Object.values(sc.at).map(a => a.s)) / 30) * 30;
  const tEnd = Math.ceil((Math.max(sc.hEnd['ライト'] || 0, sc.hEnd['レフト'] || 0) + 10) / 30) * 30;
  const px = (R - L) / Math.max(30, tEnd - t0), X = m => L + (m - t0) * px;
  const rowH = Math.max(52, Math.min(92, 380 / Math.max(1, keys.length))), top = 128, gy = top + 14;
  const out = [];
  const T = (x, y, str, size, o) => { o = o || {}; out.push('<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + size.toFixed(1) + '"' + (o.b ? ' font-weight="700"' : '') + (o.a ? ' text-anchor="' + o.a + '"' : '') + ' fill="' + (o.fill || '#000') + '">' + kEsc(str) + '</text>'); };
  const Rr = (x, y, w, h, fill, st, sw) => out.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(0, w).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (fill || 'none') + '"' + (st ? ' stroke="' + st + '" stroke-width="' + (sw || 1) + '"' : '') + '/>');
  const Ln = (x1, y1, x2, y2, st, sw) => out.push('<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + st + '" stroke-width="' + (sw || 1) + '"/>');
  Rr(0, 0, W, 10, '#fff');
  T(L - 30, 44, (ev.full + '　タイムスケジュール').trim(), 18, { b: 1 });
  // 見出し：レフト・ライト
  const lS = sc.hEnd['レフト0'], lE = sc.hEnd['レフト'], rS = sc.hEnd['ライト0'], rE = sc.hEnd['ライト'];
  if (lE > lS) T((X(lS) + X(lE)) / 2, 82, 'レフトハンド予選', 13, { b: 1, a: 'middle' });
  if (rE > rS) T((X(rS) + X(rE)) / 2, 82, 'ライトハンド予選', 13, { b: 1, a: 'middle' });
  // 時刻の目盛り
  const yB = gy + keys.length * rowH + 8;
  Ln(L, top, R + 10, top, '#000', 1.2);
  for (let m = t0; m <= tEnd; m += 10) { const x = X(m), hr = m % 30 === 0; Ln(x, top - (hr ? 6 : 3), x, top, '#000', 0.8); Ln(x, top, x, yB, hr ? '#d0d0d0' : '#eeeeee', 0.6); if (hr) T(x, top - 10, kM2t(m), 10, { a: 'middle' }); }
  if (rS != null && rE > rS) Ln(X(rS), top, X(rS), yB, '#e0302a', 1);
  const bad = opt.bad || new Set();
  keys.forEach((t, i) => {
    const y = gy + i * rowH, h = rowH - 12;
    T(L - 22, y + h / 2 + 7, t, 20, { b: 1, a: 'middle' });
    K_HANDS.forEach(hd => {
      const us = P.tables[t].filter(u => u.split('|')[1] === hd && sc.at[u]);
      if (!us.length) return;
      // ライト開始までの空き＝休憩
      if (hd === 'レフト' && rS != null) { const e = sc.end['レフト'][t]; if (rS - e >= 1) { Rr(X(e), y, X(rS) - X(e), h, '#fff2cc', '#e6c46a', 0.6); const bw = X(rS) - X(e); if (bw > 22 && !opt.post) { T((X(e) + X(rS)) / 2, y + h / 2 - 1, '休憩', Math.min(9, bw / 2.6), { a: 'middle', fill: '#8a6d00', b: 1 }); T((X(e) + X(rS)) / 2, y + h / 2 + 10, (rS - e) + '分', Math.min(9, bw / 2.6), { a: 'middle', fill: '#8a6d00' }); } } }
      us.forEach(u => {
        const a = sc.at[u], inf = kUnitInfo(u), g = kGroup(kDivByKey(inf.div).group), x = X(a.s), w = X(a.e) - X(a.s);
        if (w <= 0) return;
        const isM = inf.blk === 'M';
        out.push('<g data-u="' + kEsc(u) + '">');
        Rr(x, y, w, h, isM ? '#8c8c8c' : kTTColor(g.cls), bad.has(u) ? '#e0302a' : '#333', bad.has(u) ? 2.2 : 0.7);
        const cx = x + w / 2, fc = isM ? '#fff' : '#000';
        const clsTxt = (g.cls.length <= 2 ? g.cls + 'クラス' : g.cls) + hd, wtTxt = g.wt === 'OPEN' ? '' : g.text.replace(/^\S+\s*/, '');
        const tTxt = kM2t(a.s) + '–' + kM2t(a.e), nTxt = isM ? 'M1〜M3' : inf.n + '名・' + inf.games + '試合';
        if (isM) {
          const fs = Math.min(8, w / 3.2); T(cx, y + h / 2 - fs * 0.6, 'AB決', fs, { a: 'middle', fill: fc, b: 1 }); T(cx, y + h / 2 + fs * 0.9, 'M1〜M3', fs * 0.85, { a: 'middle', fill: fc });
          out.push('</g>'); return;
        }
        const l1 = [clsTxt + (wtTxt ? ' ' + wtTxt : ''), inf.blk ? inf.blk + 'ブロック' : ''].filter(Boolean);
        const pad = 6, avail = w - pad * 2;
        let fs = Math.min(11, rowH / 7.5);
        const wide = kTW(l1.join(' '), fs) <= avail;
        let lines = wide ? [l1.join('　')] : l1.length > 1 ? l1 : [clsTxt, wtTxt].filter(Boolean);
        let need = Math.max(...lines.map(z => kTW(z, fs)));
        if (need > avail) { fs = Math.max(5.5, fs * avail / need); }
        const sub = opt.post ? [] : [tTxt + (kTW(tTxt + '｜' + nTxt, fs * 0.82) <= avail ? '｜' + nTxt : ''), kTW(tTxt + '｜' + nTxt, fs * 0.82) <= avail ? '' : nTxt].filter(Boolean);
        const all = lines.length + sub.length, lh = fs * 1.25, y0 = y + h / 2 - (all * lh) / 2 + fs * 0.95;
        lines.forEach((z, k) => T(cx, y0 + k * lh, z, fs, { a: 'middle', fill: fc, b: 1 }));
        const ss = sub.length ? Math.max(5, Math.min(fs * 0.82, avail / (Math.max(...sub.map(z => kTW(z, 1))) || 1))) : 0;
        sub.forEach((z, k) => T(cx, y0 + (lines.length + k) * lh + 2, z, ss, { a: 'middle', fill: '#222' }));
        out.push('</g>');
      });
      // 終わりの時刻
      const e = sc.end[hd][t];
      if (!opt.post && (hd === 'ライト' || rS == null)) { Ln(X(e), y - 2, X(e), y + h + 2, '#e0302a', 2); T(X(e) + 4, y + 8, kM2t(e) + ' 終', 8, { fill: '#e0302a' }); }
    });
  });
  let y = yB + 40;
  // 決勝・表彰
  if (opt.finals !== false) {
    const ft = kFinalTimes(P), fx0 = L, fw = 400, fpx = fw / Math.max(30, ft.ae - ft.fs), FX = m => fx0 + (m - ft.fs) * fpx;
    T(L - 30, y, '決勝・表彰', 13, { b: 1 }); y += 34;
    Ln(fx0, y, fx0 + fw + 6, y, '#000', 1);
    for (let m = ft.fs; m <= ft.ae; m += 10) { const hr = m % 30 === 0; Ln(FX(m), y - (hr ? 5 : 3), FX(m), y, '#000', 0.8); if (hr || m === ft.ae) T(FX(m), y - 8, kM2t(m), 9, { a: 'middle' }); }
    Rr(FX(ft.fs), y + 10, FX(ft.fe) - FX(ft.fs), 46, '#f8cbad', '#333', 0.7); T((FX(ft.fs) + FX(ft.fe)) / 2, y + 31, '決勝', 12, { a: 'middle', b: 1 }); T((FX(ft.fs) + FX(ft.fe)) / 2, y + 46, kM2t(ft.fs) + '–' + kM2t(ft.fe), 8.5, { a: 'middle' });
    Rr(FX(ft.fe), y + 10, FX(ft.ae) - FX(ft.fe), 46, '#ffd966', '#333', 0.7); T((FX(ft.fe) + FX(ft.ae)) / 2, y + 31, '表彰', 12, { a: 'middle', b: 1 }); T((FX(ft.fe) + FX(ft.ae)) / 2, y + 46, kM2t(ft.fe) + '–' + kM2t(ft.ae), 8.5, { a: 'middle' });
    // 決勝の進行順（色付きの短いクラス名を順に並べる）
    const ox = fx0 + fw + 44, ow = R - 160 - ox, style = opt.finStyle || 'same';
    const chip = k => { const g = kGroup(kDivByKey(k).group); return { c: kTTColor(g.cls), a: g.cls, b: g.wt === 'OPEN' ? '' : g.wt.replace('KG', '') }; };
    const rows = K_HANDS.map(hd => ({ hd, ks: P.final.filter(k => k.split('|')[1] === hd) })).filter(r => r.ks.length);
    const same = rows.length === 2 && rows[0].ks.map(k => k.split('|')[0]).join() === rows[1].ks.map(k => k.split('|')[0]).join();
    const drawChip = (x, yy, w, hh, k, no) => {
      const c = chip(k), fs = Math.min(9.5, (w - 6) / Math.max(2.2, kTW(c.a, 1) * 1.12));
      Rr(x, yy, w, hh, c.c, '#555', 0.6);
      if (no != null) T(x + 3, yy + 8, String(no), 6.5, { fill: '#555' });
      T(x + w / 2, yy + hh / 2 + (c.b ? -1 : 3.5), c.a, fs, { a: 'middle', b: 1 });
      if (c.b) T(x + w / 2, yy + hh / 2 + 10, c.b, Math.min(8.5, fs), { a: 'middle' });
    };
    let oy = y - 14;
    T(ox, oy, '決勝の進行順', 10.5, { b: 1 }); oy += 12;
    if (style === 'grid') {
      const n = Math.max(...rows.map(r => r.ks.length)), lw = 48, cw = (ow - lw) / n, ch = 32;
      for (let i = 0; i < n; i++) T(ox + lw + cw * i + cw / 2, oy + 9, String(i + 1), 8.5, { a: 'middle', b: 1, fill: '#555' });
      oy += 14;
      rows.forEach(r => { Rr(ox, oy, lw, ch, '#f2f2f2', '#555', 0.6); T(ox + lw / 2, oy + ch / 2 + 4, r.hd === 'レフト' ? 'LEFT' : 'RIGHT', 10, { a: 'middle', b: 1 }); r.ks.forEach((k, i) => drawChip(ox + lw + cw * i, oy, cw, ch, k)); oy += ch; });
      oy += 8;
    } else if (style === 'same' && same) {
      const ks = rows[0].ks, n = ks.length, gap = 9, cw = (ow - gap * (n - 1)) / n, ch = 34;
      ks.forEach((k, i) => { const x = ox + i * (cw + gap); drawChip(x, oy + 4, cw, ch, k, i + 1); if (i) T(x - gap / 2, oy + 4 + ch / 2 + 3.5, '›', 11, { a: 'middle', b: 1, fill: '#777' }); });
      oy += ch + 22;
      T(ox, oy, 'レフト全クラス（1→' + n + '）のあと、ライト全クラス（1→' + n + '）', 9.5, { b: 1 }); oy += 10;
    } else {
      const lw = 46, gap = 9;
      rows.forEach(r => {
        const n = r.ks.length, cw = (ow - lw - gap * (n - 1)) / n, ch = 30;
        T(ox, oy + ch / 2 + 8, r.hd === 'レフト' ? 'LEFT' : 'RIGHT', 11, { b: 1 });
        r.ks.forEach((k, i) => { const x = ox + lw + i * (cw + gap); drawChip(x, oy + 4, cw, ch, k); if (i) T(x - gap / 2, oy + 4 + ch / 2 + 3.5, '›', 11, { a: 'middle', b: 1, fill: '#777' }); });
        oy += ch + 8;
      });
    }
    y = Math.max(y + 70, oy) + 10;
  }
  if (opt.staff) {
    const st = t => ({ ref: kStaffTxt((opt.staff[t] || {}).ref, '、'), run: kStaffTxt((opt.staff[t] || {}).run, '・') });
    const rows = keys.filter(t => st(t).ref || st(t).run);
    if (rows.length) {
      y += 14; T(L - 30, y, '担当表', 13, { b: 1 }); y += 14;
      const cw = [80, 330, 160], rh = 22, x0 = L - 20; let x;
      const row = (cells, fill, b) => { x = x0; cells.forEach((c, i) => { Rr(x, y, cw[i], rh, fill, '#555', 0.6); T(x + cw[i] / 2, y + rh / 2 + 4.5, c, 12, { a: 'middle', b }); x += cw[i]; }); y += rh; };
      row(['テーブル', 'レフリー', '進行'], '#e8e8e8', 1);
      rows.forEach(t => row([t, st(t).ref, st(t).run], '#fff', 0));
      y += 10;
    }
  }
  return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + Math.ceil(y) + '" width="' + W + '" height="' + Math.ceil(y) + '"><rect x="0" y="0" width="' + W + '" height="' + Math.ceil(y) + '" fill="#fff"/>' + out.join('') + '</svg>', w: W, h: y, geo: { L, px, t0, gy, rowH, keys } };
}
async function kTimetablePdf(post) {
  const ev = kEv(), P = kPlan(), sc = kSchedule(P), D = await KP.doc(['R', 'B', 'BB'], ev.full + ' タイムスケジュール');
  const [W, H] = post ? A3L : A4L, m = post ? 20 : 14, pg = D.page(W, H), tl = kTimelineSVG(P, sc, { post, staff: post ? null : P.staff }), sc2 = Math.min((W - m * 2) / tl.w, (H - m * 2) / tl.h);
  pg.svg(tl.svg.replace(/<rect x="0" y="0" width="1190"[^>]*\/>/, ''), (W - tl.w * sc2) / 2, m, sc2);
  if (post) return D.save();
  // スタッフ用QR（右下）
  const url = kQrUrl().replace(/\/$/, '') + '/login', qr = qrcode(0, 'Q'); qr.addData(url); qr.make();
  const n = qr.getModuleCount(), size = 2.6 * 10 * KMM, cell = size / n, qx = W - 40 - size, qy = H - 46 - size;
  pg.text(qx + size / 2, qy - 7, 'トーナメントツール', { f: 'B', size: 9, a: 'middle' });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) pg.rect(qx + c * cell, qy + r * cell, cell + 0.3, cell + 0.3, { fill: '#000' });
  pg.text(qx + size / 2, qy + size + 11, url.replace(/^https?:\/\//, ''), { f: 'R', size: 7, a: 'middle' });
  return D.save();
}

// ---------- 9. 大会データ（JSONファイル） ----------
function kJson() {
  const ev = kEv();
  const classes = T.classes.map(c => { const o = JSON.parse(JSON.stringify(c)); delete o.byId; const kana = {}; playersOf(c).forEach(n => { const k = kanaOf(c, n); if (k) kana[n] = k; }); o.kana = kana; return o; });
  return JSON.stringify({ event: { date: ev.date, name: ev.name }, classes }, null, 1);
}

// ---------- 一覧 ----------
// 各資料：key, en, ja, size, files(opt) → [{ path, data }]
function kFileBase() { const ev = kEv(); return KP.safeName([ev.date, ev.name].filter(Boolean).join('_')); }
const KIT_DOCS = [
  { key: 'entry', en: 'ENTRY LIST', ja: 'エントリー一覧', size: 'A4 縦・EXCEL', dir: '01_エントリー一覧', btns: ['PDF', 'PRINT', 'EXCEL'],
    files: async () => [{ path: kFileBase() + '_エントリー一覧.pdf', data: await kEntryPdf() }, { path: kFileBase() + '_エントリー一覧.xlsx', data: new Uint8Array(await kEntryXlsx().arrayBuffer()) }] },
  { key: 'brackets', en: 'BRACKETS', ja: 'トーナメント表', size: 'A3 横', dir: '02_トーナメント表', pick: true,
    files: async opt => {
      if (opt && opt.cls) { const c = T.byId[opt.cls], i = T.classes.indexOf(c); return [{ path: kBracketFile(c, i), data: await kBracketPdf([c.id]) }]; }
      const out = [{ path: kFileBase() + '_トーナメント表_全クラス.pdf', data: await kBracketPdf() }];
      if (opt && opt.zip) for (let i = 0; i < T.classes.length; i++) out.push({ path: '個別/' + kBracketFile(T.classes[i], i), data: await kBracketPdf([T.classes[i].id]) });
      return out;
    } },
  { key: 'blank', en: 'BLANK BRACKETS', ja: '予備 空欄トーナメント表（2〜48名）', size: 'A3 横', dir: '02_トーナメント表', files: async () => [{ path: '予備_空欄トーナメント表_2〜48名.pdf', data: await kBlankPdf() }] },
  { key: 'names', en: 'NAME TAGS', ja: '選手ネームホルダー＋空欄', size: 'A3 98×63MM', dir: '06_ネームホルダー',
    files: async opt => {
      const ids = opt && !opt.zip ? kNameSel() : null;
      if (ids) return [{ path: '選手ネームホルダー_' + ids.length + '名_A3_98x63mm.pdf', data: await kNamePdf(false, ids) }];
      return [{ path: '選手ネームホルダー_A3_98x63mm.pdf', data: await kNamePdf(false) }, { path: '選手ネームホルダー_空欄_A3_98x63mm.pdf', data: await kNamePdf(true) }];
    } },
  { key: 'timetable', en: 'TIME SCHEDULE', ja: 'タイムスケジュール（スタッフ用）', size: 'A4 横', dir: '03_タイムスケジュール', files: async () => [{ path: kFileBase() + '_タイムスケジュール.pdf', data: await kTimetablePdf() }] },
  { key: 'timetable_post', en: 'TIME SCHEDULE', ja: 'タイムスケジュール（掲示用）', size: 'A3 横', dir: '03_タイムスケジュール', files: async () => [{ path: 'タイムスケジュール_掲示用_A3.pdf', data: await kTimetablePdf(true) }] },
  { key: 'check', en: 'CHECK-IN SHEET', ja: '選手受付チェックシート', size: 'A4 縦', dir: '04_受付', files: async () => [{ path: '選手受付チェックシート.pdf', data: await kCheckPdf() }] },
  { key: 'desksign', en: 'CHECK-IN SIGNS', ja: '受付案内掲示', size: 'A3 横', dir: '04_受付', files: async () => [{ path: '受付案内掲示.pdf', data: await kDeskSignPdf() }] },
  { key: 'tables', en: 'TABLE SIGNS', ja: 'テーブル表示（予選・決勝）', size: 'A3 横・縦', dir: '05_会場掲示物', orient: true,
    files: async opt => {
      const both = opt && opt.zip, out = [];
      const ors = both ? [false, true] : [!!(opt && opt.portrait)];
      for (const p of ors) { const sfx = p ? '' : '_横', d = both ? (p ? 'テーブル表示_縦型/' : 'テーブル表示_横型/') : ''; out.push({ path: d + 'テーブル表示_予選' + sfx + '.pdf', data: await kTableSignPdf('qual', p) }, { path: d + 'テーブル表示_決勝' + sfx + '.pdf', data: await kTableSignPdf('final', p) }); }
      return out;
    } },
  { key: 'desk', en: 'DESK SIGNS', ja: '進行台・受付表示', size: 'A3 横', dir: '05_会場掲示物', files: async () => [{ path: '進行台・受付表示.pdf', data: await kDeskPdf() }] },
  { key: 'qr', en: 'QR POSTER', ja: '観客用QRポスター', size: 'A3 縦', dir: '05_会場掲示物', files: async () => [{ path: '観客用QRコード_A3.pdf', data: await kQrPdf() }] },
  { key: 'json', en: 'EVENT DATA', ja: '大会データ（JSONファイル）', size: 'JSON FILE', dir: '07_大会データ', btns: ['SAVE'], off: true, files: async () => [{ path: 'tournaments.json', data: kJson() }] },
];

// ---------- タブ：EVENT KIT ----------
let kitTTX = 0, kitSel = null, kitDraft = null, kitOpt = { cls: '', portrait: false }, kitOpen = '';
function kitReset() { kitTipHide(); kitSel = null; kitDraft = null; kitOpt = { cls: '', portrait: false }; kitOpen = ''; }
function kitDraftGet() {
  if (!kitDraft || kitDraft.tid !== TID) kitDraft = { tid: TID, plan: kPlan(), split: JSON.parse(JSON.stringify((SETUP.meta || {}).kitSplit || {})), dirty: false };
  return kitDraft;
}
// 作るときは、まだ保存していない並び替えも使う
function kitWithDraft(fn) {
  const m = SETUP.meta, keepP = m.kitPlan, keepS = m.kitSplit, d = kitDraftGet();
  m.kitPlan = d.plan; m.kitSplit = d.split;
  const done = () => { m.kitPlan = keepP; m.kitSplit = keepS; if (keepP === undefined) delete m.kitPlan; if (keepS === undefined) delete m.kitSplit; };
  return Promise.resolve().then(fn).finally(done);
}
const d0 = files => files.filter(z => /\.pdf$/.test(z.path));
async function kitMake(doc, mode, win) {
  try {
    const files = await withBusy(() => kitWithDraft(() => doc.files(Object.assign({}, kitOpt, { cls: doc.pick ? kitOpt.cls : '' }))));
    const f = files[0], name = f.path.split('/').pop();
    if (mode === 'print') {
      const url = URL.createObjectURL(new Blob([f.data], { type: 'application/pdf' }));
      if (win && !win.closed) win.location.href = url; else KP.open(f.data, name);
      setTimeout(() => URL.revokeObjectURL(url), 600000);
      return;
    }
    if (mode === 'image') return kitImages(d0(files), doc);
    if (mode === 'excel') { const x = files.find(z => /\.xlsx$/.test(z.path)); return KP.download(new Blob([x.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), x.path); }
    if (/\.json$/.test(name)) return KP.download(new Blob([f.data], { type: 'application/json' }), name);
    KP.download(f.data, name);
    // 2つ目のPDF（空欄ネームホルダー・決勝のテーブル表示など）も続けて保存
    files.slice(1).filter(z => /\.pdf$/.test(z.path)).forEach((z, i) => setTimeout(() => KP.download(z.data, z.path.split('/').pop()), 600 * (i + 1)));
  } catch (e) { if (win) win.close(); toast('作れませんでした：' + e.message, 6000); console.error(e); }
}
// プレビュー：作ったPDFを画面の中でページをめくって見る（pdf.js で絵にする）
let kitPdfjs = null;
async function kitPdfLib() {
  if (!kitPdfjs) kitPdfjs = (async () => {
    const lib = await import(new URL('js/pdfjs/pdf.min.mjs', location.href).href);
    lib.GlobalWorkerOptions.workerSrc = new URL('js/pdfjs/pdf.worker.min.mjs', location.href).href;
    return lib;
  })();
  try { return await kitPdfjs; } catch (e) { kitPdfjs = null; throw e; }
}
async function kitPreview(d) {
  kitTipHide();
  let files;
  try { files = await withBusy(() => kitWithDraft(() => d.files(Object.assign({}, kitOpt, { cls: d.pick ? kitOpt.cls : '' })))); }
  catch (e) { return toast('作れませんでした：' + e.message, 6000); }
  files = files.filter(f => /\.pdf$/.test(f.path));
  if (!files.length) return;
  let lib; try { lib = await kitPdfLib(); } catch (e) { return toast('このブラウザではプレビューできません', 5000); }
  let cur = 0, zoom = 1, doc = null, obs = null, task = 0;
  const pagesEl = h('div', { class: 'kpv-pages' }), cnt = h('span', { class: 'kpv-cnt' });
  const tabs = h('div', { class: 'kpv-tabs' });
  const zl = h('span', { class: 'kpv-z' }, '100%');
  const close = () => { if (obs) obs.disconnect(); if (doc) doc.destroy(); ov.remove(); document.removeEventListener('keydown', onKey); document.body.classList.remove('kpv-open'); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  const ov = h('div', { class: 'kpv' },
    h('div', { class: 'kpv-bar' },
      h('div', { class: 'kpv-t' }, h('b', null, d.en), h('small', null, d.ja)),
      h('div', { class: 'sp' }),
      h('div', { class: 'kpv-zm' }, h('button', { onclick: () => setZoom(zoom / 1.25) }, '－'), zl, h('button', { onclick: () => setZoom(zoom * 1.25) }, '＋')),
      h('button', { onclick: () => kitImages([files[cur]], d) }, 'IMAGE'),
      h('button', { class: 'pri', onclick: () => KP.download(files[cur].data, files[cur].path.split('/').pop()) }, 'PDF'),
      h('button', { onclick: () => KP.open(files[cur].data, files[cur].path.split('/').pop()) }, 'PRINT'),
      h('button', { class: 'kpv-x', 'aria-label': '閉じる', onclick: close }, 'CLOSE')),
    tabs, h('div', { class: 'kpv-info' }, cnt), pagesEl);
  const setZoom = z => { zoom = Math.max(0.5, Math.min(4, z)); zl.textContent = Math.round(zoom * 100) + '%'; pagesEl.querySelectorAll('.kpv-pg').forEach(fitPg); pagesEl.querySelectorAll('.kpv-pg').forEach(p => { p.dataset.r = ''; }); if (obs) { obs.disconnect(); pagesEl.querySelectorAll('.kpv-pg').forEach(p => obs.observe(p)); } };
  const fitPg = p => { const w = Math.min(pagesEl.clientWidth - 24, 1100) * zoom; p.style.width = w + 'px'; p.style.height = (w * +p.dataset.h / +p.dataset.w) + 'px'; };
  const draw = async (p, my) => {
    if (p.dataset.r === String(zoom)) return; p.dataset.r = String(zoom);
    const pg = await doc.getPage(+p.dataset.n); if (my !== task) return;
    const vp0 = pg.getViewport({ scale: 1 }), cssW = parseFloat(p.style.width), dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const vp = pg.getViewport({ scale: cssW / vp0.width * dpr });
    const cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    if (my !== task) return; p.replaceChildren(cv);
  };
  const show = async i => {
    cur = i; const my = ++task;
    tabs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('act', k === i));
    if (obs) obs.disconnect(); if (doc) { doc.destroy(); doc = null; }
    pagesEl.replaceChildren(h('div', { class: 'muted', style: 'padding:30px;text-align:center' }, '読み込み中…'));
    doc = await lib.getDocument({ data: files[i].data.slice(0), isEvalSupported: false }).promise;
    if (my !== task) return;
    const n = doc.numPages; cnt.textContent = n + ' ページ';
    const first = await doc.getPage(1), v1 = first.getViewport({ scale: 1 });
    pagesEl.replaceChildren();
    for (let k = 1; k <= n; k++) { const p = h('div', { class: 'kpv-pg', 'data-n': k, 'data-w': v1.width, 'data-h': v1.height }, h('span', { class: 'kpv-no' }, k + ' / ' + n)); pagesEl.append(p); fitPg(p); }
    // 寸法が違うページ（縦・横まじり）は読んだときに直す
    obs = new IntersectionObserver(es => es.forEach(async e => {
      if (!e.isIntersecting) return; const p = e.target;
      const pg = await doc.getPage(+p.dataset.n); const v = pg.getViewport({ scale: 1 });
      if (+p.dataset.w !== v.width || +p.dataset.h !== v.height) { p.dataset.w = v.width; p.dataset.h = v.height; fitPg(p); }
      draw(p, my);
    }), { root: pagesEl, rootMargin: '600px 0px' });
    pagesEl.querySelectorAll('.kpv-pg').forEach(p => obs.observe(p));
    pagesEl.scrollTop = 0;
  };
  const tl = { names: ['名前入り', '空欄'], tables: ['予選', '決勝'] }[d.key];
  if (files.length > 1) files.forEach((f, i) => tabs.append(h('button', { onclick: () => show(i) }, (tl && tl[i]) || f.path.split('/').pop().replace(/\.pdf$/, ''))));
  document.body.append(ov); document.body.classList.add('kpv-open'); document.addEventListener('keydown', onKey);
  try { await show(0); } catch (e) { close(); toast('プレビューできませんでした：' + e.message, 6000); }
}
// 画像で保存：PDFの各ページをPNGにする（150dpi）。スマホは共有シート（「画像を保存」で写真アプリへ）、PCは1枚ならPNG・2枚以上はZIP
// 作るのに時間がかかるので、できあがったらSAVEボタンを出す（共有シートは押した直後でないと開けないため）
async function kitImages(pdfs, d) {
  let lib; try { lib = await kitPdfLib(); } catch (e) { return toast('このブラウザでは画像にできません', 5000); }
  let out;
  try {
    out = await withBusy(async () => {
      const res = [];
      for (const f of pdfs) {
        const doc = await lib.getDocument({ data: f.data.slice(0), isEvalSupported: false }).promise;
        const base = f.path.split('/').pop().replace(/\.pdf$/, ''), n = doc.numPages;
        for (let k = 1; k <= n; k++) {
          const pg = await doc.getPage(k), vp = pg.getViewport({ scale: 150 / 72 });
          const cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
          const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
          await pg.render({ canvasContext: g, viewport: vp }).promise;
          const b = await new Promise((ok, ng) => cv.toBlob(x => x ? ok(x) : ng(new Error('画像を作れませんでした')), 'image/png'));
          cv.width = cv.height = 0;
          const name = KP.safeName(base + (n > 1 ? '_' + String(k).padStart(2, '0') : '')) + '.png';
          res.push({ bytes: new Uint8Array(await b.arrayBuffer()), name });
        }
        doc.destroy();
      }
      return res;
    });
  } catch (e) { return toast('画像を作れませんでした：' + e.message, 6000); }
  const files = out.map(x => new File([x.bytes], x.name, { type: 'image/png' }));
  const mobile = !!(navigator.canShare && window.matchMedia && matchMedia('(pointer:coarse)').matches && navigator.canShare({ files }));
  const save = () => {
    close();
    if (mobile) return navigator.share({ files }).catch(e => { if (e.name !== 'AbortError') toast('保存できませんでした：' + e.message, 6000); });
    if (files.length === 1) return KP.download(files[0], files[0].name, 'image/png');
    KP.download(KP.zip(out.map(x => ({ path: x.name, data: x.bytes }))), kFileBase() + '_' + (d ? d.ja.replace(/[（(].*$/, '') : '画像') + '_画像.zip', 'application/zip');
  };
  const close = () => ov.remove();
  const ov = h('div', { class: 'modal', style: 'z-index:10000', onclick: e => { if (e.target === ov) close(); } }, h('div', { class: 'm' },
    h('h3', null, 'SAVE IMAGE'), h('p', null, files.length + '枚の画像ができました'),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'pri', onclick: save }, 'SAVE'), h('button', { onclick: close }, 'CANCEL'))));
  document.body.append(ov);
}
async function kitZip() {
  const docs = KIT_DOCS.filter(d => kitSel.has(d.key));
  if (!docs.length) return toast('作るものを選んでください');
  try {
    const blob = await withBusy(() => kitWithDraft(async () => {
      const all = [];
      for (const d of docs) (await d.files({ zip: true })).forEach(f => all.push({ path: d.dir + '/' + f.path, data: f.data }));
      return KP.zip(all);
    }));
    KP.download(blob, kFileBase() + '_大会運営キット.zip', 'application/zip');
  } catch (e) { toast('作れませんでした：' + e.message, 6000); console.error(e); }
}
// ネームホルダー：選んだ選手だけ（飛び入りなど）。選んでいないときは全員
function kNameSel() { const have = new Set(kPlayers().map(e => e.p.id)), a = (kitOpt.names || []).filter(id => have.has(id)); return a.length ? a : null; }
async function kitPickNames() {
  const list = kPlayers().map(e => e.p).sort((a, b) => b.id.localeCompare(a.id)); // 新しく追加した選手が上
  const sel = new Set(kNameSel() || []);
  const cls = id => kPlayers().find(e => e.p.id === id).groups.map(g => kGroup(g.group).text + ' ' + [...g.hands].join('/')).join('、');
  const ok = await modal(close => {
    const q = h('input', { type: 'search', placeholder: '名前・フリガナで探す', class: 'knq' });
    const cnt = h('b', null, sel.size);
    const rows = list.map(p => { const cb = h('input', { type: 'checkbox', checked: sel.has(p.id), onchange: e => { e.target.checked ? sel.add(p.id) : sel.delete(p.id); cnt.textContent = sel.size; } });
      const r = h('label', { class: 'knr' }, cb, h('span', { class: 'knn' }, p.name, h('small', null, kKana(p) || '')), h('span', { class: 'knc' }, cls(p.id))); r._k = (p.name + (kKana(p) || '') + (p.kana || '')).replace(/\s/g, ''); return r; });
    q.addEventListener('input', () => { const v = q.value.replace(/\s/g, ''); rows.forEach(r => { r.style.display = !v || r._k.includes(v) ? '' : 'none'; }); });
    return [h('h3', null, 'SELECT PLAYERS'), q, h('div', { class: 'knl' }, rows),
      h('div', { class: 'row', style: 'margin-top:12px;align-items:center' }, h('button', { class: 'pri', onclick: () => close(true) }, 'OK'), h('button', { onclick: () => close(false) }, 'CANCEL'), h('span', { class: 'muted', style: 'margin-left:auto' }, cnt, ' 名'))];
  });
  if (!ok) return;
  kitOpt.names = [...sel]; render(true);
}
function kitCard(d) {
  const on = kitSel.has(d.key);
  const ck = h('button', { class: 'kck' + (on ? ' on' : ''), 'aria-label': '選ぶ', onclick: () => { on ? kitSel.delete(d.key) : kitSel.add(d.key); render(true); } }, on ? '✓' : '');
  const th = d.key === 'json' ? h('div', { class: 'kth js' }, '{ "event": … ,', h('br'), ' "classes": [ … ] }') : h('div', { class: 'kth pv', title: 'PREVIEW', onclick: () => kitPreview(d) }, h('img', { src: 'img/kit/th_' + d.key + '.png', alt: '' }), h('span', { class: 'kpv-ic' }, 'PREVIEW'));
  const extra = [];
  if (d.pick) extra.push(h('select', { onchange: e => { kitOpt.cls = e.target.value; } }, h('option', { value: '' }, 'ALL CLASSES 全クラス'), T.classes.map(c => h('option', { value: c.id, selected: kitOpt.cls === c.id }, shTitle(c)))));
  if (d.key === 'names') { const n = kNameSel(); extra.push(h('div', { class: 'knsel' }, h('button', { class: n ? 'on' : '', onclick: kitPickNames }, n ? n.length + '名を選択中' : 'ALL 全員'), n ? h('button', { class: 'x', 'aria-label': '全員に戻す', onclick: () => { kitOpt.names = []; render(true); } }, '×') : h('button', { onclick: kitPickNames }, 'SELECT'))); }
  if (d.orient) extra.push(h('select', { onchange: e => { kitOpt.portrait = e.target.value === 'p'; } }, h('option', { value: 'l' }, '横 LANDSCAPE'), h('option', { value: 'p', selected: kitOpt.portrait }, '縦 PORTRAIT')));
  const b0 = d.btns || ['PDF', 'PRINT'], b = (d.key === 'json' ? [] : ['IMAGE']).concat(b0);
  const btn = b.map(x => h('button', { class: x === b0[0] ? 'pri' : '', onclick: () => {
    if (x === 'PRINT') { const w = window.open('', '_blank'); if (w) w.document.write('<p style="font-family:sans-serif">作成中…</p>'); return kitMake(d, 'print', w); }
    return kitMake(d, x === 'EXCEL' ? 'excel' : x === 'IMAGE' ? 'image' : 'pdf');
  } }, x));
  return h('div', { class: 'kcard' + (on ? ' on' : '') }, ck, th, h('div', { class: 'kt' }, d.en), h('div', { class: 'kj' }, d.ja), h('div', { class: 'ksz' }, d.size), extra, h('div', { class: 'kbt' }, btn));
}
// タイムスケジュールの図で、クラスをドラッグして別のテーブル・順番へ（PCはそのまま、スマホは長押ししてから）
function kitTTDrag(box, geo, P, sc, done) {
  const svg = box.querySelector('svg'); if (!svg) return;
  let st = null; // { u, x0, y0, on, ghost, mark, timer, id }
  const toSvg = (cx, cy) => { const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  const target = (cx, cy) => {
    const p = toSvg(cx, cy), r = Math.max(0, Math.min(geo.keys.length - 1, Math.floor((p.y - geo.gy) / geo.rowH))), t = geo.keys[r];
    const hd = st.u.split('|')[1], m = geo.t0 + (p.x - geo.L) / geo.px;
    const sub = P.tables[t].filter(x => x.split('|')[1] === hd && x !== st.u);
    let i = sub.findIndex(x => sc.at[x] && (sc.at[x].s + sc.at[x].e) / 2 > m); if (i < 0) i = sub.length;
    const ref = sub[i] ? sc.at[sub[i]].s : sub.length ? sc.at[sub[sub.length - 1]].e : (sc.hEnd[hd + '0'] ?? geo.t0);
    return { t, r, i, hd, x: geo.L + (ref - geo.t0) * geo.px };
  };
  const show = (cx, cy) => {
    st.ghost.style.left = cx + 'px'; st.ghost.style.top = cy + 'px';
    const bx = box.getBoundingClientRect(); if (cx < bx.left + 30) box.scrollLeft -= 12; else if (cx > bx.right - 30) box.scrollLeft += 12;
    const g = target(cx, cy);
    st.mark.setAttribute('x', (g.x - 2.5).toFixed(1)); st.mark.setAttribute('y', (geo.gy + g.r * geo.rowH - 4).toFixed(1));
  };
  const start = (cx, cy) => {
    st.on = true; box.classList.add('dragging');
    const g = svg.querySelector('[data-u="' + CSS.escape(st.u) + '"]'); if (g) g.classList.add('src');
    st.ghost = h('div', { class: 'kghost' }, kUnitLabel(st.u)); document.body.append(st.ghost);
    st.mark = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    st.mark.setAttribute('width', 5); st.mark.setAttribute('height', geo.rowH - 4); st.mark.setAttribute('fill', '#e0302a'); st.mark.setAttribute('rx', 2);
    svg.append(st.mark); show(cx, cy);
    if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* なし */ }
  };
  const end = (cx, cy, drop) => {
    if (!st) return; clearTimeout(st.timer);
    const was = st; st = null;
    box.classList.remove('dragging');
    if (!was.on) return;
    was.ghost.remove(); was.mark.remove();
    const g0 = svg.querySelector('.src'); if (g0) g0.classList.remove('src');
    if (!drop) return;
    st = was; const g = target(cx, cy); st = null;
    const from = Object.keys(P.tables).find(k => P.tables[k].includes(was.u));
    const sub = P.tables[g.t].filter(x => x.split('|')[1] === g.hd && x !== was.u); sub.splice(g.i, 0, was.u);
    if (from) P.tables[from] = P.tables[from].filter(x => x !== was.u);
    P.tables[g.t] = K_HANDS.flatMap(x => x === g.hd ? sub : P.tables[g.t].filter(y => y.split('|')[1] === x && y !== was.u));
    done();
  };
  const unitAt = e => { const g = e.target.closest && e.target.closest('[data-u]'); return g ? g.getAttribute('data-u') : null; };
  // マウス
  svg.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const u = unitAt(e); if (!u) return;
    e.preventDefault(); st = { u, x0: e.clientX, y0: e.clientY, on: false };
    const mv = ev => { if (!st) return; if (!st.on && Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) > 4) start(ev.clientX, ev.clientY); if (st.on) show(ev.clientX, ev.clientY); };
    const up = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); end(ev.clientX, ev.clientY, true); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  // タッチ：長押し（0.4秒）でつかむ。すぐ動かしたときは画面のスクロール
  svg.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { end(0, 0, false); return; }
    const u = unitAt(e); if (!u) return;
    const t0 = e.touches[0]; st = { u, x0: t0.clientX, y0: t0.clientY, cx: t0.clientX, cy: t0.clientY, on: false };
    st.timer = setTimeout(() => { if (st && !st.on) start(st.cx, st.cy); }, 400);
  }, { passive: true });
  svg.addEventListener('touchmove', e => {
    if (!st) return; const t = e.touches[0]; st.cx = t.clientX; st.cy = t.clientY;
    if (st.on) { e.preventDefault(); show(t.clientX, t.clientY); }
    else if (Math.hypot(t.clientX - st.x0, t.clientY - st.y0) > 8) { clearTimeout(st.timer); st = null; }
  }, { passive: false });
  svg.addEventListener('touchend', e => { if (!st) return; if (st.on) e.preventDefault(); end(st.cx, st.cy, true); });
  svg.addEventListener('touchcancel', () => end(0, 0, false));
  svg.addEventListener('contextmenu', e => { if (unitAt(e)) e.preventDefault(); });
}
// 赤枠のクラスの注意を吹き出しで（PCはカーソルを合わせる、スマホはタップ）
// 吹き出しは画面に1つだけ。図の外に出た・スクロールした・画面を描き直したときは必ず消す
function kitTipHide() { document.querySelectorAll('.ktip').forEach(x => x.remove()); }
let kitTipWired = false;
function kitTipWire() {
  if (kitTipWired) return; kitTipWired = true;
  document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !(e.target.closest && e.target.closest('.ktt [data-u]'))) kitTipHide(); }, { passive: true });
  window.addEventListener('scroll', kitTipHide, { passive: true, capture: true });
  document.addEventListener('pointerdown', e => { if (!(e.target.closest && e.target.closest('.ktt [data-u]'))) kitTipHide(); }, { passive: true });
  window.addEventListener('blur', kitTipHide);
}
function kitTTTips(box, chk) {
  const svg = box.querySelector('svg'); if (!svg) return;
  kitTipWire(); kitTipHide();
  const msgs = u => chk.filter(c => c.lv > 0 && (c.us || []).includes(u)).map(c => c.msg);
  let curU = null;
  const show = (u, cx, cy) => {
    const m = msgs(u); if (!m.length) { kitTipHide(); curU = null; return; }
    let tip = document.querySelector('.ktip');
    if (!tip || curU !== u) { kitTipHide(); tip = h('div', { class: 'ktip' }, h('b', null, kUnitLabel(u)), m.map(x => h('div', null, '⚠ ' + x))); document.body.append(tip); curU = u; }
    const w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)) + 'px';
    tip.style.top = (cy - hh - 14 < 8 ? cy + 18 : cy - hh - 14) + 'px';
  };
  const uOf = e => { const g = e.target.closest && e.target.closest('[data-u]'); return g ? g.getAttribute('data-u') : null; };
  svg.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (box.classList.contains('dragging')) { kitTipHide(); return; } const u = uOf(e); if (u) show(u, e.clientX, e.clientY); else { kitTipHide(); curU = null; } });
  svg.addEventListener('pointerleave', () => { kitTipHide(); curU = null; });
  let t0 = null;
  svg.addEventListener('touchstart', e => { const t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY, at: Date.now() }; kitTipHide(); curU = null; }, { passive: true });
  svg.addEventListener('touchend', e => {
    if (!t0 || box.classList.contains('dragging')) return; const t = e.changedTouches[0];
    if (Date.now() - t0.at < 350 && Math.hypot(t.clientX - t0.x, t.clientY - t0.y) < 8) { const u = uOf(e); if (u) show(u, t.clientX, t.clientY); }
    t0 = null;
  });
}
function kitPlanView() {
  kitTipHide();
  const dr = kitDraftGet(), P = dr.plan, keys = Object.keys(P.tables);
  P.time = Object.assign({}, K_TIME0, P.time);
  const sc = kSchedule(P), chk = kCheck(P, sc);
  const touch = () => { dr.dirty = true; render(true); };
  const unpin = () => { delete P.pins; }; // 並びや時間を手で変えたら、紙の時刻の固定は外す
  const hdOf = u => u.split('|')[1];
  const mvIn = (t, hd, i, d) => { const sub = P.tables[t].filter(u => hdOf(u) === hd), j = i + d; if (j < 0 || j >= sub.length) return; [sub[i], sub[j]] = [sub[j], sub[i]]; P.tables[t] = K_HANDS.flatMap(x => x === hd ? sub : P.tables[t].filter(u => hdOf(u) === x)); unpin(); touch(); };
  const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; touch(); };
  const toT = (u, from, to) => { P.tables[from] = P.tables[from].filter(x => x !== u); kPutUnit(P.tables[to], u); unpin(); touch(); };
  const bad = new Set(chk.filter(c => c.lv === 2 && c.t).map(c => c.t));
  const tbl = keys.map(t => h('div', { class: 'kplan' + (bad.has(t) ? ' bad' : '') },
    h('div', { class: 'kph' }, h('span', { class: 'ktl' }, 'TABLE ' + t), h('span', { class: 'kend' }, K_HANDS.map(hd => P.tables[t].some(u => hdOf(u) === hd) ? (hd === 'レフト' ? 'L ' : 'R ') + kM2t(sc.end[hd][t]) + ' 終' : null).filter(Boolean).join('　') || '—')),
    K_HANDS.map(hd => { const sub = P.tables[t].filter(u => hdOf(u) === hd); if (!sub.length) return null;
      return [h('div', { class: 'khd' }, hd === 'レフト' ? 'LEFT' : 'RIGHT', h('small', null, hd + 'ハンド予選')),
        sub.map((u, i) => { const a = sc.at[u], inf = kUnitInfo(u); return h('div', { class: 'kr' + (inf.blk === 'M' ? ' km' : '') },
          h('span', { class: 'ktm' }, a ? kM2t(a.s) + '–' + kM2t(a.e) : '—'),
          h('div', { class: 'kcn' }, kUnitLabel(u.split('|').slice(0, 2).join('|')), h('small', { class: 'kb' }, (inf.blk === 'M' ? 'AB決（M1〜M3）　' : inf.blk ? inf.blk + 'ブロック　' : '') + (inf.blk === 'M' ? '' : inf.n + '名・') + inf.games + '試合')),
          keys.length > 1 ? h('div', { class: 'kchips' }, keys.map(x => h('button', { class: x === t ? 'on' : '', onclick: () => x !== t && toT(u, t, x) }, x))) : null,
          h('div', { class: 'kchips' }, h('button', { disabled: i === 0, onclick: () => mvIn(t, hd, i, -1) }, '▲'), h('button', { disabled: i === sub.length - 1, onclick: () => mvIn(t, hd, i, 1) }, '▼'))); })];
    })));
  const tin = (k, en) => h('label', { class: 'kti' }, h('span', null, en), h('input', { type: 'text', inputmode: 'numeric', placeholder: '11:00', value: P.time[k], onchange: e => { const v = kT2m(e.target.value.replace(/[０-９：]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))); if (v != null && v < 24 * 60) { P.time[k] = kM2t(v); if (k !== 'final') unpin(); touch(); } else e.target.value = P.time[k]; } }));
  const timeRow = h('div', { class: 'ktime' },
    tin('start', 'START'), tin('right', 'RIGHT START'),
    h('label', { class: 'kti' }, h('span', null, 'MIN / MATCH'), h('input', { type: 'text', inputmode: 'decimal', value: P.time.min, onchange: e => { const v = +e.target.value.replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)); if (v > 0 && v <= 30) { P.time.min = v; unpin(); touch(); } else e.target.value = P.time.min; } })),
    tin('final', 'FINAL START'),
    h('div', { class: 'sp' }),
    h('button', { class: 'pri', onclick: () => { busyOn(); setTimeout(() => { try { P.tables = kAutoPlan(keys.length, P.time).tables; unpin(); } finally { busyOff(); } touch(); }, 60); } }, 'AUTO PLAN'));
  const nw = chk.filter(c => c.lv > 0).length;
  const check = h('div', { class: 'kcheck' + (chk.some(c => c.lv === 2) ? ' ng' : nw ? ' warn' : ' ok') },
    h('div', { class: 'kch' }, h('span', { class: 'ktl' }, 'CHECK'), h('span', null, nw ? (chk.some(c => c.lv === 2) ? '✕ ' : '⚠ ') + nw + '件' : '✓ OK')),
    chk.map(c => h('div', { class: 'kci l' + c.lv }, c.msg)));
  const tt = h('div', { class: 'ktt' }), tl = kTimelineSVG(P, sc, { bad: new Set(chk.filter(c => c.lv > 0).flatMap(c => c.us || [])) });
  tt.innerHTML = tl.svg; kitTTDrag(tt, tl.geo, P, sc, () => { unpin(); touch(); }); kitTTTips(tt, chk);
  tt.addEventListener('scroll', () => { kitTTX = tt.scrollLeft; }); requestAnimationFrame(() => { tt.scrollLeft = kitTTX; });
  const fin = h('div', { class: 'kplan' }, P.final.map((k, i) => { const d = kDivByKey(k); return h('div', { class: 'kr' },
    h('span', { class: 'kno' }, i + 1), h('div', { class: 'kcn' }, d ? kDivTitle(d) : k),
    h('div', { class: 'kchips' }, h('button', { disabled: i === 0, onclick: () => mv(P.final, i, -1) }, '▲'), h('button', { disabled: i === P.final.length - 1, onclick: () => mv(P.final, i, 1) }, '▼'))); }));
  P.staff = P.staff || {};
  const sin = (t, k, i) => h('input', { type: 'text', value: kStaff4((P.staff[t] || {})[k])[i], onchange: e => { const x = P.staff[t] = { ref: kStaff4((P.staff[t] || {}).ref), run: kStaff4((P.staff[t] || {}).run) }; x[k][i] = e.target.value.trim(); touch(); } });
  const sgrp = (t, k, en, ja) => h('div', { class: 'ksg' }, h('span', { class: 'ksl' }, en, h('small', null, ja)), h('div', { class: 'ks4' }, [0, 1, 2, 3].map(i => sin(t, k, i))));
  const staffBox = h('div', { class: 'kstaff' }, keys.map(t => h('div', { class: 'ksr' }, h('b', null, h('i', null, 'TABLE '), t), sgrp(t, 'ref', 'REFEREE', 'レフリー'), sgrp(t, 'run', 'OFFICIAL', '進行'))));
  const desks = h('div', { class: 'kchips big' }, [1, 2, 3, 4].map(n => h('button', { class: P.desks === n ? 'on' : '', onclick: () => { P.desks = n; touch(); } }, n)));
  return [
    secH('TABLE PLAN', '予選のテーブル割り当て・時間（' + keys.length + '台）'), timeRow, check, tt,
    h('details', { class: 'kdet', open: kitOpen === 'list', ontoggle: e => { kitOpen = e.target.open ? 'list' : (kitOpen === 'list' ? '' : kitOpen); } }, h('summary', null, h('span', { class: 'ksT' }, 'LIST'), h('span', { class: 'ksS' }, '　一覧で直す')), h('div', { class: 'ktables' }, tbl)),
    secH('FINAL ORDER', '決勝の順番'), fin,
    secH('STAFF', 'テーブルの担当'), staffBox,
    secH('CHECK-IN DESKS', '受付の数'), desks,
  ];
}
function kitSplitView() {
  const dr = kitDraftGet(), list = kPlayers().map(e => e.p).sort((a, b) => (kKana(a) || a.name).localeCompare(kKana(b) || b.name, 'ja'));
  const cur = n => { const f = dr.split[n]; if (f === 0) return 0; if (Array.isArray(f)) return f[0]; if (f) return f; const a = kSplitAuto(n); return a.includes(' ') ? a.indexOf(' ') : 0; };
  const set = (n, v) => { dr.split[n] = v; dr.dirty = true; render(true); };
  return h('details', { class: 'kdet', open: kitOpen === 'split', ontoggle: e => { kitOpen = e.target.open ? 'split' : (kitOpen === 'split' ? '' : kitOpen); } }, h('summary', null, h('span', { class: 'ksT' }, 'NAME SPACING'), h('span', { class: 'ksS' }, '　姓と名の区切り')),
    h('div', { class: 'kplan' }, list.map(p => { const c = cur(p.name), L = [...p.name].length; return h('div', { class: 'kr' },
      h('div', { class: 'kcn' }, c ? p.name.slice(0, c) + '　' + p.name.slice(c) : p.name, h('small', null, '　' + (kKana(p) || ''))),
      h('div', { class: 'kchips' }, h('button', { disabled: c <= 0, onclick: () => set(p.name, c - 1) }, '◀'), h('button', { disabled: c >= L - 1, onclick: () => set(p.name, c + 1) }, '▶'))); })));
}
function kitLogoView() {
  if (!PRIV) { loadPrivate(); return h('div', { class: 'muted' }, '読み込み中…'); }
  const lg = kLogos();
  const slot = (k, en, ja) => {
    const inp = h('input', { type: 'file', accept: 'image/png,image/jpeg', style: 'display:none', onchange: async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const url = await kitShrink(f);
        await saveSetup((ed, pv) => { pv.kitLogos = Object.assign({}, pv.kitLogos, { [k]: url }); }, 'ネームホルダーのロゴを登録');
      } catch (er) { toast('画像を読み込めませんでした', 4000); }
    } });
    return h('div', { class: 'klogo' }, h('div', { class: 'kt' }, en), h('div', { class: 'kj' }, ja),
      h('div', { class: 'kth' }, lg[k] ? h('img', { src: lg[k], alt: '' }) : h('span', { class: 'muted' }, '—')),
      h('div', { class: 'kbt' }, h('label', { class: 'fbtn pri en' }, 'UPLOAD', inp),
        PRIV.kitLogos && PRIV.kitLogos[k] ? h('button', { class: 'danger', onclick: () => saveSetup((ed, pv) => { if (pv.kitLogos) delete pv.kitLogos[k]; }, 'ネームホルダーのロゴを削除') }, 'DELETE') : null));
  };
  return [secH('LOGOS', 'ネームホルダーのロゴ'),
    h('div', { class: 'klogos' }, slot('top', 'EVENT LOGO', '上：大会ロゴ'), slot('bottom', 'SPONSOR LOGO', '下：スポンサーロゴ'))];
}
// 画像を横800px以内のPNGにする
function kitShrink(file) {
  return new Promise((ok, ng) => {
    const im = new Image(); im.onload = () => {
      const s = Math.min(1, 800 / im.width), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); ok(c.toDataURL('image/png'));
    }; im.onerror = ng; im.src = URL.createObjectURL(file);
  });
}
function tabKit() {
  if (!T || !T.classes.length) return h('div', { class: 'box muted' }, '確定したトーナメントがまだありません。');
  if (!kitSel) kitSel = new Set(KIT_DOCS.filter(d => !d.off).map(d => d.key));
  const dr = kitDraftGet(), all = kitSel.size === KIT_DOCS.length;
  return h('div', { class: 'kit' },
    h('div', { class: 'kzip' }, h('button', { class: 'pri big', onclick: kitZip }, '⬇ DOWNLOAD ZIP'), h('div', { class: 'kcnt' }, kitSel.size + ' / ' + KIT_DOCS.length, h('small', null, 'まとめてダウンロード')), h('div', { class: 'sp' }),
      h('button', { onclick: () => { kitSel = all ? new Set() : new Set(KIT_DOCS.map(d => d.key)); render(true); } }, all ? 'CLEAR' : 'SELECT ALL')),
    h('div', { class: 'kgrid' }, KIT_DOCS.map(kitCard)),
    dr.dirty ? h('div', { class: 'ksave' }, h('button', { class: 'pri', onclick: async () => { const ok = await saveSetup(ed => { ed.meta.kitPlan = dr.plan; ed.meta.kitSplit = dr.split; }, '大会運営キットの設定を保存'); if (ok) kitDraft = null; render(true); } }, 'SAVE'), h('button', { onclick: () => { kitDraft = null; render(true); } }, 'CANCEL')) : null,
    kitPlanView(), kitLogoView(), kitSplitView(),
    dr.dirty ? h('div', { class: 'ksave' }, h('button', { class: 'pri', onclick: async () => { const ok = await saveSetup(ed => { ed.meta.kitPlan = dr.plan; ed.meta.kitSplit = dr.split; }, '大会運営キットの設定を保存'); if (ok) kitDraft = null; render(true); } }, 'SAVE'), h('button', { onclick: () => { kitDraft = null; render(true); } }, 'CANCEL')) : null);
}
