// Cue's AI helpers — bring-your-own-key, called directly from the browser.
//
// The user saves their own Anthropic API key in Settings (stored on this device
// only). Every call goes straight to the Anthropic Messages API from the browser
// with that key — safe here precisely because it's the user's own key on their
// own machine, not a shared secret. No backend, no proxy: works on localhost and
// the deployed app alike. (A future public release would route through a server
// proxy holding one shared key; keep all AI access behind this module so that
// swap stays localized.)
//
// We call the REST endpoint with fetch rather than the Anthropic SDK on purpose:
// the SDK pulls Node-only credential code into the browser bundle (~hundreds of
// KB), and this app is an offline-first PWA where bundle size matters. Three
// small Messages calls don't need it.
//
// The key is deliberately NOT stored in PrefsContext — prefs are included in
// JSON/Backup exports, and a secret must never travel in those. It lives under
// its own localStorage key that nothing exports.

import { shapeFitsChord } from '../utils/chordFormula.js';
import { timeSigOrEmpty } from '../utils/timeSig.js';
import { notePitchClass } from '../utils/notes.js';
import { mmss } from '../utils/duration.js';
import { MAX_CAPO } from '../utils/transpose.js';
import { DURATION_RE, YOUTUBE_RE } from '../utils/songMetadata.js';
import { stripEmptyDirectives, trimBlankLines } from '../utils/chordGuard.js';
import { tightenInlineChords, restoreHyphens, tightenSlashes } from '../utils/tightenChords.js';
import { buildRequest, parseReply, expectedSections } from '../utils/writeSong.js';

const KEY_STORAGE = 'cue:anthropic_key';
// ── Quality tiers ───────────────────────────────────────────────────────────
// The user picks INTENT ("Balanced", "Best"), never a model id. Two reasons this
// indirection earns its keep:
//   * A retired model is remapped in ONE row here. A stored raw model id whose
//     model is withdrawn would break every AI action until the user worked out
//     why.
//   * A tier is a CAPABILITY OBJECT, not a string. A model that rejects
//     `output_config.effort` (Haiku 4.5 does), or needs the older web-search
//     tool, or belongs to another provider entirely, becomes a new row rather
//     than edits at a dozen call sites.
//
// `supportsEffort` and `searchTool` are carried even though both current tiers
// agree on them — they're the fields the next tier will disagree about, and
// having callers read them now is what stops this becoming a second migration.
//
// NO "economy" tier yet, deliberately. Within Anthropic the cheap end is Haiku
// 4.5, which is exactly the model that rejects effort and needs the older search
// tool — a capability table built for a tier that a genuinely free provider
// would later demote. Economy arrives with that provider. See the Gemini note.
export const AI_TIERS = [
  {
    id: 'balanced',
    label: 'Balanced',
    // TO TRY SONNET 5.5: change this to 'claude-sonnet-5-5'. Nothing else needs
    // touching — the two breaking changes that would have bitten are already
    // dealt with (askMusic no longer disables thinking; refusals are handled),
    // Cue forces no tool_choice, and web_search_20260209 is supported there.
    //
    // It is NOT cheaper per token: $2/$10 per MTok, exactly as this one. What
    // differs is that its effort levels are recalibrated, so the same answer
    // often comes back at a lower effort — which is where the saving is, and it
    // means our ten `effort: 'low'` calls are worth re-judging after a swap
    // rather than assumed to behave the same.
    model: 'claude-sonnet-5',
    blurb: 'Fast and capable, and far fewer "busy" errors. The right balance for most of Cue\'s tools.',
    supportsEffort: true,
    searchTool: 'web_search_20260209',
  },
  {
    id: 'best',
    label: 'Best',
    model: 'claude-opus-5',
    blurb: 'The most capable model — slower, and several times the cost per request. Worth it when an answer looks off.',
    supportsEffort: true,
    searchTool: 'web_search_20260209',
  },
];
export const DEFAULT_AI_TIER = 'balanced';

// PrefsContext owns this value; read straight from its blob rather than
// duplicating storage. ai.js is not a React module, so it can't use the context.
// Must match PREFS_KEY in context/PrefsContext.jsx.
const PREFS_KEY = 'cue_prefs';

export function tierById(id) {
  return AI_TIERS.find(t => t.id === id) || AI_TIERS.find(t => t.id === DEFAULT_AI_TIER);
}

// The user's chosen tier, validated. An unknown or retired id falls back to the
// default instead of stranding every AI action on a model that no longer exists.
export function getAiTier() {
  try {
    const id = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')?.aiTier;
    return AI_TIERS.some(t => t.id === id) ? id : DEFAULT_AI_TIER;
  } catch { return DEFAULT_AI_TIER; }
}

const currentTier = () => tierById(getAiTier());
const topTier = () => AI_TIERS[AI_TIERS.length - 1];

// The model a plain call uses, resolved at CALL time so changing the setting
// takes effect on the next action without a reload.
const MODEL = () => currentTier().model;

// "Try again — smarter" escalates one rung ABOVE the user's setting. Null when
// they're already at the top — the link must then disappear rather than re-run
// an identical request and bill them twice for the same answer.
export function escalatedModel() {
  const i = AI_TIERS.findIndex(t => t.id === getAiTier());
  return AI_TIERS[i + 1]?.model ?? null;
}
export function escalatedTierLabel() {
  const i = AI_TIERS.findIndex(t => t.id === getAiTier());
  return AI_TIERS[i + 1]?.label ?? null;
}
// Is there anywhere further to go from the model that actually ran? `undefined`
// means the call used the current tier's model.
export function canEscalate(usedModel) {
  return (usedModel || MODEL()) !== topTier().model;
}
const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2023-06-01';

export function getApiKey() {
  try { return localStorage.getItem(KEY_STORAGE) || ''; } catch { return ''; }
}
export function setApiKey(key) {
  try {
    const k = (key || '').trim();
    if (k) localStorage.setItem(KEY_STORAGE, k);
    else localStorage.removeItem(KEY_STORAGE);
  } catch { /* storage blocked — nothing to persist */ }
  // Same-tab notification so the editor's AI button can re-mute/-activate without
  // a reload (the native 'storage' event only fires in *other* tabs).
  try { window.dispatchEvent(new Event('cue:ai-key')); } catch { /* no window */ }
}
export function hasApiKey() { return getApiKey().length > 0; }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// Should a rejected `fetch` be retried? Both call paths already retried 429/529
// but gave up on a connection-level failure, even though that is the MORE
// transient of the two — a reused keep-alive connection the server has since
// closed surfaces as `TypeError: Failed to fetch` on the next request, which is
// why it showed up on a second identical request. A rejected fetch means no
// response arrived, so nothing was generated and (on the streaming path) nothing
// has streamed yet: re-sending is safe, and retrying connection errors is what
// the official Anthropic SDKs do by default.
//
// Not retried when the device is plainly offline — three attempts can't reach
// the network and only delay the accurate message by a few seconds.
function retryableNetworkFailure(attempt, maxAttempts, e) {
  if (isOffline() || attempt >= maxAttempts) return false;
  console.warn(`[ai] request to Anthropic failed before any response (attempt ${attempt}/${maxAttempts}) — retrying`, e);
  return true;
}

// Map a failed HTTP response to a friendly, code-tagged Error.
function httpError(status, data) {
  const msg =
    status === 401 ? 'That API key was rejected — check it in Settings.'
    : status === 529 ? 'Claude is busy right now — please try again in a moment.'
    : status === 429 ? 'Rate limited or out of credit — try again shortly.'
    : (data?.error?.message || `AI request failed (${status}).`);
  const err = new Error(msg);
  err.code = data?.error?.type || `http_${status}`;
  return err;
}

// A failed `fetch` — the request never produced a response. Both call paths used
// to swallow the cause entirely (`catch {` with no binding) and report one fixed
// sentence, so a blocked request, a DNS failure, a dropped connection and a CORS
// rejection were indistinguishable after the fact and nothing was ever logged.
// Now the underlying error is logged and carried on `cause`, and being offline is
// named as such — matching describeCloudError's treatment of the cloud calls.
function networkError(e) {
  // The one line that makes this diagnosable from the console.
  console.error('[ai] request to Anthropic failed before any response', e);
  const offline = isOffline();
  const detail = e?.message || e?.name || '';
  // Kept short: this renders as one line in the editor toolbar. The full error
  // object is on the console line above for anyone diagnosing it.
  const err = new Error(
    offline
      ? "You're offline — reconnect and try again."
      : `Couldn't reach Anthropic — the request didn't complete${detail ? ` (${detail})` : ''}.`
  );
  err.code = offline ? 'offline' : 'network';
  err.cause = e;
  return err;
}

const REQUEST_HEADERS = (apiKey) => ({
  'content-type': 'application/json',
  'x-api-key': apiKey,
  'anthropic-version': API_VERSION,
  'anthropic-dangerous-direct-browser-access': 'true',
});

