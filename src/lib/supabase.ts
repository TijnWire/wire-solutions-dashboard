// WIRE Solutions — centrale database via de Cloudflare Worker (voorheen Supabase).
// ─────────────────────────────────────────────────────────────────────────────
// Dit bestand houdt bewust dezelfde exportnamen (sb...) als de oude Supabase-versie, zodat de rest van de
// app niet hoeft te veranderen. De sync blijft local-first: een storing of trage database mag de login en
// het werken NOOIT blokkeren (timeouts + terugvalwaarden). Realtime is vervangen door de 2s-poll in AppContext.
//
// Na het deployen van de Worker: vul hieronder CLOUD_API_URL in (bv. https://wire-solutions-api.<jouw>.workers.dev).
// Zolang die niet is ingevuld, draait de app gewoon lokaal (supabaseAan = false).

import { DEMO } from "./demo";
import { demoApi } from "./demoServer";

const DIRECT_API_URL = "https://wire-solutions-api.denhaantijn1.workers.dev";
// Omweg via de eigen website (vercel.json stuurt /cf/… door naar de Worker). Sommige netwerken,
// virusscanners of laptops (bijv. bij Roxanne, 29-12-2026) blokkeren *.workers.dev; via de eigen
// website komt het verkeer dan alsnog aan. Is de omweg één keer nodig geweest, dan onthoudt dit
// apparaat dat en gaat het voortaan meteen via de omweg.
const OMWEG_API_URL = "/cf";
const OMWEG_SLEUTEL = "wire.apiOmweg";
function leesOmweg(): boolean { try { return localStorage.getItem(OMWEG_SLEUTEL) === "1"; } catch { return false; } }
// "let": andere modules (foto's, AI) lezen altijd de actuele waarde via deze live binding.
export let CLOUD_API_URL = leesOmweg() ? OMWEG_API_URL : DIRECT_API_URL;
let directBevestigd = false;
function zetOmweg() {
  CLOUD_API_URL = OMWEG_API_URL;
  try { localStorage.setItem(OMWEG_SLEUTEL, "1"); } catch { /* */ }
}

// Of de centrale database geconfigureerd is. Zonder dit draait de app gewoon local-first.
// In de demo nooit: daar komt niets in (of uit) de echte database.
export const supabaseAan = !CLOUD_API_URL.includes("PLAK-HIER") && !DEMO;

// ── Token (JWT) — alleen lokaal op dit apparaat bewaard ──
const TOK_KEY = "wire.tok";
export function leesToken(): string { try { return localStorage.getItem(TOK_KEY) || ""; } catch { return ""; } }
function bewaarToken(t: string): void { try { localStorage.setItem(TOK_KEY, t); } catch { /* opslag niet beschikbaar */ } }
function wisToken(): void { try { localStorage.removeItem(TOK_KEY); } catch { /* niets */ } }

function b64urlDecode(s: string): string {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return decodeURIComponent(escape(atob(s)));
}
function tokenPayload(): { email?: string; exp?: number; iat?: number } | null {
  const t = leesToken();
  if (!t) return null;
  const p = t.split(".");
  if (p.length !== 3) return null;
  try { return JSON.parse(b64urlDecode(p[1])); } catch { return null; }
}
function tokenGeldig(): boolean {
  const p = tokenPayload();
  return !!(p?.email && p.exp && p.exp > Math.floor(Date.now() / 1000));
}
// Nadert de token zijn vervaldatum? Dan willen we hem proactief verlengen zolang hij nog geldig is,
// zodat een actief gebruikt toestel gekoppeld blijft ZONDER dat we het wachtwoord hoeven te bewaren.
// Drempel: minder dan 7 dagen resterend van de 30 (ruim genoeg voor wie de app af en toe opent).
function tokenBijnaVerlopen(): boolean {
  const p = tokenPayload();
  if (!p?.exp) return false;
  const resterend = p.exp - Math.floor(Date.now() / 1000);
  return resterend > 0 && resterend < 7 * 24 * 60 * 60;
}

