// Is the hyphen beside an inline chord part of the word, or a reader's break?
//
// "Cali-[C]fornia" is one word hyphenated for reading; the hyphen goes.
// "well-[C]known" is a hyphenated word; the hyphen stays, chord after it
// (Howard, 2026-12-11). Cue has no dictionary, so it only answers when it can
// be sure, and says null otherwise; Clean up then leaves the hyphen in and the
// model decides.
//
// Sure, in this order:
//   - the song itself spells the word elsewhere: "California" with no hyphen
//     means split, "well-known" with no chord at the hyphen means real;
//   - a known hyphenated word, or a hyphenated number ("twenty-one");
//   - a second half that is a compound's tail: "broken-hearted", "blue-eyed";
//   - an everyday word that splits into two words ("be-hind", "a-way",
//     "master-mind"): those are joined;
//   - a half that can't stand alone: a suffix ("lone-ly", "danc-ing",
//     "lit-tle"), a lone letter other than a/i/o/u/x/t, or a piece with no vowel.
//   - "a-" before a verb in -ing or -in' is the old prefix and stays:
//     "a-[C]changin'", "a-[G]comin'".

const KNOWN = [
  'well-known', 'rock-a-bye', 'hush-a-bye', 'rock-and-roll', 'rock-n-roll', "rock-'n'-roll",
  'merry-go-round', 'happy-go-lucky', 'devil-may-care', 'forget-me-not', 'know-it-all',
  'hand-me-down', 'hand-me-downs', 'make-believe', 'up-to-date', 'in-between', 'so-called',
  'mother-in-law', 'father-in-law', 'son-in-law', 'daughter-in-law', 'brother-in-law', 'sister-in-law',
  'x-ray', 't-shirt', 'a-ok', 'by-and-by', 'tip-top', 'two-step', 'one-way', 'sing-along', 'sing-song',
  'long-lost', 'long-gone', 'old-time', 'old-fashioned', 'good-looking', 'ever-loving', "ever-lovin'",
  'never-ending', 'heart-broken', 'ice-cold', 'red-hot', 'brand-new', 'well-worn', 'worn-out',
  'run-down', 'low-down', 'all-night', 'all-day', 'all-time', 'ne\'er-do-well', 'jack-o-lantern',
  'honky-tonk', 'hanky-panky', 'hurdy-gurdy', 'helter-skelter', 'hip-hop', 'ding-dong', 'ping-pong',
  'tick-tock', 'see-saw', 'knick-knack', 'okey-dokey', 'itsy-bitsy', 'teeny-weeny', 'teeny-tiny',
  'roly-poly', 'willy-nilly', 'wishy-washy', 'super-duper', 'razzle-dazzle', 'boogie-woogie',
  'hokey-pokey', 'hocus-pocus', 'mumbo-jumbo', 'chit-chat', 'zig-zag', 'flip-flop', 'hee-haw',
  'yo-yo', 'yo-ho', 'heave-ho', 'ho-ho', 'ha-ha', 'hee-hee', 'bye-bye', 'night-night', 'choo-choo',
  'shoo-be-doo', 'doo-wop', 'doo-wah', 'doo-be-doo', 'sha-la-la', 'ooh-la-la', 'la-la', 'na-na',
  'da-da', 'sha-na-na', 'ooh-ooh', 'oo-oo', 'whoa-oh', 'whoa-whoa', 'yeah-yeah', 'hey-hey', 'hey-ho',
  'do-do', 'doo-doo', 'dum-dum', 'bum-bum', 'ba-ba', 'bop-bop', 'shoo-bop', 'be-bop', 'diddly-dee',
];
const PAIRS = new Set();
for (const w of KNOWN) {
  const p = w.split('-');
  for (let i = 1; i < p.length; i++) PAIRS.add(`${p[i - 1]}-${p[i]}`);
}
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
for (const t of TENS) for (const o of ONES) PAIRS.add(`${t}-${o}`);

// The tail of a compound adjective: "broken-hearted", "blue-eyed", "red-headed".
const TAILS = new Set([
  'hearted', 'eyed', 'haired', 'headed', 'faced', 'minded', 'legged', 'handed', 'footed',
  'skinned', 'lipped', 'tongued', 'bodied', 'fashioned', 'looking', 'sounding', 'tempered',
]);
// Endings that are never a word of their own: "lone-ly", "danc-ing", "na-tion".
const SUFFIXES = new Set([
  'ing', 'in', "in'", 'ly', 'ty', 'tion', 'tions', 'sion', 'sions', 'ness', 'ment', 'ments',
  'ful', 'less', 'ous', 'ible', 'ture', 'tures', 'y', 'ies', 'ied', 'ier', 'iest', 'er', 'ers',
  'est', 'ed', 'en', 'ry', 'ny', 'ky', 'dy', 'py', 'by', 'gy', 'zy', 'sy', 'ley', 'ney',
  'ey', 'eys', 'ion', 'ions', 'tain', 'tains', 'ling', 'lings', 'ning', 'nings', 'ter', 'ters',
  'der', 'ders', 'ver', 'vers', 'ber', 'bers', 'dow', 'dows', 'low', 'lows', 'row', 'rows', 'ow',
]);
// "lit-tle", "can-dle", "trou-ble": a consonant and "le".
const LE = /^[b-df-hj-np-tv-z]les?$/;