// Streaming call. Invokes onText(accumulatedText) as text deltas arrive and
// returns the full text. Retries transient failures only before the stream
// starts. Used for free-text answers (Q&A) so the reply builds live instead of
// appearing all at once after a long wait.
//
// `onSearch` reports server-side web search as it happens: { started, done,
// query }. A non-streamed call cannot see any of this — the searches run inside
// the one request and only the finished answer comes back — which is why a
// progress indicator has to stream even when the caller wants JSON rather than
// live text.
// `atomic` says the caller uses ONLY the returned value, never the partial text.
// Every JSON tool is atomic, and so are the two that hand the chart back. That
// makes a dropped connection retryable: nothing has been shown that restarting
// would repeat. Ask about music is the exception — its answer is on screen as it
// arrives, so a restart there would rewrite half a reply, and it stays as it was.
// `onThink` receives the model's own summary of what it is working out, as it
// works it out. It arrives only when the request asks for it
// (`thinking: { display: 'summarized' }`); every other call gets thinking blocks
// with empty text and this stays silent, so passing it is always harmless.
// `onEnd` hears how the answer finished: { stopReason, thought } — the API's
// stop reason ('end_turn', or 'max_tokens' for an answer cut off at the
// limit) and how many characters of thinking came before it. Without it a
// reply cut short is indistinguishable from one the model chose to end there.
async function streamClaude({ signal, atomic, onEnd, ...body }, onText, onSearch, onThink) {
  const apiKey = getApiKey();
  if (!apiKey) {
    const err = new Error('Add your Anthropic API key in Settings to use AI features.');
    err.code = 'no_key';
    throw err;
  }

  const MAX_ATTEMPTS = 3;
  // IDLE, NOT TOTAL. The timeout exists to catch a connection that has stopped
  // talking, and it used to be a 90-second cap on the whole attempt — which is a
  // different thing, and killed requests that were working perfectly.
  //
  // THE BUG THIS FIXES: Fill in song details buys up to four web searches inside
  // one request, and four searches do not fit in 90 seconds. Moving that tool
  // onto the streaming path (so it could show progress) silently gave it a
  // ceiling it had never had — callClaude has no timeout at all — and it started
  // dying at about one search in, reporting a timeout or, when the abort surfaced
  // as a body-stream error instead, a bare "network error".
  //
  // Reset on every chunk. The API sends events throughout, including pings while
  // a search runs, so a request making progress can take as long as it needs
  // while a silent one is still cut off quickly.
  const IDLE_MS = 60000;
  const HARD_MS = 420000;   // backstop only; max_tokens already bounds the work
  if (signal?.aborted) throw abortedError();
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // Two things can abort an attempt: our own timeout, and the caller closing
    // the dialog. They share one controller and are told apart afterwards by
    // asking the caller's signal — the difference matters, because a timeout is
    // an error worth showing and a close is not.
    const controller = new AbortController();
    let idle = setTimeout(() => controller.abort(), IDLE_MS);
    const bump = () => { clearTimeout(idle); idle = setTimeout(() => controller.abort(), IDLE_MS); };
    const hard = setTimeout(() => controller.abort(), HARD_MS);
    const relay = () => controller.abort();
    signal?.addEventListener('abort', relay, { once: true });
    try {
      let res;
      try {
        res = await fetch(API_URL, {
          method: 'POST',
          headers: REQUEST_HEADERS(apiKey),
          body: JSON.stringify({ model: MODEL(), ...body, stream: true }),
          signal: controller.signal,
        });
      } catch (e) {
        if (e?.name === 'AbortError') throw signal?.aborted ? abortedError() : timeoutError();
        if (retryableNetworkFailure(attempt, MAX_ATTEMPTS, e)) { await sleep(800 * attempt); continue; }
        throw networkError(e);
      }

      if (signal?.aborted) throw abortedError();
      if (!res.ok || !res.body) {
        let data = {};
        try { data = await res.json(); } catch { /* non-JSON */ }
        if ((res.status === 429 || res.status === 529) && attempt < MAX_ATTEMPTS) {
          await sleep(800 * attempt);
          continue;
        }
        throw httpError(res.status, data);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '', acc = '', think = '', stopReason = '';
      // A web search announces itself in two parts: a `server_tool_use` block
      // whose input (the query) arrives as partial JSON and is only complete at
      // its stop event, then a `web_search_tool_result` block when the results
      // land. Counting both is what makes the wait legible — "searching for X"
      // and then "got it" are different moments, and the gap between them is
      // most of the time spent.
      // Named for the search, not shortened: `done` is already the reader's
      // end-of-stream flag a few lines below.
      const toolInput = new Map();   // block index -> accumulated input JSON
      let searchesStarted = 0, searchesDone = 0, query = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bump();   // it is still talking to us
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop();               // keep the trailing partial line
          for (const line of lines) {
            const l = line.trim();
            if (!l.startsWith('data:')) continue;
            const payload = l.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            let evt;
            try { evt = JSON.parse(payload); } catch { continue; }
            if (evt.type === 'content_block_delta' && evt.delta?.type === 'thinking_delta') {
              // THE QUIET PART, SAID OUT LOUD. A model that thinks before it
              // writes sends nothing for as long as it thinks — 20 to 30 seconds
              // on a chord question — and a screen with no signal in it reads as
              // broken rather than busy. The summary costs nothing extra:
              // thinking is billed the same whether or not it is shown.
              think += evt.delta.thinking || '';
              onThink?.(think);
            } else if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
              acc += evt.delta.text;
              onText?.(acc);
            } else if (evt.type === 'content_block_start' && evt.content_block?.type === 'server_tool_use') {
              toolInput.set(evt.index, '');
            } else if (evt.type === 'content_block_delta' && evt.delta?.type === 'input_json_delta' && toolInput.has(evt.index)) {
              toolInput.set(evt.index, toolInput.get(evt.index) + (evt.delta.partial_json || ''));
            } else if (evt.type === 'content_block_stop' && toolInput.has(evt.index)) {
              // Input JSON is only parseable once the block closes. Keep the
              // previous query if this one is unreadable rather than blanking
              // a label that was telling the truth a moment ago.
              try { query = JSON.parse(toolInput.get(evt.index))?.query || query; } catch { /* partial */ }
              toolInput.delete(evt.index);
              searchesStarted++;
              onSearch?.({ started: searchesStarted, done: searchesDone, query });
            } else if (evt.type === 'content_block_start' && evt.content_block?.type === 'web_search_tool_result') {
              searchesDone++;
              onSearch?.({ started: searchesStarted, done: searchesDone, query });
            } else if (evt.type === 'message_delta' && evt.delta?.stop_reason && evt.delta.stop_reason !== 'refusal') {
              stopReason = evt.delta.stop_reason;
            } else if (evt.type === 'message_delta' && evt.delta?.stop_reason === 'refusal') {
              // Mid-stream refusal. Whatever text arrived before it is not an
              // answer, so this throws rather than returning a truncated one.
              throw refusedError(evt.delta?.stop_details?.category);
            } else if (evt.type === 'error') {
              const err = new Error(evt.error?.message || 'The response was interrupted — try again.');
              err.code = evt.error?.type || 'stream';
              throw err;
            }
          }
        }
      } catch (e) {
        if (e?.name === 'AbortError') throw signal?.aborted ? abortedError() : timeoutError();
        // A drop PART WAY THROUGH. Worth one more go when the caller only wants
        // the final value: `acc` is per-attempt, so the next one starts clean.
        // It does re-send the request, and so bills again — but the attempt that
        // failed was already paid for and produced nothing.
        // A refusal is a decision, not a dropped connection — retrying it just
        // spends money to be told no again.
        if (e?.code === 'refusal') throw e;
        if (atomic && attempt < MAX_ATTEMPTS && !isOffline()) {
          console.warn(`[ai] stream dropped mid-answer (attempt ${attempt}/${MAX_ATTEMPTS}) — retrying`, e);
          continue;
        }
        throw streamDropError(e);
      }
      onEnd?.({ stopReason, thought: think.length });
      return trimBlankLines(acc); // not trim(): a chart's first chord line starts with spaces
    } finally {
      clearTimeout(idle);
      clearTimeout(hard);
      signal?.removeEventListener('abort', relay);
    }
  }
}

// Closing the dialog is not a failure, so `aborted` is the one error code every
// caller is expected to swallow: no message, no retry offer, nothing on screen.
// It exists as an error only because that is how an interrupted await reports.
function abortedError() {
  const err = new Error('Cancelled.');
  err.code = 'aborted';
  return err;
}
// A connection that died after the answer had started. Distinct from
// networkError, which is specifically "never got a response at all" — saying that
// here would be wrong, and leaving the raw browser wording is why this used to
// surface as a bare "network error" with no sentence around it.
function streamDropError(e) {
  console.error('[ai] stream dropped while the answer was arriving', e);
  const err = new Error(isOffline()
    ? "You're offline — reconnect and try again."
    : 'The connection dropped while the answer was arriving — try again.');
  err.code = 'stream';
  return err;
}
function timeoutError() {
  const err = new Error('The answer timed out — try again.');
  err.code = 'timeout';
  return err;
}

// The reply arrived and was not the shape it had to be — almost always because
// it was cut off before the closing bracket, since thinking tokens and the reply
// come out of the same budget.
//
// WORTH ITS OWN ERROR. Every JSON tool here turns an unparseable reply into an
// empty result, and an empty result reads as "there was nothing to find". That
// is a different sentence from "the reply was cut off", it sends you looking in
// the wrong place, and the only clue that it was the wrong place is that trying
// again sometimes works.
// The model declined the request on safety grounds. NOT an HTTP error: the call
// succeeds, returns 200, and simply has no usable content in it — so without
// this every refusal surfaced as an empty answer, which reads as "the AI is
// broken" rather than "the AI said no".
//
// The category is an open set and the wording is the API's, so this says what
// happened and does not try to explain it. A song lyric is the likeliest thing
// here to trip a classifier, and being told that plainly is the difference
// between trying a different song and filing a bug.
function refusedError(category) {
  const err = new Error(category
    ? `The model declined to answer this one (${category}). Try rewording, or a different song.`
    : 'The model declined to answer this one. Try rewording, or a different song.');
  err.code = 'refusal';
  return err;
}

function unreadableError(what) {
  const err = new Error(`The answer came back incomplete — try ${what ? `${what} ` : ''}again.`);
  err.code = 'unreadable';
  return err;
}

// Low-level call. Returns the parsed response JSON; throws a code-tagged Error.
// Retries transient busy/rate-limit responses (429, 529 "overloaded") a couple
// of times with backoff before giving up — these fail before any generation, so
// a retry costs nothing extra.
async function callClaude({ signal, ...body }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    const err = new Error('Add your Anthropic API key in Settings to use AI features.');
    err.code = 'no_key';
    throw err;
  }

  const MAX_ATTEMPTS = 3;
  if (signal?.aborted) throw abortedError();
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let res;
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        headers: REQUEST_HEADERS(apiKey),
        body: JSON.stringify({ model: MODEL(), ...body }),
        signal,
      });
    } catch (e) {
      if (e?.name === 'AbortError') throw abortedError();
      if (retryableNetworkFailure(attempt, MAX_ATTEMPTS, e)) { await sleep(800 * attempt); continue; }
      throw networkError(e);
    }
    if (signal?.aborted) throw abortedError();

    if (res.ok) {
      let json;
      try { json = await res.json(); }
      catch {
        const err = new Error('Got an unreadable response — try again.');
        err.code = 'parse';
        throw err;
      }
      // A 200 with stop_reason "refusal" carries no answer. Checked BEFORE the
      // body is handed back, so no caller has to know this can happen.
      if (json?.stop_reason === 'refusal') throw refusedError(json?.stop_details?.category);
      return json;
    }

    let data = {};
    try { data = await res.json(); } catch { /* non-JSON */ }

    // Transient — wait and retry (unless this was the last attempt).
    if ((res.status === 429 || res.status === 529) && attempt < MAX_ATTEMPTS) {
      await sleep(800 * attempt);
      continue;
    }
    throw httpError(res.status, data);
  }
}

