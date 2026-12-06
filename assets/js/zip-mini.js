/*
 * zip-mini.js — Minimal pure-JS ZIP reader/writer for .docx templating & .zip bundling.
 * Uses native CompressionStream/DecompressionStream in browsers, zlib in Node.
 * Author: Sudeep Kumar · github.com/zennnez/tax
 */
(function (root) {
  'use strict';

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8');

  async function inflateRaw(u8) {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const w = ds.writable.getWriter();
      w.write(u8);
      w.close();
      return new Uint8Array(await new Response(ds.readable).arrayBuffer());
    }
    if (typeof require === 'function') {
      return new Uint8Array(require('zlib').inflateRawSync(u8));
    }
    throw new Error('Deflate decompression not supported in this environment.');
  }

  async function deflateRaw(u8) {
    if (typeof CompressionStream !== 'undefined') {
      const cs = new CompressionStream('deflate-raw');
      const w = cs.writable.getWriter();
      w.write(u8);
      w.close();
      return new Uint8Array(await new Response(cs.readable).arrayBuffer());
    }
    if (typeof require === 'function') {
      return new Uint8Array(require('zlib').deflateRawSync(u8));
    }
    return null; // fallback to Stored (method 0)
  }

  async function readZip(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    // Find End of Central Directory (0x06054b50)
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Invalid ZIP / DOCX file (EOCD not found).');
    const cdSize = dv.getUint32(eocd + 12, true);
    const cdOff = dv.getUint32(eocd + 16, true);
    const entries = new Map();

    let p = cdOff;
    const cdEnd = cdOff + cdSize;
    while (p < cdEnd) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true);
      const compSize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commLen = dv.getUint16(p + 32, true);
      const lfhOff = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commLen;

      if (dv.getUint32(lfhOff, true) !== 0x04034b50) continue;
      const lNameLen = dv.getUint16(lfhOff + 26, true);
      const lExtraLen = dv.getUint16(lfhOff + 28, true);
      const dataStart = lfhOff + 30 + lNameLen + lExtraLen;
      const compData = u8.subarray(dataStart, dataStart + compSize);

      let data;
      if (method === 0) data = new Uint8Array(compData);
      else if (method === 8) data = await inflateRaw(compData);
      else throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
      entries.set(name, data);
    }
    return entries;
  }

  async function writeZip(entriesMap) {
    const parts = [];
    const cdParts = [];
    let offset = 0;

    for (const [name, rawVal] of entriesMap.entries()) {
      const nameU8 = enc.encode(name);
      const rawU8 = typeof rawVal === 'string' ? enc.encode(rawVal) : (rawVal instanceof Uint8Array ? rawVal : new Uint8Array(rawVal));
      const crc = crc32(rawU8);
      let compU8 = await deflateRaw(rawU8);
      let method = 8;
      if (!compU8 || compU8.length >= rawU8.length) { compU8 = rawU8; method = 0; }

      const lfh = new Uint8Array(30 + nameU8.length);
      const ldv = new DataView(lfh.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true);
      ldv.setUint16(6, 0x0800, true); // UTF-8
      ldv.setUint16(8, method, true);
      ldv.setUint32(14, crc, true);
      ldv.setUint32(18, compU8.length, true);
      ldv.setUint32(22, rawU8.length, true);
      ldv.setUint16(26, nameU8.length, true);
      lfh.set(nameU8, 30);

      const cdf = new Uint8Array(46 + nameU8.length);
      const cdv = new DataView(cdf.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, method, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, compU8.length, true);
      cdv.setUint32(24, rawU8.length, true);
      cdv.setUint16(28, nameU8.length, true);
      cdv.setUint32(42, offset, true);
      cdf.set(nameU8, 46);

      parts.push(lfh, compU8);
      cdParts.push(cdf);
      offset += lfh.length + compU8.length;
    }

    const cdSize = cdParts.reduce((s, x) => s + x.length, 0);
    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(8, entriesMap.size, true);
    edv.setUint16(10, entriesMap.size, true);
    edv.setUint32(12, cdSize, true);
    edv.setUint32(16, offset, true);

    const totalLen = offset + cdSize + 22;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    for (const c of cdParts) { out.set(c, pos); pos += c.length; }
    out.set(eocd, pos);
    return out;
  }

  const api = { readZip, writeZip, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ZipMini = api;
})(typeof self !== 'undefined' ? self : this);
