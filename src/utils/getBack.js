// Getting single songs back out of an earlier backup in Google Drive, leaving
// everything else as it is (driveSync.js). Plain values in and out, as in
// combine.js: `now` and `then` are each a backup's contents.
import { booksOf, placeIn } from './books.js';
import { songMark, bookMark } from './combine.js';

/** The songs in `then` that aren't in `now`, by title. One that is here under
 *  another id (brought in again since) isn't lost. */
export function lostSongs(now, then) {
  const ids = new Set(now.songs.map(s => s.id));
  const marks = new Set(now.songs.map(s => songMark(s, now)));
  return then.songs
    .filter(s => !ids.has(s.id) && !marks.has(songMark(s, then)))
    .map(s => ({ id: s.id, title: s.metadata?.title || 'Untitled', artist: s.metadata?.artist || '' }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** `now` with those songs in it again: their ink and PDF, the books they were
 *  in, and their places in the sets that still exist. A book deleted since comes
 *  back for them; a set doesn't. */
export function putBack(now, then, ids, at = new Date().toISOString()) {
  const here = new Set(now.songs.map(s => s.id));
  const wanted = new Set(ids.filter(id => !here.has(id)));

  const books = [...now.books];
  const bookIds = new Set(books.map(r => r.id));
  const byName = new Map(books.map(r => [bookMark(r), r.id]));
  // Where one of that backup's books is now, bringing it back if it's gone.
  const bookNow = (id) => {
    if (bookIds.has(id)) return id;
    const rec = then.books.find(r => r.id === id);
    if (!rec) return null;
    const same = byName.get(bookMark(rec));
    if (same) return same;
    const shelfId = rec.shelfId ? bookNow(rec.shelfId) : null;
    books.push(rec.shelfId ? { ...rec, shelfId } : rec);
    bookIds.add(id);
    byName.set(bookMark(rec), id);
    return id;
  };
  const songs = then.songs.filter(s => wanted.has(s.id))
    .map(s => (booksOf(s).length ? placeIn(s, [...new Set(booksOf(s).map(bookNow).filter(Boolean))]) : s));

  const setThen = new Map(then.sets.map(s => [s.id, s]));
  const sets = now.sets.map(set => {
    const was = setThen.get(set.id)?.songIds || [];
    const out = [...set.songIds];
    was.forEach((id, i) => {
      if (!wanted.has(id) || out.includes(id)) return;
      // After whichever song it used to follow that is still there.
      let after = -1;
      for (let j = i - 1; j >= 0 && after < 0; j--) after = out.indexOf(was[j]);
      out.splice(after + 1, 0, id);
    });
    return out.length === set.songIds.length ? set : { ...set, songIds: out, updatedAt: at };
  });

  const drivePdfs = { ...now.drivePdfs };
  for (const id of wanted) if (then.drivePdfs?.[id]) drivePdfs[id] = then.drivePdfs[id];
  return {
    ...now, songs: [...now.songs, ...songs], sets, books, drivePdfs,
    annotations: [...now.annotations.filter(a => !wanted.has(a.songId)), ...then.annotations.filter(a => wanted.has(a.songId))],
  };
}