// Fout waarbij de server onze sessie weigert (401). Apart herkenbaar, zodat de app het verschil weet
// tussen "geen verbinding" (later opnieuw proberen) en "je mag hier niet meer bij" (opnieuw inloggen).
export class SessieFout extends Error {
  constructor(melding = "Geen geldige sessie.") { super(melding); this.name = "SessieFout"; }
}

// ── Basis fetch naar de Worker (met bearer-token + timeout) ──
type ApiOpts = { method?: string; body?: unknown; auth?: boolean; timeoutMs?: number };
async function api<T = unknown>(path: string, opts: ApiOpts = {}): Promise<T> {
  const { method = "GET", body, auth = true, timeoutMs = 12000 } = opts;
  if (DEMO) return demoApi<T>(path, method, body); // nagebootste server, alleen in het geheugen van de demo
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) { const t = leesToken(); if (t) headers["Authorization"] = `Bearer ${t}`; }
  const doe = async (basis: string, ms: number): Promise<Response> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      return await fetch(basis + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal: ctrl.signal });
    } finally { clearTimeout(timer); }
  };
  let res: Response;
  if (CLOUD_API_URL === OMWEG_API_URL || directBevestigd) {
    res = await doe(CLOUD_API_URL, timeoutMs);
  } else {
    // Nog niet bekend of de Worker rechtstreeks bereikbaar is: kort proberen, en lukt de verbinding
    // niet (geblokkeerd of geen antwoord), dan meteen via de eigen website.
    try {
      res = await doe(DIRECT_API_URL, Math.min(timeoutMs, 5000));
      directBevestigd = true;
    } catch {
      zetOmweg();
      res = await doe(OMWEG_API_URL, timeoutMs);
    }
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (res.status === 401 || res.status === 403) throw new SessieFout(data?.error || `HTTP ${res.status}`);
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as T;
}

// WebSocket-URL voor realtime (token in de query, want een browser-WebSocket kan geen header meesturen).
// Geeft "" als er geen sessie is — dan valt de app terug op de poll.
export function cloudWsUrl(): string {
  const t = leesToken();
  if (!t || !supabaseAan) return "";
  return CLOUD_API_URL.replace(/^http/, "ws") + "/ws?token=" + encodeURIComponent(t);
}

// Publieke helpers voor de andere modules (verlof, admin) — zelfde gedrag als de oude .from()/.invoke().
export function cloudGet<T = unknown>(path: string): Promise<T> { return api<T>(path, { method: "GET" }); }
export function cloudPost<T = unknown>(path: string, body: unknown): Promise<T> { return api<T>(path, { method: "POST", body }); }
export function cloudDelete<T = unknown>(path: string, body: unknown): Promise<T> { return api<T>(path, { method: "DELETE", body }); }

// ── Gedeelde data: één rij per onderdeel (key) met de inhoud als JSON ──
// Data-zware calls (voorschouwen met foto's kunnen enkele MB's zijn) krijgen een ruime timeout,
// anders breekt de upload/download op een trage (mobiele) verbinding af binnen 12s en synct dat
// onderdeel niet — terwijl kleine onderdelen (mappen) wél doorkomen.
const DATA_TIMEOUT = 60000;

export async function sbLeesAlles(): Promise<Record<string, unknown>> {
  return api<Record<string, unknown>>("/state", { method: "GET", timeoutMs: DATA_TIMEOUT });
}

// Wat een toestel naar de server stuurt. `wijzig` = alleen de records die dit toestel aanpaste; `data` =
// de hele waarde (losse objecten, nieuwe onderdelen, of na herschikken). `door` = dit tabblad, zodat het
// zijn eigen live-bericht kan herkennen en negeren.
export type SchrijfBody = { data?: unknown; wijzig?: unknown[]; achter?: string[]; tomb?: Record<string, string>; opheffen?: string[] };
export type SchrijfAntwoord = { updated_at: string; vorige?: string | null; ongewijzigd?: boolean; teruggezet?: { id: string }[]; data?: unknown };
export const TABBLAD_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);

