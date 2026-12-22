'use strict';
// ===== EVENT KIT：PDFを作る部品（日本語フォント入り・ZIPまとめ） =====
// 座標は pt（1mm = 72/25.4 pt）、左上が原点。PDF・フォントのライブラリは、使うときだけ読み込む。
const KP = (() => {
  const MM = 72 / 25.4;
  const VER = ((document.querySelector('script[src*="kitpdf.js"]') || {}).src || '').split('?v=')[1] || '';
  const FONT_FILES = { R: 'NotoSansJP-Regular', B: 'NotoSansJP-Bold', K: 'NotoSansJP-Black', RB: 'Roboto-Bold', RM: 'Roboto-Medium', CB: 'RobotoCondensed-Bold', CM: 'RobotoCondensed-Medium', BB: 'BebasNeue-Regular', YV: 'YujiSyuku-Regular' }; // YV = 筆文字・縦書き（表彰状）
  const FALLBACK = { BB: 'K', RB: 'B', CB: 'B', RM: 'R', CM: 'R' }; // 英字フォント → 日本語の代わり
  const FB_SCALE = { BB: 0.8, CB: 0.92, CM: 0.92 }; // 細長い英字フォントに合わせて、日本語を少し小さく
  let libP = null;
  const bin = {};
  function loadScript(src) {
    return new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ng(new Error('読み込めませんでした：' + src)); document.head.append(s); });
  }
  function lib() { if (!libP) libP = loadScript('js/vendor/pdflib.min.js' + (VER ? '?v=' + VER : '')).catch(e => { libP = null; throw e; }); return libP; }
  function fetchBin(url) {
    if (!bin[url]) bin[url] = fetch(url).then(r => { if (!r.ok) throw new Error('読み込めませんでした：' + url); return r.arrayBuffer(); }).catch(e => { delete bin[url]; throw e; });
    return bin[url];
  }
  const fontBytes = k => fetchBin('fonts/' + FONT_FILES[k] + '.ttf');
  // 色 '#rrggbb' → pdf-lib の色
  function col(c) {
    if (!c || c === 'none') return undefined;
    if (c === '#fff' || c === 'white') c = '#ffffff';
    if (c === '#000' || c === 'black') c = '#000000';
    if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + c.slice(1).split('').map(x => x + x).join('');
    const n = parseInt(c.slice(1), 16);
    return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }
  // 角丸の四角（SVGのパス、左上原点）
  function rrPath(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    return `M${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} L${x + r},${y + h} Q${x},${y + h} ${x},${y + h - r} L${x},${y + r} Q${x},${y} ${x + r},${y} Z`;
  }

  class Page {
    constructor(doc, pg, w, h) { this.doc = doc; this.pg = pg; this.W = w; this.H = h; }
    font(f) { return this.doc.F[f || 'R']; }
    // 英字用フォントにない文字（日本語など）は、日本語フォントで書く
    runs(s, f) {
      f = f || 'R'; const fb = FALLBACK[f]; if (!fb || !this.doc.F[fb]) return [[s, f]];
      const out = []; let cur = '', cf = null;
      for (const ch of s) { const k = this.doc.has(f, ch) ? f : fb; if (k !== cf && cur) { out.push([cur, cf]); cur = ''; } cf = k; cur += ch; }
      if (cur) out.push([cur, cf]); return out;
    }
    rsz(size, f, k) { return k !== (f || 'R') && FB_SCALE[f] ? size * FB_SCALE[f] : size; }
    tw(s, size, f, ls) { s = String(s == null ? '' : s); return this.runs(s, f).reduce((a, [t, k]) => a + this.font(k).widthOfTextAtSize(t, this.rsz(size, f, k)), 0) + (ls || 0) * Math.max(0, [...s].length - 1); }
    // 文字（y はベースライン）。a: 'start' | 'middle' | 'end'、maxW: はみ出すときは小さくする、ls: 字間（pt）
    text(x, y, s, o) {
      o = o || {}; s = String(s == null ? '' : s); if (!s) return 0;
      let size = o.size || 10; const f = o.f || 'R', ls = o.ls || 0;
      if (o.maxW) while (size > 3 && this.tw(s, size, f, ls * size / (o.size || 10)) > o.maxW) size -= 0.25;
      const lsz = ls * size / (o.size || 10), w = this.tw(s, size, f, lsz);
      let x0 = o.a === 'middle' ? x - w / 2 : o.a === 'end' ? x - w : x;
      const color = col(o.fill || '#000000');
      for (const [t, k] of this.runs(s, f)) {
        const fo = this.font(k);
        for (const ch of t) if (!this.doc.has(k, ch) && ch.trim()) console.warn('KP: この文字はフォントにありません', JSON.stringify(ch), k);
        const sz = this.rsz(size, f, k);
        if (!lsz) { this.pg.drawText(t, { x: x0, y: this.H - y, size: sz, font: fo, color }); x0 += fo.widthOfTextAtSize(t, sz); }
        else for (const ch of t) { this.pg.drawText(ch, { x: x0, y: this.H - y, size: sz, font: fo, color }); x0 += fo.widthOfTextAtSize(ch, sz) + lsz; }
      }
      return size;
    }
    // 縦の中央に合わせた文字
    textC(x, cy, s, o) { o = o || {}; const size = o.size || 10; return this.text(x, cy + (o.cap || 0.36) * size, s, o); }
    rect(x, y, w, h, o) {
      o = o || {};
      if (o.r) { this.pg.drawSvgPath(rrPath(x, y, w, h, o.r), { x: 0, y: this.H, color: col(o.fill), borderColor: o.stroke ? col(o.stroke) : undefined, borderWidth: o.stroke ? (o.sw || 1) : 0 }); return; }
      this.pg.drawRectangle({ x, y: this.H - y - h, width: w, height: h, color: col(o.fill), borderColor: o.stroke ? col(o.stroke) : undefined, borderWidth: o.stroke ? (o.sw || 1) : 0 });
    }
    line(x1, y1, x2, y2, o) { o = o || {}; this.pg.drawLine({ start: { x: x1, y: this.H - y1 }, end: { x: x2, y: this.H - y2 }, thickness: o.sw || 0.6, color: col(o.stroke || '#000000'), dashArray: o.dash }); }
    poly(pts, o) { o = o || {}; const d = 'M' + pts.map(p => p[0] + ',' + p[1]).join(' L'); this.pg.drawSvgPath(d, { x: 0, y: this.H, borderColor: col(o.stroke || '#000000'), borderWidth: o.sw || 0.6 }); }
    circle(cx, cy, r, o) { o = o || {}; this.pg.drawCircle({ x: cx, y: this.H - cy, size: r, color: col(o.fill), borderColor: o.stroke ? col(o.stroke) : undefined, borderWidth: o.stroke ? (o.sw || 1) : 0 }); }
    image(img, x, y, w, h) { this.pg.drawImage(img, { x, y: this.H - y - h, width: w, height: h }); }
    // 枠の中に縦横比を保って置く（中央ぞろえ）。戻り値は実際の位置
    fit(img, x, y, w, h, align) {
      const s = Math.min(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
      const ix = align === 'left' ? x : align === 'right' ? x + w - iw : x + (w - iw) / 2;
      this.image(img, ix, y + (h - ih) / 2, iw, ih); return { x: ix, y: y + (h - ih) / 2, w: iw, h: ih };
    }
    // sheet.js などが作るSVG（rect / polyline / circle / text / line）をそのまま描く
    svg(str, ox, oy, scale) {
      ox = ox || 0; oy = oy || 0; scale = scale || 1;
      const el = new DOMParser().parseFromString(str, 'image/svg+xml').documentElement;
      const num = (n, k) => +(n.getAttribute(k) || 0);
      const X = v => ox + v * scale, Y = v => oy + v * scale;
      for (const n of el.querySelectorAll('*')) {
        const t = n.tagName, fill = n.getAttribute('fill'), st = n.getAttribute('stroke'), sw = +(n.getAttribute('stroke-width') || 1) * scale;
        if (t === 'rect') this.rect(X(num(n, 'x')), Y(num(n, 'y')), num(n, 'width') * scale, num(n, 'height') * scale, { fill: fill && fill !== 'none' ? fill : undefined, stroke: st && st !== 'none' ? st : undefined, sw });
        else if (t === 'polyline') this.poly(n.getAttribute('points').trim().split(/\s+/).map(p => p.split(',').map(Number)).map(p => [X(p[0]), Y(p[1])]), { stroke: st || '#000', sw });
        else if (t === 'line') this.line(X(num(n, 'x1')), Y(num(n, 'y1')), X(num(n, 'x2')), Y(num(n, 'y2')), { stroke: st || '#000', sw });
        else if (t === 'circle') this.circle(X(num(n, 'cx')), Y(num(n, 'cy')), num(n, 'r') * scale, { fill: fill && fill !== 'none' ? fill : undefined, stroke: st && st !== 'none' ? st : undefined, sw });
        else if (t === 'text') {
          const wt = +(n.getAttribute('font-weight') || 400);
          this.text(X(num(n, 'x')), Y(num(n, 'y')), n.textContent, { size: num(n, 'font-size') * scale, f: wt >= 700 ? 'B' : 'R', a: n.getAttribute('text-anchor') || 'start', fill: fill || '#000' });
        }
      }
    }
  }
  class Doc {
    constructor(pdf, F) { this.pdf = pdf; this.F = F; this.imgs = {}; this.gl = {}; }
    // そのフォントに文字があるか
    has(f, ch) {
      const m = this.gl[f] || (this.gl[f] = {}); if (ch in m) return m[ch];
      let ok = true; try { const fk = this.F[f].embedder && this.F[f].embedder.font; if (fk && fk.hasGlyphForCodePoint) ok = fk.hasGlyphForCodePoint(ch.codePointAt(0)); } catch (e) { ok = true; }
      return (m[ch] = ok);
    }
    page(w, h) { return new Page(this, this.pdf.addPage([w, h]), w, h); }
    // 画像（URL か dataURL）。同じ画像は1回だけ入れる
    async img(src) {
      if (!src) return null;
      if (!this.imgs[src]) this.imgs[src] = (async () => {
        let bytes; if (src.startsWith('data:')) bytes = Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0)); else bytes = new Uint8Array(await fetchBin(src));
        const png = bytes[0] === 0x89 && bytes[1] === 0x50;
        return png ? this.pdf.embedPng(bytes) : this.pdf.embedJpg(bytes);
      })();
      return this.imgs[src];
    }
    async save() { return this.pdf.save(); }
  }
  // fonts: 使うフォント（'R','B','K','RB','RM','BB'）
  async function doc(fonts, title) {
    await lib();
    const pdf = await PDFLib.PDFDocument.create(); pdf.registerFontkit(fontkit);
    if (title) pdf.setTitle(title);
    pdf.setCreator('AW TOURNAMENT MANAGER');
    const F = {}, need = new Set(fonts); fonts.forEach(k => { if (FALLBACK[k]) need.add(FALLBACK[k]); });
    for (const k of need) F[k] = await pdf.embedFont(await fontBytes(k), k === 'YV' ? { subset: true, features: { vert: true } } : { subset: true });
    return new Doc(pdf, F);
  }
  // 既存のPDFを読み込んで、上から描き足す（空欄トーナメント表など）
  async function load(url, fonts) {
    await lib();
    const pdf = await PDFLib.PDFDocument.load(await fetchBin(url)); pdf.registerFontkit(fontkit);
    const F = {}, need = new Set(fonts); fonts.forEach(k => { if (FALLBACK[k]) need.add(FALLBACK[k]); });
    for (const k of need) F[k] = await pdf.embedFont(await fontBytes(k), { subset: true });
    const d = new Doc(pdf, F);
    d.pages = pdf.getPages().map(pg => { const s = pg.getSize(); return new Page(d, pg, s.width, s.height); });
    return d;
  }

  // ---- ZIP（無圧縮。日本語のファイル名もそのまま） ----
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { // files: [{ path, data: Uint8Array | string }]
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    for (const f of files) {
      const name = enc.encode(f.path), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dt, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
      cen.push(new Uint8Array(ch.buffer), name);
      off += 30 + name.length + data.length;
    }
    const csize = cen.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }
  const safeName = s => String(s).replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
  function download(data, name, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/pdf' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = safeName(name);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  // PDFを新しいタブで開く（印刷はそのタブから）。ポップアップが止められたときは保存にする
  function open(bytes, name) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const w = window.open(url, '_blank');
    if (!w) download(bytes, name);
    setTimeout(() => URL.revokeObjectURL(url), 600000);
  }
  return { MM, doc, load, zip, download, open, safeName, lib, fetchBin };
})();