function textOf(data) {
  return (data?.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
}

// Pull the first JSON value out of a model reply, tolerating stray prose or a
// ```json fence around it. Returns null if nothing parses.
function extractJson(s) {
  if (!s) return null;
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const bodyStr = fence ? fence[1] : s;
  const start = bodyStr.search(/[[{]/);
  if (start === -1) return null;
  const open = bodyStr[start];
  const close = open === '[' ? ']' : '}';
  const end = bodyStr.lastIndexOf(close);
  if (end <= start) return null;
  try { return JSON.parse(bodyStr.slice(start, end + 1)); } catch { return null; }
}

// ── Clean up formatting ─────────────────────────────────────────────────────
// Reformat a pasted chart; never change chords, lyrics, or musical notation.
const CLEANUP_SYSTEM = `You clean up messy chord charts for a musician's app. You are given the raw text of ONE song's chart, often pasted from a website.

Your job is ONLY to tidy FORMATTING — whitespace, alignment, and obvious website clutter. Be conservative: when in doubt, leave it alone.

NEVER remove, change, or "correct" musical content or notation. Preserve every non-whitespace character unless it is clearly website furniture. In particular, KEEP these exactly — they are meaningful:
- slash chords and rhythm slashes ( / ), bar lines ( | ), repeats ( x2, %, :|| ||: ), "N.C.", parentheses, dashes/hyphens
- strum / picking marks ( ↓ ↑ → ← ) and chord-quality symbols ( ° + Δ ø ♭ ♯ b # sus add maj )
- section labels, capo notes, and of course the chords and lyrics themselves — verbatim.

DO:
- Keep the input's chord notation — chords-above-lyrics OR inline [brackets]; do not convert between them.
- An inline [chord] sits hard against the syllable it falls on, with no space between them: "back [C]home", never "back[C] home". Never add a space or a hyphen beside a chord.
- A hyphen just before an inline chord inside a word is one of two things. A break put in ONE word for easier reading: take it out — "Cali-[C]fornia" → "Cali[C]fornia", "for-[G]ever" → "for[G]ever". Or a hyphen the word is really spelled with: keep it, chord after it — "well-[C]known", "twenty-[G]one", "broken-[C]hearted". When unsure, keep it. Never join two words that are spelled with a hyphen.
- In over-lyrics, align each chord directly above its syllable using spaces (never tabs).
- Put section labels (Intro, Verse, Chorus, Bridge, Outro, …) on their own line in Title Case.
- Remove ONLY clear website clutter: ads, "Tabs by", ratings, view counts, difficulty labels, capo-selector widgets, navigation text, decorative ASCII rule/box art, and stray line numbers; collapse 3+ blank lines to one; keep a single capo note near the top.

Output ONLY the cleaned chart text. No commentary, no explanation, no Markdown code fences.`;

// JSON_PROGRESS — progress for a tool that streams a JSON reply of KNOWN SHAPE,
// and may search the web on the way. Returns the [onText, onSearch] pair that
// streamClaude takes.
//
// `count(acc)` must return something that has really arrived: a key that has
// appeared, an array element that has closed. `of` is its denominator — exact
// where the shape is fixed (a reply's keys; a permutation of n songs), a
// documented cap where it is not (up to 8 suggestions).
//
// A cap makes the bar stop short when fewer come back than allowed. That is the
// honest failure of the two available: the alternative is a denominator we could
// only know once the reply was finished, which is no use during it.
function jsonProgress(onStage, { count, of, budget = 0 }) {
  if (!onStage) return [undefined, undefined];
  return [
    // `searches` travels with the write event so the bar knows whether the
    // search band was ever in play FOR THIS RUN — not just for this tool. Fill
    // in song details searches or doesn't depending on which fields were
    // ticked, and a bar holding a third of its length open for searches that
    // were never bought jumps from nearly empty to nearly full.
    (acc) => onStage({ phase: 'writing', wrote: Math.min(of, count(acc)), of, searches: budget > 0 }),
    budget ? (st) => onStage({ phase: 'search', ...st, budget }) : undefined,
  ];
}

// Counters. Each names a thing that has finished arriving, never elapsed time.
// split() rather than a regex: these run once per streamed token.
const countKeys  = (keys)    => (acc) => keys.filter(k => acc.includes(`"${k}"`)).length;
const countItems = (lastKey) => (acc) => acc.split(`"${lastKey}"`).length - 1;
// One number inside the "order" array is one song placed.
const countOrder = () => (acc) => {
  const open = acc.indexOf('[');
  if (open < 0) return 0;
  const close = acc.indexOf(']', open);
  return ((close < 0 ? acc.slice(open) : acc.slice(open, close)).match(/\d+/g) || []).length;
};

// ECHO_PROGRESS — progress for the two tools that hand the chart back.
//
// Clean up and Detect structure both return the SAME SONG: one retouches the
// formatting, the other inserts "# Label" lines. Neither adds or removes
// material. So the reply's finished length is within a few percent of the text
// that went in, and "characters back / characters sent" is a measure of real
// output against a real number — not a timer pretending to be progress.
//
// It is an approximation in one direction only: Detect structure's output is
// slightly LONGER than its input, so the fraction is clamped below 1 until the
// call actually returns. A bar that reaches the end and then waits is the one
// dishonest thing it could do, and this is the case where it would happen.
const echoProgress = (input, onProgress) => {
  if (!onProgress) return undefined;
  const expected = Math.max(1, (input || '').length);
  return (acc) => onProgress(Math.min(0.99, acc.length / expected));
};

// `onProgress(fraction)` is optional. See ECHO_PROGRESS below for what makes the
// fraction real rather than invented.
export async function cleanUpChart(text, { symbols, model, onProgress, signal } = {}) {
  if (!text || !text.trim()) {
    const err = new Error('Nothing to clean up — the chart is empty.');
    err.code = 'empty';
    throw err;
  }
  // Feed the user's own symbol palette as an explicit keep-list, so their
  // acceptable characters are never stripped.
  const allow = (symbols || '').replace(/\s+/g, ' ').trim();
  const system = allow
    ? `${CLEANUP_SYSTEM}\n\nThe user's chart may also use these characters, which are MEANINGFUL — keep every one of them exactly: ${allow}`
    : CLEANUP_SYSTEM;

  // Empty "{c: }" lines go before the model sees the chart: see chordGuard.js.
  // So do spaces and hyphens that push an inline chord off its syllable
  // ("back[C] home", "Cali-[C]fornia") or off its strum slashes ("[A] \\\\"):
  // see tightenChords.js. Both are Cue's
  // own exact edits, not left to the model.
  // Hyphens Cue is sure are part of the word ("well-[C]known") are collected
  // in `keep`, and put back if the model joins the word.
  const keep = [];
  const input = tightenInlineChords(stripEmptyDirectives(text), keep);
  const out = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 8000,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: input }],
  }, echoProgress(input, onProgress));
  const m = out.match(/^```[a-zA-Z]*\n([\s\S]*?)\n```$/);
  // And a chord the model spaced off its strum slashes again is put back on them.
  return tightenSlashes(restoreHyphens(trimBlankLines(m ? m[1] : out), keep));
}

// ── Detect structure ────────────────────────────────────────────────────────
// Infer a song's sections (Verse / Chorus / Bridge / …) and insert header lines,
// WITHOUT touching a single chord or word or changing the chord format. Labels
// are consistent (verses numbered, a recurring chorus named identically) so a
// later Condense recognises the repeats. Existing labels are respected.
const STRUCTURE_SYSTEM = `You label the sections of ONE song's chord chart for a musician's app. The chart is in the user's format — either chords ABOVE lyrics, OR inline [brackets]. You only ADD section headers; you change nothing else.

ABSOLUTE RULES:
- NEVER change, add, remove, re-spell, or move any chord or any lyric. Every existing character of the music survives verbatim.
- KEEP the existing chord format exactly. If it is chords-above-lyrics, do NOT convert to brackets, and vice-versa.
- The ONLY lines you add are section headers, written as "# Label" on their own line, in Title Case, with one blank line before each.

HOW TO LABEL:
- Identify the sections from repetition and lyric/chord patterns: Intro, Verse, Pre-Chorus, Chorus, Bridge, Instrumental/Solo, Outro/Tag.
- Number verses in order: "# Verse 1", "# Verse 2", … A section that recurs with the same words (the chorus) gets the SAME label every time — "# Chorus" — so repeats are recognisable.
- RESPECT labels already present: keep the user's own headers and their wording; only add headers to blocks that don't have one. Do not duplicate a header, and adding headers to an already-labelled song must be a no-op.
- Be conservative: if the structure isn't clear, or the song is too short to have sections, return it UNCHANGED rather than guessing.

Output ONLY the chart text with headers added. No commentary, no explanation, no Markdown code fences.`;

export async function detectStructure(text, { model, onProgress, signal } = {}) {
  if (!text || !text.trim()) {
    const err = new Error('Nothing to label — the chart is empty.');
    err.code = 'empty';
    throw err;
  }
  const out = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 8000,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system: STRUCTURE_SYSTEM,
    messages: [{ role: 'user', content: text }],
  }, echoProgress(text, onProgress));
  const m = out.match(/^```[a-zA-Z]*\n([\s\S]*?)\n```$/);
  return trimBlankLines(m ? m[1] : out);
}

// ── Condense (fit to page) ──────────────────────────────────────────────────
// Shrink a song to a compact lead-sheet so it fits one or two pages, WITHOUT
// altering a single chord or word. Input is already inline-bracket ChordPro
// (the caller converts over-lyrics → brackets deterministically first). The
// output uses Cue's own conventions: a section defined once under a `# Label`
// header and later referenced by the bare header; consecutive identical lines
// collapsed with an (xN) marker. Cue renders a condensed song verbatim, so these
// references stay short on the page — and expand again when condensed is off.
const CONDENSE_SYSTEM = `You compress a single song's chord chart into the most compact lead-sheet that still contains all of its music, for a musician's app. The input is ONE song in ChordPro inline-bracket format, e.g. [G]Amazing [D]grace.

ABSOLUTE RULES — breaking any of these ruins the song:
- NEVER change, add, remove, "correct", or re-spell any chord or any lyric. Every chord name and every word must survive verbatim.
- Keep the inline-bracket format. Do NOT convert to chords-over-lyrics.
- Only compress EXACT repeats. If two sections or lines differ by even one word, one chord, or an added tag/ending, they are NOT the same — leave both in full.
- Preserve the original top-to-bottom order of the music.

HOW TO COMPRESS (apply where it is safe):
1. Repeated sections (this is the most important rule — do it carefully). When a block of lines (its chords AND its lyrics) recurs later, keep the FIRST occurrence in full under a section header line written as "# Chorus" (or "# Verse 1", "# Bridge", … in Title Case). At EVERY later spot where that block recurred, you MUST leave the bare header line — "# Chorus" — by itself (no body). This one-line cue is what tells the performer to sing the chorus there.
   - NEVER delete a repeated section without leaving its "# Chorus" cue in its place. Removing a chorus and leaving nothing is WRONG — the singer would not know to sing it.
   - So the number of "# Chorus" markers in your output must equal the number of times the chorus appeared in the input (one full one + a bare cue for each repeat).
   - Spell the label identically every time, and define a section before referencing it.
2. Consecutive identical lines. When the same line repeats back-to-back, keep one copy and append a repeat marker: "(x2)", "(x3)", … at the end of the line.
3. Keep real section labels as "# Label" lines. Collapse 3+ blank lines to one.

Before you finish, re-check: does every place the chorus originally appeared still have a "# Chorus" line? If any is missing, add it back.

If the song has no exact repeats, return it essentially unchanged (it is already as short as it safely gets).

Output ONLY the condensed chart text. No commentary, no explanation, no Markdown code fences.`;

