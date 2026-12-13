# Movie Graph (JavaScript)

React + vis-network | Express + LangGraph.js | Neo4j | Docker

## Run locally
    cp .env.example .env        # add your TMDB key and a password
    docker compose up -d --build
    docker compose exec app node src/ingest.js 5000
Open http://localhost

## Loading movies
- Searching works for any TMDB movie immediately; missing ones are fetched and saved on demand.
- `ingest.js 5000` preloads the most popular 5000. `ingest.js all` loads everything (many hours,
  and needs far more RAM and disk). It can be stopped and rerun.

## Deploy on AWS (one EC2 server)
1. Set a budget alert in AWS Billing first.
2. Launch Ubuntu EC2 with about 4 GB RAM and 30 GB disk (8-16 GB RAM for the full catalogue).
3. Security group: port 22 from your IP only, port 80 from anywhere. Do not open 7474 or 7687.
4. SSH in, install Docker Engine and the compose plugin (docs.docker.com/engine/install/ubuntu).
5. Copy the project over (git clone or scp), create `.env`, run the two docker compose commands above.
6. Later: add a domain and HTTPS (Caddy is the easiest), and rate limiting before sharing widely.

## Terms
TMDB's free API is for non-commercial use and needs attribution (already in the footer).
