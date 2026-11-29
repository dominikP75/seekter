# LinkedIn

## The rule, and why

LinkedIn's help page on prohibited software says it does not permit "browser plug-ins, or browser extensions that scrape, modify the appearance of, or automate activity on LinkedIn's website", and that members using them "risk having their accounts restricted or shut down" ([help article](https://www.linkedin.com/help/linkedin/answer/a1341387), [User Agreement §8.2](https://www.linkedin.com/legal/user-agreement)). Seekter drives the browser through an extension, so anything it does on LinkedIn falls inside that sentence. The risk is to the user's account, not to one application. The User Agreement also rules out the obvious workaround: one account per person, and none for someone LinkedIn has already restricted.

The useful work is filling forms, not finding postings, so Seekter treats LinkedIn as a place to **read from at most**, never to act on.

**Never, in any mode, even when asked:**
- fill or submit **Easy Apply**, or open its modal;
- any action that writes: apply, save, dismiss, follow, connect, message, react, create or edit an alert, resume or discard a draft.

**What it may do depends on `linkedin.mode` in `profile/settings.json`:**

| Mode | LinkedIn pages and APIs | Where LinkedIn postings come from |
|---|---|---|
| `email` (**default**) | Never opened, never called, not even with `curl` | Job-alert emails in the inbox, plus links the user brings (`your-links.md`) |
| `read` (opt-in) | Read only, within the limits below | All of the above, plus searches, the notification feed and job details |

`read` is only ever switched on by the user, after `/seekter-init` (or a chat request) has told them in plain words that it is against LinkedIn's terms and that the risk to their account is theirs. Record their answer, quoted, in the profile. A run never switches it on by itself.

## Mode `email`: alert emails

The user's own job alerts, delivered **by email**, arrive in the inbox without anyone touching LinkedIn. Seekter reads the mail, not the site.

