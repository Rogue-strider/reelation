import Graph from "graphology";

export const GENRE_COLORS = {
  Action: "#ff6b6b", Adventure: "#ffa94d", Animation: "#ffd43b", Comedy: "#a9e34b", Crime: "#868e96",
  Drama: "#4dabf7", Family: "#63e6be", Fantasy: "#b197fc", Horror: "#e64980", Romance: "#faa2c1",
  "Science Fiction": "#3bc9db", Thriller: "#9775fa",
};
export const colorOf = (m) => GENRE_COLORS[m.genres?.[0]] ?? "#adb5bd";

function attributes(m, position) {
  return {
    ...position,
    label: `${m.title} (${m.year})`,
    size: 2 + Math.min(Math.log10((m.votes || 0) + 1), 4) * 0.8,
    color: colorOf(m),
    ...(m.poster && { type: "image", image: m.poster.replace("/w342", "/w185") }),
    movie: m,
  };
}

export function addEdge(graph, source, target, why) {
  const a = String(source), b = String(target);
  if (a === b || !graph.hasNode(a) || !graph.hasNode(b) || graph.hasEdge(a, b)) return;
  graph.addEdge(a, b, { why: why.join(" · "), size: 1, color: "#2f3447" });
}

// The server has already worked out the links and where each movie sits
export function buildGraph({ movies, edges }) {
  const graph = new Graph({ type: "undirected" });
  for (const m of movies) graph.addNode(String(m.id), attributes(m, { x: m.x, y: m.y }));
  for (const e of edges) addEdge(graph, e.from, e.to, e.why);
  return graph;
}

// Adds a searched movie and its related movies to the graph that is already on screen
export function mergeRelated(graph, { seed, picks }) {
  const xs = graph.mapNodes((_, a) => a.x);
  const span = xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 200;
  const id = String(seed.id);
  if (!graph.hasNode(id)) {
    // place it in the middle of the related movies that are already there
    const known = picks.filter((p) => graph.hasNode(String(p.id))).map((p) => graph.getNodeAttributes(String(p.id)));
    const mean = (k) => known.length ? known.reduce((s, n) => s + n[k], 0) / known.length : 0;
    graph.addNode(id, attributes(seed, { x: mean("x"), y: mean("y") }));
  }
  graph.mergeNodeAttributes(id, { movie: seed });
  const { x, y } = graph.getNodeAttributes(id);
  picks.forEach((p, i) => {
    const key = String(p.id);
    if (!graph.hasNode(key)) {
      const angle = (2 * Math.PI * i) / picks.length;
      graph.addNode(key, attributes(p, { x: x + span * 0.05 * Math.cos(angle), y: y + span * 0.05 * Math.sin(angle) }));
    } else graph.mergeNodeAttributes(key, { movie: p });
    addEdge(graph, id, key, [p.why]);
  });
}