export async function sbSchrijf(key: string, body: SchrijfBody): Promise<SchrijfAntwoord> {
  return api<SchrijfAntwoord>("/state", { method: "POST", body: { key, ...body, door: TABBLAD_ID }, timeoutMs: DATA_TIMEOUT });
}

// Lichtgewicht check: alleen key + updated_at (geen data) — om elke paar seconden te zien wat er gewijzigd is.
export async function sbVersies(): Promise<Record<string, string>> {
  return api<Record<string, string>>("/state/versions", { method: "GET" });
}

// Haal alleen de data van specifieke onderdelen op (de onderdelen die daadwerkelijk gewijzigd zijn).
export async function sbLeesKeys(keys: string[]): Promise<Record<string, unknown>> {
  if (!keys.length) return {};
  return api<Record<string, unknown>>("/state/keys", { method: "POST", body: { keys }, timeoutMs: DATA_TIMEOUT });
}

// Race een belofte tegen een timeout — zodat een storing de login/sync NOOIT laat hangen.
function metTimeout<T>(p: Promise<T>, ms: number, bijTimeout: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let klaar = false;
    const af = (v: T) => { if (!klaar) { klaar = true; clearTimeout(t); resolve(v); } };
    const t = setTimeout(() => af(bijTimeout), ms);
    p.then(af, () => af(bijTimeout));
  });
}

// ── Auth ──
// Drie uitkomsten, want "wachtwoord fout" en "database onbereikbaar" vragen om totaal ander gedrag:
// bij het eerste moet de gebruiker iets doen, bij het tweede moeten wij het later gewoon nog eens proberen.
// Vroeger was dit één boolean, waardoor een trage verbinding als "wachtwoord klopt niet" op het scherm kwam.
export type LoginUitkomst = "ok" | "fout" | "onbereikbaar";

export async function sbLoginUitkomst(email: string, wachtwoord: string): Promise<LoginUitkomst> {
  return metTimeout<LoginUitkomst>(
    (async (): Promise<LoginUitkomst> => {
      try {
        const r = await api<{ token?: string }>("/auth/login", { method: "POST", auth: false, body: { email: email.trim().toLowerCase(), wachtwoord } });
        if (r.token) { bewaarToken(r.token); return "ok"; }
        return "fout";
      } catch (e) {
        return e instanceof SessieFout ? "fout" : "onbereikbaar";
      }
    })(),
    15000,
    "onbereikbaar",
  );
}

export async function sbLogin(email: string, wachtwoord: string): Promise<boolean> {
  return (await sbLoginUitkomst(email, wachtwoord)) === "ok";
}

// "Wachtwoord vergeten": vraagt de Worker een nieuw wachtwoord naar het account-adres te mailen (Resend).
// Retourneert altijd een melding om te tonen; ok=false alleen bij een échte fout (bv. mail niet ingesteld).
export async function sbWachtwoordVergeten(email: string): Promise<{ ok: boolean; melding: string }> {
  return metTimeout<{ ok: boolean; melding: string }>(
    (async () => {
      try {
        const r = await api<{ ok?: boolean; melding?: string; error?: string }>(
          "/auth/wachtwoord-vergeten",
          { method: "POST", auth: false, body: { email: email.trim().toLowerCase() } }
        );
        return { ok: r.ok !== false, melding: r.melding || r.error || "Als dit e-mailadres bekend is, ontvang je zo een mail." };
      } catch (e) {
        // De Worker geeft bij 503 (mail niet ingesteld) een SessieFout-achtige respons; toon die tekst.
        const melding = e instanceof Error && e.message ? e.message : "Het lukte even niet. Probeer het zo nog eens.";
        return { ok: false, melding };
      }
    })(),
    12000,
    { ok: false, melding: "Geen verbinding — probeer het zo nog eens." }
  );
}

// Zorgt dat dit account bestaat (signup is idempotent) — en levert meteen een sessie op.
export async function sbRegistreer(email: string, wachtwoord: string): Promise<boolean> {
  return metTimeout(
    (async () => {
      try {
        const r = await api<{ token?: string }>("/auth/signup", { method: "POST", auth: false, body: { email: email.trim().toLowerCase(), wachtwoord } });
        if (r.token) { bewaarToken(r.token); return true; }
        return false;
      } catch { return false; }
    })(),
    8000,
    false,
  );
}

