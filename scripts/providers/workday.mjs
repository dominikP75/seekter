// Workday's public job search (the endpoint its own career site calls). It searches rather than
// lists, so it runs one search per profile query, 20 results a page, three pages at most.
// slug: "<tenant>.<wdN>/<site>", read off a posting URL: cloudera.wd5.myworkdayjobs.com/External_Career
// → "cloudera.wd5/External_Career".
const PAGE = 20, PAGES = 3;
export default async function board(slug, net) {
  const m = String(slug).match(/^([\w-]+)\.(wd\d+)\/([\w-]+)$/);
  if (!m) return null;
  const [, tenant, wd, site] = m, host = `https://${tenant}.${wd}.myworkdayjobs.com`;
  const seen = new Map();
  let reachable = false;
  for (const q of net.queries.length ? net.queries : [""]) {
    for (let page = 0; page < PAGES; page++) {
      const d = await net.json(`${host}/wday/cxs/${tenant}/${site}/jobs`, { appliedFacets: {}, limit: PAGE, offset: page * PAGE, searchText: q });
      if (!d || !Array.isArray(d.jobPostings)) break;
      reachable = true;
      for (const j of d.jobPostings) {
        if (!j.externalPath || seen.has(j.externalPath)) continue;
        seen.set(j.externalPath, { title: j.title, location: [j.locationsText, j.remoteType].filter(Boolean).join(" · "),
          url: `${host}/en-US/${site}${j.externalPath}` });
      }
      if ((page + 1) * PAGE >= (d.total ?? 0)) break;
    }
  }
  return reachable ? [...seen.values()] : null;
}

// The career site's own job endpoint for a posting URL (tenant, site and the posting's path).
function jobApi(url) {
  const m = url.match(/\/\/([\w-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)(\/job\/[^?#]+?)(?:\/apply[^?#]*)?(?:[?#]|$)/);
  if (!m) return null;
  const [, tenant, wd, site, jobPath] = m;
  return `https://${tenant}.${wd}.myworkdayjobs.com/wday/cxs/${tenant}/${site}${jobPath}`;
}

// The posting's text. The HTML page renders client-side and has no text, so read the endpoint.
export async function posting(url, net) {
  const api = jobApi(url);
  if (!api) return null;
  const d = await net.json(api);
  const j = d && d.jobPostingInfo;
  if (!j || !j.title) return null;
  return { title: j.title, location: [j.location, ...(j.additionalLocations || []), j.remoteType].filter(Boolean).join(" · "),
    html: j.jobDescription || "" };
}

// Is one posting still open? The job endpoint answers 404 "not found" once the posting is gone.
export async function live(url, net) {
  const api = jobApi(url);
  if (!api) return null;
  const r = await net.status(api);
  if (r.status === 200) return "open";
  if (r.status === 404) return "closed";
  // A withdrawn posting answers 403 with errorCode "S22"; any other 403 says nothing.
  if (r.status === 403 && /"errorCode"\s*:\s*"S22"/.test(r.body)) return "closed";
  return null;
}
