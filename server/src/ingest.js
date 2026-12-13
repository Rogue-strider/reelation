// Bulk load from TMDB's daily ID export. Safe to stop and rerun: loaded movies are skipped.
// Usage: npm run ingest -- 5000     (most popular 5000; use "all" for everything)
import readline from "node:readline";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import * as db from "./db.js";
import { movieDetails } from "./tmdb.js";
import { mapPool } from "./workflow.js";

const arg = process.argv[2] ?? "5000";
const limit = arg === "all" ? Infinity : Number(arg);
if (!(limit > 0)) throw new Error('Pass a number or "all"');

async function exportStream() {
  for (let back = 1; back <= 3; back++) {
    const d = new Date(Date.now() - back * 86400000);
    const stamp = [d.getUTCMonth() + 1, d.getUTCDate()].map((n) => String(n).padStart(2, "0")).join("_");
    const res = await fetch(`https://files.tmdb.org/p/exports/movie_ids_${stamp}_${d.getUTCFullYear()}.json.gz`);
    if (res.ok) return Readable.fromWeb(res.body).pipe(createGunzip());
  }
  throw new Error("No TMDB export found for the last 3 days");
}

const all = [];
for await (const line of readline.createInterface({ input: await exportStream() })) {
  if (!line) continue;
  const m = JSON.parse(line);
  if (!m.adult && !m.video) all.push(m);
}
all.sort((a, b) => b.popularity - a.popularity);
const ids = all.slice(0, limit).map((m) => m.id);

await db.setupSchema();
let done = 0, failed = 0;
for (let i = 0; i < ids.length; i += 1000) {
  const batch = ids.slice(i, i + 1000);
  const todo = await db.missing(batch);
  done += batch.length - todo.length;
  await mapPool(todo, 10, async (id) => {
    try { await db.saveMovie(await movieDetails(id)); }
    catch (e) { failed++; console.warn(`movie ${id}: ${e.message}`); }
    if (++done % 100 === 0) console.log(`${done}/${ids.length}`);
  });
}
console.log(`Finished. ${done} processed, ${failed} failed.`);
await db.close();