export async function sbLogout(): Promise<void> {
  wisToken(); // stateless JWT — lokaal wissen is genoeg
}

// Eigen wachtwoord wijzigen (na een beheerder-reset).
export async function sbWijzigWachtwoord(nieuwWachtwoord: string): Promise<boolean> {
  try { await api("/auth/wachtwoord", { method: "POST", body: { nieuwWachtwoord } }); return true; }
  catch { return false; }
}

// ── Automatisch verbonden blijven ── (VEILIG: geen wachtwoord meer op het toestel)
// Vroeger werd hier het échte wachtwoord in localStorage bewaard (alleen base64, geen encryptie), zodat
// de app na token-expiry stil opnieuw kon inloggen. Dat was een lek: bij diefstal of XSS lagen de
// wachtwoorden voor het oprapen. Nu bewaren we ALLEEN het e-mailadres (niet gevoelig, puur om het
// inlogscherm voor te vullen). Gekoppeld blijven gebeurt via /auth/verleng: zolang het toestel binnen
// de geldigheid opent, vernieuwt de token vanzelf. Wie 30 dagen niets opent, logt gewoon opnieuw in.
const SC_KEY = "wire.sc";
const codeer = (s: string) => { try { return btoa(unescape(encodeURIComponent(s))); } catch { return ""; } };
const decodeer = (s: string) => { try { return decodeURIComponent(escape(atob(s))); } catch { return ""; } };

// Let op: de tweede parameter (wachtwoord) wordt BEWUST genegeerd en niet meer opgeslagen. Hij staat er
// alleen nog zodat bestaande aanroepers niet hoeven te veranderen.
export function bewaarSyncCred(email: string, _wachtwoord?: string): void {
  try { localStorage.setItem(SC_KEY, codeer(JSON.stringify({ e: email.trim().toLowerCase() }))); } catch { /* opslag niet beschikbaar */ }
  // Ruim een eventueel oud record met een bewaard wachtwoord uit een vorige versie op.
  try { localStorage.removeItem("wire.sc.pw"); } catch { /* niets */ }
}
export function wisSyncCred(): void {
  try { localStorage.removeItem(SC_KEY); } catch { /* niets */ }
}
// Alleen het bewaarde e-mailadres (om het inlogscherm voor te vullen). Nooit meer een wachtwoord.
export function leesSyncEmail(): string | null {
  try { const v = localStorage.getItem(SC_KEY); if (!v) return null; const o = JSON.parse(decodeer(v)); return o?.e ? String(o.e) : null; } catch { return null; }
}

// Zorgt dat er een geldige sessie is: is de token nog geldig, dan klaar; anders meldt de app zich stil
// opnieuw aan met de lokaal bewaarde gegevens (self-healing). Geeft true bij een sessie.
// Is onze bewaarde inlog door de server geweigerd? Dan moet de gebruiker het opnieuw doen; de app leest
// dit uit om een duidelijke melding te tonen in plaats van eindeloos stil te blijven proberen.
let sessieGeweigerd = false;
export function sessieIsGeweigerd(): boolean { return sessieGeweigerd; }
export function wisSessieGeweigerd(): void { sessieGeweigerd = false; }