export async function condenseChart(text, { model, signal } = {}) {
  if (!text || !text.trim()) {
    const err = new Error('Nothing to condense — the chart is empty.');
    err.code = 'empty';
    throw err;
  }
  const data = await callClaude({
    ...(model ? { model } : {}),
    max_tokens: 8000,
    signal,
    output_config: { effort: 'low' },
    system: CONDENSE_SYSTEM,
    messages: [{ role: 'user', content: text }],
  });
  const out = textOf(data);
  const m = out.match(/^```[a-zA-Z]*\n([\s\S]*?)\n```$/);
  return (m ? m[1] : out).trim();
}

// ── Write a song ────────────────────────────────────────────────────────────
// New words to a known tune, a new song, or chords for the player's own words
// (utils/writeSong.js, where the request is built and the reply is checked).
// Returns the parsed reply; the caller moves it into the key asked for and
// checks the player's words.
export async function writeSong(form, { instrument, model, onStage, signal } = {}) {
  const { system, user } = buildRequest(form, { instrument });
  const of = expectedSections(form);
  let end = { stopReason: '', thought: 0 };
  const raw = await streamClaude({
    ...(model ? { model } : {}),
    // Room to spare, and LOW effort, like Cue's other writing tools. It began at
    // medium with 6,000 (2026-12-16) and Howard saw "came back incomplete"
    // several times: fitting new words to a tune's syllables is the kind of
    // puzzle a model thinks about at length, and thinking spends the same
    // budget as the answer, so the song could run out of room before it began.
    max_tokens: 12000,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: user }],
    onEnd: (e) => { end = e; },
  }, (acc) => {
    // Progress is the sections that have really arrived: their "# " lines.
    const wrote = (acc.match(/^#\s/gm) || []).length;
    onStage?.({ phase: 'write', wrote: Math.min(wrote, of), of, searches: false });
  });
  const song = parseReply(raw);
  if (song) {
    // A song that parses but stopped at the limit is missing its end: say so
    // rather than hand over two verses of three as if they were the whole.
    if (end.stopReason === 'max_tokens') throw songError('cut_off', raw, end);
    return song;
  }
  throw songError(end.stopReason === 'max_tokens' ? 'cut_off' : 'unreadable', raw, end);
}

// What went wrong, with what came back: kept on the error (and in the console)
// so a failure can be looked at instead of guessed at.
function songError(code, raw, end) {
  const err = new Error(code === 'cut_off'
    ? 'The song was cut off before it was finished. Try again.'
    : raw
      ? 'The answer didn’t come back as a song. Try again.'
      : 'Nothing came back. Try again.');
  err.code = code;
  err.raw = raw || '';
  err.stopReason = end?.stopReason || '';
  console.warn(`[ai] Write a song: ${code} (stop reason: ${err.stopReason || 'none'}, ${err.raw.length} characters back)`, err.raw);
  return err;
}

// ── Find music online ───────────────────────────────────────────────────────
// Web-search-grounded: returns real sites, favouring the user's instrument.
// Result: array of { name, url, note }.
// The two budgets the progress bar divides by: two searches bought, and the
// five sources the prompt asks for.
const FIND_SEARCHES = 2;
const FIND_MAX = 5;

export async function findMusicOnline({ title, artist, instrument, signal, onStage }) {
  const inst = instrument
    ? instrument.charAt(0).toUpperCase() + instrument.slice(1)
    : 'Guitar';
  const song = [artist, title].filter(Boolean).join(' — ') || (title || 'this song');

  const system = `You help a musician find chords/tabs for a song online. The musician plays ${inst}, so strongly prefer sources with ${inst.toLowerCase()} chords or tabs where they exist, then general chord sites.

Do at most ONE or TWO web searches — you don't need to be exhaustive, just surface the best-known sources. Then respond with ONLY a JSON array (no prose, no code fence) of up to 5 objects:
[{"name": "site or page name", "url": "https://…", "note": "one short phrase on why it's useful (e.g. 'ukulele chords', 'accurate tab', 'video lesson')"}]
Only include URLs you actually found via search. Order best first. If you find nothing, return [].`;

  // "note" is the last field of each object, so one more of them is one more
  // source finished — not one started.
  const raw = await streamClaude({
    max_tokens: 1500,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: FIND_SEARCHES }],
    messages: [{ role: 'user', content: `Find chord/tab sources for: ${song}` }],
  }, ...jsonProgress(onStage, { count: countItems('note'), of: FIND_MAX, budget: FIND_SEARCHES }));
  const json = extractJson(raw);
  const list = Array.isArray(json) ? json : [];
  return list
    .filter((r) => r && typeof r.url === 'string' && /^https?:\/\//.test(r.url))
    .slice(0, 6)
    .map((r) => ({ name: String(r.name || r.url), url: r.url, note: String(r.note || '') }));
}

// ── Find duplicate songs ────────────────────────────────────────────────────
// Scan the library for entries that are the SAME song saved more than once —
// including alternate spellings/titles, "(Live)"/"(Acoustic)" variants, and
// featured-artist or typo differences — without flagging genuinely different
// songs that merely share a title word. Pure reasoning, no web search.
// `songs` is [{ id, metadata }]. Result: array of { reason, songs:[songObj…] }.
export async function findDuplicateSongs({ songs = [], model, signal } = {}) {
  const list = songs.slice(0, 400).map((s, i) => ({
    n: i + 1,
    title: s.metadata?.title || 'Untitled',
    artist: s.metadata?.artist || '',
    key: s.metadata?.key || '',
  }));
  if (list.length < 2) return [];

  const system = `You find duplicate songs in a musician's library. You are given a numbered list of songs. Identify GROUPS of entries that are the SAME song saved more than once.

Count as the same song: identical titles; alternate spellings, punctuation, or capitalisation; "(Live)", "(Acoustic)", "(Remastered)" and similar variants of the same recording; featured-artist differences; and obvious typos.
Do NOT group songs that are merely by the same artist, or that just share a word in the title — they must genuinely be the same composition.

Respond with ONLY a JSON array (no prose, no code fence) of groups, each group having 2 or more entries:
[{"reason":"short why they match, e.g. 'same song, live vs studio'","songs":[<numbers>]}]
If there are no duplicates, return [].`;

  const data = await callClaude({
    ...(model ? { model } : {}),
    max_tokens: 2000,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: JSON.stringify(list) }],
  });
  const json = extractJson(textOf(data));
  const groups = Array.isArray(json) ? json : [];
  return groups
    .map((g) => ({
      reason: String(g?.reason || '').trim(),
      songs: (Array.isArray(g?.songs) ? g.songs : [])
        .map((n) => songs[Number(n) - 1])
        .filter(Boolean),
    }))
    .filter((g) => g.songs.length >= 2);
}

// ── Recommend a set ─────────────────────────────────────────────────────────
// Pick a set's worth of songs from the player's OWN list. Key, difficulty and
// the song count are settled before this is called (utils/recommendSet.js), so
// every song offered here already qualifies on those; what is asked of the model
// is the judgement a filter can't make — which songs belong to the genres asked
// for, and which of them make a set worth playing.
//
// `songs` are library songs; the reply names them by number, never by title, so
// a pick can only ever be a song that exists.
//
// `spares` asks for that many runners-up as well, best first, so a pick struck
// off can be replaced without asking again. `keep` (Find more) are songs
// already in the set: they are on the list, marked in_set, and stay; the model
// adds up to count − keep.length and returns the whole set in a new order.
// Result: { picks: songs[], spares: songs[], guessed: songs[], note }.
export async function recommendSet({ songs = [], count = 12, spares = 0, keep = [], genres = [], theme = '', instrument, level, model, signal } = {}) {
  const inSet = new Set(keep);
  const list = songs.map((s, i) => {
    const row = { n: i + 1, title: s.metadata?.title || 'Untitled' };
    if (s.metadata?.artist) row.artist = s.metadata.artist;
    if (s.metadata?.tempo) row.bpm = s.metadata.tempo;
    if (inSet.has(s)) row.in_set = true;
    return row;
  });
  if (!list.length) return { picks: [], spares: [], guessed: [], note: '' };
  const want = Math.max(1, Math.min(count - keep.length, list.length - keep.length));
  const spareN = Math.max(0, Math.min(spares, list.length - keep.length - want));
  const inst = instrument
    ? instrument.split('_')[0].charAt(0).toUpperCase() + instrument.split('_')[0].slice(1)
    : 'Guitar';
  const genreLine = genres.length
    ? `Only songs that belong to these genres: ${genres.join(', ')}. Judge each from what you know of the song and the artist.`
    : 'Any genre — choose for a set that hangs together.';
  // The player's own words, so it can be anything: a subject ("love songs"),
  // a style or setting ("western"), an occasion, or an artist ("Beatles").
  const topic = String(theme || '').trim().slice(0, 120);
  const themeLine = topic
    ? `\n\nTheme: "${topic}". Only songs that fit it. It may be a subject (love songs: songs about love), a style or setting (western), an occasion, or an artist (Beatles: songs by them). Judge each song from what you know of it, not from a word in its title alone.`
    : '';

  const system = `You choose a set for a ${inst} player at a ${level || 'intermediate'} level, from songs they already have. You are given a numbered list; every song on it already suits their keys and difficulty.

${keep.length
    ? `The songs marked in_set (${keep.length}) are already in the set and stay. Choose ${want} more to go with them.`
    : `Choose ${want} songs.`} ${genreLine}${themeLine}

Make it a set worth playing: a mix of tempos and moods, a song that opens well and one that closes well, and no more than two songs by one artist unless the theme is that artist or the list leaves no choice.

If you don't recognise a song, choose it only when its title and artist make the genre${topic ? ' and the theme' : ''} plain, and list its number under "guessed". If fewer than ${want} songs fit, choose fewer — never pad the set with songs that don't fit.

Respond with ONLY JSON (no prose, no code fence):
{"picks":[<numbers, in a good playing order${keep.length ? ', the in_set songs included' : ''}>],"spares":[<numbers>],"guessed":[<numbers of picks or spares you judged from the title and artist alone>],"note":"one short sentence about the set, or why it came out short"}

${spareN ? `"spares" are ${spareN} more songs that fit just as well, best first: the player may strike songs off the set, and each one is replaced by the next spare. Never a song from "picks"${keep.length ? ' or in_set' : ''}.` : '"spares" is [].'}`;

  const data = await callClaude({
    ...(model ? { model } : {}),
    max_tokens: 3000,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: JSON.stringify(list) }],
  });
  const json = extractJson(textOf(data)) || {};
  const pick = (arr) => [...new Set((Array.isArray(arr) ? arr : []).map(Number))]
    .map((n) => songs[n - 1]).filter(Boolean);
  // With songs kept, the reply is the whole set: the caller (keepOrder) holds
  // it to the kept songs plus at most `want` new ones.
  const picks = keep.length ? pick(json.picks) : pick(json.picks).slice(0, want);
  const chosen = new Set(picks);
  const extra = pick(json.spares).filter((s) => !chosen.has(s) && !inSet.has(s)).slice(0, spareN);
  const offered = new Set([...picks, ...extra]);
  return {
    picks,
    spares: extra,
    guessed: pick(json.guessed).filter((s) => offered.has(s) && !inSet.has(s)),
    note: String(json.note || '').trim(),
  };
}

