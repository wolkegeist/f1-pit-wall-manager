#!/usr/bin/env node
/*
 * fetch-images.js — download team logos and driver photos for Pit Wall F1 Manager.
 *
 * For personal, local use. Images come only from Wikimedia Commons (freely
 * licensed files), found through Wikidata (logo P154 / image P18) with an
 * English Wikipedia page-image fallback. Every file's license, author and
 * source page is written to manifest.json and CREDITS.md next to the images.
 * Logos can still be trademarks even when the file itself is freely licensed.
 *
 * Needs Node 18+ (built-in fetch). No npm packages.
 *
 *   node tools/fetch-images.js                    # everything, into ./images
 *   node tools/fetch-images.js --only drivers     # or --only teams
 *   node tools/fetch-images.js --ids ver,ham,rbr  # just these game ids
 *   node tools/fetch-images.js --width 800 --out ~/Pictures/f1 --force
 *   node tools/fetch-images.js --dry-run          # list what would be fetched
 *
 * Output:  <out>/teams/<teamId>.png|jpg   <out>/drivers/<driverId>.jpg|png
 *          <out>/manifest.json            <out>/CREDITS.md
 * File names match the game ids in index.html (TEAMS[].id, DR[].id).
 */
"use strict";
const fs = require("fs");
const path = require("path");

// ---------- options ----------
function parseArgs(argv) {
  const o = { out: "images", width: 512, only: null, ids: null, force: false, dry: false, delay: 1000, game: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === "--out") o.out = v();
    else if (a === "--width") o.width = parseInt(v(), 10);
    else if (a === "--only") o.only = v();
    else if (a === "--ids") o.ids = new Set(v().split(",").map(s => s.trim()).filter(Boolean));
    else if (a === "--force") o.force = true;
    else if (a === "--dry-run") o.dry = true;
    else if (a === "--delay") o.delay = parseInt(v(), 10);
    else if (a === "--game") o.game = v();
    else if (a === "-h" || a === "--help") { console.log(fs.readFileSync(__filename, "utf8").split("*/")[0]); process.exit(0); }
    else { console.error("Unknown option: " + a); process.exit(2); }
  }
  if (o.only && !["teams", "drivers"].includes(o.only)) { console.error("--only must be teams or drivers"); process.exit(2); }
  if (!(o.width >= 64 && o.width <= 2000)) { console.error("--width must be 64..2000"); process.exit(2); }
  if (o.out.startsWith("~")) o.out = path.join(require("os").homedir(), o.out.slice(1));
  return o;
}

// Wikimedia asks automated clients for a descriptive User-Agent. Set WIKI_UA to add your own contact if you like.
const UA = process.env.WIKI_UA || "PitWallF1Manager-ImageFetcher/1.0 (personal non-commercial fan project; Node.js)";

// ---------- read the grid from the game ----------
function readGame(file) {
  const src = fs.readFileSync(file, "utf8");
  const teams = [];
  const teamRe = /\{id:"([a-z0-9]+)",n:"([^"]+)",pu:"[^"]*",pos:\d+/g;
  let m;
  while ((m = teamRe.exec(src))) teams.push({ id: m[1], name: m[2] });
  const drStart = src.indexOf("const DR=[");
  if (drStart < 0) throw new Error("Could not find `const DR=[` in " + file);
  const drBlock = src.slice(drStart, src.indexOf("].map(", drStart));
  const drivers = [];
  const drRe = /\["([a-z0-9]+)","([^"]+)","([A-Z]{3})",(\d{4}),(?:"([a-z0-9]+)"|null)/g;
  while ((m = drRe.exec(drBlock))) drivers.push({ id: m[1], name: m[2], team: m[5] || null });
  if (!teams.length || !drivers.length) throw new Error("Parsed 0 teams or drivers from " + file);
  return { teams, drivers };
}

// English Wikipedia article candidates, tried in order (redirects are followed).
const TEAM_TITLES = {
  mer: ["Mercedes-Benz in Formula One", "Mercedes-AMG Petronas F1 Team", "Mercedes AMG High Performance Powertrains"],
  fer: ["Scuderia Ferrari"],
  rbr: ["Red Bull Racing"],
  mcl: ["McLaren", "McLaren Racing"],
  rb: ["Racing Bulls", "Scuderia AlphaTauri"],
  alp: ["Alpine F1 Team"],
  has: ["Haas F1 Team"],
  aud: ["Audi in Formula One", "Audi F1 Team", "Sauber Motorsport"],
  wil: ["Williams Racing"],
  amr: ["Aston Martin in Formula One", "Aston Martin Aramco F1 Team"],
  cad: ["Cadillac Formula 1 Team", "Cadillac F1 Team", "Cadillac in Formula One"],
};
const DRIVER_TITLES = {
  ant: ["Andrea Kimi Antonelli"],
  rus: ["George Russell (racing driver)"],
  sai: ["Carlos Sainz Jr."],
  cam: ["Rafael Câmara", "Rafael Câmara (racing driver)"],
  per: ["Sergio Pérez"],
  alb: ["Alexander Albon"],
};

