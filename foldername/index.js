const crypto = require('crypto');
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function db(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOK}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const getTeam = async id => JSON.parse(await db('HGET', 'teams', String(id)) || 'null');
const save = t => db('HSET', 'teams', t.id, JSON.stringify(t));
const clean = (s, n = 60) => String(s || '').trim().slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, data) => res.status(code).json(data);
  try {
    if (!URL_ || !TOK || !process.env.ADMIN_PIN) return send(500, { error: 'Setup incomplete: add the Redis database and ADMIN_PIN in Vercel, then redeploy.' });
    if (req.method !== 'POST') return send(405, { error: 'POST only' });
    const b = req.body || {};

    // Public: a team opening its own ticket
    if (b.action === 'ticket') {
      const t = await getTeam(b.id);
      if (!t || t.token !== b.token) return send(404, { error: 'Ticket not found' });
      return send(200, { id: t.id, token: t.token, team: t.team, captain: t.captain });
    }

    const failKey = 'fail:' + String(req.headers['x-forwarded-for'] || '').split(',')[0];
    if (Number(await db('GET', failKey)) >= 10) return send(429, { error: 'Too many wrong PINs. Wait 10 minutes.' });
    if (b.pin !== process.env.ADMIN_PIN) {
      await db('INCR', failKey); await db('EXPIRE', failKey, 600);
      return send(401, { error: 'Wrong PIN' });
    }

    if (b.action === 'list') {
      const teams = (await db('HVALS', 'teams')).map(JSON.parse).sort((a, z) => a.id.localeCompare(z.id));
      return send(200, { teams });
    }
    if (b.action === 'register') {
      const team = clean(b.team), captain = clean(b.captain), phone = clean(b.phone, 15);
      const players = (b.players || []).map(p => clean(p)).filter(Boolean).slice(0, 12);
      if (!team || !captain || !/^\d{10}$/.test(phone)) return send(400, { error: 'Enter team name, captain and a 10-digit phone.' });
      if (players.length < 7) return send(400, { error: 'Enter at least 7 players.' });
      const all = (await db('HVALS', 'teams')).map(JSON.parse);
      if (all.some(t => t.team.toLowerCase() === team.toLowerCase())) return send(400, { error: 'This team name is already registered.' });
      const id = 'NKT8-' + String(await db('INCR', 'seq')).padStart(3, '0');
      const t = { id, token: crypto.randomBytes(8).toString('hex'), team, captain, phone,
        players: players.map(name => ({ name, verified: false })),
        amount: 400, mode: b.mode === 'UPI' ? 'UPI' : 'Cash', ref: clean(b.ref, 40),
        registered: new Date().toISOString(), checkedIn: null };
      await save(t);
      return send(200, { team: t });
    }

    const t = await getTeam(b.id);
    if (!t) return send(404, { error: 'Team not found' });
    if (b.action === 'scan') {
      if (b.token && b.token !== t.token) return send(400, { error: 'Invalid QR code' });
      return send(200, { team: t });
    }
    if (b.action === 'checkin') {
      if (t.checkedIn) return send(400, { error: 'Already checked in' });
      t.checkedIn = new Date().toISOString();
    } else if (b.action === 'verify') {
      if (!t.players[b.index]) return send(400, { error: 'Player not found' });
      t.players[b.index].verified = !!b.value;
    } else if (b.action === 'delete') {
      await db('HDEL', 'teams', t.id);
      return send(200, {});
    } else return send(400, { error: 'Unknown action' });
    await save(t);
    return send(200, { team: t });
  } catch (e) {
    console.error(e);
    send(500, { error: 'Server error. Check the Vercel logs.' });
  }
};