// ── Suggest songs to learn ──────────────────────────────────────────────────
// Personal recommendations: real songs to learn next, matched to the player's
// instrument, skill level, and taste (explicit genres/artists AND the songs
// already in their library). Web-search grounded so the songs and their chord
// sources are real, and deduped against what they already have.
// Result: array of { title, artist, why, difficulty, url }.
// The suggestion tools' two budgets, named because the progress bar uses both
// as denominators: three searches bought, and a reply capped at eight songs.
const SUGGEST_SEARCHES = 3;
const SUGGEST_MAX = 8;

export async function suggestSongsToLearn({ instrument, level, genres = [], artists = '', haveTitles = [], model, onStage, signal } = {}) {
  const inst = instrument
    ? instrument.charAt(0).toUpperCase() + instrument.slice(1)
    : 'Guitar';
  const genreLine = genres.length ? genres.join(', ') : '(not specified — infer their taste from the library below)';
  const artistLine = (artists || '').trim() || '(none given)';
  // Cap the library sample so the prompt stays lean; it's for taste + dedup.
  const have = haveTitles.slice(0, 60);
  const haveBlock = have.length
    ? `Songs already in their library — use these to gauge taste, and do NOT recommend any of them:\n${have.map(t => `- ${t}`).join('\n')}`
    : 'Their library is empty, so lean on the stated genres/artists.';

  const system = `You recommend songs for a musician to learn next. They play ${inst} at a ${level || 'intermediate'} level. Suggest real, well-known songs that suit their instrument, skill level, and taste.

Genres they like: ${genreLine}
Favorite artists: ${artistLine}

${haveBlock}

Do at most TWO or THREE web searches to ground your picks in real songs and to find one chord/tab source per song (prefer ${inst.toLowerCase()} sources). Pick songs that genuinely fit their level — not too trivial, not out of reach — and spread across their taste. Then respond with ONLY a JSON array (no prose, no code fence) of up to 8 objects:
[{"title":"…","artist":"…","why":"one short phrase on why it fits them","difficulty":"a 2-4 word note relative to their level, e.g. 'easy — 4 chords' or 'a stretch'","url":"https://… a real chord/tab page you found"}]
Only include songs you are confident are real, and URLs you actually found via search. Never repeat a song from their library. If you can't find good matches, return [].`;

  const raw = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 2500,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: SUGGEST_SEARCHES }],
    messages: [{ role: 'user', content: `Suggest ${inst} songs for me to learn.` }],
  }, ...jsonProgress(onStage, { count: countItems('url'), of: SUGGEST_MAX, budget: SUGGEST_SEARCHES }));
  const json = extractJson(raw);
  const arr = Array.isArray(json) ? json : [];
  return arr
    .filter((r) => r && (r.title || r.artist))
    .slice(0, 8)
    .map((r) => ({
      title: String(r.title || '').trim(),
      artist: String(r.artist || '').trim(),
      why: String(r.why || '').trim(),
      difficulty: String(r.difficulty || '').trim(),
      url: typeof r.url === 'string' && /^https?:\/\//.test(r.url) ? r.url : '',
    }));
}

// ── Suggest songs that fit THIS set ─────────────────────────────────────────
// The set-scoped sibling of suggestSongsToLearn. Same return shape, so both feed
// the same dialog — but the brief is different in kind: "songs to learn" asks
// what suits the PLAYER, this asks what would sit well beside the songs already
// in a set. Taste prefs still go in, but as a tiebreaker under the set's own
// character rather than as the main signal.
export async function suggestSongsForSet({
  instrument, level, genres = [], artists = '', setName = '', setSongs = [], haveTitles = [], model, onStage, signal,
} = {}) {
  const inst = instrument
    ? instrument.charAt(0).toUpperCase() + instrument.slice(1)
    : 'Guitar';
  // Key and tempo go in where the song has them: they say more about whether a
  // suggestion will sit next to these than the titles alone do.
  const inSet = setSongs.slice(0, 40).map((s) => {
    const name = [s.artist, s.title].filter(Boolean).join(' — ') || s.title || 'Untitled';
    const extra = [s.key && `key ${s.key}`, s.tempo && `${s.tempo} bpm`].filter(Boolean).join(', ');
    return extra ? `- ${name} (${extra})` : `- ${name}`;
  }).join('\n');
  if (!inSet) return [];

  const genreLine = genres.length ? genres.join(', ') : '(not specified — go by the set)';
  const artistLine = (artists || '').trim() || '(none given)';
  // Dedup list: only present when "Personalize from my library" is on, so the
  // caller's privacy choice decides whether the library leaves the device.
  const have = haveTitles.slice(0, 60);
  const haveBlock = have.length
    ? `Also already in their library — do NOT recommend any of these either:\n${have.map(t => `- ${t}`).join('\n')}`
    : '';

  const system = `You suggest songs that would fit an existing setlist. The musician plays ${inst} at a ${level || 'intermediate'} level.

The set${setName ? ` is called "${setName}" and` : ''} currently holds:
${inSet}

Work out what this set IS — its genre, era, energy, mood, and roughly where it sits in key and tempo — and suggest songs that would sit naturally beside these. Match the set first; their general taste below is only a tiebreaker between otherwise equal picks.

Genres they like: ${genreLine}
Favorite artists: ${artistLine}

Never suggest a song already in the set above.
${haveBlock}

Do at most TWO or THREE web searches to ground your picks in real songs and to find one chord/tab source per song (prefer ${inst.toLowerCase()} sources). Then respond with ONLY a JSON array (no prose, no code fence) of up to 8 objects:
[{"title":"…","artist":"…","why":"one short phrase on why it fits THIS set — name what it shares with the songs above","difficulty":"a 2-4 word note relative to their level","url":"https://… a real chord/tab page you found"}]
Only include songs you are confident are real, and URLs you actually found via search. If nothing fits well, return [].`;

  const raw = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 2500,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: SUGGEST_SEARCHES }],
    messages: [{ role: 'user', content: `Suggest songs that would fit this set.` }],
  }, ...jsonProgress(onStage, { count: countItems('url'), of: SUGGEST_MAX, budget: SUGGEST_SEARCHES }));
  const json = extractJson(raw);
  const arr = Array.isArray(json) ? json : [];
  return arr
    .filter((r) => r && (r.title || r.artist))
    .slice(0, 8)
    .map((r) => ({
      title: String(r.title || '').trim(),
      artist: String(r.artist || '').trim(),
      why: String(r.why || '').trim(),
      difficulty: String(r.difficulty || '').trim(),
      url: typeof r.url === 'string' && /^https?:\/\//.test(r.url) ? r.url : '',
    }));
}

// ── Fill in song details ────────────────────────────────────────────────────
// Read the chart and suggest metadata. Returns
// { title, artist, key, tempo, duration, youtubeUrl } — any field may be '' when
// it can't be established. key comes from the chords; tempo/duration/youtube are
// web-search-grounded best guesses for the known recording (the YouTube URL is
// only kept if it's a real link the model found, never a hallucinated video id).
// The link and length patterns live with the metadata gate, so the answer the
// model gives and the value a song is allowed to store are checked alike.
const YT_RE = YOUTUBE_RE;

// The fields this tool can fill, in the order they're offered. Exported so the
// editor's pick-what-to-check dialog and the prompt below are built from ONE
// list — a field added here shows up in both, and the labels can't drift apart.
export const FILL_FIELDS = [
  { field: 'title',      label: 'Title' },
  { field: 'artist',     label: 'Artist' },
  { field: 'key',        label: 'Key' },
  { field: 'timeSig',    label: 'Time signature' },
  { field: 'tempo',      label: 'Tempo (BPM)' },
  { field: 'duration',   label: 'Duration' },
  { field: 'youtubeUrl', label: 'YouTube' },
  // READ ONLY. A capo is a fact about how this chart was written down, so it can
  // be read off the page — but it cannot be looked up, because it is not a
  // property of the recording. What capo to USE is Transposing advice's job.
  { field: 'capo',       label: 'Capo' },
];
const ALL_FILL = FILL_FIELDS.map(f => f.field);

const FILL_RULES = {
  title:      '- title: the song\'s real title. Use the chart plus what you know; "" if genuinely unsure.',
  artist:     '- artist: the performer of the best-known/original recording; "" if genuinely unsure.',
  key:        '- key: infer the most likely key from the CHORDS in the chart (e.g. "G", "Em", "Bb"). Minor keys end in "m". "" if ambiguous.',
  // Used instead of `key` when there is no chart text to read the chords from.
  keyNoChart: '- key: the key of the best-known/original recording (e.g. "G", "Em", "Bb"). Minor keys end in "m". There is no chart to read, so this is a fact about the recording — "" if you are not reasonably sure.',
  timeSig:    '- timeSig: the metre of that recording as "beats/value" (e.g. "4/4", "3/4", "6/8", "12/8"). Most popular songs are 4/4; waltzes are 3/4; many folk, blues and worship songs are 6/8 or 12/8. Say "" rather than defaulting to "4/4" when you are not reasonably sure.',
  tempo:      '- tempo: approximate BPM of the well-known recording, as a plain integer string (e.g. "72"). "" if you don\'t know.',
  duration:   '- duration: length of that recording as M:SS (e.g. "4:05"). "" if you don\'t know.',
  // A video id is an opaque 11-character string: it cannot be reasoned out, only
  // copied. So the rule names the search to run and insists the URL come back
  // verbatim from a result. The refusal clause stays — an invented id passes the
  // regex check below and lands the user on a dead video, which is worse than an
  // empty field.
  youtubeUrl: '- youtubeUrl: run a search of your own for this ONE field — query `"<artist>" "<title>" site:youtube.com` (add "official video" or "official audio" if that returns nothing) — and copy a watch URL VERBATIM out of the results (https://www.youtube.com/watch?v=… or https://youtu.be/…). Do not reconstruct or remember a video id: if no search result gave you one, use "". A wrong id is worse than no link.',
};
// Only `key` is derived from the chart itself; everything else is a fact about a
// recording that has to be looked up. Asking for key alone therefore needs no
// web search at all — skip the tool rather than pay for a search nobody wanted.
const NEEDS_SEARCH = new Set(['title', 'artist', 'timeSig', 'tempo', 'duration', 'youtubeUrl']);
// Fields only the chart can answer. Looking these up means nothing: what capo a
// RECORDING used is not a fact about the song, and guessing one would retune a
// chart on a whim.
export const READ_ONLY_FIELDS = new Set(['capo']);

