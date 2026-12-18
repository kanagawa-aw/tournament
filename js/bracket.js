'use strict';
// ===== トーナメント（ダブルエリミネーション）を組み立てる =====
// ルール
//  ・組み合わせはランダム。BYE（不戦勝）は別々の試合に散らす（BYE同士の試合は作らない）
//  ・同じチームの選手は、1回戦で当たらない・なるべく離れるように配置
//  ・同クラス同階級の左右：レフトの1回戦で当たった2人は、ライトの1回戦や近い位置で当たらないように
//  ・レフトでシード（BYE）だった選手は、ライトではなるべくシードにしない
//  ・敗者復活戦の1回戦は本戦の上半分×下半分の敗者同士、2回戦以降は再戦をなるべく避ける配置
//  ・ブロック数2のときはA・Bに分けて、M1（本戦決勝）M2（敗者復活準決勝）M3（敗者復活決勝）でつなぐ
const Bracket = (() => {
  const nextPow2 = n => { let p = 4; while (p < n) p *= 2; return p; };
  // 試合番号の並び（BYEを散らす順番）。8試合なら 1,8,4,5,2,7,3,6
  function spreadOrder(m) {
    let s = [1];
    while (s.length < m) { const L = s.length * 2; s = s.flatMap(x => [x, L + 1 - x]); }
    return s;
  }
  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function perms(arr) { if (arr.length <= 1) return [arr.slice()]; const out = []; arr.forEach((x, i) => perms(arr.slice(0, i).concat(arr.slice(i + 1))).forEach(p => out.push([x].concat(p)))); return out; }

  // ---- 枠（スロット）の作成 ----
  // blocks: [{n}] → 各ブロックの P, BYEの位置を決める
  function makeSlots(sizes) {
    const slots = []; const blocks = [];
    sizes.forEach((n, bi) => {
      const P = nextPow2(Math.max(n, 2)), M = P / 2, byes = P - n;
      const byeMatches = new Set(spreadOrder(M).slice(0, byes));
      blocks.push({ P, n, byeMatches });
      for (let m = 1; m <= M; m++) {
        const bye = byeMatches.has(m);
        slots.push({ b: bi, m, pos: (m - 1) * 2, bye });         // 上の枠（必ず選手）
        if (!bye) slots.push({ b: bi, m, pos: (m - 1) * 2 + 1, bye: false }); // 下の枠
      }
    });
    return { slots, blocks };
  }
  // 2つの枠の近さ：同じ試合=4、同じ4人組（準々決勝で当たる範囲）=3、同じ8人組=2、同じブロック=1、別ブロック=0
  function near(s, t) {
    if (s.b !== t.b) return 0;
    if (s.m === t.m) return 4;
    const a = s.pos, c = t.pos;
    if (a >> 2 === c >> 2) return 3;
    if (a >> 3 === c >> 3) return 2;
    return 1;
  }

  // ---- 選手の配置（コストが最小になるように入れ替えを繰り返す） ----
  // ps: [{name, team, opp:Set(反対の手で1回戦の相手), oppNear:Set(反対の手で近かった相手), seeded:bool(反対の手でBYE)}]
  function place(ps, slots, seed) {
    const rnd = rng(seed || (Date.now() ^ 0x9e3779b9));
    const n = ps.length;
    const W_TEAM = [0, 1, 3, 12, 200], W_OPP = [0, 0, 2, 30, 300], W_SEED = 60, W_BLOCKTEAM = 4;
    const pairCost = (i, j, si, sj) => {
      const k = near(si, sj); let c = 0;
      const a = ps[i], b = ps[j];
      if (a.team && sameTeam(a.team, b.team)) c += k ? W_TEAM[k] : 0, c += (si.b === sj.b ? W_BLOCKTEAM : 0);
      if (a.opp.has(b.name)) c += W_OPP[k];
      else if (a.oppNear.has(b.name) && k >= 3) c += 5;
      return c;
    };
    const selfCost = (i, s) => (s.bye && ps[i].seeded ? W_SEED : 0);
    const total = asg => { let c = 0; for (let i = 0; i < n; i++) { c += selfCost(i, slots[asg[i]]); for (let j = i + 1; j < n; j++) c += pairCost(i, j, slots[asg[i]], slots[asg[j]]); } return c; };
    let best = null, bestC = Infinity;
    const restarts = n > 24 ? 6 : 10;
    for (let r = 0; r < restarts; r++) {
      const asg = shuffle([...Array(n).keys()], rnd); // asg[選手] = 枠の番号
      let c = total(asg);
      for (let it = 0; it < 3000 && c > 0; it++) {
        const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n); if (i === j) continue;
        [asg[i], asg[j]] = [asg[j], asg[i]];
        const c2 = total(asg);
        if (c2 <= c) c = c2; else[asg[i], asg[j]] = [asg[j], asg[i]];
      }
      if (c < bestC) { bestC = c; best = asg.slice(); }
      if (bestC === 0) break;
    }
    return { asg: best, cost: bestC };
  }

  // ---- 1ブロック分の試合を作る（W・L） ----
  // first[m-1] = [選手名 or null(BYE), 選手名 or null]
  function buildBlock(first, pre) {
    const P = first.length * 2, k = Math.log2(P);
    const ms = [], wbCols = [], lbCols = [];
    let wn = 0, ln = 0;
    const W = [];
    // 誰がその試合にいるかの「可能性」を追う（再戦の回避に使う）
    const poss = {}; const met = new Set();
    const key = (a, b) => a < b ? a + '\u0001' + b : b + '\u0001' + a;
    const addMet = (A, B) => { for (const a of A) for (const b of B) met.add(key(a, b)); };
    const risk = (A, B) => { let r = 0; for (const a of A) for (const b of B) if (met.has(key(a, b))) r++; return r; };
    const winSet = id => poss[id].win, loseSet = id => poss[id].lose;
    function addMatch(id, br, rnd, slots, sets) {
      ms.push({ id, br, rnd, slots });
      const [A, B] = sets; addMet(A, B);
      const win = new Set([...A, ...B]);
      const lose = (A.size && B.size) ? new Set([...A, ...B]) : new Set();
      poss[id] = { win, lose };
    }
    // 本戦
    let prev = [];
    for (let r = 1; r <= k; r++) {
      const col = [], cnt = P >> r;
      for (let i = 0; i < cnt; i++) {
        const id = pre + 'W' + (++wn); col.push(id);
        if (r === 1) {
          const [a, b] = first[i];
          addMatch(id, 'W', 1, [a ? ['n', a] : ['b'], b ? ['n', b] : ['b']], [new Set(a ? [a] : []), new Set(b ? [b] : [])]);
        } else {
          const x = prev[2 * i], y = prev[2 * i + 1];
          addMatch(id, 'W', r, [['w', x], ['w', y]], [winSet(x), winSet(y)]);
        }
      }
      W.push(col); wbCols.push(col); prev = col;
    }
    // 敗者復活戦
    let lr = 0, cur = [];
    { // 1回戦：上半分×下半分（8人以下の表は、これまでどおり隣どうし）
      lr++; const col = [], r1 = W[0], h = r1.length;
      for (let i = 0; i < h / 2; i++) {
        const id = pre + 'L' + (++ln); col.push(id);
        const x = P <= 8 ? r1[2 * i] : r1[i], y = P <= 8 ? r1[2 * i + 1] : r1[h - 1 - i];
        addMatch(id, 'L', lr, [['l', x], ['l', y]], [loseSet(x), loseSet(y)]);
      }
      lbCols.push(col); cur = col;
    }
    for (let r = 2; r <= k; r++) {
      // 本戦 r回戦の敗者が合流する回：並べ方を再戦が少ないものに
      const drops = W[r - 1], c = drops.length;
      let cands;
      if (c <= 4) cands = perms([...Array(c).keys()]);
      else {
        const id = [...Array(c).keys()];
        cands = [id, id.slice().reverse(), id.map(i => i ^ 1), id.map(i => (i + c / 2) % c), id.map(i => c - 1 - (i ^ 1))];
        const rr = rng(c * 7919 + r); for (let t = 0; t < 300; t++) cands.push(shuffle(id.slice(), rr));
      }
      // これまでの表と同じ並びを基本にして、再戦の可能性が減るときだけ変える
      const def = DEFAULT_DROP[P + '-' + r] || [...Array(c).keys()].reverse();
      const score = pm => { let rk = 0; for (let i = 0; i < c; i++) rk += risk(winSet(cur[i]), loseSet(drops[pm[i]])); return rk; };
      const moved = pm => pm.reduce((t, v, i) => t + (v !== def[i] ? 1 : 0), 0);
      let best = def, bestR = score(def), bestMv = 0;
      for (const pm of cands) {
        const rk = score(pm); if (rk > bestR) continue;
        const mv = moved(pm);
        if (rk < bestR || mv < bestMv) { bestR = rk; best = pm; bestMv = mv; }
      }
      lr++; let col = [];
      for (let i = 0; i < c; i++) {
        const id = pre + 'L' + (++ln); col.push(id);
        const d = drops[best[i]];
        addMatch(id, 'L', lr, [['w', cur[i]], ['l', d]], [winSet(cur[i]), loseSet(d)]);
      }
      lbCols.push(col); cur = col;
      if (r < k) { // 勝者どうしの回
        lr++; col = [];
        for (let i = 0; i < cur.length / 2; i++) {
          const id = pre + 'L' + (++ln); col.push(id);
          const x = cur[2 * i], y = cur[2 * i + 1];
          addMatch(id, 'L', lr, [['w', x], ['w', y]], [winSet(x), winSet(y)]);
        }
        lbCols.push(col); cur = col;
      }
    }
    return { P, matches: ms, wbCols, lbCols };
  }

  // 敗者復活戦に本戦の敗者が合流するときの、これまでの並び（P人の表のr回戦）
  const DEFAULT_DROP = { '8-2': [1, 0], '16-2': [1, 2, 0, 3], '16-3': [1, 0], '32-2': [1, 2, 0, 3, 4, 6, 5, 7], '32-3': [3, 2, 1, 0], '32-4': [1, 0] };
  // 決勝（全勝 vs 1敗）。1敗の選手が勝ったら、もう1試合（F2）
  function finalsMatches(qual, double) {
    const f = [{ id: 'F1', br: 'F', rnd: 1, slots: [['w', qual.all], ['w', qual.one]] }];
    if (double) f.push({ id: 'F2', br: 'F', rnd: 2, slots: [['w', 'F1'], ['l', 'F1']], cond: 'F1' });
    return f;
  }

  // ---- 1つのクラス（クラス×階級×左右）を作る ----
  // div: {id, title, group, hand, blocks(1|2)}, entrants: [{name, kana, team}]
  // other: 反対の手の完成済みトーナメント（あれば）
  function generate(div, entrants, other, opt) {
    opt = opt || {};
    const n = entrants.length;
    if (n < 2) throw new Error(div.title + '：選手が2人以上必要です');
    const nb = div.blocks === 2 && n >= 4 ? 2 : 1;
    const sizes = nb === 2 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [n];
    const { slots, blocks } = makeSlots(sizes);
    // 反対の手の情報
    const oppMap = {}, nearMap = {}, seeded = new Set();
    if (other) {
      for (const m of other.matches) if (m.br === 'W' && m.rnd === 1) {
        const ns = m.slots.filter(s => s[0] === 'n').map(s => s[1]);
        if (ns.length === 2) { (oppMap[ns[0]] = oppMap[ns[0]] || new Set()).add(ns[1]); (oppMap[ns[1]] = oppMap[ns[1]] || new Set()).add(ns[0]); }
        if (ns.length === 1) seeded.add(ns[0]);
      }
    }
    const tm = t => { t = (t || '').trim(); return /^(無所属|なし|-|―)$/.test(t) ? '' : t; };
    const ps = entrants.map(e => ({ name: e.name, team: tm(e.team), opp: oppMap[e.name] || new Set(), oppNear: nearMap[e.name] || new Set(), seeded: seeded.has(e.name) }));
    // ブロック分けで人数を守るため、枠は sizes どおり（slots の数 = n）
    const { asg, cost } = place(ps, slots, opt.seed);
    // 枠に名前を入れる
    const byBlock = blocks.map(b => Array.from({ length: b.P / 2 }, () => [null, null]));
    asg.forEach((si, pi) => { const s = slots[si]; byBlock[s.b][s.m - 1][s.pos % 2] = ps[pi].name; });
    const pres = nb === 2 ? ['A-', 'B-'] : [''];
    const built = byBlock.map((first, i) => buildBlock(first, pres[i]));
    const out = {
      id: div.id, title: div.title + '（' + n + '名）', group: div.group, hand: div.hand, N: n,
      names: entrants.map(e => e.name), kana: {}, team: {}, matches: [], cost
    };
    entrants.forEach(e => { if (e.kana) out.kana[e.name] = e.kana; if (e.team) out.team[e.name] = e.team; });
    out.blocks = built.map((b, i) => ({ name: nb === 2 ? ['Aブロック', 'Bブロック'][i] : '', P: b.P, wbCols: b.wbCols, lbCols: b.lbCols }));
    built.forEach(b => out.matches.push(...b.matches));
    if (nb === 2) {
      const [a, b] = out.blocks;
      out.matches.push(
        { id: 'M1', br: 'M', rnd: 1, slots: [['w', a.wbCols[a.wbCols.length - 1][0]], ['w', b.wbCols[b.wbCols.length - 1][0]]] },
        { id: 'M2', br: 'M', rnd: 1, slots: [['w', a.lbCols[a.lbCols.length - 1][0]], ['w', b.lbCols[b.lbCols.length - 1][0]]] },
        { id: 'M3', br: 'M', rnd: 2, slots: [['w', 'M2'], ['l', 'M1']] });
      out.mCols = [['M1'], ['M2'], ['M3']];
      out.qual = { all: 'M1', one: 'M3' };
    } else {
      const b = out.blocks[0];
      out.P = b.P; out.wbCols = b.wbCols; out.lbCols = b.lbCols;
      out.qual = { all: b.wbCols[b.wbCols.length - 1][0], one: b.lbCols[b.lbCols.length - 1][0] };
    }
    if (opt.finals !== false) { out.matches.push(...finalsMatches(out.qual, opt.doubleFinal !== false)); out.fCols = opt.doubleFinal !== false ? [['F1', 'F2']] : [['F1']]; }
    return out;
  }

  // 反対の手と見比べて、問題点を数える（画面に表示する用）
  function checkLR(a, b) {
    const r1 = c => { const pairs = [], byes = new Set(); for (const m of c.matches) if (m.br === 'W' && m.rnd === 1) { const ns = m.slots.filter(s => s[0] === 'n').map(s => s[1]); if (ns.length === 2) pairs.push(ns.slice().sort().join('|')); else if (ns.length === 1) byes.add(ns[0]); } return { pairs: new Set(pairs), byes }; };
    const A = r1(a), B = r1(b);
    const same = [...A.pairs].filter(p => B.pairs.has(p)).map(p => p.replace('|', ' と '));
    const bothBye = [...A.byes].filter(x => B.byes.has(x));
    return { same, bothBye };
  }
  function checkTeam(c) {
    const out = [];
    for (const m of c.matches) if (m.br === 'W' && m.rnd === 1) {
      const ns = m.slots.filter(s => s[0] === 'n').map(s => s[1]);
      if (ns.length === 2 && c.team && sameTeam(c.team[ns[0]], c.team[ns[1]])) out.push(ns.join(' と ') + '（' + teamList(c.team[ns[0]]).filter(x => teamList(c.team[ns[1]]).includes(x)).join('・') + '）');
    }
    return out;
  }
  return { generate, buildBlock, finalsMatches, checkLR, checkTeam, nextPow2, spreadOrder };
})();
if (typeof module !== 'undefined') module.exports = Bracket;
