// A stand-in for Google sign-in and Google Drive: the few calls Cue makes
// (src/lib/drive.js), kept in memory. Used by driveCheck.mjs, and by hand to try
// the Drive backup on localhost without a Google account:
//
//   node scripts/driveStandIn.mjs
//   VITE_GOOGLE_CLIENT_ID=x VITE_DRIVE_STAND_IN=http://localhost:5199 npm run dev
import { createServer } from 'node:http';

export function standIn() {
  const files = new Map(), uploads = new Map(), calls = [];
  let n = 0, clock = Date.parse('2026-12-26T12:00:00Z');
  const ctl = { files, calls, failNext: null, quietNo: false, sub: 'howard', advance: (ms) => { clock += ms; } };
  const add = (meta, body) => {
    clock += 1000;
    const f = { id: `f${++n}`, createdTime: new Date(clock).toISOString(), trashed: false, ...meta, body };
    files.set(f.id, f);
    return f;
  };
  // As Google has it: whatever is in a trashed folder is trashed with it.
  const gone = (f) => !!f && (f.trashed || (f.parents || []).some(id => gone(files.get(id))));
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c)).on('end', async () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url, `http://${req.headers.host}`);
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, Authorization, Content-Type, X-Upload-Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH', 'Access-Control-Expose-Headers': 'Location' };
      const send = (code, data, type = 'application/json') => { res.writeHead(code, { ...cors, 'Content-Type': type }); res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data)); };
      if (req.method === 'OPTIONS') return send(200, {});
      const p = url.pathname, q = url.searchParams;
      if (p === '/generate_204') { res.writeHead(204, cors); return res.end(); }
      if (p === '/auth') {
        const no = ctl.quietNo && q.get('prompt') === 'none';
        const back = new URLSearchParams(no ? { state: q.get('state'), error: 'interaction_required' }
          : { state: q.get('state'), access_token: `tok${++n}`, expires_in: '3599', scope: q.get('scope') });
        res.writeHead(302, { Location: `${q.get('redirect_uri')}#${back}` });
        return res.end();
      }
      calls.push(`${req.method} ${p}`);
      if (ctl.failNext?.test(`${req.method} ${p}`)) { ctl.failNext = null; return send(500, { error: { message: 'stand-in failure' } }); }
      if (!/^Bearer tok/.test(req.headers.authorization || '')) return send(401, { error: { message: 'no' } });
      if (p === '/oauth2/v3/userinfo') return send(200, { sub: ctl.sub });
      if (p === '/drive/v3/files' && req.method === 'GET') {
        const kind = /value='([^']+)'/.exec(q.get('q'))[1];
        return send(200, { files: [...files.values()].filter(f => (!gone(f) || !q.get('q').includes('trashed')) && f.appProperties?.cue === kind).reverse().map(({ body: _b, ...f }) => f) });
      }
      if (p === '/drive/v3/files') return send(200, add(JSON.parse(body)));
      if (p === '/upload/drive/v3/files') {
        const meta = JSON.parse(body);
        // Held up on the way, for two devices saving at once.
        if (ctl.hold?.(meta)) await ctl.held;
        if (!files.get(meta.parents?.[0])) return send(404, { error: { message: 'no such folder' } });
        const id = `u${++n}`;
        uploads.set(id, meta);
        res.writeHead(200, { ...cors, Location: `http://${req.headers.host}/sent/${id}` });
        return res.end();
      }
      if (p.startsWith('/sent/')) { const { body: _b, ...f } = add(uploads.get(p.slice(6)), body); return send(200, f); }
      const f = files.get(p.split('/').pop());
      if (!f) return send(404, { error: { message: 'gone' } });
      if (req.method === 'PATCH') { Object.assign(f, JSON.parse(body)); return send(200, { id: f.id }); }
      if (q.get('alt') !== 'media') return send(200, { id: f.id, trashed: gone(f) });
      // Half a file, and then nothing (the device was paused) or a cut connection.
      if (ctl.half?.(f)) {
        ctl.halves = (ctl.halves || 0) + 1;
        res.writeHead(200, { ...cors, 'Content-Type': f.mimeType, 'Content-Length': f.body.length });
        res.write(f.body.subarray(0, 3));
        if (ctl.cut) setTimeout(() => res.destroy(), 50);
        return undefined;
      }
      return send(200, f.body, f.mimeType);
    });
  });
  return { ...ctl, ctl, server };
}

if (process.argv[1]?.endsWith('driveStandIn.mjs')) {
  standIn().server.listen(5199, 'localhost', () => console.log('Stand-in Google Drive on http://localhost:5199'));
}