// `onStage` is optional and purely cosmetic: it reports { phase, ... } as the
// request runs — 'search' while the web is being consulted, 'writing' as the
// answer is produced — so the dialog can show progress instead of a spinner.
// Nothing about the result depends on it.
export async function fillSongDetails(text, hint = {}, model, fields = ALL_FILL, onStage, signal) {
  const chart = (text || '').trim();
  // The user's existing title/artist always go in as CONTEXT even when they
  // weren't ticked — they're how the song gets identified at all.
  const known = [hint.title && `title "${hint.title}"`, hint.artist && `artist "${hint.artist}"`]
    .filter(Boolean).join(', ');
  // A PDF lead sheet keeps its chart in the image, so there may be no text to
  // read — but a title is still enough to identify the song and research the
  // rest. Only refuse when there's neither.
  if (!chart && !known) {
    const err = new Error('Nothing to go on — add a title, or some chords, first.');
    err.code = 'empty';
    throw err;
  }
  // Only what was asked for, minus anything the web cannot answer.
  const want = ALL_FILL.filter(f => fields.includes(f) && !READ_ONLY_FIELDS.has(f));
  if (want.length === 0) {
    const err = new Error('Nothing selected to look up.');
    err.code = 'empty';
    throw err;
  }
  // With no chart, `key` stops being readable off the chords and becomes another
  // fact about the recording — so it needs the web search the others do.
  const search = want.some(f => NEEDS_SEARCH.has(f)) || (!chart && want.includes('key'));
  // Two searches covered the whole request, so a YouTube lookup competed with
  // tempo, duration and time signature and usually lost — the field came back
  // empty about 60% of the time on a first pass. The video needs a search of
  // its own, so buy one when it is asked for. Named rather than inlined because
  // the progress bar needs it as a denominator.
  const budget = want.includes('youtubeUrl') ? 4 : 2;
  const template = `{${want.map(f => `"${f}": ""`).join(', ')}}`;
  const rule = (f) => (f === 'key' && !chart) ? FILL_RULES.keyNoChart : FILL_RULES[f];

  const system = `${chart
    ? "You read a chord chart and fill in metadata for a musician's app."
    : "You fill in metadata for a musician's app. This song is a PDF lead sheet, so there is NO chart text to read — identify it from the title and artist below."
  }${known ? ` The user already set: ${known}.` : ''}

${search ? 'Identify the song, then use web search to confirm details about the best-known/original recording. ' : ''}The user asked you to work out ONLY these fields: ${want.join(', ')}. Respond with ONLY a JSON object (no prose, no code fence) containing exactly those keys:
${template}
Rules:
${want.map(rule).join('\n')}
When unsure, prefer "". Do not include any key that is not listed above.`;

  // Streamed rather than fetched whole. The answer is the same single JSON
  // object either way — what streaming buys is the ability to SEE the wait:
  // which searches ran and how much has been written. This is the slowest AI
  // action in Cue and the only one that searches, so it is the one where a
  // silent spinner is hardest to tell apart from a hang.
  const raw = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 1200,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    ...(search ? { tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: budget }] } : {}),
    // With no chart there's nothing to paste, so name the song instead — the
    // Messages API still needs a user turn.
    messages: [{ role: 'user', content: chart ? chart.slice(0, 8000) : `The song is: ${known}.` }],
  },
  // Write progress is counted, not estimated: the reply is a JSON object with a
  // known set of keys, so the keys that have appeared so far are exactly how far
  // through it is.
  ...jsonProgress(onStage, { count: countKeys(want), of: want.length, budget: search ? budget : 0 }));

  return validatedFill(extractJson(raw) || {}, want);
}

// What a field is allowed to come back as, whether the answer was searched for
// or read off the chart. Shared so the two tools can never disagree about it.
function validatedFill(j, want) {
  const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
  const tempo = str(j.tempo).match(/\d{2,3}/)?.[0] || '';       // integer BPM only
  const duration = DURATION_RE.test(str(j.duration)) ? str(j.duration) : '';
  const youtubeUrl = YT_RE.test(str(j.youtubeUrl)) ? str(j.youtubeUrl) : '';   // real YT link only
  // Everything the caller didn't ask for stays '' even if the model volunteered
  // it, so an unticked field can never reach the suggestions list.
  // timeSigOrEmpty, not normalizeTimeSig: an unparseable answer must come back
  // '' and drop out of the suggestions, never as a default-looking "4/4".
  const capo = (() => {
    const n = Math.trunc(Number(str(j.capo)));
    return Number.isFinite(n) && n > 0 && n <= MAX_CAPO ? String(n) : '';
  })();
  const all = { title: str(j.title), artist: str(j.artist), key: str(j.key), timeSig: timeSigOrEmpty(str(j.timeSig)), tempo, duration, youtubeUrl, capo };
  const out = {};
  for (const f of ALL_FILL) out[f] = want.includes(f) ? all[f] : '';
  return out;
}

// ── Read the details OUT of the chart ───────────────────────────────────────
// The other half of Fill in song details. Same answer shape, same review
// dialog — the difference is where the answer comes from.
//
// A chart pasted off a website arrives with its title, artist, often a link and
// a line or two of site furniture sitting above the music. Those are facts the
// song already contains, so there is nothing to look up: no web search, no
// search tokens, and an answer that is read rather than recalled. It costs well
// under a cent where a searching run costs tens of them, and it is the more
// accurate of the two whenever the text actually says.
//
// It also returns `remove`: the lines that are NOT part of the chart, verbatim.
// Cue finds those itself (utils/liftLines.js) and refuses any it cannot match or
// that looks musical — the model never gets to say "delete line 7".
const READ_RULES = {
  title:      '- title: the song\'s title, as the text gives it. Usually a heading above the chart.',
  artist:     '- artist: the performer, as the text gives it — a heading, a "by X" line, or similar.',
  key:        '- key: read the most likely key from the CHORDS (e.g. "G", "Em", "Bb"). Minor keys end in "m". This one is worked out from the music, not copied from the text.',
  timeSig:    '- timeSig: ONLY if the text states it (e.g. "6/8", "3/4"). Do not infer it from the music.',
  tempo:      '- tempo: ONLY if the text states a BPM, as a plain integer string. Do not estimate it.',
  duration:   '- duration: ONLY if the text states a length, as M:SS. Do not estimate it.',
  youtubeUrl: '- youtubeUrl: a YouTube watch URL appearing in the text, copied verbatim. "" if there is none.',
  capo:       '- capo: ONLY if the text says so — "capo 3", "Capo: 2nd fret", "{capo: 3}". The fret number alone, as a plain integer string. "" if the text does not mention a capo.',
};

export async function readSongDetails(text, model, fields = ALL_FILL, onStage, signal) {
  const chart = (text || '').trim();
  if (!chart) {
    const err = new Error('Nothing to read — the chart is empty.');
    err.code = 'empty';
    throw err;
  }
  const want = ALL_FILL.filter(f => fields.includes(f));
  if (want.length === 0) {
    const err = new Error('Nothing selected to read.');
    err.code = 'empty';
    throw err;
  }
  const template = `{${want.map(f => `"${f}": ""`).join(', ')}, "remove": []}`;

  const system = `You read ONE song's chord chart, pasted from a website, and pull out the details that are sitting IN the text. You do NOT look anything up and you do NOT use outside knowledge: every value comes from the text in front of you, or comes back "".

Work out ONLY these fields: ${want.join(', ')}. Respond with ONLY a JSON object (no prose, no code fence) with exactly these keys:
${template}
Rules:
${want.map(f => READ_RULES[f]).join('\n')}
- remove: the lines that are NOT part of the song — a title or artist heading, a URL, "Tabs by", ratings, view counts, navigation text, advertising. Copy each one VERBATIM as its own string.
- NEVER list a line that contains chords or lyrics. Section labels (Intro, Verse, Chorus), capo notes and performance notes are part of the song: leave them.
- A line you are unsure about is part of the song. Leave it.
- When unsure of a field, prefer "".`;

  const raw = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 2000,
    atomic: true,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: chart.slice(0, 8000) }],
  },
  // No search budget: there is nothing to search, which is the whole point.
  ...jsonProgress(onStage, { count: countKeys(want), of: want.length, budget: 0 }));

  const j = extractJson(raw) || {};
  return {
    ...validatedFill(j, want),
    remove: Array.isArray(j.remove) ? j.remove.filter(v => typeof v === 'string' && v.trim()) : [],
  };
}

// ── Chord shapes (fill the library's gaps) ──────────────────────────────────
// Given chord NAMES with no diagram, return playable voicings for the instrument
// as { name, frets: [ints] } (frets: 0 open, -1 muted, >0 fret). Length matches
// the tuning. Invalid/unplayable entries are dropped.
export async function chordShapesFor(names, { instrument = 'ukulele', tuning = ['G', 'C', 'E', 'A'], level, model, signal } = {}) {
  const list = [...new Set((names || []).map((n) => (n || '').trim()).filter(Boolean))];
  if (list.length === 0) return [];
  const n = tuning.length;

  const system = `You are a chord-library assistant for a ${instrument} app. The instrument has ${n} strings tuned ${tuning.join('-')} (as written below, that string order, low to high). ${levelLine(level)}
For each chord name given, provide ONE common, easy-to-play ${instrument} voicing near the nut. Respond with ONLY a JSON array (no prose, no code fence):
[{"name": "<chord name exactly as given>", "frets": [${tuning.map(() => 'n').join(', ')}]}]
- "frets" has exactly ${n} integers, one per string in the tuning order above: 0 = open string, a positive number = that fret, -1 = muted/not played.
- Prefer the easiest standard shape in a low position. Real, playable fingerings only — never invent an impossible shape.
- With ${n} strings you often have FEWER strings than an extended or altered chord has notes (11ths, 13ths, 7#5#9 and the like). That is normal and is NOT a reason to refuse: voice them as players actually do, dropping the least essential tones — the 5th first, then the root or 9th — while keeping what defines the chord (the 3rd, the 7th, and any named alteration).
- Omit a chord only if you truly cannot produce a playable approximation. Returning nothing for a chord a player could finger is a failure.`;

  const data = await callClaude({
    ...(model ? { model } : {}),
    max_tokens: 1500,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: `Chords: ${list.join(', ')}` }],
  });
  const arr = extractJson(textOf(data));
  if (!Array.isArray(arr)) return [];
  return arr.map((o) => {
    const name = typeof o?.name === 'string' ? o.name.trim() : '';
    const frets = Array.isArray(o?.frets) ? o.frets.map((f) => Number(f)) : null;
    if (!name || !frets || frets.length !== n) return null;
    if (frets.some((f) => !Number.isInteger(f) || f < -1 || f > 15)) return null;
    // The notes those frets really sound, against the name. A model once drew
    // an F for Gbdim7; a shape with a note not in the chord, or without the
    // note that makes it this chord, is dropped rather than drawn. A name the
    // formula table can't read is let through.
    if (shapeFitsChord(name, frets, tuning) === false) return null;
    return { name, frets };
  }).filter(Boolean);
}

