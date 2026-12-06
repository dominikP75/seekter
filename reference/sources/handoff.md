# Handoff queue

Jobs another agent (a scout, such as Career Ops) found, scored and queued for Seekter to apply to. Settings: `handoff` in `profile/settings.json` (`path`, `tracker_dir`, `min_fit`). No `path`, or no open lines: this source does nothing.

## Line format (one job per line, written by the scout, appended only)

`- [ ] <score> | <company> | <role> | <apply url> | cv: <abs pdf> | report: <abs report> | row: <n> | added <date> | via <triage|button|chat>`

- Seekter is the only writer of ticks; a line is never deleted or reordered.
- Ticked: `- [x] … | applied <date> seekter` · `… | skipped: <reason>` · `… | needs-you: <what>`.
- Open = `- [ ]`. A malformed open line is ticked `needs-you: malformed line` and the run goes on.

## What happens

1. Take the open lines. Order: `via button` first (the user pressed it), then by score, highest first.
2. Drop a line scored below `handoff.min_fit`: tick `skipped: below min fit`. Exception: a company the profile marks as a prestige employer (`same_company_exempt`) keeps its line at any score when the profile waives the minimum for it; every other filter still applies.
3. **Tracker recheck**, when `tracker_dir` is set and the line has `row:`: read that row's status in `<tracker_dir>/data/applications.md`, here and again right before the final submit. Anything but `Evaluated` (or no such row) = do not apply: tick `skipped: tracker status <status>` and leave the tracker unchanged.
4. Each line goes through the usual hard filters, in this order, with no re-scoring: `check` (exit 1 = skip, tick `skipped: <check's reason>`; exit 2 = skip only when a listed earlier row is the same role, by title or req number, or its role is unnamed. Another role at that company goes on: the candidate, 2026-12-05, allows it for handoff lines, here and in the inbox check), the inbox check, `live.mjs`, `posting.mjs`, location and profile rules (`/seekter-run` §2, §4).
5. **Fit** for the record = the scout's score rounded to a whole number (`--fit`). Seekter's own minimum does not apply; `handoff.min_fit` does.
6. Apply through the `seekter-form-filler` agent. Its CV check decides whether the line's `cv:` PDF or the default resume is uploaded.
7. Write both trackers at once:
   - Seekter: `add` (`source: handoff`), or `move` for a hand-off.
   - Scout's tracker, when `tracker_dir` is set and the line has `row:`: `set-status.mjs --row <n> Applied` after a submit, `--row <n> Discarded --note <reason>` after a skip. Run it through the JSON-argv wrapper (the argument list as JSON written with the file tool, never text from a page on a command line):
     `node -e 'const a=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));require("child_process").execFileSync(process.execPath,a,{stdio:"inherit",cwd:process.argv[2]})' <args.json> <tracker_dir>`
     where `args.json` is `["set-status.mjs","--row","<n>","Applied"]`.
   - A hand-off (needs-you) changes no status in the scout's tracker.
8. Tick the line.

`--dry-run` in the user's words ("dry run"): do steps 1-4 and print what each tick and status would be; write nothing.

## Scan for the scout (`scout.intake` set, run mode `scan`)

Seekter sweeps; the scout scores; the queue above brings the good ones back.

1. Run steps 0-3 and the §2 hard filters of `/seekter-run` (dedup, blacklist, sector, language, location and relocation, eligibility). No form opens.
2. A LinkedIn posting goes to the scout only after the `seekter-job-resolver` agent found the employer's own posting: the scout cannot read LinkedIn. NOT_FOUND + Easy Apply only is a hand-off for the user (`/seekter-run` §6, "Unattended"), not an intake line.
3. Write the survivors with the file tool to `runs/<date>/scout-intake.json`: `[{"url": "<employer apply url>", "company": "...", "title": "...", "location": "<the posting's own location line>"}]`.
4. Hand them over with the scout's own locked, deduplicating writer, never by editing its files (Career Ops: `appendToPipeline` in `scan.mjs`, under `## Pending` in `data/pipeline.md`):
   `node --input-type=module -e 'import fs from "fs"; const m = await import(process.cwd() + "/scan.mjs"); await m.appendToPipeline(JSON.parse(fs.readFileSync(process.argv[1], "utf8")));' <abs path to scout-intake.json>` with `cwd` = `scout.intake`.
5. The report lists how many went over and how many the scout already had (its writer drops URLs it has seen).
