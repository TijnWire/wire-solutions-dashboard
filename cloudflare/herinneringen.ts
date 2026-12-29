// ── Automatische herinneringen en meldingen per e-mail (29-12-2026) ──────────────────────────────
// Draait elk uur via de cron-trigger (zie wrangler.toml):
//   • Nieuwe boete binnen → mail aan de medewerker met een verwijzing naar "Boetes" (elk uur).
//   • Persoonlijke (CJIB-)boete niet afgevinkt → elke 2 weken een herinnering, en een laatste 3 dagen
//     vóór de uiterste betaaldatum; met bedrag en uiterste datum (één keer per dag, 08:00 NL).
//   • Factuur ter goedkeuring zonder SIN-nummer → elke 2 weken een herinnering aan de opdrachtgever.
//   • Factuur ingediend bij Stedin maar niet betaald → elke 2 weken een betalingsherinnering aan de
//     financiële administratie van Stedin. (Beide factuurherinneringen alleen als "Automatische
//     herinneringen" in Instellingen → Factuurmails aan staat.)
//
// VEILIG TESTEN — MAIL_MODUS (wrangler secret / var):
//   • niet gezet of "uit": er gaat niets de deur uit; alleen een regel in het log.
//   • "test": élke mail gaat naar MAIL_TESTADRES (met de echte ontvanger in het onderwerp). Er wordt
//     niets in de gegevens bijgewerkt, zodat de echte herinneringen later gewoon nog komen.
//   • "live": naar de echte ontvangers.
// NOOIT TWEE KEER: elke mail heeft een vaste sleutel (soort + record + vervaldag) in de tabel mail_log.
// Staat de sleutel er al, dan gaat hij niet opnieuw. Mislukt het versturen, dan wordt de sleutel
// weer weggehaald zodat het de volgende ronde opnieuw wordt geprobeerd.

type MetId = { id: string; [k: string]: unknown };
export type HerinnerEnv = {
  DB: D1Database;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  APP_URL?: string;
  MAIL_MODUS?: string;
  MAIL_TESTADRES?: string;
};
export type HerinnerDeps = {
  lees: (key: string) => Promise<unknown>;
  // Schrijft losse records terug via de gewone schrijfweg (samenvoegen per id, één schrijver per onderdeel).
  wijzig: (key: string, records: MetId[]) => Promise<void>;
};

const HERINNER_DAGEN = 14;
const LAATSTE_VOORAF = 3;

