'use strict';
// ===== 結果・印刷（トーナメント表 A3、入賞者一覧、インスタ用画像） =====
const P = new URLSearchParams(location.search);
let VIEW = P.get('view') === 'winners' ? 'official' : (P.get('view') || 'sheets'), FILLED = P.get('filled') === '1', ONLY = P.get('c') || '';
const NS = 'http://www.w3.org/2000/svg';
const tw = (str, fs) => { let w = 0; for (const ch of String(str)) w += /[\x20-\x7e]/.test(ch) ? 0.58 : 1; return w * fs; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- トーナメント表（SVG） ----------
const PW = 1587, PH = 1123; // A3横（96dpi）
function sheetSVG(c) {
  const R = RS[c.id];
  const out = [];
  const T2 = (x, y, s, size, o) => { o = o || {}; out.push(`<text x="${x}" y="${y}" font-size="${size}" ${o.anchor ? `text-anchor="${o.anchor}"` : ''} ${o.bold ? 'font-weight="700"' : ''} fill="${o.fill || '#000'}" ${o.dom ? 'dominant-baseline="middle"' : ''}>${esc(s)}</text>`); };
  const rect = (x, y, w, h2, o) => { o = o || {}; out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h2}" fill="${o.fill || '#fff'}" stroke="${o.stroke || '#000'}" stroke-width="${o.sw || 1.2}"/>`); };
  const line = pts => out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#000" stroke-width="1.2"/>`);
  // タイトル帯
  rect(20, 14, PW - 40, 44, { fill: '#000' });
  T2(36, 36, c.title, 26, { bold: true, fill: '#fff', dom: true });
  T2(PW - 36, 36, evTitle(true), 17, { anchor: 'end', fill: '#fff', dom: true, bold: true });

  const blocks = blocksOf(c), two = blocks.length > 1;
  const pos = {}; // 試合ID → {x,y,w,h,dir}
  const NAMEW = 1;
  // 1つの木（列の並び）を描く
  function drawTree(cols, labels, area, dir, isLB) {
    const n = cols.length;
    const gap = Math.min(26, area.w / n * 0.16);
    const bw = Math.min(170, (area.w - gap * (n - 1)) / n);
    const first = cols[0].length;
    const rowH = Math.max(13, Math.min(24, (area.h - 26) / first / 2 - 3));
    const bh = rowH * 2;
    const slot = (area.h - 26) / first;
    cols.forEach((col, ci) => {
      const x = dir > 0 ? area.x + ci * (bw + gap) : area.x + area.w - (ci + 1) * bw - ci * gap;
      T2(x + bw / 2, area.y + 10, labels[ci], 12, { anchor: 'middle', bold: true });
      col.forEach((id, i) => {
        const m = matchById(c, id);
        let cy;
        const feeders = m.slots.filter(s => s[0] === 'w' && pos[s[1]] && (isLB ? s[1].includes('L') : true)).map(s => pos[s[1]]);
        if (ci === 0) cy = area.y + 26 + slot * (i + 0.5);
        else if (feeders.length === 2) cy = (feeders[0].cy + feeders[1].cy) / 2;
        else if (feeders.length === 1) cy = feeders[0].cy;
        else cy = area.y + 26 + (area.h - 26) / col.length * (i + 0.5);
        pos[id] = { x, cy, w: bw, h: bh, dir };
        // つなぎの線
        feeders.forEach(f => {
          const fx = dir > 0 ? f.x + f.w : f.x, tx = dir > 0 ? x : x + bw, mx = (fx + tx) / 2;
          const ty = feeders.length === 2 ? cy + (f.cy < cy ? -rowH / 2 : rowH / 2) : cy - rowH / 2;
          line([[fx, f.cy], [mx, f.cy], [mx, ty], [tx, ty]]);
        });
        drawBox(m, x, cy - bh / 2, bw, rowH, dir);
      });
    });
    return pos;
  }
  function drawBox(m, x, y, w, rh, dir) {
    const r = R[m.id], idw = Math.min(30, w * 0.2);
    const bx = dir > 0 ? x + idw : x, nw = w - idw;
    rect(x, y, w, rh * 2);
    rect(dir > 0 ? x : x + w - idw, y, idw, rh * 2, { fill: '#000' });
    T2(dir > 0 ? x + idw / 2 : x + w - idw / 2, y + rh, m.id.replace(/^[AB]-/, ''), Math.min(12, rh * 0.62), { anchor: 'middle', fill: '#fff', bold: true, dom: true });
    out.push(`<line x1="${bx}" y1="${y + rh}" x2="${bx + nw}" y2="${y + rh}" stroke="#000" stroke-width=".6"/>`);
    m.slots.forEach((s, i) => {
      const ty = y + rh * i + rh / 2;
      let name = '', kana = '', hint = '', bye = false, win = false;
      if (s[0] === 'n') { name = s[1]; kana = kanaOf(c, name); }
      else if (s[0] === 'b') { const wk = S.walkins[c.id + '|' + m.id]; if (wk && FILLED) name = wk; else bye = true; }
      else hint = (m.br === 'M' ? s[1].replace('-', ' ') : s[1].replace(/^[AB]-/, '')) + (s[0] === 'w' ? ' 勝者' : ' 敗者');
      if (FILLED && s[0] !== 'n' && s[0] !== 'b') { const p = r.parts[i]; if (p.k === 'n') { name = p.name; kana = kanaOf(c, name); } }
      if (FILLED && r.status === 'done' && name && r.winner === name) win = true;
      if (bye) { out.push(`<rect x="${bx + .6}" y="${y + rh * i + .6}" width="${nw - 1.2}" height="${rh - 1.2}" fill="#e9e9e9"/>`); T2(bx + 6, ty, 'BYE', rh * 0.5, { fill: '#888', dom: true }); return; }
      if (name) {
        if (win) out.push(`<rect x="${bx + .6}" y="${y + rh * i + .6}" width="${nw - 1.2}" height="${rh - 1.2}" fill="#dcdcdc"/>`);
        const room = nw - 10 - (win ? 16 : 0);
        let fs = Math.min(15, rh * 0.66); while (fs > 8 && tw(name, fs) > room) fs -= 0.5;
        T2(bx + 5, ty, name, fs, { bold: true, dom: true });
        const ks = fs * 0.5, left = room - tw(name, fs) - 5;
        if (kana && left > ks * 3) { let k = kana; while (k && tw(k, ks) > left) k = k.slice(0, -1); T2(bx + 9 + tw(name, fs), ty + 1, k, ks, { dom: true }); }
        if (win) T2(bx + nw - 5, ty, '◯', Math.min(13, rh * 0.6), { anchor: 'end', bold: true, dom: true });
      } else if (hint && (s[0] === 'l' || m.br === 'M' || m.br === 'F')) T2(bx + 5, ty, hint, Math.min(10, rh * 0.48), { fill: '#777', dom: true });
    });
  }
  function resultPanel(x, y, w) {
    const pl = placings(c), q = qualOf(c);
    const item = (yy, label, val) => { rect(x, yy, w, 40); rect(x, yy, 70, 40, { fill: '#000' }); T2(x + 35, yy + 20, label, 15, { anchor: 'middle', fill: '#fff', bold: true, dom: true }); if (val) T2(x + 80, yy + 20, val, 16, { bold: true, dom: true }); };
    rect(x, y, w, 30, { fill: '#000' }); T2(x + w / 2, y + 15, '予選結果', 15, { anchor: 'middle', fill: '#fff', bold: true, dom: true });
    item(y + 38, '全勝', FILLED ? R[q.all].winner : ''); item(y + 84, '1敗', FILLED ? R[q.one].winner : '');
    rect(x, y + 140, w, 30, { fill: '#000' }); T2(x + w / 2, y + 155, '最終結果', 15, { anchor: 'middle', fill: '#fff', bold: true, dom: true });
    item(y + 178, '優勝', FILLED ? pl.first : ''); item(y + 224, '準優勝', FILLED ? pl.second : ''); item(y + 270, '3位', FILLED ? pl.third : '');
  }
  const top = 70, mid = 640, bot = PH - 16;
  if (!two) {
    const b = blocks[0], L = colLabels(b, false);
    T2(24, top + 6, '■ 本戦', 16, { bold: true });
    drawTree(b.wbCols, L.wb, { x: 40, y: top + 10, w: PW - 330, h: mid - top - 20 }, 1, false);
    T2(24, mid + 10, '■ 敗者復活戦', 16, { bold: true });
    drawTree(b.lbCols, L.lb, { x: 40, y: mid + 14, w: PW - 80, h: bot - mid - 14 }, 1, true);
    resultPanel(PW - 270, top + 30, 240);
  } else {
    const [A, B] = blocks, LA = colLabels(A, true), LB = colLabels(B, true), cw = 250, half = (PW - cw) / 2 - 30;
    T2(24, top + 6, 'Aブロック', 17, { bold: true }); T2(PW - 24, top + 6, 'Bブロック', 17, { bold: true, anchor: 'end' });
    T2(PW / 2, top + 6, '■ 本戦', 16, { bold: true, anchor: 'middle' });
    drawTree(A.wbCols, LA.wb, { x: 24, y: top + 14, w: half, h: mid - top - 24 }, 1, false);
    drawTree(B.wbCols, LB.wb, { x: PW - 24 - half, y: top + 14, w: half, h: mid - top - 24 }, -1, false);
    T2(PW / 2, mid + 10, '■ 敗者復活戦', 16, { bold: true, anchor: 'middle' });
    drawTree(A.lbCols, LA.lb, { x: 24, y: mid + 14, w: half, h: bot - mid - 14 }, 1, true);
    drawTree(B.lbCols, LB.lb, { x: PW - 24 - half, y: mid + 14, w: half, h: bot - mid - 14 }, -1, true);
    // 中央：M1・M2・M3
    const cx = PW / 2 - 100, mw = 200, rh = 22;
    const mbox = (id, label, y) => { const m = matchById(c, id); T2(PW / 2, y - 8, label, 12, { anchor: 'middle', bold: true }); drawBox(m, cx, y, mw, rh, 1); pos[id] = { x: cx, cy: y + rh, w: mw, h: rh * 2 }; };
    mbox('M1', '本戦決勝', top + 230);
    [A, B].forEach((bk, i) => { const f = pos[bk.wbCols[bk.wbCols.length - 1][0]]; const fx = i === 0 ? f.x + f.w : f.x, tx = i === 0 ? cx : cx + mw; line([[fx, f.cy], [(fx + tx) / 2, f.cy], [(fx + tx) / 2, pos.M1.cy + (i ? 11 : -11)], [tx, pos.M1.cy + (i ? 11 : -11)]]); });
    mbox('M2', '敗者復活 準決勝', mid + 150);
    [A, B].forEach((bk, i) => { const f = pos[bk.lbCols[bk.lbCols.length - 1][0]]; const fx = i === 0 ? f.x + f.w : f.x, tx = i === 0 ? cx : cx + mw; line([[fx, f.cy], [(fx + tx) / 2, f.cy], [(fx + tx) / 2, pos.M2.cy + (i ? 11 : -11)], [tx, pos.M2.cy + (i ? 11 : -11)]]); });
    mbox('M3', '敗者復活決勝', mid + 250);
    // 結果欄
    const pl = placings(c), q = qualOf(c);
    const item = (yy, label, val) => { rect(cx, yy, mw, 34); rect(cx, yy, 64, 34, { fill: '#000' }); T2(cx + 32, yy + 17, label, 13, { anchor: 'middle', fill: '#fff', bold: true, dom: true }); if (val) T2(cx + 72, yy + 17, val, 15, { bold: true, dom: true }); };
    item(top + 300, '全勝', FILLED ? R[q.all].winner : '');
    T2(PW / 2, top + 370, '最終結果', 14, { anchor: 'middle', bold: true });
    item(top + 380, '優勝', FILLED ? pl.first : ''); item(top + 420, '準優勝', FILLED ? pl.second : ''); item(top + 460, '3位', FILLED ? pl.third : '');
    item(mid + 330, '1敗', FILLED ? R[q.one].winner : '');
  }
  return `<svg xmlns="${NS}" viewBox="0 0 ${PW} ${PH}" font-family="'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif">${out.join('')}</svg>`;
}

// ---------- 入賞者一覧 ----------
function winnersView() {
  const teamOf = (c, n) => (c.team && c.team[n]) || teamMap[n] || '';
  const cell = (c, n) => n ? h('td', null, n, teamOf(c, n) && teamOf(c, n) !== '無所属' ? h('span', { class: 'tm' }, teamOf(c, n)) : null) : h('td', null, '');
  return h('div', { class: 'winners' }, h('h1', null, T.event.name + '　入賞者一覧'), h('div', { class: 'muted' }, [T.event.date, T.event.venue].filter(Boolean).join('　')),
    h('table', null, h('thead', null, h('tr', null, h('th', null, 'クラス'), h('th', null, '優勝'), h('th', null, '準優勝'), h('th', null, '3位'))),
      h('tbody', null, T.classes.map(c => { const p = placings(c); return h('tr', null, h('td', { class: 'cl' }, shortTitle(c)), cell(c, p.first), cell(c, p.second), cell(c, p.third)); }))));
}
let teamMap = {};

// ---------- 成績表（本部提出用、A4縦：レフトハンド／ライトハンドに分けて 優勝・準優勝・3位） ----------
// クラス名は「NOVICE　70kg以下級」→「NOVICE　−70kg級」、体重なしは「無差別級」を付ける
function offCls(c) {
  const g = String(c.group || shortTitle(c)).replace(/[（(].*$/, '').replace(/\s*(ライト|レフト)(ハンド)?\s*$/, '').replace(/[\s　]+/g, '　').trim();
  const m = g.match(/^(.*?)　?(\d+)\s*kg\s*(以下|未満|超|以上)級?$/i);
  if (m) return m[1] + '　' + (/以下|未満/.test(m[3]) ? '−' : '＋') + m[2] + 'kg級';
  return /級$/.test(g) ? g : g + '　無差別級';
}
const offName = n => n ? (typeof kNameSp === 'function' ? kNameSp(n) : n).replace(/ /g, '　') : '';
function offDate(d) {
  const m = String(d || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); if (!m) return String(d || '');
  const w = '日月火水木金土'[new Date(+m[1], +m[2] - 1, +m[3]).getDay()];
  return `${+m[1]}年${+m[2]}月${+m[3]}日（${w}）`;
}
function offData() {
  const ttl = ((document.querySelector('.offi h1') || {}).textContent || '').trim();
  const sub = ((document.querySelector('.offi .sub') || {}).textContent || '').trim();
  const secs = [['レフトハンド', /レフト/], ['ライトハンド', /ライト/]].map(([hd, re]) => ({ hand: hd, rows: T.classes.filter(c => re.test(c.hand || c.title)).map(c => { const p = placings(c), raw = [p.first, p.second, p.third]; const r = [offCls(c), ...raw.map(offName)]; r.raw = [''].concat(raw); return r; }) })).filter(s => s.rows.length);
  return {
    title: ttl || (T.event.name || ''),
    sub: sub || [offDate(T.event.date), T.event.venue ? '会場：' + T.event.venue : ''].filter(Boolean).join('　'),
    secs,
  };
}
// タイトルの長さ（全角=1、半角=0.6）→ 1行に収まる文字の大きさを決める
const offLen = t => [...String(t || '')].reduce((a, c) => a + (c.charCodeAt(0) < 0x2000 ? 0.6 : 1), 0);
// A4縦1枚：1行目に大会名（長くても1行）、2行目に「成績表」、表はレフトハンド→ライトハンド
function officialView() {
  const d = offData(), n = Math.max(1, d.secs.reduce((a, s) => a + s.rows.length + 2, 0));
  const rh = Math.min(13, Math.max(7, 226 / n)).toFixed(1); // 1枚に収まる行の高さ（mm）
  const fit = e => e.target.closest('.opage').style.setProperty('--tl', Math.max(1, offLen(e.target.textContent)).toFixed(1));
  return h('div', { class: 'offi' }, h('div', { class: 'opage', style: `--rh:${rh}mm;--tl:${Math.max(1, offLen(d.title)).toFixed(1)}` },
    h('h1', { contenteditable: 'true', spellcheck: 'false', oninput: fit }, d.title),
    h('div', { class: 'tt2' }, '成績表'),
    h('div', { class: 'sub', contenteditable: 'true', spellcheck: 'false' }, d.sub),
    h('table', null, h('colgroup', null, h('col', { style: 'width:23%' }), h('col'), h('col'), h('col')),
      d.secs.map(s => h('tbody', null,
        h('tr', { class: 'hd' }, h('th', { colspan: 4 }, s.hand)),
        h('tr', { class: 'ch' }, h('th', null, 'クラス'), h('th', null, '優　勝'), h('th', null, '準 優 勝'), h('th', null, '3　位')),
        s.rows.map(r => h('tr', null, r.map((v, i) => h('td', { class: i ? 'nm' + (r.raw[i] ? ' ed' : '') : 'cl', style: '--nl:' + Math.max(1, offLen(v)).toFixed(1), onclick: i && r.raw[i] ? () => offEditName(r.raw[i]) : null }, v)))))))));
}
// 名前をタップ：姓と名の間のスペースを直す（大会の設定 meta.kitSplit に保存＝EVENT KIT の NAME SPACING と同じ）
function offEditName(name) {
  const inp = h('input', { type: 'text', value: offName(name), style: 'width:100%;font-size:20px;text-align:center' });
  const err = h('div', { class: 'err', style: 'min-height:1.4em;margin-top:6px' });
  const close = () => ov.remove();
  const save = async () => {
    const parts = inp.value.trim().split(/[\s　]+/).filter(Boolean), flat = s => String(s).replace(/[\s　]+/g, '');
    if (parts.join('') !== flat(name)) { err.textContent = '文字は変えずに、スペースだけ直してください'; return; }
    if (/[\s　]/.test(name)) { close(); return; } // もともとスペース入りの名前はそのまま
    const cuts = parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join('').length), fix = cuts.length > 1 ? cuts : (cuts[0] || 0);
    const ed = JSON.parse(JSON.stringify(SETUP)); ed.meta.kitSplit = Object.assign({}, ed.meta.kitSplit, { [name]: fix });
    try {
      const j = await (API.post('saveSetup', { t: TID, pass: myPass(), by: '管理', msg: '姓と名の区切りを変更：' + name, baseRev: SETUP.rev, setup: { meta: ed.meta, players: ed.players, divisions: ed.divisions } }));
      SETUP.meta = ed.meta; SETUP.rev = j.rev; T.event = SETUP.meta; cacheSet('setup', SETUP);
      close(); draw(); toast('保存しました');
    } catch (e) { err.textContent = '保存できませんでした：' + e.message; }
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  const ov = h('div', { class: 'modal', onclick: e => { if (e.target === ov) close(); } }, h('div', { class: 'm' },
    h('h3', null, 'EDIT NAME'), inp, err,
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'pri', onclick: save }, 'SAVE'), h('button', { onclick: close }, 'CANCEL'))));
  document.body.append(ov); inp.focus();
}
// Excel（.xlsx）：紙と同じ形（A4縦・1ページに収める）
function officialXlsx() {
  const d = offData(), esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = 'ABCD', rows = [], merges = [];
  let r = 0;
  const row = (cells, ht) => { r++; rows.push(`<row r="${r}" ht="${ht}" customHeight="1">` + cells.map((c, i) => c ? `<c r="${L[i]}${r}" t="inlineStr" s="${c[1]}"><is><t>${esc(c[0])}</t></is></c>` : `<c r="${L[i]}${r}" s="${i === 0 ? 0 : 0}"/>`).join('') + '</row>'); return r; };
  merges.push(`A${row([[d.title, 1], ['', 1], ['', 1], ['', 1]], 34)}:D${r}`);
  merges.push(`A${row([['成績表', 1], ['', 1], ['', 1], ['', 1]], 34)}:D${r}`);
  merges.push(`A${row([[d.sub, 2], ['', 2], ['', 2], ['', 2]], 22)}:D${r}`);
  d.secs.forEach(s => {
    merges.push(`A${row([[s.hand, 3], ['', 3], ['', 3], ['', 3]], 24)}:D${r}`);
    row([['クラス', 3], ['優　勝', 3], ['準 優 勝', 3], ['3　位', 3]], 26);
    s.rows.forEach(x => row(x.map(v => [v, 4]), 34));
  });
  const bd = '<left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="4"><font><sz val="11"/><name val="Yu Gothic"/></font><font><b/><u/><sz val="' + Math.min(18, Math.floor(520 / Math.max(1, offLen(d.title)))) + '"/><name val="Yu Gothic"/></font><font><sz val="11"/><name val="Yu Gothic"/></font><font><sz val="13"/><name val="Yu Gothic"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${bd}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>` +
    '<cellXfs count="5"><xf/>' +
    '<xf fontId="1" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" shrinkToFit="1"/></xf>' +
    '<xf fontId="2" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>' +
    '<xf fontId="3" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf fontId="3" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" shrinkToFit="1"/></xf>' +
    '</cellXfs></styleSheet>';
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>' +
    '<cols><col min="1" max="1" width="26" customWidth="1"/><col min="2" max="4" width="22" customWidth="1"/></cols><sheetData>' + rows.join('') + '</sheetData>' +
    `<mergeCells count="${merges.length}">` + merges.map(m => `<mergeCell ref="${m}"/>`).join('') + '</mergeCells>' +
    '<printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/></worksheet>';
  const files = [
    { path: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { path: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { path: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="成績表" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">成績表!$A$1:$D$' + r + '</definedName></definedNames></workbook>' },
    { path: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { path: 'xl/styles.xml', data: styles },
    { path: 'xl/worksheets/sheet1.xml', data: sheet },
  ];
  KP.download(new Blob([KP.zip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), pdfName() + '.xlsx');
}

// ---------- インスタ用画像（英語表記・黒×金） ----------
const LOGO = new Image(); LOGO.src = 'img/jawa_dark.png';
function clsEnParts(c) {
  const g = String(c.group || shortTitle(c)).replace(/[（(].*$/, '').replace(/[\s　]+/g, ' ').trim();
  const m = g.match(/^(.*?)\s*(\d+)\s*kg\s*(以下級|超級)/i);
  let name = (m ? m[1] : g).replace(/([A-Z])\s*クラス/g, 'CLASS $1').trim().toUpperCase();
  const wt = m ? (m[3] === '超級' ? '+' : '-') + m[2] + 'KG' : '';
  const s = String(c.hand || c.title || ''), hand = /レフト/.test(s) ? 'LEFT HAND' : /ライト/.test(s) ? 'RIGHT HAND' : '';
  return { name, wt, hand };
}
function enDate(d) {
  const m = String(d || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); if (!m) return String(d || '');
  return ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
}
function snsCanvas(c) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = "'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif", B = "'Saira Semi Condensed'," + F;
  const BW = 800, FS = .78; // 英字の書体（横に広め）・太さ・大きさの倍率
  const GOLD = '#e3c06b', INK = '#0d0e11', X = 72;
  const p = placings(c), cl = clsEnParts(c);
  const team = nm => { const t = nm && ((c.team && c.team[nm]) || teamMap[nm]); return t && t !== '無所属' ? t : ''; };
  const sp = (s, n) => String(s).split('').join(String.fromCharCode(8202).repeat(n || 1));
  const gold = (x0, y0, x1, y1) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, '#f6e3a6'); l.addColorStop(.45, '#e3c06b'); l.addColorStop(1, '#a9812f'); return l; };
  // 背景
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W * .9, H * .05, 20, W * .9, H * .05, 1000); rg.addColorStop(0, 'rgba(227,192,107,.12)'); rg.addColorStop(1, 'rgba(13,14,17,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // 斜めの細いライン
  g.save(); g.globalAlpha = .035; g.strokeStyle = '#fff'; g.lineWidth = 2;
  for (let i = -6; i < 14; i++) { g.beginPath(); g.moveTo(i * 110, H); g.lineTo(i * 110 + 700, 0); g.stroke(); }
  g.restore();
  // ヘッダー：ロゴ・大会名・日付
  if (LOGO.complete && LOGO.naturalWidth) { const lh = 70, lw = LOGO.naturalWidth / LOGO.naturalHeight * lh; g.drawImage(LOGO, X, 64, lw, lh); }
  g.textAlign = 'right'; g.fillStyle = GOLD; g.font = `${BW} ${34 * FS}px ${B}`; g.fillText(sp('OFFICIAL RESULTS', 2), W - X, 96);
  g.fillStyle = '#8d8f95'; g.font = `${BW} ${30 * FS}px ${B}`; g.fillText(sp(enDate(T.event.date), 1), W - X, 134);
  g.textAlign = 'left'; g.fillStyle = '#fff'; fitTextL(g, T.event.name || '', X, 214, W - X * 2, 40, '700', F);
  // クラス名（大きく）：C CLASS -75KG / NOVICE -70KG / WOMEN（同じ並び・同じ大きさ）
  g.textBaseline = 'alphabetic';
  const lt = (cl.name.match(/^CLASS ([A-Z])$/) || [])[1], WHITE = '#f4f4f2', SUB = '#c9cbd0';
  // A〜S は英字を大きく、CLASS を少し小さく（下の線をそろえる）
  const nm = lt || cl.name, small = lt ? 'CLASS' : '', ks = .6;
  const widthAt = z => { g.font = `${BW} ${z}px ${B}`; let w = g.measureText(nm).width + (cl.wt ? 24 + g.measureText(cl.wt).width : 0); if (small) { g.font = `${BW} ${z * ks}px ${B}`; w += 14 + g.measureText(small).width; } return w; };
  let z = 150; while (z > 60 && widthAt(z) > W - X * 2) z -= 4;
  g.textAlign = 'left'; g.fillStyle = WHITE; g.font = `${BW} ${z}px ${B}`; g.fillText(nm, X - 4, 394);
  let x1 = X - 4 + g.measureText(nm).width;
  if (small) { g.font = `${BW} ${z * ks}px ${B}`; x1 += 14; g.fillText(small, x1, 394); x1 += g.measureText(small).width; g.font = `${BW} ${z}px ${B}`; }
  if (cl.wt) { g.fillStyle = SUB; g.fillText(cl.wt, x1 + 24, 394); }
  // 右手・左手（濃いグレーの札に白文字、左端だけ金の線）
  if (cl.hand) {
    g.font = `${BW} ${62 * FS}px ${B}`; const t = sp(cl.hand, 2), tw2 = g.measureText(t).width + 76, hy = 414;
    g.fillStyle = '#23262c'; roundRect(g, X, hy, tw2, 84, 14); g.fill();
    g.strokeStyle = '#3a3e46'; g.lineWidth = 2; roundRect(g, X, hy, tw2, 84, 14); g.stroke();
    g.fillStyle = GOLD; g.fillRect(X + 18, hy + 18, 6, 48);
    g.fillStyle = WHITE; g.textAlign = 'left'; g.fillText(t, X + 44, hy + 66);
  }
  // CHAMPION パネル（金・角を斜めにカット）
  const py = 530, ph = 396, cut = 70;
  g.save(); g.shadowColor = 'rgba(227,192,107,.18)'; g.shadowBlur = 40;
  g.beginPath(); g.moveTo(X, py); g.lineTo(W - X - cut, py); g.lineTo(W - X, py + cut); g.lineTo(W - X, py + ph); g.lineTo(X + cut, py + ph); g.lineTo(X, py + ph - cut); g.closePath();
  g.fillStyle = gold(X, py, W - X, py + ph); g.fill(); g.restore();
  // 王冠
  const crown = (cx, cy, s, col) => {
    g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col; g.beginPath();
    g.moveTo(-50, 30); g.lineTo(-56, -26); g.lineTo(-24, 2); g.lineTo(0, -40); g.lineTo(24, 2); g.lineTo(56, -26); g.lineTo(50, 30); g.closePath(); g.fill();
    g.fillRect(-50, 38, 100, 12); [[-56, -32], [0, -47], [56, -32]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); });
    g.restore();
  };
  crown(X + 92, py + 100, .95, INK);
  g.fillStyle = INK; g.textAlign = 'left'; g.font = `${BW} ${76 * FS}px ${B}`; g.fillText(sp('CHAMPION', 3), X + 168, py + 128);
  g.fillStyle = 'rgba(13,14,17,.35)'; g.fillRect(X + 56, py + 172, W - X * 2 - 112, 3);
  g.textAlign = 'center'; g.fillStyle = INK; fitText(g, p.first || '―', W / 2, py + 290, W - X * 2 - 120, 112, '900', F);
  const t1 = team(p.first); if (t1) { g.fillStyle = 'rgba(13,14,17,.72)'; fitText(g, t1, W / 2, py + 352, W - X * 2 - 160, 36, '700', F); }
  // 2位・3位
  const cy0 = 960, chh = 260, gap = 28, cw = (W - X * 2 - gap) / 2;
  [['2', 'ND', p.second, '#d9dbe0', '#8e929a'], ['3', 'RD', p.third, '#e2a877', '#9c6236']].forEach(([n, suf, nm, c1, c2], i) => {
    const x = X + i * (cw + gap);
    g.fillStyle = '#17191e'; g.fillRect(x, cy0, cw, chh);
    const lg = g.createLinearGradient(x, 0, x + cw, 0); lg.addColorStop(0, c1); lg.addColorStop(1, c2);
    g.fillStyle = lg; g.fillRect(x, cy0, cw, 6);
    g.textAlign = 'left'; g.fillStyle = lg; g.font = `${BW} ${120 * FS}px ${B}`; g.fillText(n, x + 30, cy0 + 132);
    const nw = g.measureText(n).width; g.font = `${BW} ${50 * FS}px ${B}`; g.fillText(suf, x + 34 + nw, cy0 + 84);
    g.font = `${BW} ${30 * FS}px ${B}`; g.fillStyle = '#8d8f95'; g.textAlign = 'right'; g.fillText(sp('PLACE', 2), x + cw - 30, cy0 + 60);
    g.textAlign = 'left'; g.fillStyle = '#fff'; fitTextL(g, nm || '―', x + 30, cy0 + 196, cw - 60, 52, '900', F);
    const tt = team(nm); if (tt) { g.fillStyle = '#8d8f95'; fitTextL(g, tt, x + 30, cy0 + 236, cw - 60, 26, '500', F); }
  });
  // フッター
  g.fillStyle = '#2c2f36'; g.fillRect(X, H - 96, W - X * 2, 2);
  g.textAlign = 'center'; g.fillStyle = '#8d8f95'; g.font = `${BW} ${26 * FS}px ${B}`; g.fillText(sp('KANAGAWA ARMWRESTLING ASSOCIATION', 2), W / 2, H - 52);
  return cv;
}
// 全クラスまとめ（LEFT HAND／RIGHT HAND の2枚、2列×5段のカード）
const SNS_HANDS = ['LEFT HAND', 'RIGHT HAND'];
function snsSummary(hand) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = "'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif", B = "'Saira Semi Condensed'," + F, BW = 800;
  const GOLD = '#e3c06b', INK = '#0d0e11', X = 60, WHITE = '#f4f4f2', GREY = '#8d8f95';
  const sp = (s, n) => String(s).split('').join(String.fromCharCode(8202).repeat(n || 1));
  const gold = (x0, y0, x1, y1) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, '#f6e3a6'); l.addColorStop(.45, '#e3c06b'); l.addColorStop(1, '#a9812f'); return l; };
  const fit = (s, x, y, mw, z, wt) => { do { g.font = `${wt} ${z}px ${F}`; z -= 1; } while (g.measureText(s).width > mw && z > 12); g.fillText(s, x, y); };
  const cls = T.classes.filter(c => clsEnParts(c).hand === hand);
  // 背景
  g.fillStyle = INK; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(W * .9, H * .05, 20, W * .9, H * .05, 1000); rg.addColorStop(0, 'rgba(227,192,107,.12)'); rg.addColorStop(1, 'rgba(13,14,17,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = .035; g.strokeStyle = '#fff'; g.lineWidth = 2; for (let i = -6; i < 14; i++) { g.beginPath(); g.moveTo(i * 110, H); g.lineTo(i * 110 + 700, 0); g.stroke(); } g.restore();
  // ヘッダー：ロゴ・OFFICIAL RESULTS・日付・大会名・LEFT/RIGHT HAND
  if (LOGO.complete && LOGO.naturalWidth) { const lh = 58, lw = LOGO.naturalWidth / LOGO.naturalHeight * lh; g.drawImage(LOGO, X, 46, lw, lh); }
  g.textBaseline = 'alphabetic';
  g.textAlign = 'right'; g.fillStyle = GOLD; g.font = `${BW} 27px ${B}`; g.fillText(sp('OFFICIAL RESULTS', 2), W - X, 72);
  g.fillStyle = GREY; g.font = `${BW} 23px ${B}`; g.fillText(sp(enDate(T.event.date), 1), W - X, 104);
  g.textAlign = 'left'; g.fillStyle = '#fff'; fit(T.event.name || '', X, 162, W - X * 2, 32, '700');
  g.fillStyle = WHITE; g.font = `${BW} 92px ${B}`; g.fillText(sp(hand, 1), X - 3, 262);
  // クラスごとのカード
  const top = 300, bot = H - 86, gap = 20, cw = (W - X * 2 - gap) / 2, rows = Math.max(5, Math.ceil(cls.length / 2)), ch = (bot - top - gap * (rows - 1)) / rows;
  cls.forEach((c, i) => {
    const x = X + (i % 2) * (cw + gap), y = top + Math.floor(i / 2) * (ch + gap), pl = placings(c), p = clsEnParts(c);
    const lt = (p.name.match(/^CLASS ([A-Z])$/) || [])[1], name = lt ? lt + ' CLASS' : p.name;
    g.fillStyle = '#17191e'; g.fillRect(x, y, cw, ch); g.fillStyle = gold(x, y, x + cw, y); g.fillRect(x, y, cw, 4);
    g.font = `${BW} 28px ${B}`; g.fillStyle = WHITE; g.fillText(name, x + 22, y + 44);
    if (p.wt) { const nw = g.measureText(name).width; g.fillStyle = '#c9cbd0'; g.fillText(p.wt, x + 34 + nw, y + 44); }
    snsCrown(g, x + 42, y + 92, .3, GOLD);
    g.fillStyle = GOLD; fit(pl.first || '―', x + 70, y + 106, cw - 92, 40, '900');
    g.font = `${BW} 22px ${B}`; g.fillStyle = '#9ea2aa'; g.fillText('2ND', x + 22, y + ch - 22); g.fillText('3RD', x + 22 + cw / 2, y + ch - 22);
    g.fillStyle = WHITE; fit(pl.second || '―', x + 72, y + ch - 22, cw / 2 - 82, 24, '700'); fit(pl.third || '―', x + 72 + cw / 2, y + ch - 22, cw / 2 - 90, 24, '700');
  });
  // フッター
  g.fillStyle = '#2c2f36'; g.fillRect(X, H - 66, W - X * 2, 2);
  g.textAlign = 'center'; g.fillStyle = GREY; g.font = `${BW} 21px ${B}`; g.fillText(sp('KANAGAWA ARMWRESTLING ASSOCIATION', 2), W / 2, H - 30);
  return cv;
}
function snsCrown(g, cx, cy, s, col) {
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col; g.beginPath();
  g.moveTo(-50, 30); g.lineTo(-56, -26); g.lineTo(-24, 2); g.lineTo(0, -40); g.lineTo(24, 2); g.lineTo(56, -26); g.lineTo(50, 30); g.closePath(); g.fill();
  g.fillRect(-50, 38, 100, 12); [[-56, -32], [0, -47], [56, -32]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); });
  g.restore();
}
// 画像の保存：スマホは共有シート（「画像を保存」で写真アプリへ・全部まとめて1回）、PCは1枚ならPNG・2枚以上はZIP1つ（1枚ずつだと「保存しますか？」が毎回出るため）
// 共有シートは押した直後に開く必要があるので、画像ファイルは表示したときに先に作っておく
let IMG_FILES = [], IMG_BYTES = [];
const snsMobile = () => !!(navigator.canShare && window.matchMedia && matchMedia('(pointer:coarse)').matches);
const imgFileName = (i, n, name) => (n > 1 ? String(i + 1).padStart(2, '0') + '_' : '') + KP.safeName(String(name).replace(/[&#'　]+/g, '_')) + '.png';
const toBlobP = cv => new Promise((ok, ng) => cv.toBlob(b => b ? ok(b) : ng(new Error('画像を作れませんでした')), 'image/png'));
function imgPrepare(items) { // items: [{ name, make: () => canvas か Promise<canvas> }]
  const files = IMG_FILES = items.map(() => null), bytes = IMG_BYTES = items.map(() => null);
  (async () => {
    for (let i = 0; i < items.length; i++) {
      if (files !== IMG_FILES) return; // 表示が変わったら作り直し
      try { const b = await toBlobP(await items[i].make()); bytes[i] = new Uint8Array(await b.arrayBuffer()); files[i] = new File([b], imgFileName(i, items.length, items[i].name), { type: 'image/png' }); }
      catch (e) { console.error(e); files[i] = false; }
    }
  })();
}
function imgShare(files) {
  if (!snsMobile() || !navigator.canShare({ files })) return false;
  navigator.share({ files }).catch(e => { if (e.name !== 'AbortError') toast('保存できませんでした：' + e.message, 6000); });
  return true;
}
function imgSaveFiles(files, bytes, zipName) {
  if (files.some(f => f === null)) return toast('画像を準備しています。少し待ってからもう一度押してください');
  if (files.some(f => f === false)) return toast('画像を作れませんでした', 6000);
  if (imgShare(files)) return;
  if (files.length === 1) return KP.download(files[0], files[0].name, 'image/png');
  KP.download(KP.zip(files.map((f, i) => ({ path: f.name, data: bytes[i] }))), (T.event.name || 'RESULTS') + '_' + zipName + '.zip', 'application/zip');
}
const imgSaveAll = zipName => imgSaveFiles(IMG_FILES, IMG_BYTES, zipName);
// トーナメント表（SVG）→ 画像（A3横・横2400px、白地）
function sheetCanvas(svg) {
  return new Promise((ok, ng) => {
    const vb = (svg.match(/viewBox="([\d.\s-]+)"/) || [])[1], [, , vw, vh] = vb ? vb.trim().split(/\s+/).map(Number) : [0, 0, 1190, 842];
    const W = 2400, H = Math.round(W * vh / vw), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const img = new Image();
    img.onload = () => { const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H); ok(cv); };
    img.onerror = () => ng(new Error('画像を作れませんでした'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${W}" height="${H}">`));
  });
}
// 成績表（A4縦・200dpi）：画面の表と同じ形をそのまま描く（大会名・日付は画面で直した文字を使う）
function officialCanvas() {
  const d = offData(), mm = 200 / 25.4, W = Math.round(210 * mm), H = Math.round(297 * mm), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = "'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif", pt = 200 / 72;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111'; g.strokeStyle = '#111'; g.textBaseline = 'middle';
  const L = 14 * mm, R = W - 14 * mm, TW = R - L;
  const fitC = (t, x, y, mw, z, wt) => { do { g.font = `${wt} ${z}px ${F}`; z -= 1; } while (g.measureText(t).width > mw && z > 8); g.fillText(t, x, y); return g.measureText(t).width; };
  const uline = (x, y, w) => { g.lineWidth = 2; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.stroke(); };
  let y = 16 * mm + 10 * pt; g.textAlign = 'center';
  let tw = fitC(d.title, W / 2, y, TW, 20 * pt, '900'); uline(W / 2, y + 12 * pt, tw);
  y += 13 * pt + 1.5 * mm + 9 * pt; g.font = `900 ${18 * pt}px ${F}`; const t2 = '成　績　表'; tw = g.measureText(t2).width; g.fillText(t2, W / 2, y); uline(W / 2, y + 11 * pt, tw);
  y += 11 * pt + 2 * mm + 6 * pt; g.textAlign = 'right'; g.font = `400 ${11 * pt}px ${F}`; g.fillText(d.sub, R, y);
  y += 6 * pt + 2 * mm;
  const n = Math.max(1, d.secs.reduce((a, s) => a + s.rows.length + 2, 0)), rh = Math.min(13, Math.max(7, 226 / n)) * mm, hh = rh * .7;
  const cw = [TW * .23, TW * .77 / 3, TW * .77 / 3, TW * .77 / 3], cx = [L]; for (let i = 1; i < 4; i++) cx[i] = cx[i - 1] + cw[i - 1];
  const line = (x0, y0, x1, y1, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const top = y; g.textAlign = 'center';
  d.secs.forEach(s => {
    g.font = `400 ${13 * pt}px ${F}`; g.fillText(s.hand, W / 2, y + hh / 2); line(L, y, R, y, 4); y += hh; line(L, y, R, y, 3);
    ['クラス', '優　勝', '準 優 勝', '3　位'].forEach((t, i) => g.fillText(t, cx[i] + cw[i] / 2, y + hh / 2));
    [1, 2, 3].forEach(i => line(cx[i], y, cx[i], y + hh, i === 1 ? 3 : 2)); y += hh; line(L, y, R, y, 3);
    s.rows.forEach(r => {
      r.forEach((v, i) => fitC(v || '', cx[i] + cw[i] / 2, y + rh / 2, cw[i] - 3 * mm, (i ? 13 : 11.5) * pt, '400'));
      [1, 2, 3].forEach(i => line(cx[i], y, cx[i], y + rh, i === 1 ? 3 : 2)); y += rh; line(L, y, R, y, 2);
    });
  });
  g.lineWidth = 4; g.strokeRect(L, top, TW, y - top);
  return cv;
}
// 成績表は1枚だけ・画面で直した文字を入れるので、押したときに作る（toDataURLは待たずに作れる＝共有シートが開ける）
function officialSave() {
  const u = officialCanvas().toDataURL('image/png'), bin = atob(u.split(',')[1]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  imgSaveFiles([new File([bytes], '成績表.png', { type: 'image/png' })], [bytes], '成績表');
}
// インスタ用画像の一覧：全クラスのときは先頭にまとめ2枚（LEFT→RIGHT）、そのあと1クラスずつ
function snsItems() {
  if (String(ONLY).startsWith('sum:')) { const hd = ONLY.slice(4); return [{ make: () => snsSummary(hd), name: 'ALL_CLASSES_' + hd }]; }
  const sum = ONLY ? [] : SNS_HANDS.filter(hd => T.classes.some(c => clsEnParts(c).hand === hd)).map(hd => ({ make: () => snsSummary(hd), name: 'ALL_CLASSES_' + hd }));
  return sum.concat(leftFirst(list()).map(c => ({ make: () => snsCanvas(c), name: shortTitle(c) })));
}
function roundRect(g, x, y, w, h2, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h2, r); g.arcTo(x + w, y + h2, x, y + h2, r); g.arcTo(x, y + h2, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fitTextL(g, s, x, y, maxW, size, wt, F) { let z = size; do { g.font = `${wt} ${z}px ${F}`; z -= 2; } while (g.measureText(s).width > maxW && z > 14); g.fillText(s, x, y); }
function fitText(g, s, x, y, maxW, size, wt, F) { let z = size; do { g.font = `${wt} ${z}px ${F}`; z -= 2; } while (g.measureText(s).width > maxW && z > 14); g.fillText(s, x, y); }
function download(cv, name) { const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = name.replace(/[\\/:*?"<>|&#'　\s]+/g, '_') + '.png'; document.body.append(a); a.click(); a.remove(); }

// ---------- 画面 ----------
function bar() {
  const sums = VIEW === 'sns' ? SNS_HANDS.filter(hd => T.classes.some(c => clsEnParts(c).hand === hd)).map(hd => h('option', { value: 'sum:' + hd, selected: ONLY === 'sum:' + hd }, 'ALL CLASSES · ' + hd)) : [];
  const sel = h('select', { onchange: e => { ONLY = e.target.value; draw(); } }, h('option', { value: '' }, '全クラス'), sums, leftFirst(T.classes).map(c => h('option', { value: c.id, selected: c.id === ONLY }, shTitle(c).replace(/（\d+名）/, ''))));
  return [ // 種類（トーナメント表・成績表・インスタ用画像）は運営画面 RESULTS のカードで選ぶ（ここで切り替えない）
    VIEW === 'sheets' ? h('label', { class: 'ck' }, h('input', { type: 'checkbox', checked: FILLED, onchange: e => { FILLED = e.target.checked; draw(); } }), '結果を入れる') : null,
    VIEW !== 'winners' && VIEW !== 'official' ? sel : null,
    VIEW === 'sheets' ? h('button', { class: 'en', onclick: () => imgSaveAll(FILLED ? 'トーナメント表_結果入り' : 'トーナメント表') }, 'SAVE IMAGE') : null,
    VIEW === 'official' ? h('button', { class: 'en', onclick: officialSave }, 'SAVE IMAGE') : null,
    VIEW !== 'sns' ? h('button', { class: 'pri en', onclick: () => outPdf('pdf') }, 'PDF') : h('button', { class: 'pri', onclick: () => imgSaveAll('インスタ用画像') }, '表示中の画像をすべて保存'),
    VIEW !== 'sns' ? h('button', { class: 'en', onclick: () => outPdf('print') }, 'PRINT') : null,
    VIEW === 'official' ? h('button', { class: 'en', onclick: officialXlsx }, 'EXCEL') : null,
    h('span', { class: 'muted' }, VIEW === 'sheets' ? '用紙：A3横' : VIEW === 'winners' || VIEW === 'official' ? '用紙：A4縦' : '1080×1350（インスタの縦長）'),
    h('button', { class: 'en', style: 'margin-left:auto', onclick: closePage }, 'CLOSE')];
}
// 運営画面から別タブで開いたときはタブを閉じる。閉じられないとき（直接開いたなど）は前の画面へ
function closePage() { window.close(); setTimeout(() => { if (history.length > 1) history.back(); else location.href = siteBase() + 'admin.html' + (TID ? '?t=' + TID : ''); }, 300); }
const list = () => T.classes.filter(c => !ONLY || c.id === ONLY);
function draw() {
  $('#bar').replaceChildren(...bar().filter(Boolean));
  let pg = document.getElementById('pagesz'); if (!pg) { pg = document.createElement('style'); pg.id = 'pagesz'; document.head.append(pg); }
  const a4 = VIEW === 'winners' || VIEW === 'official';
  pg.textContent = a4 ? '@media print{@page{size:A4 portrait;margin:' + (VIEW === 'official' ? '16mm 14mm' : '12mm') + '}}' : '@media print{@page{size:A3 landscape;margin:0}}';
  document.body.classList.toggle('a4', a4);
  const root = $('#root');
  if (!T.classes.length) { root.replaceChildren(h('div', { class: 'wrap box' }, '確定したトーナメントがありません。')); return; }
  if (VIEW === 'winners') root.replaceChildren(winnersView());
  else if (VIEW === 'official') root.replaceChildren(officialView());
  else if (VIEW === 'sns') {
    const cards = snsItems().map(it => ({ cv: it.make(), name: it.name })); imgPrepare(cards.map(x => ({ name: x.name, make: () => x.cv })));
    root.replaceChildren(h('div', { class: 'snsgrid' }, cards.map((x, i) => h('div', { class: 'card' }, x.cv, h('div', { class: 'row' }, h('button', { onclick: () => { if (!(IMG_FILES[i] && imgShare([IMG_FILES[i]]))) download(x.cv, x.name); } }, '画像を保存'))))));
  }
  else {
    const svgs = list().map(c => ({ c, svg: sheetSVG2(c, { filled: FILLED }) || sheetSVG(c) }));
    root.innerHTML = svgs.map(x => `<div class="sheet">${x.svg}</div>`).join('');
    imgPrepare(svgs.map(x => ({ name: shTitle(x.c).replace(/（(\d+)名）/, '_$1名') + (FILLED ? '_結果入り' : ''), make: () => sheetCanvas(x.svg) })));
  }
  document.title = 'AWTM RESULTS';
}
// PDFに保存するときのファイル名（印刷画面の「PDFとして保存」で、この名前が最初から入る）
function pdfName() {
  if (VIEW === 'winners') return '入賞者一覧';
  if (VIEW === 'official') return KP.safeName(((T.event.date || '').replace(/\D+/g, '.') + '_' + (T.event.name || '')).replace(/^_|_$/g, '')) + '_成績表';
  if (VIEW !== 'sheets') return '結果・印刷';
  if (!ONLY) return 'トーナメント表_全クラス' + (FILLED ? '_結果入り' : '');
  const c = T.byId[ONLY], i = T.classes.indexOf(c) + 1;
  return String(i).padStart(2, '0') + '_' + shTitle(c).replace(/（(\d+)名）/, '_$1名').replace(/[\s　]+/g, '_') + (FILLED ? '_結果入り' : '');
}
// PDFはこのページの中で作る（ブラウザの印刷だと、iPhoneのSafariなどで余白にURL・日付・ページ数が入るため）
async function officialPdf() {
  const d = offData(), MM = KP.MM, W = A4P[0], L = 14 * MM, R = W - 14 * MM, CW = R - L;
  const D = await KP.doc(['R', 'B'], d.title + ' 成績表'), pg = D.page(A4P[0], A4P[1]);
  const n = Math.max(1, d.secs.reduce((a, s) => a + s.rows.length + 2, 0)), rh = Math.min(13, Math.max(7, 226 / n)) * MM, hh = rh * 0.7;
  let y = 16 * MM;
  const ul = (cx, by, size, txt) => { const sz = pg.text(cx, by, txt, { f: 'B', size, a: 'middle', maxW: CW }); const w = pg.tw(txt, sz, 'B'); pg.line(cx - w / 2, by + sz * 0.14, cx + w / 2, by + sz * 0.14, { sw: Math.max(0.8, sz * 0.06) }); return sz; };
  ul(W / 2, y + 18, 20, d.title); y += 28;
  ul(W / 2, y + 17, 18, '成　績　表'); y += 26;
  pg.text(R, y + 10, d.sub, { size: 10.5, a: 'end', maxW: CW }); y += 6 * MM;
  const cw = [CW * 0.23], rest = (CW - cw[0]) / 3; cw.push(rest, rest, rest);
  const xs = cw.reduce((a, w) => (a.push(a[a.length - 1] + w), a), [L]);
  const top = y;
  d.secs.forEach((sec, si) => {
    if (si) pg.line(L, y, R, y, { sw: 1.5 });
    pg.textC(W / 2, y + hh / 2, sec.hand, { size: 11, a: 'middle' }); y += hh; pg.line(L, y, R, y, { sw: 1 });
    ['クラス', '優　勝', '準 優 勝', '3　位'].forEach((t, i) => pg.textC((xs[i] + xs[i + 1]) / 2, y + hh / 2, t, { size: 11, a: 'middle' }));
    const hy = y; y += hh; pg.line(L, y, R, y, { sw: 1 });
    sec.rows.forEach((r, ri) => {
      r.forEach((v, i) => pg.textC((xs[i] + xs[i + 1]) / 2, y + rh / 2, v, { size: i ? 13 : 11, a: 'middle', maxW: cw[i] - 8 }));
      y += rh; if (ri < sec.rows.length - 1) pg.line(L, y, R, y, { sw: 0.6 });
    });
    for (let i = 1; i < 4; i++) pg.line(xs[i], hy, xs[i], y, { sw: i === 1 ? 1 : 0.6 });
  });
  pg.rect(L, top, CW, y - top, { stroke: '#000', sw: 1.6 });
  return D.save();
}
async function sheetsPdf() {
  const D = await KP.doc(['R', 'B'], pdfName()), keep = window.shTW;
  window.shTW = (s, fs, wt) => D.F[(wt || 400) >= 700 ? 'B' : 'R'].widthOfTextAtSize(String(s), fs);
  try { list().forEach(c => { const svg = sheetSVG2(c, { filled: FILLED }); if (svg) D.page(A3L[0], A3L[1]).svg(svg); }); } finally { window.shTW = keep; }
  return D.save();
}
// mode: 'pdf'＝ファイルに保存、'print'＝PDFを新しいタブで開く（そこから印刷）
async function outPdf(mode) {
  const win = mode === 'print' ? window.open('', '_blank') : null, name = pdfName() + '.pdf';
  try {
    const bytes = await withBusy(() => VIEW === 'official' ? officialPdf() : sheetsPdf());
    if (mode === 'print') { const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); if (win && !win.closed) win.location.href = url; else KP.open(bytes, name); setTimeout(() => URL.revokeObjectURL(url), 600000); }
    else KP.download(bytes, name);
  } catch (e) { if (win) win.close(); toast('PDFを作れませんでした：' + e.message, 6000); console.error(e); }
}
// 印刷・PDF保存のあいだだけ、タイトルをPDFのファイル名にする（ふだんのタブ・履歴は AWTM RESULTS）
window.addEventListener('beforeprint', () => { document.title = pdfName(); });
window.addEventListener('afterprint', () => { document.title = 'AWTM RESULTS'; });
(async () => {
  if (!pickTid()) { tournamentChooser($('#root'), () => location.reload()); return; }
  try {
    await withBusy(async () => {
      await loadSetup();
      (SETUP.players || []).forEach(p => { if (p.team) teamMap[p.name] = p.team; });
      S = await fetchState(-1); // 管理者のパスワードで読む（非公開でも結果が出る）
    });
    recompute();
  } catch (e) { $('#root').replaceChildren(h('div', { class: 'wrap box err' }, '読み込めませんでした：' + e.message)); return; }
  $('#ev').textContent = evTitle();
  try { await Promise.all([document.fonts.load('40px "Bebas Neue"'), document.fonts.load('800 40px "Saira Semi Condensed"'), document.fonts.load('900 40px "Noto Sans JP"'), document.fonts.load('700 20px "Noto Sans JP"'), document.fonts.load('400 20px "Noto Sans JP"'), LOGO.decode()]); } catch (e) { }
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  draw();
})();
