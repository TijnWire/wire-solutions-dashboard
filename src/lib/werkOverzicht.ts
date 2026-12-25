// Projectbeheer: al het lopende werk uit alle onderdelen (brieven, bodemonderzoeken, buurtaanpak,
// gasleidingen, saneren, schouwafspraken) in één lijst — wat loopt er, voor wie, hoe ver is het.
import type { Brievenronde, SchouwMap, Schouwafspraak, Buurtaanpak, GasProject, GasAdres, Sanering, TauwOpdracht } from "./types";
import { TAUW_STATUS_LABEL } from "./types";
import { toegewezenIds } from "./toewijzing";
import { normPlaats } from "./schouw";
import { bodemAdressen } from "./bodemStand";
import type { NavTarget } from "../store/NavContext";

export type WerkSoort = "Brieven" | "Bodemonderzoek" | "Schouwafspraken" | "Buurtaanpak" | "Gasleidingen" | "Saneren" | "TAUW";

export type WerkItem = {
  id: string;
  soort: WerkSoort;
  naam: string;
  sub?: string;          // plaats / regio
  pd?: string;
  mensen: string[];      // user ids
  klaar: number;
  totaal: number;
  eenheid: string;       // "brieven bezorgd", "afspraken gemaakt", …
  deadline?: string;     // ISO
  status: string;
  statusTone: "green" | "amber" | "indigo" | "slate" | "red";
  bijBoekhouding: boolean;
  nav: { key: string; target?: NavTarget };
  week?: { n: number; tekst: string }; // alleen bij een gekozen week: wat er in die week gebeurt
};

// Gekozen week: maandag t/m zondag (ISO). Schouwafspraken worden minimaal een week vooruit gepland,
// dus bij week N tellen we de schouwafspraken van week N+1.
export type WeekKeuze = { van: string; tot: string; nr: number };
const plus7 = (iso: string) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const inWeek = (d: string | undefined, w: WeekKeuze) => !!d && d.slice(0, 10) >= w.van && d.slice(0, 10) <= w.tot;

type Bronnen = {
  rondes: Brievenronde[];
  schouwMappen: SchouwMap[];
  schouwafspraken: Schouwafspraak[];
  buurtaanpak: Buurtaanpak[];
  gasProjecten: GasProject[];
  gasAdressen: GasAdres[];
  saneringen: Sanering[];
  tauwOpdrachten: TauwOpdracht[];
};


