'use strict';
// ===== トーナメント（ダブルエリミネーション）を組み立てる =====
// ルール
//  ・組み合わせはランダム。BYE（不戦勝）は別々の試合に散らす（BYE同士の試合は作らない）
//  ・抽選の優先順位は WT のとおり（同じチーム → 左右の組み合わせ → シード → 上下）
//  ・ここで作った表には noBye が付き、画面ではBYEの試合を出さない（1回戦がない選手は2回戦から）。取り込んだ表は今までどおり
//  ・敗者復活戦の1回戦は本戦の上半分×下半分の敗者同士、2回戦以降は再戦をなるべく避ける配置
//  ・ブロック数2のときはA・Bに分けて、M1（本戦決勝）M2（敗者復活準決勝）M3（敗者復活決勝）でつなぐ
const Bracket = (() => {
  const nextPow2 = n => { let p = 4; while (p < n) p *= 2; return p; };
  // 試合番号の並び（散らす順番）。8試合なら 1,8,4,5,2,7,3,6
  function spreadOrder(m) {
    let s = [1];
    while (s.length < m) { const L = s.length * 2; s = s.flatMap(x => [x, L + 1 - x]); }
    return s;
  }
  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function perms(arr) { if (arr.length <= 1) return [arr.slice()]; const out = []; arr.forEach((x, i) => perms(arr.slice(0, i).concat(arr.slice(i + 1))).forEach(p => out.push([x].concat(p)))); return out; }

  // ---- BYE（1回戦がない選手）の位置 ----
  // 敗者復活1回戦で組まれる相手の試合（8人以下は隣どうし、それ以外は上半分×下半分）
  const lbMate = (m, M) => M <= 4 ? ((m - 1) ^ 1) + 1 : M + 1 - m;
  // よくない並びの数：[敗者復活1回戦がBYE同士, 2回戦がBYE同士, 上下・4分の1の偏り]
  function byeBad(has, M) {
    let lb = 0, r2 = 0; const half = [0, 0], q = [0, 0, 0, 0];
    for (let m = 1; m <= M; m++) if (has(m)) {
      const x = lbMate(m, M), y = ((m - 1) ^ 1) + 1;
      if (x > m && has(x)) lb++; if (y > m && has(y)) r2++;
      half[(m - 1) * 2 / M | 0]++; q[(m - 1) * 4 / M | 0]++;
    }
    return lb * 1e6 + r2 * 1e4 + Math.abs(half[0] - half[1]) * 100 + (M >= 4 ? Math.max(...q) - Math.min(...q) : 0) * 10;
  }
  function byeSet(M, byes, rnd) {
    let best = null, bc = Infinity; if (!byes) return new Set();
    const all = [...Array(M).keys()].map(i => i + 1);
    for (let t = 0; t < 400; t++) {
      const st = new Set(shuffle(all.slice(), rnd).slice(0, byes)); let c = byeBad(m => st.has(m), M);
      for (let it = 0; it < 60; it++) { // 1つずつ動かして良くする
        const from = [...st][Math.floor(rnd() * st.size)], to = 1 + Math.floor(rnd() * M); if (st.has(to)) continue;
        st.delete(from); st.add(to); const c2 = byeBad(m => st.has(m), M);
        if (c2 <= c) c = c2; else { st.delete(to); st.add(from); }
      }
      if (c < bc) { bc = c; best = new Set(st); }
      if (t > 40 && bc < 1e4) break;
    }
    return best;
  }
  function makeSlots(sizes, rnd) {
    const slots = [], blocks = [];
    sizes.forEach((n, bi) => {
      const P = nextPow2(Math.max(n, 2)), M = P / 2, st = byeSet(M, P - n, rnd);
      blocks.push({ P, n });
      for (let m = 1; m <= M; m++) { const bye = st.has(m); slots.push({ b: bi, m, i: 0, M, bye }); if (!bye) slots.push({ b: bi, m, i: 1, M, bye }); }
    });
    return { slots, blocks };
  }
  // 2つの枠の関係：1=最初の試合で当たる（1回戦がない選手は2回戦が最初の試合） 2=同じ4分の1の枠 4=敗者復活1回戦で当たりうる
  //  8=同じ半分（上半分・下半分。A・Bブロックのクラスは同じブロック） 16=A・Bブロックのクラスで、ブロックの中の同じ半分
  function relOf(s, t, nb) {
    if (s.b !== t.b) return 0;
    let r = 0; const M = s.M, q = Math.max(1, M / 4);
    if (s.m === t.m || ((s.m - 1) >> 1 === (t.m - 1) >> 1 && (s.bye || t.bye))) r |= 1;
    if (halfOf(s, nb) === halfOf(t, nb)) r |= 8;
    if (Math.floor((s.m - 1) / q) === Math.floor((t.m - 1) / q)) r |= 2;
    if (nb > 1 && Math.floor((s.m - 1) * 2 / M) === Math.floor((t.m - 1) * 2 / M)) r |= 16;
    if (!s.bye && !t.bye && lbMate(s.m, M) === t.m) r |= 4;
    return r;
  }
  const halfOf = (s, nb) => nb > 1 ? s.b : (s.m - 1) * 2 / s.M | 0;
  // 抽選の優先順位（上ほど重い。上の決まりを1つ守るためなら、下はいくつ破ってもよい）
  //  1 「初戦で当てない」に選んだ2人が最初の試合で当たらない　2 同じチームが最初の試合で当たらない
  //  3 同じチームを上半分・下半分（A・Bブロック）に分ける（3人以上はなるべく同じ人数ずつ）　4 同じ半分に入るときは、その中でも離す　5 同じチームが敗者復活1回戦で当たらない
  //  6 左の最初の相手と右の最初の試合で当たらない　7 同じ枠にも入らない　8 左右ともシードにしない　9 上下（A・B）と敗者復活1回戦を左右で変える
  //  同じチーム＝所属チーム・よく練習に行くチームのどれか1つでも重なる2人（所属と練習先は同じ強さ）
  const WT = { a1: 1e16, t1: 2.5e14, th: 6.4e12, t2: 1.6e11, t3: 4e9, o5: 6.4e4, o6: 1600, s7: 40, h8: 1 };
  // 2人の関係：1=同じチーム 4=初戦で当てない 8=反対の手の最初の相手
  function tieOf(a, b) {
    let t = 0;
    if (a.teams.some(x => b.teams.includes(x))) t |= 1;
    if (a.avoid.has(b.name) || b.avoid.has(a.name)) t |= 4;
    if (a.opp.has(b.name) || b.opp.has(a.name)) t |= 8;
    return t;
  }
  function pairW(rel, tie, nb) {
    let c = 0;
    if (tie & 1) c += (rel & 1 ? WT.t1 : 0) + (rel & 8 ? WT.th : 0) + (rel & 2 ? WT.t2 : 0) + (rel & 16 ? WT.t2 / 4 : 0) + (rel & 4 ? WT.t3 : 0);
    if (tie & 4) c += rel & 1 ? WT.a1 : 0;
    if (tie & 8) c += (rel & 1 ? WT.o5 : 0) + (rel & (nb > 1 ? 8 : 2) ? WT.o6 : 0) + (rel & 4 ? WT.h8 : 0);
    return c;
  }
  const selfW = (p, s, nb) => (s.bye && p.seeded ? WT.s7 : 0) + (p.half != null && halfOf(s, nb) === p.half ? WT.h8 : 0);

  // 1回戦の並び：ブロックごとに [[名前 or null, 名前 or null], …]（取り込んだ表からも読める）
  function firstsOf(b) {
    const g = {}; b.matches.filter(m => m.br === 'W' && m.rnd === 1).forEach(m => { const x = /^([AB]-)?W(\d+)$/.exec(m.id); if (x) (g[x[1] || ''] = g[x[1] || ''] || []).push([+x[2], m.slots.map(s => s[0] === 'n' ? s[1] : null)]); });
    return Object.keys(g).sort().map(k => g[k].sort((x, y) => x[0] - y[0]).map(x => x[1]));
  }
  // 並び → 選手ごとの枠
  function seatsOf(firsts) {
    const out = [];
    firsts.forEach((f, b) => f.forEach((pr, k) => { const bye = pr.filter(Boolean).length < 2; pr.forEach((n, i) => { if (n) out.push({ name: n, b, m: k + 1, i, M: f.length, bye }); }); }));
    return out;
  }
  // 選手に、反対の手での最初の相手・シード・上下を付ける
  function withOther(ps, other) {
    if (!other) return ps.map(p => Object.assign({ opp: new Set(), seeded: false, half: null }, p));
    const fs = firstsOf(other), seats = seatsOf(fs), nb = fs.length;
    return ps.map(p => {
      const s = seats.find(x => x.name === p.name); if (!s) return Object.assign({ opp: new Set(), seeded: false, half: null }, p);
      return Object.assign({}, p, { opp: new Set(seats.filter(t => t !== s && relOf(s, t, nb) & 1).map(t => t.name)), seeded: s.bye, half: halfOf(s, nb) });
    });
  }
  // 並びの点数（小さいほど決まりに合っている）。当日追加の枠選びに使う
  function scoreFirsts(firsts, ps) {
    const seats = seatsOf(firsts), nb = firsts.length, P = {}; ps.forEach(p => { P[p.name] = p; });
    let c = 0;
    seats.forEach((s, i) => { const a = P[s.name]; c += selfW(a, s, nb); for (let j = i + 1; j < seats.length; j++) { const b = P[seats[j].name]; c += pairW(relOf(s, seats[j], nb), tieOf(a, b), nb); } });
    firsts.forEach(f => { c += byeBad(m => f[m - 1].filter(Boolean).length < 2, f.length) / 1e6 * 5e8; }); // 敗者復活1回戦のBYE同士は、所属チームの決まりの次
    return c;
  }

  // ---- 選手の配置（何通りも抽選して、決まりにいちばん合うものを選ぶ） ----
  function place(ps, sizes, seed) {
    const rnd = rng(seed || (Date.now() ^ 0x9e3779b9)), n = ps.length, nb = sizes.length;
    const tie = ps.map(a => ps.map(b => a === b ? 0 : tieOf(a, b)));
    let best = null, bestC = Infinity;
    for (let r = 0; r < 12; r++) {
      const { slots, blocks } = makeSlots(sizes, rnd);
      const rel = slots.map(s => slots.map(t => relOf(s, t, nb)));
      const asg = shuffle([...Array(n).keys()], rnd);
      const own = (i, j) => { let c = selfW(ps[i], slots[asg[i]], nb); for (let k = 0; k < n; k++) if (k !== i && k !== j && tie[i][k]) c += pairW(rel[asg[i]][asg[k]], tie[i][k], nb); return c; };
      const total = () => { let c = 0; for (let i = 0; i < n; i++) { c += selfW(ps[i], slots[asg[i]], nb); for (let j = i + 1; j < n; j++) c += pairW(rel[asg[i]][asg[j]], tie[i][j], nb); } return c; };
      for (let it = 0; it < 6000; it++) {
        const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n); if (i === j) continue;
        const c1 = own(i, j) + own(j, i);[asg[i], asg[j]] = [asg[j], asg[i]];
        if (own(i, j) + own(j, i) > c1)[asg[i], asg[j]] = [asg[j], asg[i]];
      }
      const c = total(); if (c < bestC) { bestC = c; best = { asg: asg.slice(), slots, blocks }; }
      if (bestC === 0) break;
    }
    return Object.assign(best, { cost: bestC });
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
    const sizes = div.blocks === 2 && n >= 4 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [n];
    const ps = withOther(entrants.map(e => e.info || drawInfo(e)), other);
    const { asg, slots, blocks, cost } = place(ps, sizes, opt.seed);
    const firsts = blocks.map(b => Array.from({ length: b.P / 2 }, () => [null, null]));
    asg.forEach((si, pi) => { const s = slots[si]; firsts[s.b][s.m - 1][s.i] = ps[pi].name; });
    const out = Object.assign({ id: div.id, title: div.title + '（' + n + '名）', group: div.group, hand: div.hand, N: n, names: entrants.map(e => e.name), kana: {}, team: {}, cost, noBye: true }, assemble(firsts, opt));
    entrants.forEach(e => { if (e.kana) out.kana[e.name] = e.kana; if (e.team) out.team[e.name] = e.team; });
    return out;
  }
  // 1回戦の並びから、全部の試合を組み立てる
  function assemble(firsts, opt) {
    opt = opt || {};
    const nb = firsts.length, built = firsts.map((f, i) => buildBlock(f, nb === 2 ? ['A-', 'B-'][i] : '')), out = { matches: [] };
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
  // 当日追加：1回戦がない選手の相手に入れる（ほかの組み合わせは変えない）。どこに入れるかは抽選の決まりで選ぶ。
  // 枠がちょうど埋まっているときは表を1段大きくする（今の1回戦の組み合わせは、そのまま2回戦になる）。
  // infoOf(名前)=選手の情報（drawInfo）、canUse(試合ID)=その枠を使ってよいか。b を書き換えて {grown, mid} を返す
  function addPlayer(b, name, other, infoOf, canUse) {
    let firsts = firstsOf(b), grown = false;
    const cnt = f => f.reduce((a, p) => a + p.filter(Boolean).length, 0), nb = firsts.length;
    const small = nb === 2 && cnt(firsts[0]) !== cnt(firsts[1]) ? (cnt(firsts[0]) < cnt(firsts[1]) ? 0 : 1) : -1; // A・Bの人数差が開かないように
    const pre = i => nb === 2 ? ['A-', 'B-'][i] : '';
    const open = bi => firsts[bi].map((p, k) => p.filter(Boolean).length === 1 && (grown || !canUse || canUse(pre(bi) + 'W' + (k + 1))) ? k : -1).filter(k => k >= 0);
    const bis = small >= 0 ? [small] : firsts.map((_, i) => i);
    let spots = bis.flatMap(bi => open(bi).map(k => [bi, k]));
    if (!spots.length) {
      if (firsts.some(f => f.some(p => p.filter(Boolean).length === 0))) return null;
      const bi = bis[0]; grown = true;
      firsts = firsts.map((f, i) => i !== bi ? f : f.flatMap(p => p.map(n => [n, null])));
      spots = open(bi).map(k => [bi, k]);
    }
    const ps = withOther([...seatsOf(firsts).map(s => s.name), name].map(infoOf), other);
    let best = null, bc = Infinity;
    spots.forEach(([bi, k]) => {
      const f2 = firsts.map(f => f.map(p => p.slice())), i = f2[bi][k][0] ? 1 : 0; f2[bi][k][i] = name;
      const c = scoreFirsts(f2, ps); if (c < bc) { bc = c; best = { f2, mid: pre(bi) + 'W' + (k + 1), i }; }
    });
    if (!best) return null;
    if (grown) { const dbl = b.matches.some(m => m.id === 'F2'), fin = b.matches.some(m => m.id === 'F1'); Object.assign(b, assemble(best.f2, { doubleFinal: dbl, finals: fin })); }
    else b.matches.find(m => m.id === best.mid).slots[best.i] = ['n', name];
    return { grown, mid: best.mid };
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
  // 表を見て、気をつける組み合わせを文で返す（ツールで組んだ表。手で動かしたあとの確認にも使う）
  function warns(b, infoOf) {
    const firsts = firstsOf(b), seats = seatsOf(firsts), nb = firsts.length, P = {}, out = [];
    seats.forEach(s => { P[s.name] = Object.assign({ opp: new Set() }, infoOf(s.name)); });
    const cnt = {}; seats.forEach(s => P[s.name].teams.forEach(m => { cnt[m] = (cnt[m] || 0) + 1; }));
    seats.forEach((s, i) => seats.slice(i + 1).forEach(t => {
      const a = P[s.name], c = P[t.name], k = tieOf(a, c), r = relOf(s, t, nb), nm = s.name + ' と ' + t.name; if (!k) return;
      if (k & 4 && r & 1) out.push('「初戦で当てない」の2人が初戦で対戦：' + nm);
      else if (k & 1 && r & 1) out.push('同じチームが初戦で対戦：' + nm);
      else if (k & 1 && r & 8 && a.teams.some(x => c.teams.includes(x) && cnt[x] === 2)) out.push('同じチームが同じ' + (nb > 1 ? 'ブロック' : '半分') + '：' + nm);
    }));
    return out;
  }
  return { generate, addPlayer, warns, tieOf, firstsOf, scoreFirsts, withOther, seatsOf, relOf, buildBlock, finalsMatches, checkLR, checkTeam, nextPow2, spreadOrder };
})();
if (typeof module !== 'undefined') module.exports = Bracket;
