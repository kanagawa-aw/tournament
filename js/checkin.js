'use strict';
// ===== 受付・検量（CHECK-IN）=====
// ネームホルダーのQR（または名前）で選手を出し、OK／オーバーを押す。記録は大会データとは別のファイルに置く（だれがオーバーかは一般ユーザーに見せない）。
// 締切後、運営画面で「来ていない人＝欠場」「オーバーのままの人＝上のクラスへ」をまとめて組み合わせに反映する。
// 記録の形：CI[選手ID] = { s: 'ok' | 'over', l: [オーバーした階級のkg], t: 秒 }
let CI = {}, ciTid = '', ciLoaded = false, ciErr = '', ciView = 'new', ciQ = '', ciBusy = false, ciCam = null;
const ciIsOpen = () => !!TID && tab === 'checkin' && !!SETUP;
const ciCode = id => 'AWTM ' + TID + ' ' + id; // QRの中身。短いほどQRの目が粗くなり、小さく刷っても読みやすい
// まだ送れていない記録（電波が悪くても消えないように、この端末に残して送り直す）
const ciPend = () => { try { return JSON.parse(lsGet('ciQ_' + TID, '{}')) || {}; } catch (e) { return {}; } };
const ciSetPend = q => lsSet('ciQ_' + TID, JSON.stringify(q));
const ciRec = id => { const q = ciPend(), r = id in q ? q[id] : CI[id]; return r && r.s ? r : null; };

function ciEnter() {
  if (ciTid !== TID) { ciTid = TID; CI = {}; ciLoaded = false; ciErr = ''; ciView = 'new'; ciQ = ''; }
  if (!ciLoaded && !ciErr) ciSync();
}
// 送り残しを1件ずつ送り、最新の一覧を受け取る
async function ciSync() {
  if (ciBusy || !TID || !PASS) return; ciBusy = true;
  const t = TID; let changed = false;
  try {
    let j = null;
    for (const id of Object.keys(ciPend())) {
      const rec = ciPend()[id]; if (!rec) continue;
      j = await API.post('checkin', { t, pass: PASS, id, s: rec.s, l: rec.l || [] }, { quiet: true });
      if (t !== TID) return;
      const q = ciPend(); if (JSON.stringify(q[id]) === JSON.stringify(rec)) { delete q[id]; ciSetPend(q); } // 送っているあいだに押し直していたら、もう一度送る
      changed = true;
    }
    if (!j) j = await API.post('checkin', { t, pass: PASS }, { quiet: true });
    if (t !== TID) return;
    if (!j.ci) throw new Error('受付の記録を読めませんでした');
    if (!ciLoaded || ciErr || JSON.stringify(j.ci) !== JSON.stringify(CI)) changed = true;
    CI = j.ci; ciLoaded = true; ciErr = '';
  } catch (e) {
    const m = /不明な操作/.test(e.message) ? 'Google側（Code.gs）がまだ受付に対応していません' : '受付の記録を送れていません（自動で送り直します）：' + e.message;
    if (m !== ciErr) { ciErr = m; changed = true; }
  } finally { ciBusy = false; }
  if (changed && ciIsOpen()) render(false);
}
setInterval(() => { if ((ciIsOpen() && !document.hidden) || (TID && Object.keys(ciPend()).length && ROLE)) ciSync(); }, 8000);
function ciSave(id, rec) {
  if (isLocked()) { lockedToast(); return; }
  const q = ciPend(); q[id] = rec || { s: '' }; ciSetPend(q);
  if (navigator.vibrate) navigator.vibrate(40);
  render(true); ciSync();
}