// ── Alternate voicings (one chord, several ways to play it) ─────────────────
// The sibling of chordShapesFor, and deliberately its opposite: that one fills a
// GAP with the easiest shape near the nut, this one is for a chord you can
// already play and want to play differently — further up the neck, as a barre,
// in another inversion.
//
// `known` is every shape the library already holds for this name. It goes in the
// prompt so the model does not spend its answer re-deriving what you have, and
// the caller filters against it again afterwards — a prompt is a request, not a
// guarantee.
// The last thing the model said it was doing, as one short line.
//
// The summary arrives as a growing paragraph, and showing all of it in a caption
// under a progress bar would be a wall that reflows on every token. The most
// recent complete sentence is the useful part — it is what it is doing NOW.
export function latestThought(all) {
  const clean = (all || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const last = sentences[sentences.length - 1] || clean;
  return last.length > 110 ? `${last.slice(0, 107)}…` : last;
}

// The cap, named because the progress bar uses it as a denominator: the reply
// is asked for at most four voicings, so four is what the bar divides by.
const VOICING_MAX = 4;

export async function alternateVoicings(name, {
  instrument = 'ukulele', tuning = ['G', 'C', 'E', 'A'], known = [], model, onStage, onThinking, signal,
} = {}) {
  const chord = (name || '').trim();
  if (!chord) return [];
  const n = tuning.length;
  // Named so the answer is not spent handing back what the library holds. Worth
  // being careful with: if the shape already saved is the EASY one, excluding it
  // means everything offered is harder by definition — so this asks for other
  // standard shapes rather than for anything that merely differs.
  const haveLine = known.length
    ? `\nThe library already has these fingerings, so offer OTHER standard shapes instead of these: ${known.map((f) => `[${f.join(' ')}]`).join(', ')}. If this chord genuinely has no other shape worth playing, return fewer — or an empty array.`
    : '';

  // WHAT THIS PROMPT ASKS FOR, and what it used to ask for by mistake. The first
  // version led with variety — "spread them out", "different positions", "order
  // them from the lowest position upward" — and got exactly that: four exotic
  // inversions for E7#9 that nobody would finger, when Gemini and UkuChords both
  // returned the shapes players actually use. Variety was the wrong thing to put
  // first. A voicing you will not play is not an alternative to anything.
  //
  // So: RECALL BEFORE DERIVATION (the shapes in chord books, not shapes worked
  // out from intervals), EASIEST FIRST, and variety only among voicings that
  // earn their place. The level line is deliberately not in here any more: for
  // 'advanced' and 'pro' it says to suggest richer voicings, which on this tool
  // pushed against playability, and how hard a chord shape should be is a
  // property of the hand rather than of how much theory someone knows.
  const system = `You are a chord-library assistant for a ${instrument} app. The instrument has ${n} strings tuned ${tuning.join('-')} (that string order, low to high).
Give up to ${VOICING_MAX} ways to play ONE chord on this instrument. Respond with ONLY a JSON array (no prose, no code fence):
[{"frets": [${tuning.map(() => 'n').join(', ')}], "label": "<3-5 words>", "notes": ["<note per sounding string>"]}]
- "frets" has exactly ${n} integers, one per string in the tuning order above: 0 = open string, a positive number = that fret, -1 = muted/not played.
- "label" says what it is, as a player would: "open position", "easiest shape", "barre at 5th", "moveable shape".
- "notes" lists the note each SOUNDING string produces in this shape, in the same string order, skipping muted strings — e.g. ["G#","D","E","B"]. Work it out from the tuning and the fret numbers. This is cross-checked, so a shape whose notes do not match its frets is discarded.
- GIVE THE SHAPES PLAYERS ACTUALLY USE — the ones printed in chord books and taught for this chord on this instrument. Do not derive novel fingerings from the intervals when a standard one exists.
- EASIEST FIRST. Order them by how hard they are to fret, not by position on the neck. Prefer open strings, three fingers or fewer, and common grips. A barre or a stretch belongs in the list only when it is genuinely one of the standard shapes for this chord.
- Variety comes SECOND. Different positions are welcome among voicings that a player would use, but never return an awkward shape just to make the list longer or more varied.
- Every one must be playable by one hand: four fingers, no fret span wider than 4, no impossible stretches.
- With ${n} strings you often have FEWER strings than an extended or altered chord has notes (7#9, 13, 7b9 and the like). That is normal and is NOT a reason to refuse: voice them as players do, dropping the least essential tones — the 5th first, then the root — while keeping what defines the chord (the 3rd, the 7th, and the named alteration).
- A SIMPLER SUBSTITUTE IS ALLOWED, and is often what a player wants on ${n} strings — but it must say so. If the honest option is the plain 7th shape for an altered chord, give it and label it "E7 shape, #9 dropped" (naming the actual chord and what is missing). Never label a substitute as though it were the full chord.
- Quality over count. One good shape beats four with filler in them.${haveLine}`;

  // Streamed for the progress bar, not for the size of the reply: four voicings
  // is a short answer, but a dialog that shows nothing until it lands looks the
  // same whether it is working or wedged. `label` is the LAST key of each
  // object, so one more of them is one more voicing finished rather than one
  // started. This tool never searches, so the bar's search band is not reserved
  // and writing gets the whole length.
  // EFFORT, AND WHY THIS ONE IS NOT ON THE HOUSE `low`. Its sibling asks for the
  // easiest shape near the nut, which is common knowledge a model already holds.
  // This asks for voicings up the neck and in other inversions, which has to be
  // WORKED OUT: the chord's notes, where they fall in each position on this
  // tuning, and what one hand can hold. That is derivation, and derivation is
  // what effort buys, and on `low` Howard was escalating to the top model every
  // single time.
  //
  // `medium`, not `high` — high fixed the answers and then took long enough that
  // the wait became the complaint. Medium is where the other derivation tools
  // sit (set order, set time, transposing advice), which is the company this one
  // keeps. If the answers slip back, the lever to try next is the top model for
  // this one tool, not another notch of effort.
  //
  // MAX_TOKENS IS THE OTHER HALF, and was the more dangerous half. Thinking
  // tokens are spent from the same budget as the reply, so a 1200 ceiling could
  // be eaten by the thinking and cut the JSON off mid-array. extractJson cannot
  // parse a truncated array, so it returned null, which read as "no voicings
  // came back" — the model looking weak when it was the ceiling. Streaming is
  // already on, so a roomy ceiling costs nothing when it is not used.
  const raw = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 4000,
    atomic: true,
    signal,
    output_config: { effort: 'medium' },
    // Ask for the reasoning in readable form. This is the one tool whose thinking
    // phase is long enough to look like a fault, and the summary is what turns
    // half a minute of nothing into half a minute of visible work.
    thinking: { type: 'adaptive', display: 'summarized' },
    system,
    messages: [{ role: 'user', content: `Chord: ${chord}` }],
  }, ...jsonProgress(onStage, { count: countItems('label'), of: VOICING_MAX }),
     onThinking ? (all) => onThinking(latestThought(all)) : undefined);

  // A reply that arrived but would not parse is NOT an empty answer, and saying
  // so is the difference between "this chord has no other voicings" and "the
  // reply was cut off — try again". Conflating them is what sent Howard to the
  // stronger model, since the only visible difference was that retrying helped.
  const parsed = extractJson(raw);
  if (parsed == null && (raw || '').trim()) throw unreadableError('');
  return sanitizeVoicings(parsed, { name: chord, strings: n, known, tuning });
}

// WHAT THE MODEL SAYS vs WHAT A HAND CAN DO.
//
// Separate from the request, and exported, because this is the part with rules
// in it — the request is just a fetch. Everything here is checked rather than
// asked for in the prompt, because the prompt already asked, and a prompt is a
// request rather than a guarantee. Tested in scripts/voicingsCheck.mjs.
// Does this shape actually sound the notes the answer says it does?
//
// WHY ASK AND THEN CHECK. A model can name a chord's notes correctly and still
// hand back frets that do not produce them, and the frets are what gets drawn
// and played. Comparing the two catches exactly that, without this file needing
// to know what any chord symbol means: the tuning plus the fret numbers is
// arithmetic, and the answer's own note list is the claim being tested.
//
// Compared as PITCH CLASSES, never as spellings — G# and Ab are the same string
// stopped at the same fret, and insisting on one spelling would throw away
// correct shapes over notation.
function notesMatchFrets(claimed, frets, tuning) {
  if (!Array.isArray(claimed) || !claimed.length) return true;   // nothing claimed, nothing to contradict
  if (!Array.isArray(tuning) || tuning.length !== frets.length) return true;
  const actual = frets
    .map((f, i) => (f === -1 ? null : (notePitchClass(tuning[i]) + f) % 12))
    .filter((x) => x != null);
  const said = claimed.map(notePitchClass).filter((x) => x != null);
  if (said.length !== actual.length) return false;
  const key = (xs) => [...xs].sort((a, b) => a - b).join(',');
  return key(said) === key(actual);
}

export function sanitizeVoicings(arr, { name, strings, known = [], tuning = null } = {}) {
  if (!Array.isArray(arr)) return [];
  const haveKeys = new Set(known.map((f) => (f || []).join(',')));
  const seen = new Set();
  const out = [];
  for (const o of arr) {
    const frets = Array.isArray(o?.frets) ? o.frets.map((f) => Number(f)) : null;
    if (!frets || frets.length !== strings) continue;
    if (frets.some((f) => !Number.isInteger(f) || f < -1 || f > 15)) continue;
    // A shape with every string muted is not a voicing.
    if (frets.every((f) => f === -1)) continue;
    // Fret span, counting only STOPPED strings: open and muted strings cost the
    // hand nothing, so a shape with an open string and a note at the 5th fret is
    // easy, not a five-fret stretch. Four frets is the reach of four fingers.
    const stopped = frets.filter((f) => f > 0);
    if (stopped.length && Math.max(...stopped) - Math.min(...stopped) > 4) continue;
    const key = frets.join(',');
    if (haveKeys.has(key) || seen.has(key)) continue;   // already yours, or already listed
    seen.add(key);
    // The answer's own note list against what the frets really sound. A shape
    // that fails this is one the model mis-fingered — the notes it meant are not
    // the notes it drew — and drawing it anyway is how somebody ends up playing
    // a different chord and blaming their ear.
    if (tuning && !notesMatchFrets(o?.notes, frets, tuning)) continue;
    // And those notes against the CHORD: the check above only proves the model
    // read its own frets right. A labelled simpler shape may leave a note out;
    // it may not add one that isn't in the chord.
    if (tuning && shapeFitsChord(name, frets, tuning, { allowLacking: true }) === false) continue;
    const label = typeof o?.label === 'string' ? o.label.trim().slice(0, 40) : '';
    out.push({ name, frets, label });
  }
  return out.slice(0, 4);
}

