#!/usr/bin/env node
// Every application tab in the user's Chrome, whatever tab group it is in (or none).
//
// The Claude in Chrome extension only sees the tabs in its own group, and a group disappears
// when its last tab closes or its session ends. The tabs it held stay open as ordinary tabs
// no run can see again, so the next run opened the same job a second time. Measured
// 27-28 Nov 2026: a usage limit and a closed group left 17 application tabs, several of them
// the same job twice. This script asks Chrome itself (macOS AppleScript), so it sees them all.
//
//   node scripts/chrome_tabs.mjs list               every tab: window, id, job key, title, url
//   node scripts/chrome_tabs.mjs find <url>         is this job open in any tab? exit 0 yes, 1 no
//   node scripts/chrome_tabs.mjs sweep [--dry-run]  close dead job tabs (below); prints each one
//   node scripts/chrome_tabs.mjs waiting            how many tabs end "(waiting on you)"
//   node scripts/chrome_tabs.mjs close <tab id>     close one tab without dissolving the Claude group
//
// sweep closes only job-site tabs (an application system, a LinkedIn or Indeed job page, a
// Workday maintenance page) and blank New Tabs; a personal tab is never touched. Closed:
// maintenance pages, job search and listing pages, a job the tracker already records as sent
// or decided, a second tab of the same job (the one furthest into the form stays), and a
// New Tab that is not the only tab of its window.
// macOS only. `chrome_app` in profile/settings.json names the browser ("Google Chrome", or a
// path such as "/Applications/Google Chrome.app" when two copies run).
import { execFileSync } from "node:child_process";
import { runMain, isMainModule, settings, jobKey, atsFromUrl, allApps } from "./seekter.mjs";

const JOB_SITE = /myworkdayjobs\.com|oraclecloud\.com\/hcmui|icims\.com|dayforcehcm\.com|greenhouse\.io|ashbyhq\.com|lever\.co|smartrecruiters\.com|workable\.com|successfactors|taleo\.net|paylocity\.com|paycomonline\.net|linkedin\.com\/jobs|indeed\.com\/(viewjob|jobs|m\/)|workday\.com\/maintenance/i;
const MAINTENANCE = /workday is currently unavailable|maintenance-page|scheduled maintenance/i;
const LISTING = /\/jobs\/?(\?.*)?$|\/search(\/|\?|$)|\/search-results|[?&](q|keywords|searchtext)=/i;
const DONE = new Set(["applied", "interviewing", "offer", "rejected", "closed", "skipped"]);

const isJobTab = (t) => JOB_SITE.test(t.url) || !!atsFromUrl(t.url) || MAINTENANCE.test(t.title);
const isBlank = (t) => /^chrome:\/\/newtab/.test(t.url);

