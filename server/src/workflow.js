import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { GoogleGenAI } from "@google/genai";

const State = Annotation.Root({
  movieId: Annotation(),
  limit: Annotation(),
  seed: Annotation(),
  picks: Annotation(),
});

export async function mapPool(items, size, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

export function buildWorkflow({ db, movieDetails }) {
  const reasonCache = new Map();

  // Anything not yet in Neo4j is fetched on demand, so every TMDB movie works
  async function load(ids) {
    await mapPool(await db.missing(ids), 8, async (id) => {
      try { await db.saveMovie(await movieDetails(id)); }
      catch (e) { if (e.status !== 404) throw e; }
    });
  }

  async function fetchSeed({ movieId }) {
    // refetch the seed every time so its recommendations are always present
    const fresh = await movieDetails(movieId);
    await db.saveMovie(fresh);
    return { seed: fresh };
  }

  async function expand({ seed }) {
    await load(seed.recommended.slice(0, 20));
    return {};
  }

  async function rank({ movieId, limit }) {
    const rows = await db.similar(movieId, limit);
    return {
      seed: await db.getMovie(movieId),
      picks: rows.map((r) => ({
        ...r.movie, score: r.score,
        why: r.reasons.join(". ") || "Often suggested to viewers of this film",
      })),
    };
  }

  async function explain({ seed, picks }) {
    if (!process.env.GEMINI_API_KEY || !picks.length) return {};
    const key = `${seed.id}:${picks.map((p) => p.id).join(",")}`;
    try {
      if (!reasonCache.has(key)) {
        const brief = ({ id, title, genres, overview }) => ({ id, title, genres, overview });
        const res = await new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }).models.generateContent({
          model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
          contents: "For each movie in PICKS, write one sentence (max 20 words) on why a fan of SEED might like it. " +
            "Use only the data given. Reply as a JSON object mapping id to sentence.\n" +
            `SEED: ${JSON.stringify(brief(seed))}\nPICKS: ${JSON.stringify(picks.map(brief))}`,
          config: { responseMimeType: "application/json" },
        });
        reasonCache.set(key, JSON.parse(res.text));
      }
      const reasons = reasonCache.get(key);
      return { picks: picks.map((p) => ({ ...p, why: reasons[p.id] ?? p.why })) };
    } catch (e) {
      console.warn("AI explanations skipped:", e.message);
      return {};
    }
  }

  return new StateGraph(State)
    .addNode("fetchSeed", fetchSeed)
    .addNode("expand", expand)
    .addNode("rank", rank)
    .addNode("explain", explain)
    .addEdge(START, "fetchSeed")
    .addEdge("fetchSeed", "expand")
    .addEdge("expand", "rank")
    .addEdge("rank", "explain")
    .addEdge("explain", END)
    .compile();
}