export async function sbHerstelSessie(): Promise<boolean> {
  return metTimeout(
    (async () => {
      try {
        if (tokenGeldig()) {
          // Token nog geldig. Nadert hij zijn eind, verleng dan proactief zodat het toestel gekoppeld
          // blijft — ZONDER een wachtwoord te bewaren. Mislukt de verlenging (offline/storing), geen ramp:
          // de huidige token werkt nog en we proberen het later gewoon opnieuw.
          if (tokenBijnaVerlopen()) {
            try {
              const r = await api<{ token?: string }>("/auth/verleng", { method: "POST" });
              if (r.token) bewaarToken(r.token);
            } catch { /* stil; token is nog geldig */ }
          }
          return true;
        }
        // Token verlopen of ingetrokken. We bewaren GEEN wachtwoord meer, dus stil herinloggen kan niet:
        // de gebruiker moet opnieuw inloggen. Dit is bewust — het alternatief (wachtwoord op het toestel)
        // was een beveiligingslek. Het inlogscherm vult zijn e-mailadres alvast in (leesSyncEmail).
        // Was er eerder een sessie op dit toestel (bewaard e-mailadres), dan markeren we 'geweigerd' zodat
        // de app een duidelijke "log opnieuw in"-melding kan tonen in plaats van stil te blijven.
        if (leesSyncEmail()) { wisToken(); sessieGeweigerd = true; }
        return false;
      } catch { return false; }
    })(),
    10000,
    false,
  );
}

// Diagnose: test stap voor stap of dit apparaat met de centrale database kan praten.
export type SyncTest = { sessie: boolean; email: string | null; lezen: boolean; schrijven: boolean; melding: string };
// Een netwerkfout zegt een gebruiker niets. Deze vertaling zegt wél wat er speelt en wat je eraan
// kunt doen. De drie gevallen die we in de praktijk zijn tegengekomen staan er met naam in.
function duidingVanFout(e: unknown, email: string | null): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/1027|Too Many Requests|429/i.test(m)) {
    return "De centrale database heeft vandaag te veel verzoeken gehad en weigert tijdelijk alles "
      + "(Cloudflare-foutcode 1027, de daglimiet van het gratis plan). Je werk blijft veilig op dit "
      + "apparaat staan en gaat vanzelf mee zodra de limiet 's nachts wordt vrijgegeven.";
  }
  if (/Failed to fetch|NetworkError|load failed/i.test(m)) {
    return `Wel ingelogd (${email}), maar dit apparaat krijgt de centrale database helemaal niet te `
      + "pakken. Dat is bijna altijd het netwerk: probeer het op een ander netwerk of via je telefoon "
      + "als hotspot, en zet een eventuele adblocker of VPN even uit. Blijft het zo op elk netwerk, "
      + "dan is de daglimiet van de server bereikt.";
  }
  if (/aborted|timeout/i.test(m)) {
    return `Wel ingelogd (${email}), maar het antwoord kwam niet binnen de tijd. Meestal een trage `
      + "verbinding; het probeert vanzelf opnieuw.";
  }
  return `Wel ingelogd (${email}), maar lezen wordt geblokkeerd: ${m}.`;
}

// Het testen gaat in drie stappen, en die melden zich onderweg. Anders staat er tien seconden een
// draaiend rondje en weet je bij een fout niet welke stap het was.
export type SyncStap = "sessie" | "lezen" | "schrijven";

export async function sbSyncTest(onStap?: (stap: SyncStap, gelukt: boolean) => void): Promise<SyncTest> {
  const r: SyncTest = { sessie: false, email: null, lezen: false, schrijven: false, melding: "" };
  try {
    r.sessie = tokenGeldig();
    r.email = tokenPayload()?.email ?? null;
    onStap?.("sessie", r.sessie);
    if (!r.sessie) {
      r.melding = "Niet verbonden met de centrale database (geen sessie). Verbind opnieuw met je wachtwoord via het wolkje rechtsboven — uitloggen is niet nodig.";
      return r;
    }
    try { await sbVersies(); r.lezen = true; onStap?.("lezen", true); }
    catch (e) {
      onStap?.("lezen", false);
      r.melding = duidingVanFout(e, r.email);
      return r;
    }
    try { await sbSchrijf("synctest", { data: { door: r.email, op: new Date().toISOString() } }); r.schrijven = true; onStap?.("schrijven", true); }
    catch (e) {
      onStap?.("schrijven", false); r.melding = `Lezen lukt, maar schrijven wordt geblokkeerd: ${e instanceof Error ? e.message : String(e)}.`; return r; }
    r.melding = `Alles werkt — dit apparaat (${r.email}) leest én schrijft naar de centrale database. Wijzigingen worden gedeeld.`;
  } catch (e) {
    r.melding = `Onverwachte fout: ${e instanceof Error ? e.message : String(e)}`;
  }
  return r;
}

