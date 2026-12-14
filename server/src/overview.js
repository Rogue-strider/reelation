// Builds the big map: which movies connect, why, and where each one sits.
import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import noverlap from "graphology-layout-noverlap";

const LINKS_PER_MOVIE = 3; // keeps the map readable
const SPACING = 220; // typical room per movie in the layout

export function findEdges(movies) {
  const byId = new Map(movies.map((m) => [m.id, m]));

  // inverted index: "actor X" -> ids of the movies that have them
  const index = new Map();
  const add = (type, name, weight, id) => {
    const key = `${type}:${name}`;
    if (!index.has(key)) index.set(key, { type, name, weight, ids: new Set() });
    index.get(key).ids.add(id);
  };
  for (const m of movies) {
    m.directors.forEach((n) => add("director", n, 2, m.id));
    m.cast.forEach((n) => add("actor", n, 0.6, m.id));
    m.keywords.forEach((n) => add("theme", n, 0.7, m.id));
  }

  const pairs = new Map(movies.map((m) => [m.id, new Map()]));
  const link = (a, b, type, label, weight) => {
    const p = pairs.get(a).get(b) ?? { score: 0, reasons: [], type, best: 0 };
    p.score += weight;
    p.reasons.push(label);
    if (weight > p.best) Object.assign(p, { best: weight, type });
    pairs.get(a).set(b, p);
  };

  for (const m of movies) {
    for (const r of m.recommended) {
      if (r !== m.id && byId.has(r)) {
        link(m.id, r, "recommended", "Recommended by TMDB", 3);
        link(r, m.id, "recommended", "Recommended by TMDB", 3);
      }
    }
  }
  const label = { director: "Director", actor: "Actor", theme: "Theme" };
  for (const { type, name, weight, ids } of index.values()) {
    if (ids.size < 2 || ids.size > 80) continue; // very common themes say little
    for (const a of ids) for (const b of ids) {
      if (a !== b) link(a, b, type, `${label[type]}: ${name}`, weight);
    }
  }

  const edges = new Map();
  for (const [a, others] of pairs) {
    [...others].sort((x, y) => y[1].score - x[1].score).slice(0, LINKS_PER_MOVIE)
      .forEach(([b, p]) => {
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        edges.set(key, { id: key, from: a, to: b, type: p.type, why: [...new Set(p.reasons)].slice(0, 4) });
      });
  }
  return [...edges.values()];
}

export function buildOverview(movies) {
  const edges = findEdges(movies);
  const graph = new Graph({ type: "undirected" });
  movies.forEach((m, i) => {
    const angle = i * 2.399963, radius = 10 * Math.sqrt(i + 1); // even, repeatable start
    graph.addNode(m.id, { x: radius * Math.cos(angle), y: radius * Math.sin(angle), size: 6 });
  });
  edges.forEach((e) => { if (!graph.hasEdge(e.from, e.to)) graph.addEdge(e.from, e.to); });

  if (graph.order > 1) {
    forceAtlas2.assign(graph, {
      iterations: 250,
      settings: { ...forceAtlas2.inferSettings(graph), barnesHutOptimize: true },
    });
    noverlap.assign(graph, { maxIterations: 100, settings: { margin: 4, ratio: 1.2 } });
  }

  // spread the result out, then push apart any movies that still crowd each other
  const xs = movies.map((m) => graph.getNodeAttribute(m.id, "x"));
  const ys = movies.map((m) => graph.getNodeAttribute(m.id, "y"));
  const width = Math.max(...xs) - Math.min(...xs) || 1;
  const height = Math.max(...ys) - Math.min(...ys) || 1;
  const scale = (SPACING * Math.sqrt(movies.length)) / Math.sqrt(width * height);
  movies.forEach((m) => graph.updateNodeAttributes(m.id, (a) =>
    ({ ...a, x: a.x * scale, y: a.y * scale, size: SPACING * 0.3 })));
  if (graph.order > 1) noverlap.assign(graph, { maxIterations: 200, settings: { margin: SPACING * 0.1, ratio: 1 } });

  return {
    movies: movies.map(({ recommended, keywords, loaded, version, ...m }, i) => ({
      ...m, keywords: keywords.slice(0, 8), x: Math.round(graph.getNodeAttribute(m.id, "x")), y: Math.round(graph.getNodeAttribute(m.id, "y")),
    })),
    edges,
  };
}
