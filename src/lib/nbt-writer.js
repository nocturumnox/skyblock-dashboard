// Test-only NBT writer to build fake Hypixel inventory blobs.
import zlib from 'node:zlib';

function w(val, type) {
  const parts = [];
  const b = (n) => { const x = Buffer.alloc(n); parts.push(x); return x; };
  const str = (s) => { const d = Buffer.from(s, 'utf8'); b(2).writeUInt16BE(d.length); parts.push(d); };
  switch (type) {
    case 'byte': b(1).writeInt8(val); break;
    case 'short': b(2).writeInt16BE(val); break;
    case 'int': b(4).writeInt32BE(val); break;
    case 'string': str(val); break;
    case 'list': { const [et, arr] = val; b(1).writeUInt8(TYPES[et]); b(4).writeInt32BE(arr.length); for (const v of arr) parts.push(w(v, et)); break; }
    case 'compound': for (const [k, [t, v]] of Object.entries(val)) { b(1).writeUInt8(TYPES[t]); str(k); parts.push(w(v, t)); } b(1).writeUInt8(0); break;
    default: throw new Error(type);
  }
  return Buffer.concat(parts);
}
const TYPES = { byte: 1, short: 2, int: 3, string: 8, list: 9, compound: 10 };

export function item(id, { name = id, lore = [], extra = {} } = {}) {
  return {
    id: ['short', 1], Count: ['byte', 1], Damage: ['short', 0],
    tag: ['compound', {
      ExtraAttributes: ['compound', { id: ['string', id], ...extra }],
      display: ['compound', { Name: ['string', name], Lore: ['list', ['string', lore]] }],
    }],
  };
}

export function inventoryBlob(items) {
  const root = Buffer.concat([Buffer.from([10, 0, 0]), w({ i: ['list', ['compound', items]] }, 'compound')]);
  return zlib.gzipSync(root).toString('base64');
}