export function lopendWerk(b: Bronnen, wk?: WeekKeuze): WerkItem[] {
  const volgende = wk ? { van: plus7(wk.van), tot: plus7(wk.tot), nr: wk.nr + 1 } : undefined;
  const uit: WerkItem[] = [];

  // Brieven — per map (alle straten van één import samen).
  const mappen = new Map<string, Brievenronde[]>();
  for (const r of b.rondes) {
    if ((r as { verwijderd?: boolean }).verwijderd || r.boekhouding === "gefactureerd") continue;
    const k = r.mapNaam || `ronde-${r.id}`;
    mappen.set(k, [...(mappen.get(k) ?? []), r]);
  }
  for (const [k, rs] of mappen) {
    const adr = rs.flatMap((r) => r.adressen.filter((a) => !a.ontbreekt));
    const klaar = adr.filter((a) => a.status !== "Te doen").length;
    const mensen = [...new Set(rs.flatMap((r) => toegewezenIds(r)))];
    const boek = rs.every((r) => r.boekhouding === "te_factureren");
    const deadline = rs.map((r) => r.deadline).filter(Boolean).sort()[0];
    uit.push({
      id: "br-" + k, soort: "Brieven", naam: rs[0].mapNaam || rs[0].straat, sub: [...new Set(rs.map((r) => r.plaats).filter(Boolean))].join(", "),
      pd: rs.find((r) => r.pdNummer)?.pdNummer, mensen, klaar, totaal: adr.length, eenheid: "brieven bezorgd", deadline,
      status: boek ? "Bij boekhouding" : klaar === adr.length && adr.length ? "Klaar" : klaar ? "Bezig" : mensen.length ? "Toegewezen" : "Nog niet gestart",
      statusTone: boek ? "indigo" : klaar === adr.length && adr.length ? "green" : klaar ? "amber" : "slate", bijBoekhouding: boek,
      nav: rs[0].mapNaam ? { key: "brieven", target: { brievenMap: rs[0].mapNaam } } : { key: "brieven", target: { ronde: rs[0].id } },
      week: wk ? { n: adr.filter((a) => a.status === "Gegooid" && inWeek(a.gegooidOp, wk)).length, tekst: `brieven bezorgd in week ${wk.nr}` } : undefined,
    });
  }

  // Bodemonderzoeken en Schouwafspraken — per plaats-map.
  // Twee mappen met dezelfde plaatsnaam (bijv. "Lexmond" en "lexmond") tellen als één: anders telden
  // dezelfde adressen dubbel mee (25-12-2026).
  const gezienMap = new Set<string>();
  for (const m of b.schouwMappen) {
    if (m.boekhouding === "gefactureerd") continue;
    const mapSleutel = `${m.soort === "bodem" ? "b" : "s"}|${normPlaats(m.naam)}`;
    if (gezienMap.has(mapSleutel)) continue;
    gezienMap.add(mapSleutel);
    const bodem = m.soort === "bodem";
    const afs = b.schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && (a.soort === "bodem") === bodem && normPlaats(a.plaats) === normPlaats(m.naam));
    // Wij houden alleen bij of er een afspraak is gemaakt; de uitvoering bewaakt de opdrachtgever.
    // Bodemonderzoek heeft een adressenlijst (x van y afgesproken); schouwafspraken alleen een telling.
    const bodemLijst = bodem ? bodemAdressen(normPlaats(m.naam), b.gasAdressen, afs).filter((a) => a.status !== "weigert") : [];
    const klaar = bodem && bodemLijst.length ? bodemLijst.filter((a) => a.status === "afgesproken" || a.status === "vrij").length : afs.length;
    const totaal = bodem ? bodemLijst.length : 0;
    const mensen = [...new Set([...toegewezenIds(m), ...afs.flatMap((a) => toegewezenIds(a as never))])];
    const boek = m.boekhouding === "te_factureren";
    // Alle adressen afgesproken (bijv. Nieuwersluis): geen lopend werk meer, tenzij het al bij de boekhouding ligt.
    if (bodem && !boek && totaal > 0 && klaar >= totaal) continue;
    uit.push({
      id: "sm-" + m.id, soort: bodem ? "Bodemonderzoek" : "Schouwafspraken", naam: m.naam, pd: m.pdNummer, mensen, klaar, totaal,
      eenheid: "afspraken gemaakt",
      status: boek ? "Bij boekhouding" : m.afgerondOp ? "Afgerond" : klaar ? "Afspraken gemaakt" : "Nog geen afspraken",
      statusTone: boek ? "indigo" : m.afgerondOp ? "green" : klaar ? "amber" : "slate", bijBoekhouding: boek,
      nav: { key: bodem ? "tauw" : "schouwafspraken", target: { schouwMap: m.naam } },
      week: wk ? (bodem
        ? { n: afs.filter((a) => inWeek(a.datum, wk)).length, tekst: `afspraken in week ${wk.nr}` }
        : { n: afs.filter((a) => inWeek(a.datum, volgende!)).length, tekst: `afspraken voor week ${volgende!.nr}` }) : undefined,
    });
  }

  // Buurtaanpak
  for (const x of b.buurtaanpak) {
    if (x.gearchiveerd || x.boekhouding === "gefactureerd") continue;
    const klaar = x.adressen.filter((a) => a.bevestigd).length;
    const boek = x.boekhouding === "te_factureren";
    uit.push({
      id: "ba-" + x.id, soort: "Buurtaanpak", naam: x.naam, sub: [x.regio, x.opdrachtgever].filter(Boolean).join(" · "), pd: x.pdNummer, mensen: toegewezenIds(x),
      klaar, totaal: x.adressen.length, eenheid: "afspraken gemaakt", deadline: x.deadline,
      status: boek ? "Bij boekhouding" : x.afgerondOp ? "Afgerond" : klaar ? "Afspraken gemaakt" : "Nog geen afspraken",
      statusTone: boek ? "indigo" : x.afgerondOp ? "green" : "amber", bijBoekhouding: boek,
      nav: { key: "buurtaanpak", target: { buurtaanpakId: x.id } },
      week: wk ? { n: x.adressen.filter((a) => a.bevestigd && inWeek(a.datum, wk)).length, tekst: `afspraken in week ${wk.nr}` } : undefined,
    });
  }

  // Gasleidingen
  for (const g of b.gasProjecten) {
    if (g.gearchiveerd) continue;
    const adr = b.gasAdressen.filter((a) => a.projectId === g.id);
    const klaar = adr.filter((a) => a.status === "afgesproken").length;
    const weigert = adr.filter((a) => a.status === "weigert").length;
    // Isolatie/weigert kan niet worden afgesproken: telt niet mee in "x van y" (zelfde als Projectbeheer).
    const uitvoerbaar = adr.length - weigert;
    uit.push({
      id: "gas-" + g.id, soort: "Gasleidingen", naam: g.naam, sub: g.vanaf ? `vanaf ${g.vanaf.split("-").reverse().join("-")}` : undefined, pd: g.pdNummer, mensen: toegewezenIds(g),
      klaar, totaal: uitvoerbaar, eenheid: "afspraken gemaakt", deadline: g.tot,
      status: klaar >= uitvoerbaar && uitvoerbaar ? "Alles afgesproken" : weigert ? `${weigert} isolatie` : "Bezig",
      statusTone: klaar >= uitvoerbaar && uitvoerbaar ? "green" : weigert ? "red" : "amber", bijBoekhouding: false,
      nav: { key: "gas", target: { gasProject: g.id } },
      week: wk ? { n: adr.filter((a) => a.status === "afgesproken" && inWeek(a.datum, wk)).length, tekst: `afspraken in week ${wk.nr}` } : undefined,
    });
  }

  // Saneren
  for (const s of b.saneringen) {
    if (s.gearchiveerd || s.verwijderd) continue;
    const klaar = s.adressen.filter((a) => (a as { bevestigd?: boolean }).bevestigd).length;
    uit.push({
      id: "san-" + s.id, soort: "Saneren", naam: s.naam, sub: s.regio, mensen: toegewezenIds(s), klaar, totaal: s.adressen.length,
      eenheid: "afspraken gemaakt", deadline: s.deadline, status: TAUW_STATUS_LABEL[s.status] ?? s.status,
      statusTone: s.status === "gecontroleerd" || s.status === "verstuurd" ? "green" : s.status === "ter_controle" ? "indigo" : s.status === "toegewezen" ? "amber" : "slate", bijBoekhouding: false,
      nav: { key: "saneren", target: { saneringId: s.id } },
      week: wk ? { n: s.adressen.filter((a) => inWeek((a as { datum?: string }).datum, wk)).length, tekst: `afspraken in week ${wk.nr}` } : undefined,
    });
  }

  // TAUW-opdrachten
  for (const t of b.tauwOpdrachten) {
    if (t.gearchiveerd) continue;
    uit.push({
      id: "tw-" + t.id, soort: "TAUW", naam: t.referentie || "TAUW-opdracht", sub: t.regio, pd: t.pdNummer, mensen: [...new Set([...toegewezenIds(t), ...(t.team ?? [])])],
      klaar: 0, totaal: t.adressen.length, eenheid: "adressen", deadline: t.deadline, status: TAUW_STATUS_LABEL[t.status] ?? t.status,
      statusTone: t.status === "gecontroleerd" || t.status === "verstuurd" ? "green" : t.status === "ter_controle" ? "indigo" : t.status === "toegewezen" ? "amber" : "slate", bijBoekhouding: false,
      nav: { key: "tauw", target: { tauwId: t.id } },
      week: wk ? { n: 0, tekst: `in week ${wk.nr}` } : undefined,
    });
  }

  return uit;
}