// ---------- 選手と階級 ----------
const ciLimit = g => { const m = String(g).normalize('NFKC').match(/(\d+(?:\.\d+)?)\s*kg\s*以下/i); return m ? +m[1] : 0; }; // 「70kg以下級」→70。超級・無差別は0（検量なし）
const ciLimits = e => [...new Set(e.groups.map(g => ciLimit(g.group)).filter(Boolean))].sort((a, b) => a - b);
const ciSort = a => a.map(e => [kKana(e.p) || e.p.name, e]).sort((x, y) => x[0].localeCompare(y[0], 'ja')).map(x => x[1]);
// 状態：new=未受付、over=再検量待ち、ok=受付済み。オーバーした階級からもう外れていれば（クラス変更後）受付済み
function ciState(e) {
  const r = ciRec(e.p.id); if (!r) return 'new';
  if (r.s === 'over' && ciLimits(e).some(l => (r.l || []).includes(l))) return 'over';
  return 'ok';
}
const ciHands = g => g.hands.size > 1 ? 'L / R' : g.hands.has('レフト') ? 'LEFT' : 'RIGHT';
const ciTime = t => { const d = new Date(t * 1000); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
const CI_ST = { new: ['WAITING', '未受付'], over: ['OVER', '再検量待ち'], ok: ['CHECKED IN', '受付済み'] };

// ---------- 画面 ----------
function tabCheckin() {
  ciEnter();
  const all = ciSort(kPlayers()), st = { new: [], over: [], ok: [] }; all.forEach(e => st[ciState(e)].push(e));
  const box = h('div');
  const row = e => { const s = ciState(e), r = ciRec(e.p.id);
    return h('button', { class: 'ci-row ci-' + s, onclick: () => ciCard(e.p.id) }, h('span', { class: 'ci-nm' }, h('small', null, kKana(e.p)), h('b', null, kNameSp(e.p.name))),
      h('span', { class: 'ci-cl' }, e.groups.map(g => h('span', null, g.group.replace(/　/g, ' ') + '　' + ciHands(g)))),
      h('span', { class: 'ci-st' }, s === 'new' ? '' : s === 'ok' ? '✓ ' + ciTime(r.t) : 'OVER')); };
  const list = () => {
    const q = kToKata(ciQ).replace(/\s/g, ''), hit = q ? all.filter(e => (kKana(e.p) + '|' + kToKata(e.p.name)).replace(/\s/g, '').includes(q)) : st[ciView];
    box.replaceChildren(...(hit.length ? hit.map(row) : [h('div', { class: 'box muted' }, q ? '見つかりません' : '0名')]));
  };
  const chips = h('div', { class: 'ci-top' }, Object.keys(CI_ST).map(k => h('button', { class: 'ci-n ci-' + k + (!ciQ && ciView === k ? ' on' : ''), onclick: () => { ciView = k; ciQ = ''; render(true); } }, h('b', null, st[k].length), ej(CI_ST[k][0], CI_ST[k][1]))));
  const find = h('input', { type: 'search', placeholder: '名前・フリガナで探す', value: ciQ, oninput: e => { ciQ = e.target.value; list(); } });
  list();
  const n = Object.keys(ciPend()).length;
  return [ciErr ? h('div', { class: 'box err' }, ciErr + (n ? '　未送信 ' + n + '件' : '')) : null,
    isLocked() ? null : h('button', { class: 'pri ci-scan', onclick: ciScan }, ej('SCAN QR', 'ネームホルダーを読み取る')),
    chips, find, h('div', { class: 'ci-list' }, box),
    isAdm() && !isLocked() ? h('div', { class: 'row ci-end' }, h('button', { class: 'pri', onclick: ciClose }, ej('CLOSE CHECK-IN', '受付を締め切って表に反映')), h('button', { class: 'danger', onclick: ciReset }, '↺ RESET CHECK-IN')) : null];
}
// 選手1人の受付。戻り値：押した内容（ok / over / undo）、閉じただけなら null
function ciCard(id) {
  const e = kPlayers().find(x => x.p.id === id);
  if (!e) {
    const p = SETUP.players.find(x => x.id === id);
    return modal(close => [h('h3', null, p ? p.name : '選手が見つかりません'), h('p', null, p ? '出場クラスがありません（欠場などで表から外れています）。' : 'この名札の選手は、いまのエントリーにいません。'), h('div', { class: 'row' }, h('button', { onclick: () => close(null) }, 'CLOSE'))]);
  }
  const s = ciState(e), r = ciRec(id), lim = ciLimits(e);
  return modal(close => {
    const put = (v, l) => { ciSave(id, v ? { s: v, l: l || [], t: Math.floor(Date.now() / 1000) } : null); toast(e.p.name + '　' + (v === 'ok' ? '受付済み' : v === 'over' ? '再検量待ち' : '受付を取り消しました')); close(v || 'undo'); };
    const over = lim.map((l, i) => h('button', { class: 'ci-ng', onclick: () => put('over', lim.slice(0, i + 1)) }, ej(lim.length > 1 ? l + 'KG OVER' : 'OVER', 'オーバー')));
    return h('div', { class: 'ci-card' }, h('div', { class: 'ci-kn' }, kKana(e.p)), h('div', { class: 'ci-big' }, kNameSp(e.p.name)),
      s === 'new' ? null : h('div', { class: 'ci-now ci-' + s }, s === 'ok' ? '✓ 受付済み ' + ciTime(r.t) : 'オーバー・再検量待ち ' + ciTime(r.t)),
      h('div', { class: 'ci-gs' }, e.groups.map(g => { const l = ciLimit(g.group), nm = g.group.split('　'); return h('div', { class: 'ci-g' }, h('div', null, h('b', null, nm[0]), h('span', null, ciHands(g))), h('strong', null, l ? l + 'kg以下' : nm.slice(1).join(' ') || '無差別')); })),
      isLocked() ? null : s === 'ok' ? h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'danger', onclick: () => put('') }, ej('UNDO', '受付を取り消す')))
        : h('div', { class: 'ci-btns' }, h('button', { class: 'pri', onclick: () => put('ok') }, ej(lim.length ? 'OK' : 'CHECK IN', lim.length ? '検量OK・受付完了' : '受付完了')), over),
      h('div', { class: 'row', style: 'justify-content:center;margin:12px 0 0' }, h('button', { onclick: () => close(null) }, 'CLOSE')));
  });
}

