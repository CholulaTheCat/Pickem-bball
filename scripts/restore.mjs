// Restore players and picks from a backup made by the "Backup picks" workflow
// (or any saved /api/state response).
//
//   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... node scripts/restore.mjs picks.json [--dry-run]
//
// Adds missing players and writes every pick/note. Existing entries for the same
// player and team are overwritten with the backup's version.
import { readFile } from 'node:fs/promises';

const [file, flag] = process.argv.slice(2);
const dryRun = flag === '--dry-run';
if (!file) {
  console.error('Usage: node scripts/restore.mjs <backup.json> [--dry-run]');
  process.exit(1);
}

const backup = JSON.parse(await readFile(file, 'utf8'));
const players = backup.players || [];
const picks = backup.picks || {};
const entries = Object.entries(picks).flatMap(([player, teams]) =>
  Object.entries(teams).map(([team, entry]) => [player, team, entry]));

console.log(`Backup: ${players.length} players, ${entries.filter(([, , e]) => e?.pick).length} picks, ${entries.filter(([, , e]) => e?.note).length} notes`);
if (dryRun) {
  console.log('Dry run: nothing written.');
  process.exit(0);
}

const { getPlayers, addPlayer, setPick, usingRedis, dbHost } = await import('../lib/store.js');
if (!usingRedis) {
  console.error('No database configured (set UPSTASH_REDIS_REST_URL/TOKEN or KV_REST_API_URL/TOKEN).');
  process.exit(1);
}
console.log(`Writing to ${dbHost}…`);
const existing = await getPlayers();
for (const p of players) if (!existing.includes(p)) await addPlayer(p);
for (const [player, team, entry] of entries) await setPick(player, team, entry);
console.log('Restore complete.');
