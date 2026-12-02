import { execFileSync } from "node:child_process";
import { load } from "cheerio";
import type { OfficialRow } from "@/lib/civic/officials";
import { SARATOGA } from "./legistar.config";
import { truncate, type NormalizedItem } from "./normalize";

const origin = "https://www.saratoga.ca.us";
const agendaCenter = origin + "/AgendaCenter/City-Council-13";
const roster = origin + "/241/City-Council";
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

async function getPage(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Saratoga returned ${response.status} for ${url}`);
  return response;
}

type Agenda = { id: string; title: string; date: string; updated: string; url: string };

export function listSaratogaAgendas(html: string): Agenda[] {
  const $ = load(html);
  const agendas: Agenda[] = [];
  $("tr.catAgendaRow").each((_, el) => {
    const link = $(el).find("p a").first();
    const path = link.attr("href") ?? "";
    const match = /^\/AgendaCenter\/ViewFile\/Agenda\/_(\d{2})(\d{2})(\d{4})-(\d+)$/i.exec(path);
    const title = clean(link.text());
    if (!match || !/city council/i.test(title) || /chinese|mandarin|translated/i.test(title)) return;
    const [, month, day, year, id] = match;
    const date = `${year}-${month}-${day}`;
    const revision = clean($(el).find("h3").text()).match(/(?:Posted|Amended) (\w+ \d{1,2}, \d{4})/i);
    const updated = revision ? new Date(revision[1] + " 12:00 UTC").toISOString().slice(0, 10) : date;
    agendas.push({ id, title, date, updated, url: origin + path });
  });
  if (!agendas.length) throw new Error("No Saratoga council agenda links recognized");
  return agendas;
}

function sessionTime(text: string, date: string) {
  const time = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)\s+REGULAR SESSION\b/im.exec(text);
  if (!time) return null;
  const hour = Number(time[1]) % 12 + (time[3].toUpperCase() === "PM" ? 12 : 0);
  const zone = new Intl.DateTimeFormat("en", { timeZone: "America/Los_Angeles", timeZoneName: "longOffset" })
    .formatToParts(new Date(date + "T20:00:00Z")).find((p) => p.type === "timeZoneName")!.value;
  return new Date(`${date}T${String(hour).padStart(2, "0")}:${time[2]}:00${zone.slice(3)}`).toISOString();
}

export function parseSaratogaAgenda(agenda: Agenda, pdfText: string): NormalizedItem[] {
  const text = pdfText.replace(/^.*Saratoga City Council Meeting Agenda[^\n]*Page \d+ of \d+.*$/gim, "").replaceAll("\f", "\n");
  if (!/saratoga city council/i.test(text)) throw new Error(`Unreadable Saratoga agenda ${agenda.id}`);
  const event = sessionTime(text, agenda.date);
  const base = {
    source: SARATOGA.provider, level: "city", type: "agenda_item", state: SARATOGA.state,
    jurisdiction_id: SARATOGA.jurisdictionId, agency: "Saratoga City Council",
    last_action_at: agenda.updated, last_action: "Agenda published or amended", url: agenda.url,
    action_url: agenda.url, event_at: event,
  } as const;
  const entries: NormalizedItem[] = [];
  const sections = [...text.matchAll(/^[ \t]*(\d+\.\d+)[ \t]+/gm)];
  for (const [index, section] of sections.entries()) {
    const number = section[1];
    const body = text.slice(section.index + section[0].length, sections[index + 1]?.index);
    const [heading, action] = body.split(/^\s*Recommended Actions?\s*:\s*/im, 2);
    const title = clean(heading.trim().split(/\n\s*\n/)[0]);
    if (/^(?:City Council (?:Meeting )?Minutes|Accounts Payable Check Registers)$/i.test(title)) continue;
    const description = action && clean(action.trim().split(/\n\s*(?:Staff Report\b|Attachment\b|\n)/i)[0]);
    entries.push({
      ...base, external_id: `saratoga:${agenda.id}:${number}`, title: truncate(title, 300),
      description: description ? truncate(description, 6000) : null,
    });
  }
  // Special meetings sometimes publish a schedule without numbered business.
  if (!sections.length) entries.push({
    ...base, external_id: `saratoga:${agenda.id}:meeting`,
    title: `${agenda.title} (${agenda.date})`, description: null,
  });
  return entries;
}

export async function fetchSaratogaItems(since: Date): Promise<NormalizedItem[]> {
  const agendas = listSaratogaAgendas(await (await getPage(agendaCenter)).text());
  const cutoff = since.toISOString().slice(0, 10);
  const items: NormalizedItem[] = [];
  for (const agenda of agendas) {
    if (agenda.date < cutoff && agenda.updated < cutoff) continue;
    const pdf = Buffer.from(await (await getPage(agenda.url)).arrayBuffer());
    const text = execFileSync("pdftotext", ["-layout", "-", "-"], {
      input: pdf, encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
    });
    items.push(...parseSaratogaAgenda(agenda, text));
  }
  return items;
}

export async function fetchSaratogaMembers(): Promise<OfficialRow[]> {
  const $ = load(await (await getPage(roster)).text());
  const members: OfficialRow[] = [];
  $("a:has(strong)").each((_, el) => {
    const match = /^(Vice Mayor|Mayor|Council Member) (.+)$/i.exec(clean($(el).text()));
    if (!match) return;
    const website = new URL($(el).attr("href")!, origin);
    const pageId = website.pathname.match(/^\/(\d+)\//)?.[1];
    if (!pageId) throw new Error("Saratoga member profile has no page ID");
    const card = $(el).parent();
    const photo = card.find("img").attr("src");
    const email = card.find('a[href^="mailto:"]').attr("href")?.slice(7);
    const phone = card.text().match(/\b\d{3}[. -]\d{3}[. -]\d{4}\b/)?.[0];
    members.push({
      id: `saratoga:council:${pageId}`, name: match[2], office: `Saratoga ${match[1]}`,
      level: "city", state: SARATOGA.state, jurisdiction_id: SARATOGA.jurisdictionId,
      photo_url: photo ? new URL(photo, origin).href : null, updated_at: new Date().toISOString(),
      contacts: { website: website.href, emails: email ? [email] : [], phones: phone ? [phone] : [] },
    });
  });
  if (!members.length) throw new Error("No members recognized on Saratoga's council roster");
  return members;
}
