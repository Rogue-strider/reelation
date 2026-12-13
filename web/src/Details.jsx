const money = (n) => (n ? `$${(n / 1e6).toFixed(1)}M` : null);
const list = (a) => (a?.length ? a.join(", ") : null);

export default function Details({ movie, related, onPick, onClose }) {
  const facts = [
    ["Released", movie.released], ["Genre", list(movie.genres)], ["Director", list(movie.directors)],
    ["Language", movie.language?.toUpperCase()], ["Country", list(movie.countries)],
    ["Studios", list(movie.studios)], ["Budget", money(movie.budget)], ["Box office", money(movie.revenue)],
  ].filter(([, value]) => value);

  return (
    <aside className="panel">
      <button className="close" onClick={onClose} aria-label="Close">×</button>
      {movie.poster && <img className="poster" src={movie.poster} alt="" />}
      <h2>{movie.title} <small>({movie.year})</small></h2>
      {movie.tagline && <p className="tagline">{movie.tagline}</p>}
      <p>⭐ {movie.votes ? `${movie.rating}/10 (${movie.votes.toLocaleString()} votes)` : "Not rated yet"}
        {movie.runtime ? ` · ${movie.runtime} min` : ""}</p>
      {movie.trailer && <p><a href={movie.trailer} target="_blank" rel="noreferrer">▶ Watch trailer</a></p>}
      <p>{movie.overview}</p>
      <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {movie.cast?.length ? <><h3>Cast</h3><p>{movie.cast.join(", ")}</p></> : null}
      {movie.keywords?.length ? <div className="chips">{movie.keywords.slice(0, 12).map((k) => <span key={k}>{k}</span>)}</div> : null}
      {related.length > 0 && (
        <><h3>Related movies</h3>
          {related.map((r) => (
            <button className="related" key={r.id} onClick={() => onPick(r.id)}>
              <b>{r.title} ({r.year})</b><span>{r.why}</span>
            </button>
          ))}</>
      )}
    </aside>
  );
}
