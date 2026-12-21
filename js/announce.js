'use strict';
// ===== 当日の一覧：決勝の呼び出し（FINAL CALL）・表彰状（AWARDS） =====
// 運営画面・スタッフ画面の EVENT DAY タブ。自動更新（startPolling）のたびに描き直す。
// 決勝の順番は EVENT KIT の FINAL ORDER（kPlan().final）。名前の区切りは kNameSp（成績表の EDIT NAME と同じ）。

const anName = n => n ? (typeof kNameSp === 'function' ? kNameSp(n) : n) : '';
function anKana(c, n) {
  if (!n) return '';
  const p = (SETUP.players || []).find(x => x.name === n);
  const k = typeof kKana === 'function' ? kKana(p || { name: n, kana: kanaOf(c, n) }) : (kanaOf(c, n) || '');
  return k && k !== n ? k : '';
}
const anHand = c => /ライト/.test((c.hand || '') + c.title) ? 'RIGHT' : 'LEFT';
const anGroup = c => String(c.group || shortTitle(c)).replace(/[\s　]*(ライト|レフト)(ハンド)?$/, '').replace(/[\s　]+/g, '　').trim();
// 決勝の順番（FINAL ORDER の設定。無ければレフト→ライト、それぞれクラスの順）
function anFinalOrder() {
  let out = [];
  try { if (typeof kPlan === 'function') out = kPlan().final.map(k => { const d = kDivByKey(k); return d && T.byId[d.id]; }).filter(Boolean); } catch (e) { out = []; }
  T.classes.forEach(c => { if (!out.includes(c)) out.push(c); });
  return out;
}
function anByHand() { return ['LEFT', 'RIGHT'].map(hd => [hd, leftFirst(T.classes).filter(c => anHand(c) === hd)]).filter(x => x[1].length); }
function anPerson(c, lab, n, cls) {
  return h('div', { class: 'an-p' + (cls ? ' ' + cls : '') + (n ? '' : ' none') }, h('div', { class: 'an-l' }, lab),
    h('div', { class: 'an-n' }, n ? [h('small', null, anKana(c, n)), h('b', null, anName(n))] : h('b', null, '—')));
}
function anHandH(hd) { return h('div', { class: 'an-hd' }, h('span', { class: 'en' }, hd + ' HAND'), h('small', null, hd === 'LEFT' ? 'レフトハンド' : 'ライトハンド')); }
function anTitle(c, no, badge) {
  return h('div', { class: 'an-t' }, no ? h('span', { class: 'an-no' }, String(no)) : null,
    h('span', { class: 'an-c' }, anGroup(c) + '　', h('span', { class: 'an-h ' + anHand(c).toLowerCase() }, anHand(c) === 'LEFT' ? 'レフトハンド' : 'ライトハンド')), badge || null);
}

// ---------- FINAL CALL：決勝の順番に、全勝・1敗の選手 ----------
function tabCall() {
  const secs = [];
  anFinalOrder().forEach((c, i) => {
    const R = RS[c.id] || {}, q = qualOf(c), a = R[q.all] && R[q.all].winner || '', b = R[q.one] && R[q.one].winner || '';
    const done = !!placings(c).first, live = !done && unitLive(c, 'F');
    const badge = done ? h('span', { class: 'an-b b-done' }, 'DONE') : live ? h('span', { class: 'an-b b-live' }, 'LIVE') : a && b ? h('span', { class: 'an-b b-rdy' }, 'READY') : null;
    if (!secs.length || secs[secs.length - 1].hd !== anHand(c)) secs.push({ hd: anHand(c), cards: [] });
    secs[secs.length - 1].cards.push(h('div', { class: 'an-card' + (done ? ' is-done' : '') + (live ? ' is-live' : '') }, anTitle(c, i + 1, badge),
      h('div', { class: 'an-two' }, anPerson(c, '全勝', a), anPerson(c, '1敗', b))));
  });
  return h('div', { class: 'an' }, h('h2', null, ej('FINAL CALL', '決勝の呼び出し')), secs.map(x => [anHandH(x.hd), h('div', { class: 'an-list' }, x.cards)]));
}

// ---------- AWARDS：表彰状を書くための 優勝・準優勝・3位（レフトハンド → ライトハンド） ----------
function tabAwards() {
  return h('div', { class: 'an' }, h('h2', null, ej('AWARDS', '表彰状')),
    anByHand().map(([hd, cs]) => [anHandH(hd), h('div', { class: 'an-list' }, cs.map(c => {
      const p = placings(c);
      return h('div', { class: 'an-card aw' + (p.first ? '' : ' wait') }, anTitle(c, 0, null),
        h('div', { class: 'an-three' }, anPerson(c, '優勝', p.first, 'r1'), anPerson(c, '準優勝', p.second, 'r2'), anPerson(c, '3位', p.third, 'r3')));
    }))]));
}
