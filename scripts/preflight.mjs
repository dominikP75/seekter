#!/usr/bin/env node
// Everything checked right before a form, in one command and a few lines: tracker dedup,
// liveness, the posting's closing sentences, and an already-open tab.
//
//   node scripts/preflight.mjs --json <file>     # {"url": "...", "company": "..."}
//
// Exit 0 = GO, 1 = STOP, 2 = bad input. A CHECK posting is a GO with the sentence to read.
// URL and company come from a page, so they only ever travel as argv entries, never a shell.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ROOT, TODAY, die, runMain } from "./seekter.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const run = (script, args) => {
  const r = spawnSync(process.execPath, [path.join(HERE, script), ...args], { encoding: "utf8", timeout: 120000 });
  return { code: r.status, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};
const clip = (s, n = 220) => { const t = String(s).replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 3)}...` : t; };
const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return null; } };

function applyProfile() {
  const a = mtime(path.join(ROOT, "profile", "apply.md"));
  if (a === null) return "missing";
  return a < (mtime(path.join(ROOT, "profile", "profile.md")) ?? 0) ? "stale" : "fresh";
}

function main(argv) {
  if (argv[0] !== "--json" || argv.length !== 2) die("usage: node scripts/preflight.mjs --json <file {url, company}>", 2);
  let rec;
  try { rec = JSON.parse(fs.readFileSync(argv[1], "utf8").replace(/^﻿/, "")); } catch (e) { die(`--json: cannot read ${argv[1]} (${e.code || e.message})`, 2); }
  const { url, company } = rec || {};
  if (typeof url !== "string" || !/^https?:\/\/\S+$/i.test(url)) die('--json: "url" must be an http(s) URL', 2);
  if (typeof company !== "string" || !company.trim()) die('--json: "company" is required', 2);

  const stop = [], notes = [];
  const failed = (name, r) => `${name} failed: ${clip(r.err || r.out || `exit ${r.code}`, 150)}`;

  const check = run("seekter.mjs", ["check", `--company=${company}`, url]);
  if (check.code === 1 && /^DUPLICATE/.test(check.out) || check.code === 2 && /HOLD:/.test(check.out)) {
    const lines = check.out.split("\n");
    stop.push(clip(`${lines.find((l) => /^(DUPLICATE|HOLD)/.test(l))} | ${lines.filter((l) => l.startsWith("  ")).slice(0, 2).join(" ")}`));
  } else if (check.code !== 0) stop.push(failed("tracker check", check));

  const live = run("live.mjs", [url]);
  if (live.code === 3) stop.push(`CLOSED: ${clip(live.out, 150)}`);
  else if (live.code !== 0) stop.push(failed("live check", live));
  else notes.push(`LIVE ${live.out.split(/\s+/)[0]}`);

  // Its own folder per URL: posting.mjs numbers from 01 each run, so same titles would overwrite.
  const dir = path.join("runs", TODAY, "post", crypto.createHash("sha1").update(url).digest("hex").slice(0, 8));
  const post = run("posting.mjs", ["--out", dir, url]);
  const [first = "", quote = ""] = post.out.split("\n");
  const verdict = first.split(/\s+/)[0];
  const file = (first.match(/\[([^\]]+\.txt)\]$/) || [])[1];
  if (post.code !== 0 || !["CLOSER", "CHECK", "CLEAR", "NOTEXT"].includes(verdict)) stop.push(failed("posting read", post));
  else if (verdict === "CLOSER") stop.push(`CLOSER ${clip(quote)}`);
  else notes.push(clip(`POSTING ${verdict} ${verdict === "CHECK" ? quote : ""}`));

  const tab = run("chrome_tabs.mjs", ["find", url]);
  if (tab.code === 0) notes.push(`TAB ${clip(tab.out.split("\n")[0], 150)} (work in it)`);
  else notes.push(tab.code === 1 && /^NONE/.test(tab.out) ? "TAB none" : "TAB unknown (could not ask Chrome)");

  console.log(stop.length ? `STOP: ${stop[0]}` : "GO");
  for (const s of stop.slice(1)) console.log(`STOP: ${s}`);
  for (const n of notes) console.log(n);
  console.log(`FILE ${file ? path.join(ROOT, file) : "none"}`);
  console.log(`APPLY-PROFILE ${applyProfile()}`);
  return stop.length ? 1 : 0;
}

await runMain(() => main(process.argv.slice(2)));
