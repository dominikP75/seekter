# Greenhouse: digest

`_digest.md` still binds. A rule changed in `greenhouse.md` changes here. `grep -n -i -B2 -A8 "<word>" reference/ats/greenhouse.md` when: a company-site iframe or redirect (`embed`), Drupal/okta (`Drupal`), a dropdown or phone that will not take (`PICKOPT`, `intl-tel`), a multi-select or education field (`Multi-select`, `school--0`), no scroll (`Scrolling`), any other error.

## Order
1. Embed URL if the form is in an iframe or the board redirects: `https://job-boards.greenhouse.io/embed/job_app?for=<co>&token=<id>` (EU: `job-boards.eu.`). It shows no job title: title the tab with the role, name it in a hand-off.
2. Fill text fields (script below), then dropdowns, location, phone.
3. **CV LAST**, then submit at once (re-renders drop it). `find` the file input, `file_upload`; the input then vanishes (normal).
4. Submit, read the result, confirm the thank-you page.

## Fill script (`job-boards.greenhouse.io` forms only)
Read `scripts/greenhouse_fill.js` once; send its whole text plus a last line `ghFill({...})` as one `javascript_tool` call. Same page later: send only `ghFill({...})`. Keys: element id (`first_name`, `question_<n>`) or exact label. Values come only from the profile; free text has passed `claims.mjs`. Result: `set` read back; `select` = dropdowns to pick yourself; `type` = type for real; `toolong` = over maxlength, not written; `nomatch` = key found no single text field; `required` = visible required fields still empty. Files are not listed.

## Fields
- `question_*`: check `className` before writing. `select__input` = react-select (even when it reads like an essay prompt); `input__single-line` = free text (even when it reads like Yes/No). Never native-set a select; clear stray text with an empty setter value first. Check ids by `label[for]`.
- Dropdown: `document.getElementById(id).focus()`, `computer type` enough of the option to be unique, read the visible options, `Return`. "No" also matches "non-immigrant": for sentence options type more ("No, I am not"). Without filtering, `ArrowDown`+`Enter` picks the second option.
- Verify each pick by `[class*="single-value"]`/`[class*=singleValue]` text or zoom; `.value` is always empty. Shown but "This field is required" on submit: re-pick by keyboard (do required consent selects by keyboard from the start). `Escape` before clicking elsewhere with a menu open.
- Phone: never by JS. Click, `cmd+a`, `BackSpace`, `computer type` the national number.
- `#country` (between Email and Phone) is the dial code, not residence, and a react-select: always fill it (click, check `document.activeElement.id==='country'`, pick "<Country> +<code>"). The flag button does not satisfy it. If phone still fails: `grep` `intl-tel`.
- Location (City) is a geocoder: click, type, wait 3 s, click the suggestion; confirm by screenshot.

## Safety and hand-off
- Demographic questions (EEO selects and survey): fill from the profile's standard answers; no value in the profile: leave blank or decline. A race select may appear only after Hispanic = No. If an answer in an optional survey makes a demographic consent box required: never tick it; clear that survey's answers with their x until all read "Select...". If a demographic question and consent are hard-required: only when the profile supplies the value and consent is a precondition of applying, answer, tick and note it for the caller; profile withholds the value: HANDOFF.
- "How did you hear" with only company channels and no "other": HANDOFF.
- Visible reCAPTCHA box (seen on Drupal tenants): fill, leave the tab, HANDOFF. Never touch it.
- Another company's name in an employee question is parent boilerplate: answer as asked.

## Submit
- Before: `[...document.querySelectorAll('input[maxlength],textarea[maxlength]')].filter(e=>e.value.length>+e.getAttribute('maxlength')).map(e=>e.id)` must be empty. Some company forms cap length server-side (900) or want E.164 phone.
- Required questions can stay hidden until the first failed submit: fill the new ones, re-check the CV, submit again.
- "Phone is required" / "Select a country" stay painted after a fix: submit once more. Still there: fill `#country`. Never dismiss any other field error as stale ("1 error" naming a field is often maxlength).
