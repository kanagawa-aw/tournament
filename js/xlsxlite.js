'use strict';
// ===== Excel（.xlsx）・CSV を読む小さな部品（外部のライブラリを使わない） =====
const XL = (() => {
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
  async function read(file) {
    const buf = await file.arrayBuffer();
    const b = new Uint8Array(buf);
    if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(buf);
    if (/\.xls$/i.test(file.name)) throw new Error('古い形式（.xls）は読めません。Excelで「.xlsx」か「CSV」で保存し直してください');
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('shift_jis').decode(buf); }
    return { SheetNames: ['CSV'], rows: { CSV: parseCsv(text.replace(/^﻿/, '')) } };
  }
  return { read };
})();
