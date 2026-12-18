'use strict';
// ===== Excel（.xlsx）・CSV・PDF を読む小さな部品（PDFだけ js/pdfjs の pdf.js を使う） =====
const XL = (() => {
  const BASE = document.currentScript ? document.currentScript.src : location.href;
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function inflate(data) {
    if (typeof DecompressionStream === 'undefined') throw new Error('このブラウザではExcelファイルを読めません。CSVで保存して読み込んでください');
    const ds = new DecompressionStream('deflate-raw');
    const buf = await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(buf);
  }
  async function unzip(buf) {
    const b = new Uint8Array(buf);
    let e = b.length - 22; while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Excelファイルとして読めません');
    const n = u16(b, e + 10); let p = u32(b, e + 16);
    const files = {};
    for (let i = 0; i < n; i++) {
      if (u32(b, p) !== 0x02014b50) break;
      const method = u16(b, p + 10), csize = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), off = u32(b, p + 42);
      const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      files[name] = { method, csize, off };
      p += 46 + nl + xl + cl;
    }
    return {
      has: name => !!files[name],
      async text(name) {
        const f = files[name]; if (!f) return null;
        const o = f.off, start = o + 30 + u16(b, o + 26) + u16(b, o + 28);
        const raw = b.subarray(start, start + f.csize);
        const data = f.method === 0 ? raw : await inflate(raw);
        return new TextDecoder().decode(data);
      }
    };
  }
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (d, t) => [...d.getElementsByTagName(t)];
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); let n = 0; if (!m) return -1; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  async function readXlsx(buf) {
    const z = await unzip(buf);
    const wb = xml(await z.text('xl/workbook.xml'));
    const rels = xml(await z.text('xl/_rels/workbook.xml.rels') || '<r/>');
    const rmap = {}; tags(rels, 'Relationship').forEach(r => rmap[r.getAttribute('Id')] = r.getAttribute('Target'));
    const ssTxt = await z.text('xl/sharedStrings.xml');
    const ss = ssTxt ? tags(xml(ssTxt), 'si').map(si => tags(si, 't').map(t => t.textContent).join('')) : [];
    const out = { SheetNames: [], rows: {} };
    for (const s of tags(wb, 'sheet')) {
      const name = s.getAttribute('name');
      const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let target = rmap[rid] || ''; target = target.replace(/^\/?xl\//, '').replace(/^\//, '');
      const txt = await z.text('xl/' + target); if (!txt) continue;
      const d = xml(txt), rows = [];
      tags(d, 'row').forEach(r => {
        const ri = (+r.getAttribute('r') || rows.length + 1) - 1, row = [];
        tags(r, 'c').forEach((c, k) => {
          let ci = colIdx(c.getAttribute('r')); if (ci < 0) ci = k;
          const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
          let val = '';
          if (t === 's') val = v ? ss[+v.textContent] || '' : '';
          else if (t === 'inlineStr') val = tags(c, 't').map(x => x.textContent).join('');
          else if (t === 'b') val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
          else val = v ? v.textContent : '';
          row[ci] = val;
        });
        for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
        rows[ri] = row;
      });
      for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
      out.SheetNames.push(name); out.rows[name] = rows;
    }
    return out;
  }
  function parseCsv(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === '\t') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  // ===== PDF：文字の位置から表の行を組み立てる =====
  function pdfRows(pages) {
    const lines = [];
    pages.forEach(items => {
      const its = items.filter(t => t.s && t.s.trim()).map(t => ({ s: t.s, x: t.x, y: t.y, w: t.w || 0, h: t.h || 8 }));
      its.sort((a, b) => b.y - a.y || a.x - b.x);
      const pl = [];
      its.forEach(t => { const L = pl.find(l => Math.abs(l.y - t.y) < Math.max(1.5, t.h * 0.35)); if (L) L.items.push(t); else pl.push({ y: t.y, items: [t] }); });
      pl.sort((a, b) => b.y - a.y);
      pl.forEach(l => {
        l.items.sort((a, b) => a.x - b.x);
        const segs = [];
        l.items.forEach(t => { const s = segs[segs.length - 1]; if (s && t.x - s.x1 < t.h * 0.3 && !(/^\d+\.?$/.test(s.s.trim()) && /^\D/.test(t.s.trim()))) { s.s += (t.x - s.x1 > t.h * 0.15 ? ' ' : '') + t.s; s.x1 = Math.max(s.x1, t.x + t.w); } else segs.push({ s: t.s, x0: t.x, x1: t.x + t.w, h: t.h }); });
        segs.forEach(s => s.s = s.s.trim());
        lines.push(segs);
      });
    });
    const isHdr = segs => segs.length > 1 && segs.some(s => /^(氏名|名前|選手名|お名前|なまえ)/.test(s.s));
    // 文字の始まる位置を集めて、列の左端を決める
    const anchorsOf = ls => {
      const st = [];
      ls.forEach(segs => { if (segs.length > 1 || ls.length < 3) segs.forEach(s => st.push([s.x0, s.h])); });
      st.sort((a, b) => a[0] - b[0]);
      const cl = [];
      st.forEach(([x, hh]) => { const c = cl[cl.length - 1]; if (c && x - c.last <= Math.max(1, hh * 0.25)) { c.n++; c.last = x; } else cl.push({ x, last: x, n: 1 }); });
      return cl;
    };
    const colIn = (anchors, x) => { let k = 0; anchors.forEach((a, i) => { if (a <= x + 1) k = i; }); return k; };
    const hi = lines.map((l, i) => isHdr(l) ? i : -1).filter(i => i >= 0);
    const out = [];
    if (!hi.length) {
      // 見出しが見つからない：全体で列をそろえる
      const an = anchorsOf(lines.filter(l => l.length > 1)).map(c => c.x);
      lines.forEach(segs => { const row = []; segs.forEach(s => { const k = colIn(an, s.x0); row[k] = row[k] ? row[k] + ' ' + s.s : s.s; }); out.push(Array.from(row, v => v || '')); });
      return out;
    }
    const norm = s => s.replace(/\s/g, '');
    const labels = [];
    hi.forEach(i => lines[i].forEach(s => { const L = norm(s.s); if (!labels.includes(L)) labels.push(L); }));
    lines.slice(0, hi[0]).forEach(segs => out.push(segs.map(s => s.s)));
    hi.forEach((h0, bi) => {
      const end = bi + 1 < hi.length ? hi[bi + 1] : lines.length;
      const hdr = lines[h0], body = lines.slice(h0 + 1, end);
      // 表の行（2つ以上に分かれている行）と、その間の続きの行
      const ac = anchorsOf(body.filter(l => l.length > 1).concat(body.filter(l => l.length === 1 && body.some(m => m.length > 1))));
      if (!ac.length) hdr.forEach(s => ac.push({ x: s.x0, n: 1 }));
      const an = ac.map(c => c.x);
      // 各列の名前：見出しの文字より左で、前の見出しの列より右にある列のうち、いちばん多く使われている列
      const lab = an.map(() => null);
      let prev = -1;
      hdr.forEach(s => {
        const L = norm(s.s); let kmax = -1; an.forEach((a, i) => { if (a <= s.x0 + 1) kmax = i; });
        if (kmax < 0 && prev < 0) kmax = 0;
        let best = -1; for (let i = prev + 1; i <= kmax; i++) if (best < 0 || ac[i].n > ac[best].n) best = i;
        if (best >= 0) { lab[best] = L; prev = best; }
      });
      // 見出しの左にある列を、すぐ右の見出し付き列へ。それ以外は左へ
      const target = an.map((_, i) => { if (lab[i] !== null) return lab[i]; for (let j = i - 1; j >= 0; j--) if (lab[j] !== null) return lab[j]; for (let j = i + 1; j < lab.length; j++) if (lab[j] !== null) return lab[j]; return null; });
      out.push(labels.slice());
      body.forEach(segs => {
        // 1つだけの行で、表の列にかからないもの（クラス名などの見出し）はそのまま
        if (segs.length === 1 && segs[0].x0 < an[0] - 1) { out.push([segs[0].s]); return; }
        const row = labels.map(() => '');
        segs.forEach(s => { const L = target[colIn(an, s.x0)]; const k = labels.indexOf(L); if (k < 0) return; row[k] = row[k] ? row[k] + ' ' + s.s : s.s; });
        out.push(row);
      });
    });
    return out;
  }
  async function readPdf(buf) {
    let lib;
    try { lib = await import(new URL('pdfjs/pdf.min.mjs', BASE).href); }
    catch (e) { throw new Error('このブラウザではPDFを読めません。Excelか CSV で読み込んでください'); }
    lib.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', BASE).href;
    let doc;
    try { doc = await lib.getDocument({ data: new Uint8Array(buf), cMapUrl: new URL('pdfjs/cmaps/', BASE).href, cMapPacked: true, isEvalSupported: false }).promise; }
    catch (e) { throw new Error(e && e.name === 'PasswordException' ? 'パスワード付きのPDFは読めません' : 'PDFとして読めません'); }
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      pages.push(tc.items.filter(t => 'str' in t).map(t => ({ s: t.str, x: t.transform[4], y: t.transform[5], w: t.width, h: t.height || Math.abs(t.transform[3]) })));
    }
    doc.destroy();
    if (!pages.some(p => p.some(t => t.s.trim()))) throw new Error('文字が読み取れないPDFです（スキャンした画像のPDFは読めません）');
    return { SheetNames: ['PDF'], rows: { PDF: pdfRows(pages) } };
  }
  // Googleスプレッドシート：URLから .xlsx の形で取り出す（共有で「リンクを知っている全員」が見られる設定が必要）
  async function readUrl(url) {
    url = String(url || '').trim();
    const m = /docs\.google\.com\/spreadsheets\/d\/(e\/)?([\w-]{20,})/.exec(url);
    if (!m) throw new Error('GoogleスプレッドシートのURLではありません');
    const src = m[1] ? 'https://docs.google.com/spreadsheets/d/e/' + m[2] + '/pub?output=xlsx' : 'https://docs.google.com/spreadsheets/d/' + m[2] + '/export?format=xlsx';
    const NG = 'スプレッドシートを開けません。「共有」で一般的なアクセスを「リンクを知っている全員」にしてください';
    let buf;
    try { const r = await fetch(src, { credentials: 'omit' }); if (!r.ok) throw 0; buf = await r.arrayBuffer(); }
    catch (e) { throw new Error(NG); }
    const b = new Uint8Array(buf);
    if (!(b[0] === 0x50 && b[1] === 0x4b)) throw new Error(NG);
    return readXlsx(buf);
  }
  async function read(file) {
    const buf = await file.arrayBuffer();
    const b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(buf);
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return readPdf(buf);
    if (/\.pdf$/i.test(file.name)) throw new Error('PDFとして読めません');
    if (/\.xls$/i.test(file.name)) throw new Error('古い形式（.xls）は読めません。Excelで「.xlsx」か「CSV」で保存し直してください');
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('shift_jis').decode(buf); }
    return { SheetNames: ['CSV'], rows: { CSV: parseCsv(text.replace(/^﻿/, '')) } };
  }
  return { read, readUrl };
})();