// ---------- HTTP ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
let lastCall = 0, DELAY = 1000;
async function get(url, { binary = false } = {}) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    const wait = lastCall + DELAY - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    let res;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA, "Accept-Encoding": "gzip" } });
    } catch (e) {
      if (attempt === 5) throw e;
      await sleep(2000 * attempt);
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const ra = parseInt(res.headers.get("retry-after") || "0", 10);
      await sleep(Math.max(ra * 1000, 3000 * attempt));
      continue;
    }
    if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
    if (binary) return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") || "" };
    const j = await res.json();
    if (j.error && j.error.code === "maxlag") { await sleep(5000 * attempt); continue; }
    if (j.error) throw new Error("API error " + j.error.code + ": " + j.error.info);
    return j;
  }
  throw new Error("Gave up after retries: " + url);
}
const api = (host, params) =>
  get("https://" + host + "/w/api.php?" + new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params }));

// ---------- lookups ----------
const claimFile = (ent, prop) => {
  const c = ent.claims && ent.claims[prop];
  if (!c) return null;
  const best = c.find(x => x.rank === "preferred") || c.find(x => x.rank !== "deprecated");
  return best && best.mainsnak && best.mainsnak.datavalue ? best.mainsnak.datavalue.value : null;
};
const isA = (ent, q) => (ent.claims && ent.claims.P31 || []).some(c => c.mainsnak.datavalue && c.mainsnak.datavalue.value.id === q);