// Everyday words people split at a chord where both halves are words, so
// nothing else would tell them from "well-known". Joined. And everyday words
// split after a prefix — "re-[Gm]frain", "a-[C]fraid", "per-[F]form" in a
// pasted Hey Jude (Howard, 2026-12-12) — which nothing else could be sure of
// either. Left out on purpose: the ones whose hyphen can change the meaning,
// re-cover, re-sign, re-form, re-present.
const SPLITS = new Set(`
  about above across again against ago ahead alone along aloud among another apart around aside
  asleep away awake aware awhile anew abroad alive alight alike amid amidst ashore astray adrift
  aboard afar akin arise arose awoke apiece
  became because become becoming before began begin begun behind behold belong belonging beloved
  below beneath beside besides between beware beyond behave bewitched bedside betwixt befall
  befriend bestow
  forever forget forgot forgotten forgive forgiven forgiving forsake forsaken forward forbid
  forbidden forgave fortune forehead foretold foresee
  today tonight tomorrow together toward towards
  inside into instead income indeed intend inland insight inward
  outside outlaw outrun outdoor outdoors upon upside upstairs upset uptown upright
  within without withdraw withhold withstand onto onward online oneself
  someone something sometime sometimes somewhere somehow someday somebody someway someplace
  anyone anything anyway anywhere anymore anybody anyhow anytime
  everyone everything everywhere everyday everybody nobody nothing nowhere nowadays
  myself yourself himself herself itself ourselves yourselves themselves
  maybe cannot goodbye goodnight hello mastermind wherever whatever whenever whoever however
  therefore overcome overnight overhead underneath understand understood
  sunshine sunlight sunset sunrise sundown moonlight moonshine moonbeam starlight daylight
  midnight nightfall sweetheart heartache heartbreak heartbeat highway railroad railway freeway
  hallway doorway pathway roadside seaside countryside hillside riverside fireside sidewalk
  downtown homeward homeland homesick homemade hometown lonesome wholesome handsome
  rainbow raindrop snowflake snowman sunbeam wildfire wildflower firefly fireplace firework
  fireworks birthday weekend bedroom ballroom cowboy cowgirl playground playmate playtime
  lifetime nighttime daytime springtime summertime wintertime meantime pastime bluebird
  blackbird songbird mockingbird girlfriend boyfriend grandfather grandmother grandma grandpa
  butterfly blackberry strawberry blueberry honeymoon honeybee landslide tumbleweed
  season passion carpet target window widow sorrow
  afraid amaze amazing adore affair afford agree allow alarm amount announce appeal appear
  applause approach arrange arrest arrive ascend ashamed assure attack attempt attract avoid
  await awaken award
  believe belief beguile beheld bereft beseech betray bewilder
  refrain remember return release remain repeat replace request regret recall receive reveal
  rejoice relax rely remind remove repair reply rescue resist respect restore retire reward
  reflect refuse regard relate relief relieve remark renew repent report require resolve
  resound retreat revenge review revive revolve reprise
  perform perhaps permit persuade perfume perfect percent perceive persist
  pretend prepare present prevent prefer precious prevail protect promise provide proceed
  profound prolong propose proclaim
  decide delight deny depend deserve desire despair destroy devote defend define delay deliver
  depart descend describe design desert detail devour declare decline deceive
  confess control concern contain content continue convince confide confuse connect consent
  consider console contend convey
  enjoy enough endure engage enfold enchant enclose encounter endear entire embrace employ
  escape exactly explain express exchange excite excuse exist expect explode explore extend
  discover dismay display distance distress disguise disappear dismiss
  imagine impress improve include inspire invite invent involve insist
  until unless unto
`.trim().split(/\s+/));
// Its plain form, as well: "re-[C]membered", "be-[G]lieving", "a-[D]rrives".
const isSplit = (w) => [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/d$/, ''), w.replace(/ed$/, ''),
  w.replace(/ing$/, ''), w.replace(/ing$/, 'e')].some(f => f.length > 2 && SPLITS.has(f));
const LONE_LETTERS = new Set(['a', 'i', 'o', 'u', 'x', 't']);
const noVowel = (s) => !/[aeiouy]/.test(s);
const fragmentOnly = (s, tail) =>
  (s.length === 1 && !LONE_LETTERS.has(s)) || noVowel(s) || (tail && (SUFFIXES.has(s) || LE.test(s)));

// Words the song spells for itself, read from places where no chord sits at a
// hyphen. `plain` is the chart with those joints broken (so "well-[C]known" is
// no evidence for itself) and every other bracket removed (so "Cali[C]fornia"
// is evidence for "california").
export function songWords(text) {
  const plain = String(text ?? '')
    .replace(/-[ \t]*\[[^\]\n]*\]|\[[^\]\n]*\][ \t]*-/g, ' ')
    .replace(/\[[^\]\n]*\]/g, '')
    .toLowerCase();
  return new Set(plain.split(/[^\p{L}\p{M}'’-]+/u).map((w) => w.replace(/^[-'’]+|[-'’]+$/g, '')).filter(Boolean));
}

// true: keep the hyphen. false: it's a split, join. null: can't be sure.
// `left`/`right` are the letters either side of this hyphen; `hyphened` and
// `joined` the whole word with its chords out, with and without the hyphens
// that sit at chords.
export function realHyphen({ left, right, hyphened, joined }, words) {
  const l = left.toLowerCase().replace(/’/g, "'");
  const r = right.toLowerCase().replace(/’/g, "'");
  if (words) {
    const j = words.has(joined.toLowerCase());
    const h = words.has(hyphened.toLowerCase());
    if (j && !h) return false;
    if (h && !j) return true;
  }
  if (PAIRS.has(`${l}-${r}`) || TAILS.has(r)) return true;
  if (isSplit(joined.toLowerCase().replace(/’/g, "'"))) return false;
  if (l === 'a' && /(ing|in'?)$/.test(r) && r.length > 4) return true;
  if (fragmentOnly(l, false) || fragmentOnly(r, true)) return false;
  return null;
}