const dag = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00Z");
const plusDagen = (iso: string, n: number) => { const d = dag(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const vandaagNL = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date()); // yyyy-mm-dd
const uurNL = () => Number(new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", hour12: false }).format(new Date()));
const datumNL = (iso?: string) => (iso ? dag(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");
const euro = (n: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(n);
const geldigAdres = (s?: string) => !!s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

// ── Versturen (met testmodus en dubbel-bescherming) ──
async function zorgTabel(env: HerinnerEnv) {
  await env.DB.prepare("create table if not exists mail_log (sleutel text primary key, naar text, onderwerp text, verstuurd_op text, modus text)").run();
}
export type MailUit = "verstuurd" | "al-verstuurd" | "uit" | "mislukt";
async function stuur(env: HerinnerEnv, sleutel: string, naar: string, onderwerp: string, tekst: string): Promise<MailUit> {
  const modus = (env.MAIL_MODUS ?? "uit").toLowerCase();
  const sleutelM = modus === "live" ? sleutel : `${modus}:${sleutel}`;
  const ins = await env.DB.prepare("insert or ignore into mail_log (sleutel, naar, onderwerp, verstuurd_op, modus) values (?1, ?2, ?3, ?4, ?5)")
    .bind(sleutelM, naar, onderwerp, new Date().toISOString(), modus).run();
  if (!ins.meta.changes) return "al-verstuurd";
  if (modus !== "live" && modus !== "test") { console.log("[mail uit]", sleutel, "→", naar, "·", onderwerp); return "uit"; }
  const aan = modus === "test" ? env.MAIL_TESTADRES : naar;
  if (!env.RESEND_API_KEY || !env.RESEND_FROM || !geldigAdres(aan)) {
    await env.DB.prepare("delete from mail_log where sleutel = ?").bind(sleutelM).run();
    console.log("[mail] niet ingesteld (RESEND_API_KEY / RESEND_FROM / MAIL_TESTADRES)", sleutel);
    return "mislukt";
  }
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.RESEND_FROM, to: [aan], subject: modus === "test" ? `[TEST → ${naar}] ${onderwerp}` : onderwerp, text: tekst }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return "verstuurd";
  } catch (e) {
    await env.DB.prepare("delete from mail_log where sleutel = ?").bind(sleutelM).run();
    console.log("[mail] mislukt", sleutel, String(e).slice(0, 120));
    return "mislukt";
  }
}

// ── Sjablonen (gelijk aan de app; aanpasbaar in Instellingen → Factuurmails) ──
type Sjabloon = { onderwerp: string; tekst: string };
const STANDAARD: Record<"goedkeuringHerinnering" | "betaalHerinnering", Sjabloon> = {
  goedkeuringHerinnering: {
    onderwerp: "Herinnering: goedkeuring factuur {factuurnummer}",
    tekst: "Beste {naam},\n\nWij hebben u factuur {factuurnummer} ({bedrag} incl. btw) ter goedkeuring gestuurd, maar nog geen SIN-nummer ontvangen.\n\nWilt u de goedkeuring binnen Stedin afronden en de factuur met SIN-nummer aan ons terugsturen?\n\nMet vriendelijke groet,\nWIRE Solutions",
  },
  betaalHerinnering: {
    onderwerp: "Betalingsherinnering factuur {factuurnummer} — WIRE Solutions (crediteur 30771)",
    tekst: "Geachte heer/mevrouw,\n\nVolgens onze administratie is factuur {factuurnummer} ({bedrag} incl. btw, SIN-nummer {sin}) nog niet betaald.\n\nWilt u de betaling controleren? Bij vragen horen wij het graag.\n\nMet vriendelijke groet,\nWIRE Solutions",
  },
};
const vulIn = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (heel, k: string) => (k in v ? v[k] : heel));

type Regel = { aantal?: number; prijs?: number };
type Pv = { projectleider?: string; email?: string; verstuurdOp?: string; herinneringen?: string[]; code?: string; goedgekeurdOp?: string; afgekeurdOp?: string; naarAdministratieOp?: string; betaalHerinneringen?: string[] };
type Factuur = MetId & { nummer?: string; status?: string; regels?: Regel[]; btwPercentage?: number; opdrachtgever?: { naam?: string; email?: string }; pv?: Pv };
type Boete = MetId & { medewerkerId?: string; datum?: string; omschrijving?: string; bedrag?: number; status?: string; categorie?: string; uitersteBetaaldatum?: string; herinneringen?: string[]; bestand?: string };
type User = { id: string; naam?: string; email?: string; inactief?: boolean };
type Bedrijf = { factuurMails?: Partial<Record<string, Sjabloon>>; stedinEmail?: string; herinneringenAan?: boolean };

const totaal = (f: Factuur) => {
  const sub = (f.regels ?? []).reduce((s, r) => s + (Number(r.aantal) || 0) * (Number(r.prijs) || 0), 0);
  return sub * (1 + (Number(f.btwPercentage ?? 21) || 0) / 100);
};
const afgehandeld = (b: Boete) => b.status === "Betaald" || b.status === "Ingehouden" || b.status === "Kwijtgescholden";

export async function verstuurHerinneringen(env: HerinnerEnv, deps: HerinnerDeps, opties: { ookDagelijks: boolean }): Promise<Record<string, number>> {
  await zorgTabel(env);
  const telling: Record<string, number> = {};
  const tel = (k: string, u: MailUit) => { telling[`${k}:${u}`] = (telling[`${k}:${u}`] ?? 0) + 1; };
  const vandaag = vandaagNL();
  const live = (env.MAIL_MODUS ?? "").toLowerCase() === "live";
  const appUrl = (env.APP_URL || "https://wire-solutions-dashboard.vercel.app").replace(/\/+$/, "");
  const users = ((await deps.lees("users")) as User[] | undefined) ?? [];
  const mailVan = (id?: string) => users.find((u) => u.id === id && !u.inactief)?.email?.trim();
  const naamVan = (id?: string) => users.find((u) => u.id === id)?.naam ?? "";

  // ── Boetes ──
  const boetes = ((await deps.lees("boetes")) as Boete[] | undefined) ?? [];
  const bijwerkenBoetes: Boete[] = [];
  for (const b of boetes) {
    if (!b?.id || !b.categorie) continue; // oude boetes (zonder categorie) doen niet mee
    const aan = mailVan(b.medewerkerId);
    if (!geldigAdres(aan)) continue;
    // Nieuwe boete → meteen (elk uur) een mail. Alleen recente, zodat een eerste keer aanzetten geen oude boetes rondstuurt.
    if (b.datum && b.datum >= plusDagen(vandaag, -30) && !afgehandeld(b)) {
      const u = await stuur(env, `boete-nieuw:${b.id}`, aan!, "Er staat een nieuwe boete voor je klaar",
        `Beste ${naamVan(b.medewerkerId) || "collega"},\n\nEr is een nieuwe boete voor je binnengekomen: ${b.omschrijving ?? ""} (${euro(Number(b.bedrag) || 0)}).\n` +
        (b.categorie === "persoonlijk" ? `Dit is een boete die je zelf betaalt. Uiterste betaaldatum: ${datumNL(b.uitersteBetaaldatum)} — daarna volgt een verhoging.\n` : "Deze boete wordt ingehouden op je loon.\n") +
        `\nBekijk de boete (met de bijlage) in het dashboard onder "Boetes":\n${appUrl}\n\nMet vriendelijke groet,\nWIRE Solutions`);
      tel("boete-nieuw", u);
    }
    if (!opties.ookDagelijks || b.categorie !== "persoonlijk" || afgehandeld(b)) continue;
    const uiterste = b.uitersteBetaaldatum;
    if (uiterste && vandaag > uiterste) continue; // over de datum: geen herinneringen meer (Leiding krijgt de melding in de app)
    const laatste = [...(b.herinneringen ?? [])].sort().pop() ?? b.datum ?? vandaag;
    const elkeTweeWeken = plusDagen(laatste, HERINNER_DAGEN);
    const laatsteVooraf = uiterste ? plusDagen(uiterste, -LAATSTE_VOORAF) : "";
    const laatsteAlGehad = !!laatsteVooraf && (b.herinneringen ?? []).some((h) => h >= laatsteVooraf);
    let vervaldag = "";
    if (laatsteVooraf && !laatsteAlGehad && vandaag >= laatsteVooraf) vervaldag = `laatste-${laatsteVooraf}`;
    else if (vandaag >= elkeTweeWeken) vervaldag = elkeTweeWeken;
    if (!vervaldag) continue;
    const isLaatste = vervaldag.startsWith("laatste");
    const u = await stuur(env, `boete:${b.id}:${vervaldag}`, aan!, isLaatste ? "Laatste herinnering: boete betalen vóór " + datumNL(uiterste) : "Herinnering: boete nog niet betaald",
      `Beste ${naamVan(b.medewerkerId) || "collega"},\n\nJe boete "${b.omschrijving ?? ""}" van ${euro(Number(b.bedrag) || 0)} staat nog open.\n` +
      (uiterste ? `Betaal uiterlijk ${datumNL(uiterste)}, anders volgt er een verhoging van het CJIB.\n` : "") +
      `\nBetaald? Vink het af in het dashboard onder "Boetes" met "Ik heb betaald":\n${appUrl}\n\nMet vriendelijke groet,\nWIRE Solutions`);
    tel(isLaatste ? "boete-laatste" : "boete-herinnering", u);
    if (u === "verstuurd" && live) bijwerkenBoetes.push({ ...b, herinneringen: [...(b.herinneringen ?? []), vandaag], bijgewerktOp: new Date().toISOString() });
  }
  if (bijwerkenBoetes.length) await deps.wijzig("boetes", bijwerkenBoetes);

  // ── Facturen ── (alleen dagelijks en alleen als de leiding het heeft aangezet)
  if (!opties.ookDagelijks) return telling;
  const bedrijf = ((await deps.lees("bedrijf")) as Bedrijf | undefined) ?? {};
  if (!bedrijf.herinneringenAan) return telling;
  const sjabloon = (s: keyof typeof STANDAARD): Sjabloon => ({ ...STANDAARD[s], ...(bedrijf.factuurMails?.[s] ?? {}) });
  const facturen = ((await deps.lees("facturen")) as Factuur[] | undefined) ?? [];
  const bijwerkenF: Factuur[] = [];
  for (const f of facturen) {
    const pv = f?.pv;
    if (!f?.id || !pv?.verstuurdOp || f.status === "Betaald") continue;
    const v = { naam: pv.projectleider || f.opdrachtgever?.naam || "opdrachtgever", factuurnummer: String(f.nummer ?? ""), bedrag: euro(totaal(f)), sin: pv.code ?? "" };
    if (!pv.naarAdministratieOp && !pv.code && !pv.goedgekeurdOp && !pv.afgekeurdOp) {
      // Ter goedkeuring bij de opdrachtgever, nog geen SIN-nummer.
      const laatste = [pv.verstuurdOp, ...(pv.herinneringen ?? [])].filter(Boolean).sort().pop()!;
      const vervaldag = plusDagen(laatste, HERINNER_DAGEN);
      if (vandaag < vervaldag || !geldigAdres(pv.email)) continue;
      const s = sjabloon("goedkeuringHerinnering");
      const u = await stuur(env, `goedk:${f.id}:${vervaldag}`, pv.email!.trim(), vulIn(s.onderwerp, v), vulIn(s.tekst, v));
      tel("factuur-goedkeuring", u);
      if (u === "verstuurd" && live) bijwerkenF.push({ ...f, pv: { ...pv, herinneringen: [...(pv.herinneringen ?? []), vandaag] } });
    } else if (pv.naarAdministratieOp) {
      // Ingediend bij Stedin, niet betaald.
      const laatste = [pv.naarAdministratieOp, ...(pv.betaalHerinneringen ?? [])].filter(Boolean).sort().pop()!;
      const vervaldag = plusDagen(laatste, HERINNER_DAGEN);
      if (vandaag < vervaldag || !geldigAdres(bedrijf.stedinEmail)) continue;
      const s = sjabloon("betaalHerinnering");
      const u = await stuur(env, `betaal:${f.id}:${vervaldag}`, bedrijf.stedinEmail!.trim(), vulIn(s.onderwerp, v), vulIn(s.tekst, v));
      tel("factuur-betaling", u);
      if (u === "verstuurd" && live) bijwerkenF.push({ ...f, pv: { ...pv, betaalHerinneringen: [...(pv.betaalHerinneringen ?? []), vandaag] } });
    }
  }
  if (bijwerkenF.length) await deps.wijzig("facturen", bijwerkenF);
  return telling;
}

// Wanneer draaien de dagelijkse herinneringen? Rond 08:00 Nederlandse tijd (de cron loopt elk uur).
export const isDagelijksMoment = () => uurNL() === 8;