// ---------- QRの読み取り ----------
function ciParse(txt) {
  const m = String(txt).trim().toLowerCase().match(/^awtm ([a-z0-9]+) (p\d+)$/);
  return !m ? { err: 'ネームホルダーのQRではありません' } : m[1] !== TID ? { err: '別の大会のネームホルダーです' } : { id: m[2] };
}
// QRリーダー（USB・無線）：キーボードとして文字を高速で打ち込んでくる。どこにカーソルがあっても受け取る
// 日本語入力がオンだと文字（key）は化けるので、押されたキーの位置（code）で読む。英字・数字・空白はUS配列でも日本語配列でも同じ位置
const ciKb = { s: '', at: 0, tm: 0, el: null, val: '', eat: 0 };
const ciKey = e => { const c = e.code || ''; let m; if ((m = c.match(/^Key([A-Z])$/))) return m[1].toLowerCase(); if ((m = c.match(/^(?:Digit|Numpad)(\d)$/))) return m[1]; if (c === 'Space') return ' '; return !c && /^[a-z0-9 ]$/i.test(e.key) ? e.key.toLowerCase() : ''; };
function ciKbDone() {
  const k = ciKb, txt = k.s; clearTimeout(k.tm); k.s = ''; k.eat = Date.now() + 300;
  // 検索欄などに打ち込まれた文字を元に戻す
  const el = k.el; k.el = null; if (el) { const v = k.val; el.blur(); el.value = v; setTimeout(() => { if (el.value !== v) el.value = v; }, 0); if (el.type === 'search') ciQ = v; }
  if (!ciIsOpen()) return toast('CHECK-IN を開いてから読み取ってください');
  const card = document.querySelector('.modal'); // 開いている選手がいるときは、押し忘れを防ぐため切り替えない
  if (card) return toast('先に、開いている画面を閉じてください');
  if (isLocked()) return lockedToast();
  const r = ciParse(txt); if (r.err) return toast(r.err, 4000);
  ciCard(r.id);
}
document.addEventListener('keydown', e => {
  const k = ciKb, now = Date.now(); if (!ROLE || !TID || e.ctrlKey || e.metaKey || e.altKey) return;
  const end = e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Tab' || (!e.code && e.key === 'Enter'), on = k.s.startsWith('awtm ');
  if (end) { if (on && now - k.at < 200) { e.preventDefault(); e.stopPropagation(); ciKbDone(); } else if (now < k.eat) { e.preventDefault(); e.stopPropagation(); } else k.s = ''; return; }
  const c = ciKey(e); if (!c) return; // Shift など
  if (now - k.at > 200) { k.s = ''; const a = document.activeElement; k.el = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) ? a : null; k.val = k.el ? k.el.value : ''; } // 人の手では続かない速さのときだけ、1つの読み取りとみなす
  k.s += c; k.at = now; clearTimeout(k.tm);
  if (!'awtm '.startsWith(k.s.slice(0, 5))) return;
  if (k.s.length >= 5) { e.preventDefault(); e.stopPropagation(); } // 空白で、選ばれているボタン（OKなど）が押されないように
  if (/^awtm [a-z0-9]+ p\d{4,}$/.test(k.s)) k.tm = setTimeout(ciKbDone, 250); // 最後に Enter を送らない設定のリーダー
}, true);
document.addEventListener('keyup', e => { if ((e.code === 'Space' || e.code === 'Enter') && (ciKb.s.startsWith('awtm ') || Date.now() < ciKb.eat)) { e.preventDefault(); e.stopPropagation(); } }, true);
let ciLib = null;
function ciLoadLib() {
  if (window.jsQR) return Promise.resolve();
  if (!ciLib) ciLib = new Promise((ok, ng) => { const v = ((document.querySelector('script[src*="checkin.js"]') || {}).src || '').split('?v=')[1] || '', s = h('script', { src: 'js/vendor/jsqr.min.js' + (v ? '?v=' + v : ''), onload: ok, onerror: () => { ciLib = null; ng(new Error('読み取りの部品を読み込めませんでした')); } }); document.head.append(s); });
  return ciLib;
}
function ciStop() { if (!ciCam) return; const c = ciCam; ciCam = null; clearTimeout(c.tm); if (c.stream) c.stream.getTracks().forEach(t => t.stop()); c.el.remove(); }
window.addEventListener('popstate', ciStop); window.addEventListener('pagehide', ciStop);
async function ciScan() {
  if (ciCam) return;
  const video = h('video', { playsinline: true, muted: true, autoplay: true }); video.muted = true;
  const msg = h('div', { class: 'ci-msg' }, 'カメラを準備しています…');
  const el = h('div', { class: 'ci-cam' }, video, h('div', { class: 'ci-frame' }), msg, h('button', { onclick: ciStop }, 'CLOSE'));
  const cam = ciCam = { el, stream: null, tm: 0 }; document.body.append(el);
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('NoCamera');
    const [stream] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }), ciLoadLib()]);
    if (ciCam !== cam) { stream.getTracks().forEach(t => t.stop()); return; }
    cam.stream = stream; video.srcObject = stream; await video.play();
  } catch (e) {
    if (ciCam === cam) { ciStop(); toast(e.name === 'NotAllowedError' ? 'カメラの使用を許可してください（名前でも探せます）' : 'カメラを使えません。名前で探してください', 6000); }
    return;
  }
  const idle = 'ネームホルダーのQRを枠に入れてください'; msg.textContent = idle;
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  let last = '', lastAt = 0;
  const loop = async () => {
    if (ciCam !== cam) return;
    const w = video.videoWidth, hh = video.videoHeight;
    if (w && hh) {
      const sq = Math.min(w, hh), n = Math.min(sq, 800); cv.width = cv.height = n; // 画面の中央の正方形だけを見る
      cx.drawImage(video, (w - sq) / 2, (hh - sq) / 2, sq, sq, 0, 0, n, n);
      const q = window.jsQR(cx.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' }), txt = q && q.data;
      if (txt && !document.querySelector('.modal') && !(txt === last && Date.now() - lastAt < 2500)) { // 受付した直後の同じ名札は、続けて読まない
        const r = ciParse(txt);
        if (r.err) msg.textContent = r.err;
        else { msg.textContent = ''; el.classList.add('hit'); await ciCard(r.id); el.classList.remove('hit'); msg.textContent = idle; }
        last = txt; lastAt = Date.now();
      } else if (!txt && Date.now() - lastAt > 2500) msg.textContent = idle;
      else if (txt) lastAt = Date.now();
    }
    if (ciCam === cam) cam.tm = setTimeout(loop, 120);
  };
  loop();
}