1. **Read the alert mails** with the method in `inbox.md`. From each card take the company, the title, the location line and the job id (the number in the `/jobs/view/<id>` href, read from the mail's HTML, never by opening the link).
2. **Dedup on the id first:** `node scripts/seekter.mjs check --json <file>` with `{"url": "https://www.linkedin.com/jobs/view/<id>/", "company": "<company>"}` (the company name comes from the mail, so it goes in a file, not on the command line). Writing the URL as a string is how `check` keys it (`linkedin:<id>`); it is not opened. A bare number is only normalised by `check-many`, not by `check`, and passes as new. Most records are keyed on the employer's apply URL, so the id check is the cheap first filter and step 4's check on the apply URL is the real one.
3. **Resolve the employer's own posting off LinkedIn.** Probe the public board APIs, matching the title:
   - `boards-api.greenhouse.io/v1/boards/<co>/jobs`
   - `api.ashbyhq.com/posting-api/job-board/<co>`
   - `api.lever.co/v0/postings/<co>?mode=json`
   - `POST apply.workable.com/api/v3/accounts/<co>/jobs`
   - the company's own `/careers` page, or a web search for `"<title>" "<company>"`.

   The slug is usually the company name lower-cased, with or without hyphens; try two or three spellings before giving up.
4. **Found** → an ordinary candidate from here: dedup again on the apply URL, filter (`/seekter-run` §2), fill. Put the LinkedIn id in `--notes` so a later alert for the same job dedups.
5. **Not found, or Easy Apply** → the report's **"On LinkedIn, yours to send"** list with the LinkedIn URL, and `pending` in the tracker.

**A digest mail is a sample, not the list.** Measured 4 Oct: a mail headed "30+ new jobs match your preferences" carried 6 job cards and a "See all jobs" link. The other 24 are only on LinkedIn. Narrow alerts that match a handful of postings a day lose almost nothing to this cap; broad ones lose most of their matches. In `email` mode that is the main lever, and it is the user's to pull (next section).

## Setting up the alerts (the user does this, on LinkedIn)

Seekter cannot create or edit alerts. It tells the user what to set up: one alert per row of `linkedin.searches`, delivered by **Email**, to the address the inbox step reads. What was measured about alert quality:

- **No quotes.** Measured over 7 days:

  | Query shape | Quoted | Unquoted |
  |---|---|---|
  | Two-word niche title · EEA · remote | **0** | 25 |
  | Two-word niche title · Worldwide · remote | 7 | 25 |
  | Title with a slash variant · EEA · remote | 13 | 25 |
  | Common two-word title · EEA · remote | 25 | 25 |

- **LinkedIn does not stem or merge title variants.** Each variant the candidate's field uses needs its own alert.
- **EEA excludes the UK, Switzerland and every non-EEA European country.**
- **The Remote filter hides hybrid and on-site roles**, so a relocation geography needs a second alert without it.
- **Small markets:** alert on the broadest single word of the discipline; local postings use local title conventions.
- **Narrow beats broad** because of the six-card cap above. Prefer several narrow alerts to one broad one.
- **Job preferences ("Open to work") titles are a closed taxonomy**, max 5. Pick the nearest standard title and note the substitution in the profile.

## Mode `read`: limits

Detection comes from volume and rhythm, so the limits are the point of this mode. Defaults live in `linkedin.read_limits` in `profile/settings.json`:

| Limit | Default | Meaning |
|---|---|---|
| `searches_per_run` | 15 | Search requests per run, pages included. Rows marked `"every_run": true` run first, every time; the remaining searches go to the other rows in rotation, starting where the last run stopped, with the index kept in `runs/linkedin-state.json` |
| `details_per_run` | 60 | Job detail requests per run, job pages opened in the browser included. Fetch details only for title matches |
| `min_gap_seconds` · `max_gap_seconds` | 4 · 9 | Pause between any two LinkedIn requests, drawn at random from this range each time. A fixed gap is a rhythm no person keeps, and rhythm is half of what detection reads. Requests run one after another, never in parallel |
| notification feed | once per run | One page load, one harvest |

**Give the rows that produce applications `every_run`.** Measured 13 Oct 2026: one run on the US, Canada and New Zealand rows read 51 remote postings in detail and nearly every one was scoped to that country only ("remote in the U.S.", a Canadian province picker), while the Worldwide and EEA remote rows had produced the applications of the days before. With a limit of about ten searches a run, pure rotation spends most days on rows that yield nothing and reaches the productive ones every three or four days. Mark the few rows that matter `every_run` and let the rest rotate through what is left; the rotation gets slower, so say how many days a full cycle takes. Rows that only ever return postings scoped to one country the candidate cannot work from can be marked `"alert_only": true`: they are skipped in read mode and live on as email alerts, which cost nothing against the limits. Measured the same day: with eight `every_run` rows, ten searches a run and 27 rows in rotation, a full cycle took about 14 days; moving 11 single-country rows to alerts and raising the limit to 15 brought it to two or three.

**Stop signals.** Any of these ends LinkedIn reading for the run at once, before another request:
- an HTTP 429 or 999, or a 403 on an endpoint that worked earlier in the run;
- a redirect to `/checkpoint/`, `/authwall`, `/uas/login` or a CAPTCHA page;
- page text about a restriction or unusual activity, in whatever language the account's interface uses ("restricted", "unusual activity", and their equivalents).

Then set `linkedin.mode` back to `email` in `profile/settings.json`, say so at the top of the report, and carry on with the other sources. Switching it back to `read` is the user's call.

## Mode `read`: methods

Requests run in the page context of an open `linkedin.com` tab. `window.CSRF = document.cookie.match(/JSESSIONID="?([^";]+)"?/)[1]`. **Set it again after every navigation**, including the one to the notification feed: `window.*` does not survive a page load, and a detail request sent with an undefined token returns 403. Measured 24 Oct 2026: five details in a row came back 403 after the feed was opened, and the endpoint worked at once with the token re-read. A 403 on the first request after a navigation is this, not a stop signal; re-read the token and try one request before treating it as one. Every fetch is followed by `await new Promise(r=>setTimeout(r, (min+Math.random()*(max-min))*1000))`, with `min` and `max` from `read_limits`. At the default range, run at most four requests per JS call so the slowest draw still fits inside the 45 s budget.

**A loop left running in a background tab crawls.** Chrome throttles timers in hidden tabs, so a `setTimeout` gap in the LinkedIn tab stretches to about a minute once another tab is in front. Measured 14 Oct 2026: a 60-detail loop started in the background did 15 details in roughly ten minutes. Driving it from outside fixed it: one detail per JS call, with the 4-9 s gap done as a `computer wait` step between calls in a `browser_batch`, finished the remaining 45 in about six minutes. Keep the gap random by varying the wait values. **A visible tab is not enough either.** Measured 22 Oct 2026: a detail loop started with `fire-and-forget` in the front LinkedIn tab (`document.visibilityState` `visible`, `hasFocus()` true) did 3 details in about three minutes, while the same function awaited inside the JS call ran at the intended pace. Await the loop in the call that starts it, three or four details per call so the slowest gaps still fit the 45 s budget, and never leave it running between calls.

**Searches** (Voyager REST, relevance order):
```js
window.R=window.R||{};
window.SEARCH=async function(key,kw,geo,remote,tpr,start){
  // Relevance order. Never add sortBy:List(DD): see "sortBy" below.
  var f=[];if(remote)f.push('workplaceType:List(2)');if(tpr)f.push('timePostedRange:List('+tpr+')');
  var q='(origin:JOB_SEARCH_PAGE_OTHER_ENTRY,keywords:'+encodeURIComponent(kw).replace(/\(/g,'%28').replace(/\)/g,'%29')+
        ',locationUnion:(geoId:'+geo+'),selectedFilters:('+f.join(',')+'),spellCorrectionEnabled:true)';
  var u='/voyager/api/voyagerJobsDashJobCards?decorationId=com.linkedin.voyager.dash.deco.jobs.search.JobSearchCardsCollection-220'+
        '&count=25&q=jobSearch&query='+q+'&start='+(start||0);
  var r=await fetch(u,{headers:{'csrf-token':window.CSRF,'accept':'application/vnd.linkedin.normalized+json+2.1'}});
  window.R[key]={status:r.status,j:r.ok?await r.json():null};return r.status;};
```
- In `j.included`, the card records have `entityUrn` `urn:li:fsd_jobPostingCard:(<id>,JOBS_SEARCH)` and carry `jobPostingTitle`, `primaryDescription.text` (company) and `secondaryDescription.text` (location): id, title, company and place in one request. Match them with `/jobPostingCard:\((\d+)/`. Filter by title, then fetch details only for candidates. Measured 31 Oct 2026: a parser matching `jobPosting:(\d+)` found nothing on a 200 response, which reads exactly like an empty market and cost four of the run's fifteen searches.
- `count` max 25; `start=0/25/50`. `tpr`: `r86400`, `r259200`, `r604800`, `r2592000`. `workplaceType:List(2)` = remote.
- **Parentheses in a keyword silently return 0** unless escaped: `encodeURIComponent` leaves `(` and `)` alone and the query DSL is built from them. The `replace` calls above handle it.
- **Relevance, never `sortBy:List(DD)`.** Date order on a loose multi-word query ranks by posting time across everything matching any word: measured 23 Sept, relevance 25/25 on-discipline, date order 1/25. Use `timePostedRange` for freshness.
- **Don't filter on Easy Apply (`f_AL`).** It breaks keyword matching. Tell Easy Apply from `applyMethod` instead.
- **geoIds:** `91000002` EEA · `92000000` Worldwide · `102105699` TR · `102890719` NL · `101282230` DE · `104738515` IE · `105646813` ES · `103350119` IT · `105072130` PL · `105015875` FR · `100364837` PT · `101165590` UK. EEA doesn't cover the UK or Switzerland. A new one can be read out of a search URL the user sends.
- **Country geo + remote trap:** remote plus a single-country geo mostly returns global roles that accept that country, not local companies.
- **A thin geo plus a short window returns padding, not matches.** Measured 6 Oct 2026: twelve rows on one mid-sized city and a country (`r259200`) returned 47 unique ids, nearly all the same remote/EMEA cards whatever the keyword. Widening to the country and `r604800` returned real keyword matches. Title-filter everything; on a small market use a week's window.
- If the endpoint dies, stop and report. Finding a replacement means watching the network panel while paging through a search, which is a job for a session the user is watching, not a run.

**Notification feed** (once per run): open `https://www.linkedin.com/notifications/?filter=jobs_all`, check the highlighted pill reads Jobs (`?filter=job_alerts` opens on All and gave 20 ids against 48), scroll once, then harvest without clicking anything:
```js
const ids=new Set();
document.querySelectorAll('a[href*="originToLandingJobPostings"]').forEach(a=>{
 const p=new URL(a.href,location.origin).searchParams.get('originToLandingJobPostings');
 if(p)p.split(',').forEach(x=>ids.add(decodeURIComponent(x).trim()));});
document.querySelectorAll('a[href*="/jobs/view/"]').forEach(a=>{const m=a.href.match(/\/jobs\/view\/(\d+)/);if(m)ids.add(m[1]);});
JSON.stringify([...ids])
```
The feed and the searches are different channels: on seven days between 22 Sept and 2 Oct, most notification ids appeared nowhere in that day's search results (50 of 63 on 2 Oct). The feed is cheap, one page; keep it.

**Job details:**
```js
const r=await fetch('/voyager/api/jobs/jobPostings/'+id+'?decorationId=com.linkedin.voyager.deco.jobs.web.shared.WebFullJobPosting-65',
  {headers:{'csrf-token':window.CSRF,'x-restli-protocol-version':'2.0.0'}});
const j=await r.json();const d=j.data||j;   // the body is j, not j.data
const am=d.applyMethod||{};
const url=(am['com.linkedin.voyager.jobs.OffsiteApply']||{}).companyApplyUrl||'';   // empty = Easy Apply
```
- **`sessionStorage` belongs to the LinkedIn origin in that tab, so read the inbox in a different tab.** Measured 19 Oct 2026: the 60 detail records were stored in `sessionStorage`, the same tab was then navigated to the webmail for the alert emails, and the records were out of reach until the tab went back to linkedin.com, which costs a page load against a run that has already spent its budget. Store the full apply URL in the record too: stripping the query string to keep output printable also stripped the only working link for a Broadbean (aplitrak) posting, and it could not be rebuilt without another detail request.
- Keep full URLs in `sessionStorage`, not `window` (lost on navigation) and not in printed output (`?`, `=` and `&` trigger `[BLOCKED: Cookie/query string data]`; print hostnames, or replace those characters).
- **Read `d.applyingInfo` on every detail before listing anything.** It is `{applied: true, activities: [{type: "APPLY", text: "You applied on <M/D/YYYY>"}], resumeFileName…}` when the candidate already applied through LinkedIn, by hand and before Seekter ever tracked it. Measured 8 Oct 2026: four Easy Apply postings were put on the user's list and some had been applied to days earlier. `applied: true` → record the posting as `applied` with the date from `activities` and leave it off the list. `d.jobApplicationLimitReached` sits next to it.
- `closed=false` is not a liveness check; a posting can stop accepting applications within hours. The employer's page decides.
- `companyDetails` sometimes returns no name; take it from the description's first sentence.

## Easy Apply

Listed, never filled, in both modes. The report gives each one's LinkedIn URL and the CV to pick, and the user sends them.

**Before listing an Easy Apply posting, look for the same role on the employer's own board.** An empty `companyApplyUrl` only says how LinkedIn takes the application, not that the employer has no form of its own. When the job page's URL carries `applicantTrackingSystemName=Greenhouse` (or another ATS), LinkedIn is feeding that ATS, and the employer usually publishes the same posting there. Measured 5 Nov 2026: ESW's "Senior Product Design Engineer" was listed as Easy Apply at fit 3 from the alert card alone; `boards-api.greenhouse.io/v1/boards/esw/jobs` held the identical role, whose full posting read as fit 5 and which was submitted as a company form the same day. Probe the board API (tenant = the company's slug) before writing the Easy Apply list, and fill the company form instead when it exists. **The `seekter-job-resolver` agent does this for the whole batch**: give it one line per posting (`company | title | location | linkedin url | companyApplyUrl or easy-apply`); it returns FOUND with the employer's form, EASYAPPLY or NOT_FOUND, and only FOUND lines are filled (or sent to the scout in a scan run).
