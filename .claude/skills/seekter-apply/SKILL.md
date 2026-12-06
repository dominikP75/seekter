---
name: seekter-apply
description: Apply to ONE job cheaply. Use whenever the user says yes to applying to or submitting a specific job, pastes a job link and asks to apply, or runs /seekter-apply <url>. No slash command needed. Use /seekter-run for a full search session.
---

# /seekter-apply <url>

A clear yes from the user for a specific job (in their own words, or this command with a link) is the yes to submit that one application, and no other. If it is unclear which job they mean, ask. Several yeses: run them one at a time. Do not load `/seekter-run`, search, or make reports or charts. Best run right after `/clear`.

1. Write `{"url": "...", "company": "..."}` with the file tool to `runs/<date>/tracker/pre.json`, then `node scripts/preflight.mjs --json <that file>`. `STOP`: tell the user the reason and end.
2. Judge fit (1-5) from the saved posting (`FILE` line) with a short `grep` for requirements. Below the profile's minimum: ask the user before going on.
3. Start `seekter-form-filler` with company, role, URL, posting file, run date, and whether `APPLY-PROFILE` is fresh. One form at a time.
4. `NEEDS`: ask the user that one question. `HANDOFF`: record it as pending with `scripts/seekter.mjs add`, tell the user the exact action, and end.
5. `SUBMITTED`: write the record with the file tool (`company`, `role`, `status` "applied", `url`, `source`, `ats`, `apply_type`, `location_fit`, `fit`, `resume`, `why`, `notes`, and `answers`: the text of the filler's answers file) and run `node scripts/applied.mjs --json <record>`. A job from the handoff queue also gets the scout update in `reference/sources/handoff.md`.
6. Reply in three lines at most.
