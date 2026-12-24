import { TEAMS } from '../public/shared/teams.js';
import { getPlayers, getAllPicks, usingRedis } from '../lib/store.js';
import { lockAt, send } from '../lib/http.js';

/** A short, secret-free explanation of a storage failure for the page banner. */
export function describeStoreError(err) {
  const msg = String(err?.message || err || '');
  if (/max .*(requests|commands).*limit|limit exceeded|quota/i.test(msg)) return 'Database monthly request limit reached';
  if (/unauthori[sz]ed|WRONGPASS|invalid token|NOPERM|401|403/i.test(msg)) return 'Database credentials were rejected';
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|fetch failed|getaddrinfo|404/i.test(msg)) return 'Database not reachable (it may have been archived or deleted)';
  return 'Database error';
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  try {
    const [players, picks] = await Promise.all([getPlayers(), getAllPicks()]);
    // Let Vercel's edge share one database read across viewers for a few seconds.
    res.setHeader('Cache-Control', usingRedis ? 's-maxage=15, stale-while-revalidate=45' : 'no-store');
    send(res, 200, {
      teams: TEAMS,
      players,
      picks,
      lockAt: lockAt().toISOString(),
      now: new Date().toISOString(),
      persistent: usingRedis,
    });
  } catch (err) {
    console.error(err);
    res.setHeader('Cache-Control', 'no-store');
    send(res, 500, { error: 'Could not load picks', reason: describeStoreError(err) });
  }
}