// ---------- 締切：まとめて組み合わせに反映（運営だけ） ----------
// オーバーした人の移り先：同じクラス名・同じ腕で、次に重い階級
function ciUp(d) {
  const base = d.group.split('　')[0], l = ciLimit(d.group), w = x => ciLimit(x.group) || Infinity;
  return SETUP.divisions.filter(x => x.id !== d.id && x.fixed && x.bracket && x.hand === d.hand && x.group.split('　')[0] === base && w(x) > l).sort((a, b) => w(a) - w(b))[0] || null;
}
async function ciClose() {
  if (typeof DE !== 'undefined' && DE && DE.ops.length) return toast('DRAW に UPDATE していない変更があります。先に UPDATE か CANCEL をしてください', 6000);
  await withBusy(ciSync);
  if (ciErr || !ciLoaded || Object.keys(ciPend()).length) return toast('受付の記録がそろっていません。通信を確認して、もう一度押してください', 6000);
  const all = ciSort(kPlayers()), items = [];
  const divs = e => SETUP.divisions.filter(d => d.fixed && d.bracket && d.entrants.includes(e.p.id));
  all.filter(e => ciState(e) === 'new').forEach(e => items.push({ e, k: 'new', ds: divs(e) }));
  all.filter(e => ciState(e) === 'over').forEach(e => { const l = ciRec(e.p.id).l || []; divs(e).filter(d => l.includes(ciLimit(d.group))).forEach(d => items.push({ e, k: 'over', ds: [d] })); });
  if (!items.length) return toast('全員受付済みです');
  const ok = await modal(close => {
    const line = it => {
      const free = it.ds.filter(d => !deNoChange(d.id)), up = it.k === 'over' ? ciUp(it.ds[0]) : null, can = up && !deNoAdd(up.id);
      it.free = free;
      const sel = free.length ? h('select', { onchange: x => { it.act = x.target.value; } },
        it.k === 'over' ? SETUP.divisions.filter(x => x.id !== it.ds[0].id && x.fixed && x.bracket && x.hand === it.ds[0].hand && !(x.entrants || []).includes(it.e.p.id) && !deNoAdd(x.id) && (!ciLimit(x.group) || ciLimit(x.group) > ciLimit(it.ds[0].group))).map(x => h('option', { value: x.id }, '→ ' + deTitle(x))) : null,
        h('option', { value: 'absent' }, '欠場'), h('option', { value: '' }, 'そのまま残す')) : h('span', { class: 'muted' }, '開始済み（試合で棄権を入力）');
      if (free.length) { it.act = it.k === 'new' ? 'absent' : can && !up.entrants.includes(it.e.p.id) ? up.id : ''; sel.value = it.act; } else it.act = '';
      return h('div', { class: 'ci-it' }, h('div', null, h('b', null, kNameSp(it.e.p.name)), h('small', null, it.ds.map(deTitle).join('、'))), sel);
    };
    const sec = (k, a) => a.length ? [h('div', { class: 'sec-h' }, ej(CI_ST[k][0], (k === 'new' ? '来ていない人' : 'オーバーのままの人') + ' ' + new Set(a.map(x => x.e.p.id)).size + '名')), a.map(line)] : null;
    return [h('h3', null, ej('CLOSE CHECK-IN', '受付の締め切り')), sec('new', items.filter(x => x.k === 'new')), sec('over', items.filter(x => x.k === 'over')),
      h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'pri', onclick: () => close(true) }, 'NEXT'), h('button', { onclick: () => close(false) }, 'CANCEL'))];
  });
  if (!ok) return;
  await ciApply(items.filter(x => x.act));
}
// 選手の1回戦の枠 [試合ID, 上下]
function ciSeat(d, name) { for (const m of d.bracket.matches) if (m.br === 'W' && m.rnd === 1) { const i = m.slots.findIndex(s => s[0] === 'n' && s[1] === name); if (i >= 0) return [m.id, i]; } return null; }
async function ciApply(items) {
  if (!items.length) return toast('変更はありません');
  DE = null; deSwap = null; deStart(); const skip = [];
  // 先に欠場の人を外して枠を空けてから、オーバーの人を入れる（表をできるだけ大きくしないため）
  items.filter(x => x.act === 'absent').forEach(it => it.free.forEach(d0 => { const d = deDiv(d0.id), at = ciSeat(d, it.e.p.name); if (at && !deLock(d.id, at[0])) deRemove(d, at[0], at[1]); else skip.push(it.e.p.name + '（' + deTitle(d) + '）'); }));
  items.filter(x => x.act !== 'absent').forEach(it => {
    const name = it.e.p.name, d = deDiv(it.ds[0].id), t = deDiv(it.act), at = ciSeat(d, name), bye = t.bracket.noBye ? null : dePickBye(t, name);
    if (!at || deLock(d.id, at[0]) || (!t.bracket.noBye && !bye)) { skip.push(name + '（' + deTitle(t) + 'に空き枠なし）'); return; }
    let mid; if (bye) { bye.slots[bye.slots.findIndex(s => s[0] === 'b')] = ['n', name]; mid = bye.id; } else mid = deSeat(t, name);
    if (!mid) { skip.push(name + '（' + deTitle(t) + '）'); return; }
    deEv(d, { k: 'move', name, kana: deKana(d, name), to: t.id });
    deSet(d, at[0], at[1], ['b']); const f = deFill(d, at[0]); deSync(DE.ed, d); deOp(d, deTitle(d) + '：' + name + ' を ' + deTitle(t) + ' へ移す（検量オーバー）'); if (f) deOp(d, f);
    deSync(DE.ed, t); deOp(t, deTitle(t) + '：' + name + ' を ' + deTitle(d) + ' から移す（' + deMid(mid, t) + '）');
  });
  if (skip.length) await askOk('反映できなかった選手', h('p', null, skip.join('、') + '　DRAW で個別に直してください。'), 'OK');
  if (DE.ops.length) await deUpdate();
  if (DE) { DE = null; deSwap = null; render(true); }
}
async function ciClear() { await API.post('checkin', { t: TID, pass: PASS, clear: true }); ciSetPend({}); CI = {}; }
async function ciReset() {
  if (!await askOk('受付の記録を消します', h('p', null, '全員を「未受付」に戻します。組み合わせは変わりません。'), 'RESET')) return;
  if (!await askOk('本当に消しますか？', h('p', { class: 'err' }, '元に戻せません。'), 'YES, RESET', true)) return;
  if (await run(ciClear().then(() => true), '未受付に戻しました')) render(true);
}