// The posting a tab belongs to, with the form steps cut off: /apply/section/1, /apply/email,
// /applyManually, /login, iCIMS /form?step= all key to the posting itself.
export function tabKey(url) {
  const cut = String(url || "").replace(/\/(apply|applymanually|login|form)([/?#].*)?$/i, "").replace(/\/apply\/.*$/i, "");
  return jobKey(cut);
}

// How far into a form a tab is, to keep the right one of two copies.
const depth = (t) => (/\(waiting on you\)/.test(t.title) ? 4 : 0) + (/section\/\d|step=\d|\/apply\/(?!email)/i.test(t.url) ? 2 : 0) + (/\/apply/i.test(t.url) ? 1 : 0);

// Pure: which tabs to close and why. `done` = job keys the tracker records as decided.
export function sweepPlan(tabs, done = new Set()) {
  const close = [];
  const perWindow = new Map();
  for (const t of tabs) perWindow.set(t.window, (perWindow.get(t.window) || 0) + 1);
  const keep = new Map();
  for (const t of tabs) {
    if (isBlank(t)) { if (perWindow.get(t.window) > 1) close.push({ ...t, why: "blank tab" }); continue; }
    if (!isJobTab(t)) continue;
    if (MAINTENANCE.test(t.title) || MAINTENANCE.test(t.url)) { close.push({ ...t, why: "maintenance page" }); continue; }
    // A Workday site can be named "Search" (/en-US/Search/job/...): a job or form path is never a listing.
    if (LISTING.test(t.url) && !/\/job\/|\/jobs\/\d|\/apply|\/form/i.test(t.url)) { close.push({ ...t, why: "search or listing page" }); continue; }
    const k = tabKey(t.url);
    if (done.has(k)) { close.push({ ...t, why: "already recorded in the tracker" }); continue; }
    const prev = keep.get(k);
    if (!prev) { keep.set(k, t); continue; }
    const [stay, go] = depth(t) > depth(prev) ? [t, prev] : [prev, t];
    keep.set(k, stay);
    close.push({ ...go, why: `second tab of the same job (${k})` });
  }
  return close;
}

function app() {
  try { return settings().chrome_app || "Google Chrome"; } catch { return "Google Chrome"; }
}

function osa(script) {
  return execFileSync("osascript", ["-e", script], { encoding: "utf8" });
}

export function listTabs() {
  // ASCII 9, not \`tab\`: inside a Chrome tell block \`tab\` means Chrome's tab object.
  const out = osa(`set out to ""
set sep to ASCII character 9
tell application "${app()}"
  repeat with w in windows
    set wid to id of w
    set ts to tabs of w
    repeat with t in ts
      try
        set out to out & wid & sep & (id of t) & sep & (title of t) & sep & (URL of t) & linefeed
      end try
    end repeat
  end repeat
end tell
return out`);
  return out.split("\n").filter(Boolean).map((l) => {
    const [window, id, title, url] = l.split("\t");
    return { window, id, title: title || "", url: url || "" };
  });
}

function closeTab(t) {
  osa(`tell application "${app()}" to close (first tab of (first window whose id is ${Number(t.window)}) whose id is ${Number(t.id)})`);
}

function doneKeys() {
  const s = new Set();
  for (const r of allApps()) if (DONE.has(r.status)) for (const u of [r.url, r.job_key]) if (u) s.add(u.includes("://") ? tabKey(u) : u);
  return s;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === "list") {
    for (const t of listTabs()) console.log(`${t.window} ${t.id} | ${isJobTab(t) ? tabKey(t.url) : "-"} | ${t.title} | ${t.url}`);
    return 0;
  }
  if (cmd === "find") {
    const k = tabKey(rest[0] || "");
    const hits = listTabs().filter((t) => isJobTab(t) && tabKey(t.url) === k);
    for (const t of hits) console.log(`OPEN  ${t.window} ${t.id} | ${t.title}`);
    if (!hits.length) console.log(`NONE  ${k}`);
    return hits.length ? 0 : 1;
  }
  if (cmd === "close") {
    // Close one tab by id through Chrome itself. The extension's own close deletes its whole
    // group once the last tab it opened is gone, and every tab the user dragged in falls out
    // of reach (measured 28 Nov 2026, twice). Closing here leaves the group alone.
    const t = listTabs().find((x) => x.id === String(rest[0]));
    if (!t) { console.log(`NONE  no tab ${rest[0]}`); return 1; }
    closeTab(t);
    console.log(`closed  ${t.title}`);
    return 0;
  }
  if (cmd === "waiting") {
    console.log(listTabs().filter((t) => /\(waiting on you\)/.test(t.title)).length);
    return 0;
  }
  if (cmd === "sweep") {
    const dry = rest.includes("--dry-run");
    const plan = sweepPlan(listTabs(), doneKeys());
    for (const t of plan) {
      if (!dry) { try { closeTab(t); } catch (e) { console.log(`FAILED ${t.title}: ${e.message.split("\n")[0]}`); continue; } }
      console.log(`${dry ? "would close" : "closed"}  ${t.why} | ${t.title}`);
    }
    console.log(`${plan.length} tab(s) ${dry ? "to close" : "closed"}`);
    return 0;
  }
  console.error("usage: chrome_tabs.mjs list | find <url> | sweep [--dry-run] | waiting | close <tab id>");
  return 2;
}

if (isMainModule(import.meta.url)) await runMain(() => main(process.argv.slice(2)));