// ── Setlist: suggested order ────────────────────────────────────────────────
// items: [{ title, artist, key, tempo }] in current order. Returns
// { order: [1-based permutation], summary }.
export async function suggestSetOrder(items, onStage, signal) {
  const n = (items || []).length;
  if (n === 0) return { order: [], summary: '' };
  const list = items.map((s, i) => {
    const meta = [s.key && `key ${s.key}`, s.tempo && `${s.tempo} bpm`].filter(Boolean).join(', ');
    return `${i + 1}. ${s.title || 'Untitled'}${s.artist ? ` — ${s.artist}` : ''}${meta ? ` (${meta})` : ''}`;
  }).join('\n');

  const system = `You are a setlist advisor for a live musician. Given a numbered list of songs (with key and tempo where known), propose a strong playing order: a confident opener, good energy flow and pacing, smooth key/tempo transitions, ballads well placed, and a satisfying closer.
Respond with ONLY a JSON object (no prose, no code fence):
{"order": [numbers], "summary": "1-2 sentences on the shape of the set"}
"order" must be a permutation of the song numbers 1..${n} — every number exactly once — in the new playing sequence.`;
  // Each number that arrives inside "order" is one song placed, and the set's
  // own length is the denominator — so this bar is exact, not capped.

  const raw = await streamClaude({
    max_tokens: 800,
    atomic: true,
    signal,
    output_config: { effort: 'medium' },
    system,
    messages: [{ role: 'user', content: list }],
  }, ...jsonProgress(onStage, { count: countOrder(), of: n }));
  const j = extractJson(raw) || {};
  let order = Array.isArray(j.order) ? j.order.map(Number).filter((x) => Number.isInteger(x) && x >= 1 && x <= n) : [];
  order = [...new Set(order)];
  if (order.length !== n) order = Array.from({ length: n }, (_, i) => i + 1); // not a full permutation → identity
  return { order, summary: typeof j.summary === 'string' ? j.summary.trim() : '' };
}

// ── Setlist: estimate set time ──────────────────────────────────────────────
// Reasons like a gigging musician: fills unknown song lengths, estimates gap
// (dead-air) time as a range, decides on a break and top/tail time, and gives
// practical notes. items: [{ n, title, artist, seconds }] (seconds 0 = unknown).
// Returns { songs:[{n,duration}], gapsLowMin, gapsHighMin, breakMin, topTailMin, notes }.
export async function estimateSetTime(items, onStage, signal) {
  const n = (items || []).length;
  if (n === 0) return null;
  const list = items.map((s) => {
    const dur = s.seconds > 0 ? mmss(s.seconds) : '?';
    return `${s.n}. ${s.title || 'Untitled'}${s.artist ? ` — ${s.artist}` : ''} [${dur}]`;
  }).join('\n');

  const system = `You estimate how long a live set will take, like an experienced gigging musician. You are given a numbered song list; each song shows its duration in [brackets], or [?] if unknown.
- For any [?] song, estimate a typical performance length.
- There are ${n} songs, so ${Math.max(0, n - 1)} gaps between them (tuning, page turns, a word about the song). Estimate the TOTAL gap time as a low–high minute range.
- Decide whether a break makes sense for a set this size and how many minutes it should be (0 if none).
- Add a few minutes to get started and finish up (top and tail).
Respond with ONLY a JSON object (no prose, no code fence):
{"songs":[{"n":<number>,"duration":"M:SS"}],"gapsLowMin":<int>,"gapsHighMin":<int>,"breakMin":<int>,"topTailMin":<int>,"notes":"2-3 short sentences of practical advice: where the time leverage is, break placement/length, pacing"}
"songs" must include ONLY the songs shown as [?]. All minute fields are integers.`;

  // The reply's six top-level fields, in the order the prompt asks for them.
  // Six real steps, and the last one (`notes`) is the prose, so the bar reaching
  // the end genuinely means the thinking is done.
  const TIME_KEYS = ['songs', 'gapsLowMin', 'gapsHighMin', 'breakMin', 'topTailMin', 'notes'];
  const raw = await streamClaude({
    max_tokens: 1200,
    atomic: true,
    signal,
    output_config: { effort: 'medium' },
    system,
    messages: [{ role: 'user', content: list }],
  }, ...jsonProgress(onStage, { count: countKeys(TIME_KEYS), of: TIME_KEYS.length }));
  const j = extractJson(raw) || {};
  const int = (v) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x >= 0 ? x : 0; };
  const songs = Array.isArray(j.songs)
    ? j.songs.map((o) => ({ n: Number(o?.n), duration: typeof o?.duration === 'string' && /^\d{1,2}:\d{2}$/.test(o.duration.trim()) ? o.duration.trim() : '' })).filter((o) => Number.isInteger(o.n) && o.duration)
    : [];
  const gapsLowMin = int(j.gapsLowMin);
  return {
    songs,
    gapsLowMin,
    gapsHighMin: Math.max(int(j.gapsHighMin), gapsLowMin),
    breakMin: int(j.breakMin),
    topTailMin: int(j.topTailMin),
    notes: typeof j.notes === 'string' ? j.notes.trim() : '',
  };
}

// How each playing level shapes the AI's tone. Fed into Q&A and transposing
// advice so the same question lands right for the player.
const LEVEL_GUIDE = {
  beginner: 'The player is a BEGINNER. Explain simply, avoid jargon (or define it), prefer easy open chords and simple options, and keep it encouraging.',
  intermediate: 'The player is INTERMEDIATE. Assume they know basic chords and terms; be practical and concise.',
  advanced: 'The player is ADVANCED. You can use standard theory terms freely and suggest richer voicings; keep it tight.',
  pro: 'The player is a PRO. Be terse and expert — assume full command of theory, no hand-holding.',
};
function levelLine(level) { return LEVEL_GUIDE[level] || LEVEL_GUIDE.intermediate; }

// ── Ask about music (Q&A) ───────────────────────────────────────────────────
// Free-form music question, optionally about the current song. Returns answer
// text. No web search — general musical knowledge, tailored to the player level.
export async function askMusic(question, ctx = {}, onText, model, signal) {
  if (!question || !question.trim()) {
    const err = new Error('Type a question first.');
    err.code = 'empty';
    throw err;
  }
  const { title, artist, key, tempo, timeSig, instrument, level, chart } = ctx;
  const songBits = [
    title && `Title: ${title}`,
    artist && `Artist: ${artist}`,
    key && `Key: ${key}`,
    tempo && `Tempo: ${tempo} BPM`,
    timeSig && `Time signature: ${timeSig}`,
    instrument && `Instrument: ${instrument}`,
  ].filter(Boolean).join(' · ');

  const system = `You are a knowledgeable, friendly music assistant inside a musician's chord/lyric app. Answer questions about playing, theory, chords, technique, songs and performance. ${levelLine(level)}
Stay on music; if asked something off-topic, gently steer back. Be concise — a few short paragraphs or a tight list, no preamble. Plain text (you may use "-" bullets); no Markdown headers or code fences.

For chord shapes / fingerings, answer in TEXT as fret numbers per string, one shape per line — for ukulele use string order g-C-E-A (e.g. "Dm9: 5 5 5 5"), for guitar six numbers low-to-high E-A-D-G-B-e with x for muted. Offer one or two common, easy shapes. NEVER draw ASCII chord diagrams, fretboard grids, or tab art — they render badly here and are slow; describe shapes in words/numbers only.

For a strumming (or picking) pattern, give it as TEXT: D = downstroke, U = upstroke, x = muted/chuck, - = rest, aligned under the beat counts and matched to the time signature. Example (4/4): "D - D U - U D U" over "1 & 2 & 3 & 4 &". Add one short line on the feel/tempo, and a simpler pattern if the player is a beginner. No tab art.${songBits ? `\n\nThe user is currently working on a song — use this only if the question relates to it:\n${songBits}${chart ? `\n\nChart:\n${chart.slice(0, 4000)}` : ''}` : ''}`;

  // Low effort so the first words appear fast — a chord-shape question otherwise
  // triggers a long silent "thinking" phase. Stream so the answer builds live in
  // the popup. `model` overrides the default (used by "Try again — smarter").
  //
  // THINKING IS NO LONGER TURNED OFF HERE. It used to send
  // `thinking: { type: 'disabled' }`, which Sonnet 5.5 rejects with a 400 — so
  // the one call in Cue that did that was also the one thing standing between us
  // and trying a newer model. Low effort is the supported way to ask for a quick
  // answer, and on current models it is also the better-behaved one: with
  // thinking off, a model can write a tool call into its visible text or leak
  // <thinking> tags into the reply.
  //
  // If this turns out too slow to type in front of, the supported way to switch
  // thinking off on Sonnet 5.5 is `{ type: 'between_tools' }` — effort high or
  // below, and no other field alongside it.
  return streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 1000,
    signal,
    output_config: { effort: 'low' },
    system,
    messages: [{ role: 'user', content: question.trim() }],
  }, onText);
}

// ── Transposing advice ──────────────────────────────────────────────────────
// Song- and instrument-aware key/capo guidance. Returns
// { summary, keys: [{key, why}], capo: [{fret, shapes, why}] }.
// `onProgress(fraction)` is optional. Unlike the two echo tools there is no
// input to measure against here, so the fraction counts the three top-level keys
// of the reply's known shape as each one appears. Coarse — three steps — but
// each step is a thing that really arrived, and the spinner beside it carries
// the time in between.
export async function transposeAdvice(ctx = {}, model, onProgress, signal) {
  const { title, artist, key, instrument, level, chart } = ctx;
  const inst = instrument || 'guitar';

  const system = `You give practical transposing and capo advice for a musician in a chord app. The player plays ${inst}. ${levelLine(level)}

Given the song and its chords, suggest the best keys to play it in (easier shapes for ${inst}, or better for a typical singing range) and useful capo positions. Respond with ONLY a JSON object (no prose, no code fence):
{"summary": "1-2 sentences of the headline advice",
 "keys": [{"key": "C", "why": "short reason"}],
 "capo": [{"fret": 3, "shapes": "G", "why": "short reason — play G-shape chords with a capo on 3 to sound in Bb"}]}
Rules:
- "key" values must be standard names (C, G, D, A, E, F, Bb, Eb, Am, Em, …); minor keys end in "m". Give 1-3 realistic options, best first. Omit the key the song is already in unless there's a reason to keep it.
- capo: 0-3 suggestions with fret (integer 1-9) and the chord SHAPES to play; [] if none help.
- Keep every "why" short. Ground it in the actual chords of THIS song.`;

  const userText = [
    title && `Song: ${title}${artist ? ` — ${artist}` : ''}`,
    key && `Current key: ${key}`,
    chart && `Chart:\n${chart.slice(0, 4000)}`,
  ].filter(Boolean).join('\n\n') || 'Advise on a song (no chart provided).';

  const ADVICE_KEYS = ['summary', 'keys', 'capo'];
  const raw = await streamClaude({
    ...(model ? { model } : {}),
    max_tokens: 1200,
    atomic: true,
    signal,
    output_config: { effort: 'medium' },
    system,
    messages: [{ role: 'user', content: userText }],
  }, onProgress ? (acc) => onProgress(ADVICE_KEYS.filter(k => acc.includes(`"${k}"`)).length / ADVICE_KEYS.length) : undefined);
  const j = extractJson(raw) || {};
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  return {
    summary: s(j.summary),
    keys: Array.isArray(j.keys) ? j.keys.filter(k => k && s(k.key)).map(k => ({ key: s(k.key), why: s(k.why) })).slice(0, 4) : [],
    capo: Array.isArray(j.capo) ? j.capo.filter(c => c && Number.isFinite(+c.fret)).map(c => ({ fret: +c.fret, shapes: s(c.shapes), why: s(c.why) })).slice(0, 4) : [],
  };
}
