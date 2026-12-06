#!/usr/bin/env node
// The ten candidates worth opening from the latest sweeps, one line each, so nobody reads the
// sweep files into a conversation.
//
//   node scripts/top.mjs        # company | title | location | url
//
// Reads the newest runs/<date>/employers.json and freehire.json, drops tracked and held ones
// (check-many) and titles the settings filters or seniority rule out. Employer boards come
// first, then freehire by age. It does not score fit.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ROOT, die, runMain, settings } from "./seekter.mjs";
import { pyRegex } from "./_shared.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SENIOR = /\b(senior|sr|lead|principal|manager|director|head of|vp|vice president|chief)\b/i;
// "|" and every line break would split a check-many input line or an output column.
const flat = (s) => String(s ?? "").replace(/[|\s\u0085\x1c-\x1e]+/g, " ").trim();

function newest(name) {
  const runs = path.join(ROOT, "runs");
  const days = fs.existsSync(runs) ? fs.readdirSync(runs).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort().reverse() : [];
  for (const d of days) {
    const f = path.join(runs, d, name);
    if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  }
  return [];
}

function main() {
  const cfg = settings();
  const keep = cfg.title_keep ? pyRegex(cfg.title_keep, "title_keep") : null;
  const drop = pyRegex(cfg.title_drop || "(?!)", "title_drop");
  const near = cfg.location_keep ? pyRegex(cfg.location_keep, "location_keep") : null;
  const free = newest("freehire.json").sort((a, b) => (!a.url - !b.url) || ((a.age ?? 99) - (b.age ?? 99)));
  const seen = new Set();
  const rows = [...newest("employers.json"), ...free]
    .map((j) => ({ company: flat(j.company), title: flat(j.title), location: flat(j.location),
      url: String(j.url || "").replace(/[|\s]/g, ""), slug: flat(j.slug) }))
    .filter((j) => (!keep || keep.test(j.title)) && !drop.test(j.title) && !SENIOR.test(j.title))
    .filter((j) => !near || !j.location || near.test(j.location))
    .filter((j) => { const k = j.url || `${j.company} ${j.title}`.toLowerCase(); return !seen.has(k) && seen.add(k); });
  if (!rows.length) { console.log("no candidates (run the sweeps first)"); return 0; }
  const input = rows.map((j) => `${j.url || `freehire:${j.slug}`} | ${j.company}`).join("\n");
  const r = spawnSync(process.execPath, [path.join(HERE, "seekter.mjs"), "check-many"], { input, encoding: "utf8", maxBuffer: 1e8 });
  const tags = (r.stdout || "").trim().split("\n");
  if (r.status !== 0 || tags.length !== rows.length) die(`check-many failed: ${(r.stderr || "unexpected output").trim()}`);
  const per = {}; // two per company, or one busy employer board fills the whole list
  const open = rows.filter((_, i) => !/^(DUP|HOLD)\b/.test(tags[i]))
    .filter((j) => (per[j.company] = (per[j.company] || 0) + 1) <= 2).slice(0, 10);
  for (const j of open) console.log(`${j.company} | ${j.title} | ${j.location.slice(0, 60)} | ${j.url || `no url (freehire:${j.slug})`}`);
  if (!open.length) console.log("no untracked candidates");
  return 0;
}

await runMain(main);
