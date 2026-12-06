// Paste into javascript_tool, then call ghFill({"<field id or exact label>": "<value>"}).
// Writes text inputs and textareas only. Never clicks, ticks or sends anything.
window.ghFill = (V) => {
  const norm = (s) => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const shown = (e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && r.right > 0 && s.visibility !== "hidden" && s.opacity !== "0" &&
      e.tabIndex !== -1 && e.getAttribute("aria-hidden") !== "true" && !/honeypot|captcha/i.test(e.id + " " + e.name);
  };
  const all = [...(document.querySelector("#application-form") || document).querySelectorAll("input,textarea")]
    .filter((e) => !/^(hidden|file|submit|button)$/.test(e.type) && shown(e))
    .map((e) => {
      const raw = (e.labels && e.labels[0] && e.labels[0].innerText) || e.getAttribute("aria-label") || e.id;
      return { e, raw, label: norm(raw), select: /select__input/.test(e.className), box: /^(checkbox|radio)$/.test(e.type) };
    });
  const out = { set: {}, select: {}, type: {}, toolong: {}, nomatch: [], required: [] };
  for (const [k, v] of Object.entries(V)) {
    if (v === "" || v == null) continue;
    let m = all.filter((f) => f.e.id === k);
    if (!m.length) m = all.filter((f) => f.label === norm(k));
    // A prefix counts only when long and unique: a wrong field is worse than a blank one.
    if (!m.length && norm(k).length >= 15) m = all.filter((f) => f.label.startsWith(norm(k)));
    if (m.length !== 1 || m[0].box) { out.nomatch.push(k); continue; }
    const { e, select } = m[0], id = e.id || k, max = +e.getAttribute("maxlength");
    if (select) out.select[id] = v;
    else if (e.type === "tel" || id === "phone") out.type[id] = v;
    else if (max > 0 && String(v).length > max) out.toolong[id] = max;
    else {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(e, String(v));
      for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true }));
      out.set[k] = e.value.length > 60 ? e.value.slice(0, 40) + "... (" + e.value.length + " chars)" : e.value;
    }
  }
  for (const f of all) {
    const e = f.e;
    if (!(e.required || e.getAttribute("aria-required") === "true" || /\*\s*$/.test(f.raw))) continue;
    const filled = f.box ? all.some((g) => g.box && g.e.name === e.name && g.e.checked)
      : f.select ? !!e.closest('[class*="select__control"]')?.querySelector('[class*="single-value"],[class*="singleValue"],[class*="multi-value"]')
      : !!e.value;
    if (!filled) out.required.push(e.id + ": " + f.raw.slice(0, 80));
  }
  return JSON.stringify(out);
};
