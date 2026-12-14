import path from "node:path";
import { createApp } from "./app.js";
import * as db from "./db.js";  //namespace import
import { tmdb, movieDetails } from "./tmdb.js";
import { buildWorkflow } from "./workflow.js";

await db.setupSchema();
const workflow = buildWorkflow({ db, movieDetails });
const staticDir = path.resolve(import.meta.dirname, "../public");
createApp({ tmdb, workflow, db, staticDir }).listen(3000, () => console.log("Listening on :3000"));