// Aantallen per onderdeel in de centrale database — om naast de lokale aantallen te tonen.
export async function sbAantallen(): Promise<{ ok: boolean; aantallen: Record<string, number>; fout?: string }> {
  try {
    const remote = await sbLeesAlles();
    const aantallen: Record<string, number> = {};
    for (const [k, v] of Object.entries(remote)) aantallen[k] = Array.isArray(v) ? v.length : v ? 1 : 0;
    return { ok: true, aantallen };
  } catch (e) {
    return { ok: false, aantallen: {}, fout: e instanceof Error ? e.message : String(e) };
  }
}

// ── Bodemonderzoek: afspraken met tijdslot ──
// Deze lopen NIET via de gewone JSON-sync maar via eigen routes, omdat de server de capaciteit per
// tijdblok moet bewaken. Twee medewerkers die tegelijk het laatste blok pakken, kunnen elkaar zo niet
// overschrijven: de tweede krijgt "blok is vol" terug in plaats van stilzwijgend te winnen.
export type BodemSlot = { slot: string; actief?: boolean; max?: number };
export type BodemConfig = {
  periodeStart?: string;
  periodeEind?: string;
  werkdagen?: number[]; // 0 = zondag … 6 = zaterdag
  sloten?: BodemSlot[];
};
export type BodemAfspraak = {
  adres_id: string; datum: string; tijdslot: string;
  naam: string; telefoon: string; email: string; notitie: string;
  ingevuld_door: string; ingevuld_op: string;
};
export type BodemProject = {
  config: BodemConfig | null;
  afspraken: BodemAfspraak[];
  bezetting: { datum: string; tijdslot: string; n: number }[];
};

export async function sbBodemProject(projectId: string): Promise<BodemProject | null> {
  try { return await cloudGet<BodemProject>(`/bodem/project?id=${encodeURIComponent(projectId)}`); }
  catch { return null; }
}

