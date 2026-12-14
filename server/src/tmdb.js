const BASE = "https://api.themoviedb.org/3";

export async function tmdb(path, params = {}, attempt = 0) {
  const key = process.env.TMDB_API_KEY ?? "";
  const url = new URL(BASE + path);
  const headers = {};
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (res.status === 429 && attempt < 5) {
    const wait = Number(res.headers.get("retry-after")) || 2 ** attempt;
    await new Promise((r) => setTimeout(r, wait * 1000));
    return tmdb(path, params, attempt + 1);
  }
  // never put the URL in the message: it can contain the API key
  if (!res.ok)
    throw Object.assign(new Error(`TMDB ${res.status}`), {
      status: res.status,
    });
  return res.json();
}

export async function movieDetails(id) {
  const d = await tmdb(`/movie/${id}`, {
    append_to_response: "credits,keywords,recommendations,videos",
  });
  const trailer = (d.videos?.results ?? []).find(
    (v) => v.site === "YouTube" && v.type === "Trailer",
  );
  return {
    version: 2, // bump this to make ingest refresh already-saved movies
    tagline: d.tagline || "",
    released: d.release_date || "",
    language: d.original_language || "",
    countries: (d.production_countries ?? []).map((c) => c.name),
    studios: (d.production_companies ?? []).slice(0, 3).map((c) => c.name),
    budget: d.budget ?? 0,
    revenue: d.revenue ?? 0,
    trailer: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : "",
    id: d.id,
    title: d.title,
    year: d.release_date?.slice(0, 4) || "TBA",
    rating: Math.round((d.vote_average ?? 0) * 10) / 10,
    votes: d.vote_count ?? 0,
    runtime: d.runtime ?? 0,
    overview: d.overview || "",
    poster: d.poster_path
      ? `https://image.tmdb.org/t/p/w342${d.poster_path}`
      : "",
    genres: (d.genres ?? []).map((g) => g.name),
    keywords: (d.keywords?.keywords ?? []).map((k) => k.name),
    cast: (d.credits?.cast ?? [])
      .slice(0, 15)
      .map((p) => ({ id: p.id, name: p.name })),
    directors: (d.credits?.crew ?? [])
      .filter((p) => p.job === "Director")
      .map((p) => ({ id: p.id, name: p.name })),
    recommended: (d.recommendations?.results ?? []).map((m) => m.id),
  };
}
