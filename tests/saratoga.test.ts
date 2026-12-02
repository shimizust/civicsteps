import { describe, expect, it } from "vitest";
import { listSaratogaAgendas, parseSaratogaAgenda } from "@/ingest/saratoga";
import { SARATOGA } from "@/ingest/legistar.config";
import { areasFor, citySupportFor } from "@/lib/coverageStatus";

describe("Saratoga council import", () => {
  const row = (title: string) => `<tr class="catAgendaRow"><td>
    <h3>Dec 2, 2026 — Amended Dec 1, 2026 3:25 PM</h3>
    <p><a href="/AgendaCenter/ViewFile/Agenda/_12022026-1498">${title}</a></p></td></tr>`;

  it("indexes the original agenda once and preserves the amendment date", () => {
    const agendas = listSaratogaAgendas(`<table>${row("City Council Regular Meeting Agenda")}${row("City Council Chinese Agenda")}</table>`);
    expect(agendas).toHaveLength(1);
    expect(agendas[0]).toMatchObject({ id: "1498", date: "2026-12-02", updated: "2026-12-01" });
    const text = [
      "SARATOGA CITY COUNCIL", "7:00 PM REGULAR SESSION", "1.1 City Council Minutes",
      "Recommended Action:", "Approve the minutes.", "2.1 Automatic License Plate Reader",
      "Technology Provider Options", "Saratoga City Council Meeting Agenda – December 2, 2026 - Page 4 of 6",
      "\fRecommended Actions:", "1. Consider the agreement.", "Staff Report", "Attachment A",
      "2.2 Animal Services Contract Review", "Recommended Action:", "Direct staff.",
    ].join("\n");
    const items = parseSaratogaAgenda(agendas[0], text);
    expect(items.map((i) => i.external_id)).toEqual(["saratoga:1498:2.1", "saratoga:1498:2.2"]);
    expect(items[0]).toMatchObject({
      title: "Automatic License Plate Reader Technology Provider Options",
      description: "1. Consider the agreement.", event_at: "2026-12-03T03:00:00.000Z",
      jurisdiction_id: SARATOGA.jurisdictionId, source: "civicplus",
    });
    expect(parseSaratogaAgenda(agendas[0], "SARATOGA CITY COUNCIL Special Meeting")[0].event_at).toBeNull();
  });

  it("uses the Saratoga source when a saved ZIP includes its city jurisdiction", () => {
    expect(citySupportFor([SARATOGA.jurisdictionId])).toEqual({ supported: true, name: "Saratoga", scope: "civicplus:saratoga" });
    expect(areasFor("CA", [SARATOGA.jurisdictionId]).map((area) => area.scope)).toEqual(["state:CA", "civicplus:saratoga"]);
  });
});