export async function sbBodemPlanning(projectId: string, config: BodemConfig): Promise<{ ok: boolean; error?: string }> {
  try { await cloudPost("/bodem/project", { projectId, config }); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

// Geeft ok:false met een leesbare reden als het blok vol is of de dag niet mag — de app toont die
// melding rechtstreeks aan de medewerker die voor de deur staat.
export async function sbBodemAfspraak(v: {
  projectId: string; adresId: string; datum: string; tijdslot: string;
  naam?: string; telefoon?: string; email?: string; notitie?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try { await cloudPost("/bodem/afspraak", v); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

export async function sbBodemAfspraakWeg(adresId: string): Promise<{ ok: boolean; error?: string }> {
  try { await cloudDelete("/bodem/afspraak", { adresId }); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

export type BodemUitkomst = "niet_thuis" | "weigert" | "later" | "ongeldig";
export async function sbBodemBezoek(v: { projectId: string; adresId: string; uitkomst: BodemUitkomst; notitie?: string }): Promise<{ ok: boolean; poging?: number; error?: string }> {
  try { return { ok: true, ...(await cloudPost<{ poging: number }>("/bodem/bezoek", v)) }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

// Het wijzigingslog van een bodemonderzoek-project (alleen voor de leiding).
export type BodemLogRegel = {
  id: number; adres_id: string; gebeurtenis: string;
  oud: string; nieuw: string; door: string; tijdstip: string;
};
export async function sbBodemLog(projectId: string): Promise<BodemLogRegel[]> {
  try {
    const r = await cloudGet<{ regels: BodemLogRegel[] }>(`/bodem/log?projectId=${encodeURIComponent(projectId)}`);
    return r.regels ?? [];
  } catch { return []; }
}

// ── Bewaartermijn voor persoonsgegevens ──
export type BodemBewaartermijn = { afgerondOp: string; gewistOp: string; wistOp: string; maanden: number };

export async function sbBodemBewaartermijn(projectId: string): Promise<BodemBewaartermijn | null> {
  try { return await cloudGet<BodemBewaartermijn>(`/bodem/bewaartermijn?projectId=${encodeURIComponent(projectId)}`); }
  catch { return null; }
}

export async function sbBodemAfronden(projectId: string, ongedaan = false): Promise<{ ok: boolean; error?: string }> {
  try { await cloudPost("/bodem/afronden", { projectId, ongedaan }); return { ok: true }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

export async function sbBodemWisGegevens(projectId: string): Promise<{ ok: boolean; adressen?: number; afspraken?: number; error?: string }> {
  try { return { ok: true, ...(await cloudPost<{ adressen: number; afspraken: number }>("/bodem/wis-persoonsgegevens", { projectId })) }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

// Welke onderdelen mag dit account niet inzien? De server bepaalt dat; de app gebruikt het antwoord om
// die onderdelen niet te uploaden en haar eigen (mogelijk oude) kopie lokaal op te ruimen.
export type MijnRechten = { rol: string; boekhouding: boolean; afgeschermd: string[]; kan?: string[] };
export async function sbMijnRechten(): Promise<MijnRechten | null> {
  try { return await api<MijnRechten>("/rechten", { timeoutMs: 10000 }); }
  catch { return null; } // onbekend → app doet niets bijzonders; de server blijft het hoe dan ook afdwingen
}

// Status van BEIDE databases naast elkaar: Cloudflare (de baas) en de Supabase-spiegel (tweede kopie).
export type DbStatus = {
  cloudflare: { gezond: boolean; onderdelen: number; accounts: number; fout: string };
  supabase: { aan: boolean; gezond: boolean; melding: string; onderdelen?: number; accounts?: number; laatstGespiegeld?: string | null };
  gelijk: boolean;
  tijd: string;
};

export async function sbDbStatus(): Promise<DbStatus | { fout: string }> {
  try { return await api<DbStatus>("/status", { timeoutMs: 20000 }); }
  catch (e) { return { fout: e instanceof Error ? e.message : String(e) }; }
}

// Maakt voor elk teamlid zonder inlogaccount alsnog een account aan, op basis van de wachtwoord-hash die
// al in de teamlijst staat. Daarna kan iedereen op élk apparaat inloggen met zijn eigen wachtwoord.
export async function sbKoppelAccounts(): Promise<{ ok: boolean; gekoppeld?: number; aanwezig?: number; overgeslagen?: string[]; error?: string }> {
  try { return await api("/admin/koppel-accounts", { method: "POST", body: {}, timeoutMs: 60000 }); }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

// Duwt de hele Cloudflare-inhoud opnieuw naar Supabase — na een storing of pauze loopt de spiegel
// daarmee weer gelijk. Alleen de eigenaar en HR mogen dit.
export async function sbHerstelSpiegel(): Promise<{ ok: boolean; onderdelen?: number; accounts?: number; rollen?: number; error?: string }> {
  try { return await api("/spiegel/herstel", { method: "POST", body: {}, timeoutMs: 120000 }); }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

export async function sbSessieEmail(): Promise<string | null> {
  return tokenPayload()?.email ?? null;
}

// ── Boetes van de medewerker zelf (29-12-2026) ──
// De boetelijst is afgeschermd voor wie geen boekhoudrechten heeft. Een medewerker haalt daarom alleen
// zijn eigen boetes op via een aparte route, en mag alleen een eigen CJIB-boete op "betaald" zetten.
// De server dwingt dat af; een oudere server kent deze routes nog niet → null en de app valt terug.
export async function sbMijnBoetes(): Promise<import("./types").Boete[] | null> {
  try { const r = await api<{ boetes: import("./types").Boete[] }>("/boetes/mijn", { timeoutMs: 10000 }); return Array.isArray(r?.boetes) ? r.boetes : null; }
  catch { return null; }
}
export async function sbBoeteBetaald(id: string): Promise<{ ok: boolean; boete?: import("./types").Boete; error?: string }> {
  try { const r = await api<{ boete: import("./types").Boete }>("/boetes/betaald", { method: "POST", body: { id } }); return { ok: true, boete: r.boete }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}
