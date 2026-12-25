// Reads tables out of an SQLite 3 database file, for OnSong's backup
// (onSong.js). Reading only, and only what that needs: whole tables, in the
// order they are stored. No SQL, no indexes, nothing written. A real SQLite is
// about a megabyte, which every device would carry offline for one import.
//
// The layout is SQLite's own published one (sqlite.org/fileformat2.html): a
// file of equal pages, each table a tree of them, a row that doesn't fit its
// page continued on overflow pages.

const utf8 = new TextDecoder('utf-8');
const MAGIC = 'SQLite format 3\0';

/** Open a database's bytes. Returns { tables: [names], rows(name) → [objects] }. */
export function openSqlite(data) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (b.length < 100 || utf8.decode(b.subarray(0, 16)) !== MAGIC) throw new Error('not an SQLite database');
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const size = view.getUint16(16) === 1 ? 65536 : view.getUint16(16);
  const usable = size - b[20];
  const encoding = view.getUint32(56);
  const text = encoding === 2 ? new TextDecoder('utf-16le') : encoding === 3 ? new TextDecoder('utf-16be') : utf8;

  // A varint: 7 bits a byte, the ninth byte whole. [value, bytes used]. Row ids
  // can be bigger than a Number holds exactly; nothing here uses them as such.
  const varint = (buf, at) => {
    let v = 0;
    for (let i = 0; i < 8; i++) {
      const c = buf[at + i];
      v = v * 128 + (c & 127);
      if (c < 128) return [v, i + 1];
    }
    return [v * 256 + buf[at + 8], 9];
  };

  // A row's bytes, gathered from its overflow pages when it has them.
  const payload = (at, length) => {
    const most = usable - 35;
    if (length <= most) return b.subarray(at, at + length);
    const least = Math.floor(((usable - 12) * 32) / 255) - 23;
    const fit = least + ((length - least) % (usable - 4));
    let here = fit <= most ? fit : least;
    const out = new Uint8Array(length);
    out.set(b.subarray(at, at + here));
    let next = view.getUint32(at + here);
    while (here < length) {
      if (!next || next * size > b.length) throw new Error('the database is cut short');
      const start = (next - 1) * size;
      const take = Math.min(usable - 4, length - here);
      out.set(b.subarray(start + 4, start + 4 + take), here);
      here += take;
      next = view.getUint32(start);
    }
    return out;
  };

  const values = (row, id) => {
    const v = new DataView(row.buffer, row.byteOffset, row.byteLength);
    let [head, at] = varint(row, 0);
    let from = head;
    const out = [];
    while (at < head) {
      const [type, used] = varint(row, at);
      at += used;
      let value = null, n = 0;
      if (type >= 1 && type <= 6) {
        n = [0, 1, 2, 3, 4, 6, 8][type];
        value = v.getInt8(from);
        for (let i = 1; i < n; i++) value = value * 256 + row[from + i];
      } else if (type === 7) { n = 8; value = v.getFloat64(from); }
      else if (type === 8 || type === 9) value = type - 8;
      else if (type >= 12) {
        n = (type - (type % 2 ? 13 : 12)) / 2;
        const bytes = row.subarray(from, from + n);
        value = type % 2 ? text.decode(bytes) : bytes;
      }
      from += n;
      out.push(value);
    }
    return { id, out };
  };

  const walk = (root) => {
    const found = [], seen = new Set(), todo = [root];
    while (todo.length) {
      const page = todo.pop();
      if (!page || seen.has(page) || page * size > b.length) throw new Error('the database is damaged');
      seen.add(page);
      const start = (page - 1) * size, at = start + (page === 1 ? 100 : 0);
      const kind = b[at], cells = view.getUint16(at + 3);
      if (kind !== 5 && kind !== 13) throw new Error('the database is damaged');
      const pointers = at + (kind === 5 ? 12 : 8);
      const children = [];
      for (let i = 0; i < cells; i++) {
        const cell = start + view.getUint16(pointers + i * 2);
        if (kind === 5) { children.push(view.getUint32(cell)); continue; }
        const [length, a] = varint(b, cell);
        const [id, c] = varint(b, cell + a);
        found.push(values(payload(cell + a + c, length), id));
      }
      // Last first, since the next page read is the one put on last.
      if (kind === 5) todo.push(view.getUint32(at + 8), ...children.reverse());
    }
    return found;
  };

  const schema = new Map();
  for (const { out: [type, name, , root, sql] } of walk(1)) if (type === 'table') schema.set(name, { root, columns: columnsOf(sql) });

  return {
    tables: [...schema.keys()],
    rows(name) {
      const table = schema.get(name);
      if (!table) return [];
      // A row written before a column was added is simply shorter: null.
      return walk(table.root).map(({ out }) => Object.fromEntries(table.columns.map((c, i) => [c, out[i] ?? null])));
    },
  };
}

/** The column names of a CREATE TABLE, in order. */
export function columnsOf(sql = '') {
  const body = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')'));
  const parts = [];
  let depth = 0, quote = '', part = '';
  for (const ch of body) {
    if (quote) { if (ch === quote) quote = ''; }
    else if (ch === '[') quote = ']';
    else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && !depth && !quote) { parts.push(part); part = ''; } else part += ch;
  }
  parts.push(part);
  return parts.map(p => p.trim())
    .filter(p => p && !/^(?:constraint|primary\s+key|unique\s*\(|check\s*\(|foreign\s+key)/i.test(p))
    .map(p => { const m = p.match(/^(?:"([^"]+)"|\[([^\]]+)\]|`([^`]+)`|(\S+))/); return m[1] ?? m[2] ?? m[3] ?? m[4]; });
}
