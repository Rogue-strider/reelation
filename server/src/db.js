import neo4j from "neo4j-driver";

const driver = neo4j.driver(
  process.env.NEO4J_URI ?? "bolt://localhost:7687",
  neo4j.auth.basic("neo4j", process.env.NEO4J_PASSWORD ?? "changeme123"),
  { disableLosslessIntegers: true },
);

export async function run(query, params = {}) {
  const { records } = await driver.executeQuery(query, params);
  return records.map((r) => r.toObject());
}

export const close = () => driver.close();

export async function setupSchema() {
  for (const [label, prop] of [
    ["Movie", "id"],
    ["Person", "id"],
    ["Genre", "name"],
    ["Keyword", "name"],
  ]) {
    await run(
      `CREATE CONSTRAINT IF NOT EXISTS FOR (n:${label}) REQUIRE n.${prop} IS UNIQUE`,
    );
  }
}

// "loaded" marks movies with full details; others are stubs known only by id
export async function saveMovie(m) {
  const { genres, keywords, cast, directors, recommended, ...props } = m;
  await run(
    `MERGE (m:Movie {id: $props.id}) SET m += $props, m.loaded = true
     FOREACH (n IN $genres | MERGE (g:Genre {name: n}) MERGE (m)-[:IN_GENRE]->(g))
     FOREACH (n IN $keywords | MERGE (k:Keyword {name: n}) MERGE (m)-[:HAS_KEYWORD]->(k))
     FOREACH (p IN $cast | MERGE (a:Person {id: p.id}) SET a.name = p.name MERGE (a)-[:ACTED_IN]->(m))
     FOREACH (p IN $directors | MERGE (d:Person {id: p.id}) SET d.name = p.name MERGE (d)-[:DIRECTED]->(m))
     FOREACH (i IN $recommended | MERGE (r:Movie {id: i}) MERGE (m)-[:RECOMMENDS]->(r))`,
    { props, genres, keywords, cast, directors, recommended },
  );
}

export async function missing(ids) {
  const rows = await run(
    `UNWIND $ids AS id OPTIONAL MATCH (m:Movie {id: id})
     WITH id, m WHERE m IS NULL OR m.loaded IS NULL OR coalesce(m.version, 1) < 2 RETURN id`,
    { ids },
  );
  return rows.map((r) => r.id);
}

const DETAILS = `m {.id, .title, .year, .rating, .votes, .runtime, .overview, .poster,
  .tagline, .released, .language, .countries, .studios, .budget, .revenue, .trailer,
  keywords:  [(m)-[:HAS_KEYWORD]->(k) | k.name],
  genres:    [(m)-[:IN_GENRE]->(g) | g.name],
  directors: [(p)-[:DIRECTED]->(m) | p.name],
  cast:      [(p)-[:ACTED_IN]->(m) | p.name]}`;

export async function getMovie(id) {
  const [row] = await run(
    `MATCH (m:Movie {id: $id}) RETURN ${DETAILS} AS movie`,
    { id },
  );
  return row?.movie;
}

// The graph part: walk out from the seed and score every movie it connects to
export async function similar(id, limit) {
  return run(
    `MATCH (s:Movie {id: $id})
     CALL (s) {
       MATCH (s)-[:RECOMMENDS]->(m) RETURN m, 3.0 AS w, null AS why
       UNION ALL
       MATCH (s)<-[:DIRECTED]-(p)-[:DIRECTED]->(m) RETURN m, 2.0 AS w, 'Director: ' + p.name AS why
       UNION ALL
       MATCH (s)<-[:ACTED_IN]-(p)-[:ACTED_IN]->(m) RETURN m, 0.6 AS w, 'Actor: ' + p.name AS why
       UNION ALL
       MATCH (s)-[:HAS_KEYWORD]->(k)<-[:HAS_KEYWORD]-(m)
       WHERE COUNT { (k)<-[:HAS_KEYWORD]-() } < 3000
       RETURN m, 0.7 AS w, 'Theme: ' + k.name AS why
     }
     WITH s, m, sum(w) AS links, collect(DISTINCT why)[..3] AS reasons
     WHERE m <> s AND m.loaded
     WITH m, reasons, links
       + 0.5 * COUNT { (s)-[:IN_GENRE]->()<-[:IN_GENRE]-(m) }
       + CASE WHEN m.votes > 100 THEN m.rating / 10 ELSE 0 END AS score
     ORDER BY score DESC LIMIT toInteger($limit)
     RETURN ${DETAILS} AS movie, score, reasons`,
    { id, limit },
  );
}

export async function countMovies() {
  const [row] = await run(
    `MATCH (m:Movie) WHERE m.loaded RETURN count(m) AS n`,
  );
  return row.n;
}

// Everything the big map needs, in one query. Movies in "include" are always kept.
export async function allMovies(limit, include = []) {
  const rows = await run(
    `MATCH (m:Movie) WHERE m.loaded AND m.title IS NOT NULL
     WITH m ORDER BY CASE WHEN m.id IN $include THEN 1 ELSE 0 END DESC, m.votes DESC
     LIMIT toInteger($limit)
     RETURN m {.*,
       genres:      [(m)-[:IN_GENRE]->(g) | g.name],
       keywords:    [(m)-[:HAS_KEYWORD]->(k) | k.name],
       directors:   [(p)-[:DIRECTED]->(m) | p.name],
       cast:        [(p)-[:ACTED_IN]->(m) | p.name],
       recommended: [(m)-[:RECOMMENDS]->(r) | r.id]} AS movie`,
    { limit, include },
  );
  return rows.map((r) => r.movie);
}
