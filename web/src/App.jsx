import { useCallback, useEffect, useRef, useState } from "react";
import GraphView from "./GraphView.jsx";
import Details from "./Details.jsx";
import { buildGraph, mergeRelated, GENRE_COLORS } from "./graphData.js";

async function getJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

export default function App() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [graph, setGraph] = useState(null);
  const [selected, setSelected] = useState(null); // { id, movie, related }
  const [hover, setHover] = useState(null);
  const [status, setStatus] = useState("Loading the movie map...");
  const view = useRef(null);
  const graphRef = useRef(null);
  const latest = useRef(0);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/overview")
      .then((data) => {
        if (cancelled) return;
        const built = buildGraph(data);
        graphRef.current = built;
        setGraph(built);
        setStatus(`${built.order} of ${data.total} saved movies · ${built.size} connections`);
      })
      .catch((e) => !cancelled && setStatus(e.message));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (query.trim().length < 2) return setResults([]);
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      getJson(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then(setResults)
        .catch((e) => { if (e.name !== "AbortError") setStatus(e.message); });
    }, 300);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [query]);

  const select = useCallback(async (id) => {
    const mine = ++latest.current;
    const g = graphRef.current;
    setResults([]); setQuery(""); setHover(null);
    if (id === null || !g) return setSelected(null);

    // jump straight there if it is already on the map, then fetch its related movies
    const existing = g.hasNode(String(id)) ? g.getNodeAttribute(String(id), "movie") : null;
    if (existing) { setSelected({ id, movie: existing, related: [] }); view.current.focus(id); }
    setStatus("Finding related movies...");
    try {
      const data = await getJson(`/api/graph/${id}?limit=20`);
      if (mine !== latest.current) return;
      mergeRelated(g, data);
      setSelected({ id, movie: data.seed, related: data.picks });
      setStatus(`${g.order} movies, ${g.size} connections`);
      view.current.refresh();
      requestAnimationFrame(() => view.current?.focus(id));
    } catch (e) {
      if (mine === latest.current) setStatus(e.message);
    }
  }, []);

  return (
    <>
      <header>
        <h1>Reelation</h1>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search any movie" />
        <span className="status">{status}</span>
      </header>
      {results.length > 0 && (
        <ul className="results">
          {results.map((m) => <li key={m.id}><button onClick={() => select(m.id)}>{m.title} ({m.year})</button></li>)}
        </ul>
      )}
      <main>
        {graph && <GraphView ref={view} graph={graph} selected={selected} onSelect={select} onHover={setHover} />}
        {hover && (
          <div className="card">
            <b>{hover.title} ({hover.year})</b>
            <div>⭐ {hover.votes ? `${hover.rating}/10` : "Not rated"} · {hover.genres.join(", ")}</div>
            <div>{hover.directors.join(", ")}</div>
            {hover.why && <div className="why">{hover.why}</div>}
          </div>
        )}
        <div className="controls">
          <button onClick={() => view.current?.zoom(0.6)} aria-label="Zoom in">+</button>
          <button onClick={() => view.current?.zoom(1.6)} aria-label="Zoom out">−</button>
          <button onClick={() => { select(null); view.current?.reset(); }}>Show all</button>
        </div>
        <div className="legend">{Object.entries(GENRE_COLORS).map(([name, c]) => <span key={name}><i style={{ background: c }} />{name}</span>)}</div>
        {selected && <Details movie={selected.movie} related={selected.related} onPick={select} onClose={() => select(null)} />}
      </main>
      <footer>Scroll to move · Ctrl + scroll to zoom · Hover a line to see the link. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
    </>
  );
}
