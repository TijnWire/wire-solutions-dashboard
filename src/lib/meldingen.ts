import type { Bedrijf, Instellingen, Verlof, Taak, Brievenronde, Afspraak, Voorschouw, User, Project, ProjectPost, TauwOpdracht, Sanering, Buurtaanpak, SchouwMap } from "./types";
import { supabaseAan } from "./supabase";
import { bodemTeFactureren } from "./schouw";
import { isToegewezen } from "./toewijzing";
import { magVerlofBeoordelen } from "./rechten";
import type { Factuur, Boete } from "./types";
import { isVerlopen, isAfgehandeld, huidigBoeteMoment } from "./boetes";
import { herinneringNodig, dagenTussen, vandaagISO, vervaldatum, pvFase } from "./pvStaten";

const isISODatum = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const dezeISO = (offset = 0) => { const t = new Date(); t.setDate(t.getDate() + offset); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

export type Melding = {
  id: string;
  ernst: "info" | "waarschuwing";
  titel: string;
  tekst: string;
  navKey?: string; // waar de melding heen linkt
  target?: { ronde?: string; locatie?: string; project?: string; tauwId?: string; saneringId?: string; buurtaanpakId?: string };
};

// Systeemmeldingen voor de leiding (incomplete gegevens, integraties, openstaande aanvragen).
export function berekenMeldingen(bedrijf: Bedrijf, inst: Instellingen, _verlof: Verlof[], projects: Project[]): Melding[] {
  const m: Melding[] = [];
  // Afgeronde projecten die nog naar de boekhouding gestuurd moeten worden.
  for (const p of projects.filter((p) => p.afgerondOp && !p.boekhouding)) {
    m.push({ id: "proj-klaar-" + p.id, ernst: "info", titel: `Project afgerond: ${p.naam}`, tekst: "Klaar om naar de boekhouding te sturen.", navKey: "projecten", target: { project: p.id } });
  }
  if (!supabaseAan && !inst.supabaseUrl) m.push({ id: "db", ernst: "info", titel: "Geen centrale database", tekst: "Gegevens staan nu lokaal op elk apparaat. Koppel Supabase om alles te delen.", navKey: "instellingen" });
  if (!bedrijf.btw) m.push({ id: "btw", ernst: "waarschuwing", titel: "BTW-nummer ontbreekt", tekst: "Vul je BTW-nummer in bij Instellingen voor volledige facturen.", navKey: "instellingen" });
  if (!bedrijf.iban) m.push({ id: "iban", ernst: "waarschuwing", titel: "IBAN ontbreekt", tekst: "Vul je IBAN in zodat klanten weten waarheen te betalen.", navKey: "instellingen" });
  return m;
}

type MeldingData = {
  taken: Taak[];
  rondes: Brievenronde[];
  afspraken: Afspraak[];
  voorschouwen: Voorschouw[];
  voorschouwMappen?: { id: string; gearchiveerd?: boolean; gereedVoorStedin?: boolean }[];
  projects: Project[];
  projectPosts: ProjectPost[];
  tauwOpdrachten: TauwOpdracht[];
  saneringen: Sanering[];
  buurtaanpak: Buurtaanpak[];
  users: User[];
  bedrijf: Bedrijf;
  instellingen: Instellingen;
  verlof: Verlof[];
  schouwMappen?: SchouwMap[];
  facturen?: Factuur[];
  boetes?: Boete[];
};

// Persoonlijke meldingen per gebruiker — wat moet deze persoon oppakken?
export function meldingenVoor(user: User, data: MeldingData): Melding[] {
  const { taken, rondes, afspraken, voorschouwen, voorschouwMappen, projects, projectPosts, saneringen, buurtaanpak, users, bedrijf, instellingen, verlof } = data;
  const m: Melding[] = [];
  const isLeiding = user.rol === "eigenaar" || user.rol === "beheer" || user.rol === "hr";

  // Open taken
  const openTaken = taken.filter((t) => (isToegewezen(t, user.id) || t.toegewezenAan === "") && t.status !== "Klaar"); // "" = hele team
  if (openTaken.length) m.push({ id: "taken", ernst: "info", titel: `${openTaken.length} ${openTaken.length === 1 ? "taak" : "taken"} te doen`, tekst: "Bekijk je openstaande taken in Mijn werk.", navKey: "mijnwerk" });

  // Toegewezen brievenrondes met nog te gooien adressen
  for (const r of rondes.filter((r) => isToegewezen(r, user.id) && !r.verwijderd)) {
    const open = r.adressen.filter((a) => !a.ontbreekt && a.status === "Te doen").length;
    if (open > 0) m.push({ id: "ronde-" + r.id, ernst: "info", titel: `Brieven: ${r.straat}`, tekst: `Nog ${open} adres${open === 1 ? "" : "sen"} te gooien.`, navKey: "brieven", target: { ronde: r.id } });
  }

  // Toegewezen afspraken (nog niet afgerond/geannuleerd), gegroepeerd per locatie
  const groepen = new Map<string, number>();
  for (const a of afspraken.filter((a) => isToegewezen(a, user.id) && a.status !== "Afgerond" && a.status !== "Geannuleerd")) {
    groepen.set(a.locatie, (groepen.get(a.locatie) ?? 0) + 1);
  }
  for (const [loc, n] of groepen) m.push({ id: "afspr-" + loc, ernst: "info", titel: `Afspraken: ${loc}`, tekst: `${n} afspraak${n === 1 ? "" : "en"} te doen.`, navKey: "afspraken", target: { locatie: loc } });

  // Afspraak gaat niet door — waarschuw zolang de betrokkenen nog niet geïnformeerd zijn.
  for (const a of afspraken.filter((a) => a.status === "Geannuleerd" && !a.annuleringGemeld && (isLeiding || isToegewezen(a, user.id)))) {
    m.push({ id: "afspr-annul-" + a.id, ernst: "waarschuwing", titel: `Afspraak vervalt: ${`${a.straat} ${a.huisnummer}`.trim() || a.locatie}`, tekst: `Informeer ${a.klantNaam || "de klant"} (${a.locatie}) dat de afspraak niet doorgaat.`, navKey: "afspraken", target: { locatie: a.locatie } });
  }

  // Saneren: bevestigings-sms 24u vóór de afspraak. Pas zodra bij élk adres een afspraak is gemaakt,
  // en alleen voor afspraken die vandaag of morgen plaatsvinden en nog geen bevestiging hebben gehad.
  const vandaag = dezeISO(0), morgen = dezeISO(1);
  for (const s of saneringen.filter((s) => !s.gearchiveerd && !s.verwijderd && (isLeiding || isToegewezen(s, user.id)))) {
    if (s.adressen.length === 0 || !s.adressen.every((a) => a.bevestigd)) continue;
    const teVersturen = s.adressen.filter((a) => a.telefoon.trim() && isISODatum(a.datum) && !a.herinnerVerstuurdOp && a.datum >= vandaag && a.datum <= morgen).length;
    if (teVersturen > 0) m.push({ id: "san-sms-" + s.id, ernst: "waarschuwing", titel: `${teVersturen} bevestigings-sms te versturen`, tekst: `Stuur de bewoners van “${s.naam}” vandaag nog de afspraakbevestiging — hun afspraak is vandaag of morgen (24 uur vooraf).`, navKey: "saneren", target: { saneringId: s.id } });
  }

  // Buurtaanpak: SMS-herinnering 24u vóór de afspraak — voor bevestigde adressen met een telefoonnummer
  // waarvan de uitvoerdatum vandaag of morgen is en die nog geen herinnering hebben gehad.
  for (const b of buurtaanpak.filter((b) => !b.gearchiveerd && (isLeiding || isToegewezen(b, user.id)))) {
    const teVersturen = b.adressen.filter((a) => a.bevestigd && a.telefoon.trim() && isISODatum(a.datum) && !a.herinnerVerstuurdOp && a.datum >= vandaag && a.datum <= morgen).length;
    if (teVersturen > 0) m.push({ id: "buurt-sms-" + b.id, ernst: "waarschuwing", titel: `${teVersturen} SMS-herinnering${teVersturen === 1 ? "" : "en"} te versturen`, tekst: `Stuur de bewoners van “${b.naam}” de afspraakbevestiging namens Stedin — hun afspraak is vandaag of morgen (24 uur vooraf).`, navKey: "buurtaanpak", target: { buurtaanpakId: b.id } });
  }

  // Concept-voorschouwen nog niet ingediend
  const concepten = voorschouwen.filter((v) => v.ingevuldDoor === user.id && v.status === "Concept");
  if (concepten.length) m.push({ id: "vs", ernst: "waarschuwing", titel: `${concepten.length} voorschouw${concepten.length === 1 ? "" : "en"} niet ingediend`, tekst: "Dien je concept-voorschouwen in.", navKey: "voorschouwen" });

  // Ingediende voorschouwen zonder foto — foto's zijn verplicht, dus deze moeten aangevuld worden.
  // Alleen wat nog in het overzicht staat. Een map die is gearchiveerd of al naar Stedin is gegaan, is
  // afgehandeld; die telt hier niet meer mee. Zonder deze grens meldde de app 96 ontbrekende foto's
  // terwijl er maar 23 in beeld stonden — en een melding waar je niets mee kunt, leer je wegklikken.
  const afgehandeldeMappen = new Set(
    (voorschouwMappen ?? []).filter((mp) => mp.gearchiveerd || mp.gereedVoorStedin).map((mp) => mp.id),
  );
  const eigenOfAlleVs = (isLeiding ? voorschouwen : voorschouwen.filter((v) => v.ingevuldDoor === user.id))
    .filter((v) => !v.mapId || !afgehandeldeMappen.has(v.mapId));
  const zonderFoto = eigenOfAlleVs.filter((v) => v.status === "Ingediend" && (!v.fotos || v.fotos.length === 0)).length;
  if (zonderFoto > 0) m.push({ id: "vs-foto", ernst: "waarschuwing", titel: `${zonderFoto} voorschouw${zonderFoto === 1 ? "" : "en"} zonder foto`, tekst: "Foto's zijn verplicht — open Voorschouwen en vul de ontbrekende foto's aan.", navKey: "voorschouwen" });

  // Nieuwe verlofaanvragen → bij Tijn en Roxanne
  if (magVerlofBeoordelen(user)) {
    for (const v of verlof.filter((v) => v.status === "Aangevraagd")) {
      const naam = users.find((u) => u.id === v.medewerkerId)?.naam ?? "Medewerker";
      m.push({ id: "verlof-aanvraag-" + v.id, ernst: "waarschuwing", titel: v.type === "Ziek" ? `Ziekmelding: ${naam}` : `Verlofaanvraag: ${naam}`, tekst: `${v.type} ${v.van === v.tot ? v.van.split("-").reverse().join("-") : `${v.van.split("-").reverse().join("-")} t/m ${v.tot.split("-").reverse().join("-")}`} — keur goed of af bij Verlof.`, navKey: "verlof" });
    }
  }

  // Eigen verlof afgewezen
  const afgewezen = verlof.filter((v) => v.medewerkerId === user.id && v.status === "Afgewezen");
  if (afgewezen.length) m.push({ id: "verlof-afg", ernst: "waarschuwing", titel: "Verlofaanvraag afgewezen", tekst: "Bekijk je verlof in de Agenda.", navKey: "agenda" });

  // Projectberichten: open updates & vragen op projecten waar ik bij betrokken ben (de leiding ziet alles).
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const voornaam = (id: string) => users.find((u) => u.id === id)?.naam.split(" ")[0] ?? "Iemand";
  const inProject = (p: Project) =>
    isLeiding || p.toegewezenAan.includes(user.id) || taken.some((t) => t.projectId === p.id && (isToegewezen(t, user.id) || t.toegewezenAan === ""));
  const projectNav = isLeiding ? "projecten" : "mijnwerk";
  for (const post of projectPosts) {
    if (post.afgehandeld) continue;
    const project = projectById.get(post.projectId);
    if (!project || !inProject(project)) continue;
    const kort = post.tekst.length > 70 ? post.tekst.slice(0, 67) + "…" : post.tekst;

    if (post.auteurId === user.id) {
      // Je eigen vraag is door iemand anders beantwoord
      if (post.type === "vraag" && post.reacties.some((r) => r.auteurId !== user.id)) {
        m.push({ id: "pp-ant-" + post.id, ernst: "info", titel: `Antwoord op je vraag · ${project.naam}`, tekst: kort, navKey: projectNav, target: { project: project.id } });
      }
      continue;
    }
    if (post.type === "vraag") {
      m.push({ id: "pp-" + post.id, ernst: "waarschuwing", titel: `Vraag · ${project.naam}`, tekst: `${voornaam(post.auteurId)}: ${kort}`, navKey: projectNav, target: { project: project.id } });
    } else {
      m.push({ id: "pp-" + post.id, ernst: "info", titel: `Update · ${project.naam}`, tekst: `${voornaam(post.auteurId)}: ${kort}`, navKey: projectNav, target: { project: project.id } });
    }
  }

  // Afgeronde bodemonderzoeken: de boekhouder (Roxanne) en de leiding zien dat er een factuur kan worden gemaakt.
  if (user.boekhouder || isLeiding) {
    for (const g of bodemTeFactureren(data.schouwMappen ?? [])) {
      const namen = g.mappen.map((b) => b.naam).join(", ");
      m.push({ id: "bodem-fact-" + g.sleutel + "-" + g.mappen.length, ernst: "info", titel: `Bodemonderzoek afgerond: ${g.pd ? `${g.pd} · ` : ""}${namen}`, tekst: `Klaar om te factureren${g.pd ? ` op ${g.pd}` : ""}${g.mappen.length > 1 ? " (samen op één factuur)" : ""} — maak de factuur bij Facturen.`, navKey: "facturen" });
    }
  }

  // Factuurroute (29-12-2026): de boekhouding (Rox) krijgt een melding zodra een factuur goedgekeurd is
  // ("Klaar om naar Stedin te sturen"), bij afkeuring, en als een opdrachtgever al 14 dagen geen SIN-nummer
  // stuurde. Alleen als er geen boekhouder is, gaan de meldingen naar de leiding.
  const erIsBoekhouder = users.some((u) => u.boekhouder && !(u as { inactief?: boolean }).inactief);
  if (user.boekhouder || (isLeiding && !erIsBoekhouder)) {
    const vandaag = vandaagISO();
    const kop = (f: Factuur) => [f.pdNummer, f.nummer].filter(Boolean).join(" · ");
    for (const f of (data.facturen ?? []).filter((f) => pvFase(f) === "goedgekeurd")) {
      m.push({ id: `fact-stedin-${f.id}`, ernst: "info", titel: `Klaar om naar de financiële administratie te sturen: factuur ${kop(f)}`, tekst: `Terug van de opdrachtgever met SIN-nummer ${f.pv?.code ?? ""}. Stuur hem door met de knop "Naar financiële administratie" bij de factuur — de goedgekeurde factuur gaat mee.`, navKey: "facturen" });
    }
    for (const f of (data.facturen ?? []).filter((f) => pvFase(f) === "afgekeurd")) {
      m.push({ id: `fact-afgekeurd-${f.id}-${f.pv?.afgekeurdOp ?? ""}`, ernst: "waarschuwing", titel: `Factuur afgekeurd: ${kop(f)}`, tekst: `${f.pv?.projectleider || "De opdrachtgever"} keurde de factuur af${f.pv?.afkeurReden ? ` (${f.pv.afkeurReden})` : ""}. Pas hem aan en verstuur hem opnieuw.`, navKey: "facturen" });
    }
    for (const f of (data.facturen ?? []).filter((f) => herinneringNodig(f, vandaag))) {
      const dgn = dagenTussen(f.pv!.verstuurdOp, vandaag);
      m.push({ id: `pv-herinner-${f.id}-${(f.pv!.herinneringen ?? []).length}`, ernst: "waarschuwing", titel: `Nog geen SIN-nummer: factuur ${kop(f)}`, tekst: `${dgn} dagen geen goedkeuring van ${f.pv!.projectleider || "de opdrachtgever"} — stuur een herinnering via Facturen → Opvolgen.`, navKey: "facturen" });
    }
    const teLaat = (data.facturen ?? []).filter((f) => pvFase(f) === "administratie" && vervaldatum(f) < vandaag);
    if (teLaat.length) m.push({ id: `pv-vervallen-${teLaat.length}`, ernst: "waarschuwing", titel: `${teLaat.length} ${teLaat.length === 1 ? "factuur" : "facturen"} over de betaaltermijn`, tekst: "Bij financiële administratie maar nog niet betaald.", navKey: "facturen" });
  }

  // Nieuwe boete voor jezelf (30-12-2026): blijft staan tot je hem wegklikt of de boete is afgehandeld.
  {
    const vandaag = vandaagISO();
    const euroNL = (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
    for (const b of (data.boetes ?? []).filter((b) => b.medewerkerId === user.id && !isAfgehandeld(b) && (b.categorie === "persoonlijk" ? !huidigBoeteMoment(b, vandaag) : dagenTussen(b.datum, vandaag) <= 30))) {
      const vervolg = b.categorie === "persoonlijk"
        ? `Zelf betalen${b.uitersteBetaaldatum ? ` vóór ${b.uitersteBetaaldatum.split("-").reverse().join("-")}` : ""} en daarna afvinken bij Boetes.`
        : b.categorie === "werk" ? "Wordt via je loon ingehouden." : "Bekijk de details bij Boetes.";
      m.push({ id: `boete-nieuw-${b.id}`, ernst: "waarschuwing", titel: `Nieuwe boete: ${euroNL(b.bedrag)}`, tekst: `${b.omschrijving}. ${vervolg}`, navKey: "boetes" });
    }
  }

  // Herinnering voor je eigen boete die je zelf moet betalen (30-12-2026): elke 2 weken en 3 dagen vóór
  // de uiterste datum. Wegklikken = weg tot het volgende herinneringsmoment.
  {
    const vandaag = vandaagISO();
    const euroNL = (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
    for (const b of (data.boetes ?? []).filter((b) => b.medewerkerId === user.id)) {
      const moment = huidigBoeteMoment(b, vandaag);
      if (!moment) continue;
      const verlopen = isVerlopen(b, vandaag);
      const uiterst = b.uitersteBetaaldatum?.split("-").reverse().join("-");
      m.push({ id: `boete-herinner-${b.id}-${moment}`, ernst: "waarschuwing",
        titel: verlopen ? `Boete te laat betaald: ${euroNL(b.bedrag)}` : `Herinnering: boete ${euroNL(b.bedrag)} nog betalen`,
        tekst: `${b.omschrijving}. ${verlopen ? `De uiterste datum (${uiterst}) is voorbij — betaal zo snel mogelijk` : uiterst ? `Betaal vóór ${uiterst}` : "Betaal hem zo snel mogelijk"} en vink het daarna af bij Boetes.`, navKey: "boetes" });
    }
  }

  // Verlopen CJIB-boetes (29-12-2026): over de uiterste betaaldatum en niet afgevinkt → melding aan Leiding.
  if (isLeiding) {
    const vandaag = vandaagISO();
    const verlopen = (data.boetes ?? []).filter((b) => isVerlopen(b, vandaag));
    for (const b of verlopen) {
      const naam = users.find((u) => u.id === b.medewerkerId)?.naam ?? "medewerker";
      m.push({ id: `boete-verlopen-${b.id}`, ernst: "waarschuwing", titel: `Boete verlopen: ${naam}`, tekst: `${b.omschrijving} — uiterste betaaldatum ${b.uitersteBetaaldatum?.split("-").reverse().join("-")} is voorbij en nog niet afgevinkt.`, navKey: "boetes" });
    }
  }

  // Afgeronde brievenrondes die klaarstaan voor de boekhouding (facturatie)
  if (isLeiding) {
    // Eén melding per opdracht (map / PD-nummer), en pas als álle straten van die opdracht zijn afgerond —
    // niet meer een melding per straat.
    const opdrachten = new Map<string, typeof rondes>();
    for (const r of rondes.filter((r) => !r.verwijderd)) {
      const k = r.mapNaam || r.pdNummer || r.projectId || r.id;
      opdrachten.set(k, [...(opdrachten.get(k) ?? []), r]);
    }
    for (const [k, lijst] of opdrachten) {
      if (!lijst.every((r) => r.boekhouding === "te_factureren" || r.boekhouding === "gefactureerd")) continue;
      const open = lijst.filter((r) => r.boekhouding === "te_factureren");
      if (!open.length) continue;
      const naam = lijst[0].mapNaam || lijst[0].pdNummer || lijst[0].straat;
      m.push({ id: "opdracht-fact-" + k, ernst: "info", titel: `Brieven afgerond: ${naam}`, tekst: `Hele opdracht klaar (${lijst.length} ${lijst.length === 1 ? "straat" : "straten"}) — verwerk bij de boekhouding.`, navKey: "facturen", target: { ronde: open[0].id } });
    }
  }

  // Systeemmeldingen voor de leiding erbij
  if (isLeiding) m.push(...berekenMeldingen(bedrijf, instellingen, verlof, projects));

  return m;
}
