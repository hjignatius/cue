// Reads Apple's binary property list, which is what forScore writes
// (forScore.js). Reading only. The layout is Apple's own published one: every
// object in turn, a table of where each begins, and a 32-byte tail that says
// how to read the table.
//
// Also undoes NSKeyedArchiver, which flattens a tree of objects into one list
// and has them point at each other by number.

const utf8 = new TextDecoder('utf-8'), utf16 = new TextDecoder('utf-16be');
class Uid { constructor(n) { this.n = n; } }

/** The bytes → plain objects, arrays, strings, numbers, and Uint8Array for data. */
export function readBplist(data) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (b.length < 40 || utf8.decode(b.subarray(0, 6)) !== 'bplist') throw new Error('not a binary property list');
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const int = (at, size) => { let n = 0; for (let i = 0; i < size; i++) n = n * 256 + view.getUint8(at + i); return n; };
  const tail = b.length - 32;
  const offsetSize = b[tail + 6], refSize = b[tail + 7];
  const count = int(tail + 8, 8), top = int(tail + 16, 8), table = int(tail + 24, 8);
  const done = new Map();

  function read(n) {
    if (done.has(n)) return done.get(n);
    if (!(n < count)) throw new RangeError('no such object');
    let at = int(table + n * offsetSize, offsetSize);
    const kind = b[at] >> 4, low = b[at] & 15;
    at++;
    // How many: in the low four bits, or a whole number of its own after them.
    const many = () => {
      if (low !== 15) return low;
      const size = 1 << (b[at] & 15), m = int(at + 1, size);
      at += 1 + size;
      return m;
    };
    const take = (size) => {
      if (at + size > tail) throw new RangeError('past the end');
      return b.subarray(at, at + size);
    };
    const keep = (v) => { done.set(n, v); return v; };
    const ref = (i) => read(int(at + i * refSize, refSize));
    switch (kind) {
      case 0: return keep(low === 8 ? false : low === 9 ? true : null);
      case 1: return keep(int(at, 1 << low));
      case 2: return keep(low === 2 ? view.getFloat32(at) : view.getFloat64(at));
      case 3: return keep(new Date(Date.UTC(2001, 0, 1) + view.getFloat64(at) * 1000));
      case 4: { const m = many(); return keep(take(m)); }
      case 5: { const m = many(); return keep(utf8.decode(take(m))); }
      case 6: { const m = many(); return keep(utf16.decode(take(m * 2))); }
      case 8: return keep(new Uid(int(at, low + 1)));
      case 10: case 12: {
        const m = many(), list = keep([]);
        take(m * refSize);
        for (let i = 0; i < m; i++) list.push(ref(i));
        return list;
      }
      case 13: {
        const m = many(), dict = keep({});
        take(m * 2 * refSize);
        for (let i = 0; i < m; i++) dict[ref(i)] = ref(m + i);
        return dict;
      }
      default: throw new Error('an object of no known kind');
    }
  }
  return read(top);
}

/** A list read above that NSKeyedArchiver wrote → what was archived; any other, as it is. */
export function unarchive(plist) {
  const objects = plist?.$objects;
  if (!Array.isArray(objects) || !plist.$top) return plist;
  const done = new Map();
  const open = (v) => {
    if (v instanceof Uid) {
      if (!done.has(v.n)) { done.set(v.n, null); done.set(v.n, open(objects[v.n])); }
      return done.get(v.n);
    }
    if (v === '$null') return null;
    if (!v || typeof v !== 'object' || v instanceof Uint8Array || v instanceof Date) return v;
    if (Array.isArray(v)) return v.map(open);
    if (v['NS.keys']) return Object.fromEntries(v['NS.keys'].map((k, i) => [open(k), open(v['NS.objects'][i])]));
    if (v['NS.objects']) return v['NS.objects'].map(open);
    if ('NS.string' in v) return open(v['NS.string']);
    if ('NS.data' in v) return open(v['NS.data']);
    return Object.fromEntries(Object.entries(v).filter(([k]) => k !== '$class').map(([k, x]) => [k, open(x)]));
  };
  const top = open(plist.$top);
  return 'root' in top ? top.root : top;
}