async function wikidataByTitle(title) {
  const j = await api("www.wikidata.org", { action: "wbgetentities", sites: "enwiki", titles: title, props: "claims|sitelinks", sitefilter: "enwiki", redirects: "yes" });
  const ent = Object.values(j.entities || {})[0];
  return ent && !ent.missing ? ent : null;
}
async function wikipediaPageImage(title) {
  const j = await api("en.wikipedia.org", { action: "query", prop: "pageimages", piprop: "name", pilicense: "free", titles: title, redirects: "1" });
  const p = j.query && j.query.pages && j.query.pages[0];
  return p && p.pageimage ? p.pageimage : null;
}
const strip = s => (s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
async function commonsInfo(file, width) {
  const j = await api("commons.wikimedia.org", { action: "query", titles: "File:" + file, prop: "imageinfo", iiprop: "url|mime|extmetadata|size", iiurlwidth: String(width) });
  const p = j.query && j.query.pages && j.query.pages[0];
  const ii = p && p.imageinfo && p.imageinfo[0];
  if (!ii) return null; // not on Commons (e.g. a non-free local file): skipped on purpose
  const md = ii.extmetadata || {};
  const val = k => (md[k] ? strip(String(md[k].value)) : "");
  return {
    file: p.title,
    url: ii.thumburl || ii.url,
    original: ii.url,
    page: ii.descriptionurl,
    mime: ii.thumbmime || ii.mime,
    license: val("LicenseShortName") || val("License"),
    licenseUrl: val("LicenseUrl"),
    artist: val("Artist"),
    credit: val("Credit"),
    attributionRequired: val("AttributionRequired") === "true",
    restrictions: val("Restrictions"),
  };
}

// Find a Commons file for one entity. kind: "team" | "driver"
async function findImage(kind, titles, width) {
  for (const title of titles) {
    const ent = await wikidataByTitle(title);
    if (!ent) continue;
    if (kind === "driver" && !isA(ent, "Q5")) continue;       // must be a person, not a disambiguation page
    if (isA(ent, "Q4167410")) continue;                        // Wikimedia disambiguation page
    const props = kind === "team" ? ["P154", "P18"] : ["P18"]; // logo first for teams
    for (const prop of props) {
      const f = claimFile(ent, prop);
      if (!f) continue;
      const info = await commonsInfo(f, width);
      if (info) return { ...info, via: "wikidata:" + ent.id + ":" + prop, article: title };
    }
    const enTitle = ent.sitelinks && ent.sitelinks.enwiki ? ent.sitelinks.enwiki.title : title;
    const pi = await wikipediaPageImage(enTitle);
    if (pi) {
      const info = await commonsInfo(pi, width);
      if (info) return { ...info, via: "enwiki-pageimage", article: enTitle };
    }
  }
  return null;
}

function extFor(mime, url) {
  if (/png/.test(mime)) return ".png";
  if (/jpe?g/.test(mime)) return ".jpg";
  if (/webp/.test(mime)) return ".webp";
  if (/gif/.test(mime)) return ".gif";
  const m = /\.(png|jpe?g|webp|gif)(?:$|\?)/i.exec(url);
  return m ? "." + m[1].toLowerCase().replace("jpeg", "jpg") : ".img";
}

// ---------- main ----------
async function main() {
  const o = parseArgs(process.argv.slice(2));
  DELAY = Math.max(250, o.delay);
  const gameFile = o.game || path.join(__dirname, "..", "index.html");
  const { teams, drivers } = readGame(gameFile);

  const jobs = [];
  if (o.only !== "drivers") for (const t of teams) jobs.push({ kind: "team", id: t.id, name: t.name, titles: TEAM_TITLES[t.id] || [t.name + " (Formula One team)", t.name] });
  if (o.only !== "teams") for (const d of drivers) jobs.push({ kind: "driver", id: d.id, name: d.name, titles: [...(DRIVER_TITLES[d.id] || []), d.name, d.name + " (racing driver)"] });
  const todo = o.ids ? jobs.filter(j => o.ids.has(j.id)) : jobs;
  console.log(`Grid from ${path.relative(process.cwd(), gameFile)}: ${teams.length} teams, ${drivers.length} drivers. Fetching ${todo.length}.`);

  const outDir = path.resolve(o.out);
  const manifestPath = path.join(outDir, "manifest.json");
  let manifest = { generated: null, source: "Wikimedia Commons via Wikidata / Wikipedia", items: {} };
  if (fs.existsSync(manifestPath)) { try { manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")); } catch {} }
  const key = j => j.kind + "/" + j.id;
  const ok = [], missing = [], failed = [];

  for (const j of todo) {
    const dir = path.join(outDir, j.kind === "team" ? "teams" : "drivers");
    const prev = manifest.items[key(j)];
    if (!o.force && !o.dry && prev && prev.path && fs.existsSync(path.join(outDir, prev.path))) {
      console.log(`  skip  ${key(j).padEnd(12)} already have ${prev.path} (use --force to refetch)`);
      ok.push(j.id);
      continue;
    }
    try {
      const img = await findImage(j.kind, j.titles, o.width);
      if (!img) { console.log(`  none  ${key(j).padEnd(12)} ${j.name}: no free image found`); missing.push(j); continue; }
      const rel = path.join(j.kind === "team" ? "teams" : "drivers", j.id + extFor(img.mime, img.url)).split(path.sep).join("/");
      if (o.dry) { console.log(`  would ${key(j).padEnd(12)} ${img.file}  [${img.license}]`); ok.push(j.id); continue; }
      const { buf } = await get(img.url, { binary: true });
      fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (f.startsWith(j.id + ".") && f !== path.basename(rel)) fs.unlinkSync(path.join(dir, f));
      fs.writeFileSync(path.join(outDir, rel), buf);
      manifest.items[key(j)] = {
        kind: j.kind, id: j.id, name: j.name, path: rel, bytes: buf.length,
        file: img.file, page: img.page, original: img.original, downloaded: img.url,
        license: img.license, licenseUrl: img.licenseUrl, artist: img.artist, credit: img.credit,
        attributionRequired: img.attributionRequired, restrictions: img.restrictions,
        via: img.via, article: img.article, fetchedAt: new Date().toISOString(),
      };
      console.log(`  ok    ${key(j).padEnd(12)} ${rel}  [${img.license || "license?"}]`);
      ok.push(j.id);
    } catch (e) {
      console.log(`  fail  ${key(j).padEnd(12)} ${e.message}`);
      failed.push(j);
    }
  }

  if (!o.dry) {
    fs.mkdirSync(outDir, { recursive: true });
    manifest.generated = new Date().toISOString();
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const lines = ["# Image credits", "", "Downloaded from Wikimedia Commons by tools/fetch-images.js for personal use.", "Logos may be trademarks of their owners regardless of the file's copyright license.", ""];
    for (const it of Object.values(manifest.items).sort((a, b) => a.path.localeCompare(b.path)))
      lines.push(`- \`${it.path}\`: ${it.name}. ${it.file} by ${it.artist || "unknown"}, ${it.license || "license unknown"}${it.licenseUrl ? " (" + it.licenseUrl + ")" : ""}. Source: ${it.page}`);
    fs.writeFileSync(path.join(outDir, "CREDITS.md"), lines.join("\n") + "\n");
  }

  console.log(`\nDone: ${ok.length} ok, ${missing.length} without a free image, ${failed.length} failed.`);
  if (missing.length) console.log("No free image: " + missing.map(j => j.id).join(", ") + ". Upload your own for these in the game.");
  if (failed.length) { console.log("Failed: " + failed.map(j => j.id).join(", ") + ". Run again to retry."); process.exitCode = 1; }
  if (!o.dry) console.log("Images, manifest.json and CREDITS.md are in " + outDir);
}

if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { readGame, parseArgs, extFor, findImage };
