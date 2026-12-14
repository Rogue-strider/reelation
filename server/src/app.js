import express from "express";
import { buildOverview } from "./overview.js";

export function createApp({ tmdb, workflow, db, staticDir }) {
  const app = express();
  const maxNodes = Number(process.env.OVERVIEW_LIMIT) || 1500;
  let cached; // the layout is slow to compute, so reuse it until the data changes

  app.get("/api/overview", async (req, res) => {
    const include = String(req.query.include ?? "") //?? means nullish coalescing operator it uses right hand value only when left hand value is null or undefined
      .split(",")
      .map(Number)
      .filter((n) => Number.isSafeInteger(n) && n > 0)
      .slice(0, 40);
    const total = await db.countMovies();
    const key = `${total}:${include.join(",")}`;
    if (cached?.key !== key) {
      cached = { key, body: { total, ...buildOverview(await db.allMovies(maxNodes, include)) } };
    }
    res.json(cached.body);
  });

  app.get("/api/search", async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    if (!q) return res.json([]);
    const { results } = await tmdb("/search/movie", { query: q });
    res.json(results.sort((a, b) => b.popularity - a.popularity).slice(0, 8)
      .map((m) => ({ id: m.id, title: m.title, year: m.release_date?.slice(0, 4) || "TBA" })));
  });

  app.get("/api/graph/:id", async (req, res) => {
    const movieId = Number(req.params.id);
    const limit = Math.min(Math.max(Number(req.query.limit) || 15, 5), 30);
    if (!Number.isSafeInteger(movieId) || movieId <= 0) return res.status(400).json({ error: "Bad movie id" });
    const { seed, picks } = await workflow.invoke({ movieId, limit });
    res.json({ seed, picks });
  });

  if (staticDir) app.use(express.static(staticDir));

  app.use((err, _req, res, _next) => {
    console.error(err.message);
    res.status(err.status === 404 ? 404 : 500).json({ error: "Could not load movies. Please try again." });
  });
  return app;
}
