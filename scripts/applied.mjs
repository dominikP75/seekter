#!/usr/bin/env node
// After a confirmed submission: log it, drop its row from runs/open-tabs.md, and note it in
// status.md when the repo root has one.
//
//   node scripts/applied.mjs --json <record.json>    # the record `seekter.mjs add --json` takes
//
// The tracker goes first: when `add` refuses, nothing else changes.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ROOT, TODAY, die, jobKey, runMain } from "./seekter.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAX_STATUS_LINES = 100;
const flat = (s) => String(s ?? "").replace(/[\s\u0085]+/g, " ").trim();

function dropTabRow(url) {
  const file = path.join(ROOT, "runs", "open-tabs.md");
  const key = jobKey(url || "");
  if (!key || !fs.existsSync(file)) return "no row";
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const kept = lines.filter((l) => !(l.startsWith("|") && l.split("|").some((c) => /^\s*https?:\/\//.test(c) && jobKey(c.trim()) === key)));
  if (kept.length === lines.length) return "no row";
  fs.writeFileSync(file, kept.join("\n"));
  return "row removed";
}

function noteStatus(rec) {
  const file = path.join(ROOT, "status.md");
  if (!fs.existsSync(file)) return "no status.md";
  const date = flat(rec.applied || rec.date) || TODAY;
  const m = date.match(/^\d{4}-(\d\d)-(\d\d)$/);
  const month = m && ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m[1] - 1];
  const heading = `## ${month ? `${Number(m[2])} ${month}` : date}`;
  const entry = `- Applied: ${flat(rec.company)} · ${flat(rec.role)}`;
  const lines = fs.readFileSync(file, "utf8").replace(/\n+$/, "").split("\n");
  let at = lines.findIndex((l) => l.trim() === heading);
  if (at >= 0) {
    at++;
    while (at < lines.length && !lines[at].startsWith("## ")) at++;
    while (lines[at - 1].trim() === "") at--;
    lines.splice(at, 0, entry);
  } else {
    const next = lines.findIndex((l) => /^## Top next/i.test(l));
    if (next >= 0) lines.splice(next, 0, heading, entry, "");
    else lines.push("", heading, entry);
  }
  if (lines.length > MAX_STATUS_LINES) return `status.md NOT updated: it would reach ${lines.length} lines (max ${MAX_STATUS_LINES}); archive old entries, then add: ${entry}`;
  fs.writeFileSync(file, `${lines.join("\n")}\n`);
  return "status.md updated";
}

function main(argv) {
  if (argv[0] !== "--json" || argv.length !== 2 || argv[1] === "-") die("usage: node scripts/applied.mjs --json <record.json>", 2);
  let rec;
  try { rec = JSON.parse(fs.readFileSync(argv[1], "utf8").replace(/^﻿/, "")); } catch (e) { die(`--json: cannot read ${argv[1]} (${e.code || e.message})`, 2); }
  if (rec?.status && rec.status !== "applied") die(`applied.mjs logs submissions only; status "${flat(rec.status)}" goes through seekter.mjs add`, 2);
  const add = spawnSync(process.execPath, [path.join(HERE, "seekter.mjs"), "add", "--json", argv[1]], { encoding: "utf8" });
  if (add.status !== 0) die((add.stderr || add.stdout || "seekter.mjs add failed").trim(), add.status || 1);
  console.log(`logged ${add.stdout.trim()}`);
  console.log(`open-tabs: ${dropTabRow(rec.url)}`);
  console.log(noteStatus(rec));
  return 0;
}

await runMain(() => main(process.argv.slice(2)));
