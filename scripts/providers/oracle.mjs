// Oracle Cloud HCM Recruiting (the "Candidate Experience" career sites). Its public REST
// endpoint is the one the career site's own page calls: no login, no cookie. It lists the whole
// board, newest first, 200 a page, up to 2000 postings (the larger boards have thousands).
// slug: "<host>/<siteNumber>", read off a posting URL:
// jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/210787708
// → "jpmc.fa.oraclecloud.com/CX_1001".
const PAGE = 200, CAP = 2000;
const HOST = /^[\w.-]+\.oraclecloud\.com$/;
const api = (host) => `https://${host}/hcmRestApi/resources/latest`;
const jobUrl = (host, site, id) => `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${id}`;

export default async function board(slug, net) {
  const m = String(slug).match(/^([\w.-]+)\/([\w-]+)$/);
  if (!m || !HOST.test(m[1])) return null;
  const [, host, site] = m, out = [];
  for (let offset = 0; offset < CAP; offset += PAGE) {
    const d = await net.json(`${api(host)}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=` +
      `findReqs;siteNumber=${site},limit=${PAGE},offset=${offset},sortBy=POSTING_DATES_DESC`);
    const it = d && Array.isArray(d.items) ? d.items[0] : null;
    if (!it) return out.length ? out : null;
    const list = it.requisitionList || [];
    for (const j of list) out.push({ title: j.Title, location: [j.PrimaryLocation, j.WorkplaceType].filter(Boolean).join(" · "), url: jobUrl(host, site, j.Id) });
    if (list.length < PAGE || offset + PAGE >= (it.TotalJobsCount ?? 0)) break;
  }
  return out;
}

const parse = (url) => url.match(/\/\/([\w.-]+\.oraclecloud\.com)\/hcmUI\/CandidateExperience\/[\w-]+\/sites\/([\w-]+)\/job\/(\d+)/);
const detail = ([, host, site, id]) =>
  `${api(host)}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${id}%22,siteNumber=${site}`;

// A posting that is gone answers 200 with an empty items list.
export async function live(url, net) {
  const m = parse(url);
  if (!m) return null;
  const r = await net.status(detail(m));
  if (r.status !== 200) return null;
  try { return JSON.parse(r.body).items?.length ? "open" : "closed"; } catch { return null; }
}

export async function posting(url, net) {
  const m = parse(url);
  if (!m) return null;
  const j = ((await net.json(detail(m))) || {}).items?.[0];
  if (!j) return null;
  const html = [j.ExternalDescriptionStr, j.ExternalResponsibilitiesStr, j.ExternalQualificationsStr].filter(Boolean).join("\n");
  return { title: j.Title, location: j.PrimaryLocation || "", html, remote: /remote/i.test(j.WorkplaceType || "") || undefined };
}
