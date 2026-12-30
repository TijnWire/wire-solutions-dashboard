// WIRE Solutions — centrale database op Cloudflare (Workers + D1)
// ─────────────────────────────────────────────────────────────────────────────
// Vervangt Supabase. Eén Worker met eigen JWT-auth (HMAC) + wachtwoord-hashing (PBKDF2 via Web Crypto),
// en een D1-database (SQLite) met dezelfde tabellen als voorheen. De frontend praat via fetch met de routes
// hieronder; de datalaag (src/lib/supabase.ts) heeft exact dezelfde functies als eerst, dus de rest van de
// app verandert niet. Realtime is vervangen door de bestaande 2s-poll (was al het vangnet).
//
// ROUTES (alles behalve /auth/* vereist een geldige Bearer-token):
//   POST /auth/signup            { email, wachtwoord }              -> { token, email }   (maakt account aan als nodig)
//   POST /auth/login             { email, wachtwoord }              -> { token, email }   (401 bij fout)
//   POST /auth/wachtwoord        { nieuwWachtwoord }                -> { ok }             (eigen wachtwoord wijzigen)
//   GET  /state                                                     -> { <key>: <data> }
//   GET  /state/versions                                            -> { <key>: <updated_at> }
//   POST /state/keys             { keys: [...] }                    -> { <key>: <data> }
//   POST /state                  { key, data }                      -> { updated_at }
//   GET  /verlof                                                    -> { rows: [...] }
//   POST /verlof                 { verlof_id, status, ... }         -> { ok }             (alleen boekhouding)
//   POST /roles                  { email, rol, boekhouding }        -> { ok }             (eigenaar of HR)
//   DELETE /roles                { email }                          -> { ok }             (eigenaar of HR)
//   POST /audit                  { actie, door_email, ... }         -> { ok }
//   POST /admin/reset-wachtwoord { doelEmail, nieuwWachtwoord }     -> { ok }             (eigenaar, HR of beheer)
//   POST /admin/wijzig-email     { oudEmail, nieuwEmail }           -> { ok }             (eigenaar, HR of beheer)
//   POST /admin/verwijder-account { doelEmail }                     -> { ok }             (eigenaar, HR of beheer)
//   GET  /status                                                    -> { cloudflare, supabase, gelijk }
//   POST /spiegel/herstel                                           -> { ok, onderdelen, ... } (eigenaar of HR)
//
// SECRET (verplicht):  wrangler secret put JWT_SECRET    (willekeurige lange string)
// BINDING (wrangler.toml): D1 als env.DB
//
// ── TWEEDE DATABASE (Supabase-spiegel) ──
// D1 blijft de baas. Staat SUPABASE_URL + SUPABASE_SERVICE_KEY ingesteld, dan schrijft de Worker elke
// wijziging óók naar Supabase (in de achtergrond, dus zonder vertraging) en leest hij daaruit zodra D1
// een fout geeft. Zie cloudflare/spiegel.ts en supabase/spiegel.sql. Staan de secrets niet ingesteld,
// dan slaapt de spiegel en werkt alles precies als voorheen.

import { verstuurHerinneringen, isDagelijksMoment } from "./herinneringen";
import {
  spiegelAan, spiegelUpsert, spiegelVerwijder, spiegelInsert, spiegelSelect,
  spiegelStatus, herspiegelAlles, type SpiegelEnv,
} from "./spiegel";
import { schrijfGesplitst, herstelAllemaal, isDeelSleutel, basisSleutel } from "./delen";
import { heeftIds, mergeTombstones, pasWijzigingenToe, samenvoegenOpServer, type Tombstones } from "../src/lib/merge";
type MetId = { id: string; bijgewerktOp?: string };
import { fotoRoutes, verhuisFotos } from "./fotos";
import { bouwPersoonlijkeFeed } from "../src/lib/agendaFeed";
import { genereerWachtwoord } from "../src/lib/auth";
import type { AgendaBronnen } from "../src/lib/agendaFeed";
import { saneerRoutes } from "./saneerflow";

export interface Env extends SpiegelEnv {
  DB: D1Database;
  JWT_SECRET: string;
  SYNC_HUB: DurableObjectNamespace;
  // Server-side AI via OpenRouter (secret). Staat deze ingesteld, dan loopt alle AI/PDF-scan via de
  // proxy hieronder en verlaat de sleutel NOOIT een toestel. Zet 'm met:  wrangler secret put OPENROUTER_KEY
  OPENROUTER_KEY?: string;
  // Welk model OpenRouter gebruikt. Goedkoop + multimodaal (vision, PDF, tool-calling).
  // Standaard: ~google/gemini-flash-latest (wijst altijd naar het nieuwste Flash-model, zodat een
  // uitgefaseerd model de scan niet meer stillegt — 30-12-2026). Wijzig zonder code aan te passen met:
  //   wrangler secret put OPENROUTER_MODEL   (bv. google/gemini-2.5-flash-lite of openai/gpt-4o-mini)
  OPENROUTER_MODEL?: string;
  // Komma-lijst van toegestane origins voor CORS (bv. "https://wire-solutions-dashboard.vercel.app").
  // Leeg → de app-origin wordt geëchood (nog steeds veiliger dan een harde '*').
  ALLOWED_ORIGINS?: string;
  // E-mail via Resend (secret). Staat deze ingesteld, dan kan de Worker een "wachtwoord vergeten"-mail
  // sturen. Zet 'm met:  wrangler secret put RESEND_API_KEY
  RESEND_API_KEY?: string;
  // Afzender voor die mails, bv. "WIRE Solutions <noreply@wiresolutions.nl>". Zonder geverifieerd
  // domein alleen "onboarding@resend.dev" toegestaan. Zet met:  wrangler secret put RESEND_FROM
  RESEND_FROM?: string;
  // Publieke URL van het dashboard (voor de inloglink in de mail). Bv. https://wire-solutions-dashboard.vercel.app
  APP_URL?: string;
  // Automatische herinneringen (29-12-2026, zie cloudflare/herinneringen.ts).
  //   MAIL_MODUS: "uit" (standaard — er gaat niets weg), "test" (alles naar MAIL_TESTADRES) of "live".
  MAIL_MODUS?: string;
  MAIL_TESTADRES?: string;
}

// Losse records via de gewone schrijfweg terugschrijven (één schrijver per onderdeel, samenvoegen per id),
// met spiegel en melding aan de apparaten — voor server-acties zoals "Ik heb betaald" en herinneringen.
async function schrijfRecords(env: Env, ctx: ExecutionContext, key: string, records: MetId[], nuISO: string): Promise<void> {
  const verzoek: SchrijfVerzoek = { key, nuISO, wijzig: records };
  const antwoord = await env.SYNC_HUB.get(env.SYNC_HUB.idFromName(`schrijf:${key}`)).fetch("https://hub/schrijf", { method: "POST", body: JSON.stringify(verzoek) });
  const uit = (await antwoord.json()) as { error?: string; updated_at: string; vorige: string | null; ongewijzigd?: boolean; rijen: { key: string; data: unknown; updated_at: string }[] };
  if (!antwoord.ok) throw new Error(uit.error ?? "Opslaan mislukte.");
  if (uit.ongewijzigd) return;
  spiegelUpsert(env, ctx, "wire_state", uit.rijen, "key");
  broadcast(env, ctx, { type: "changed", keys: [key], updated_at: uit.updated_at, vorige: uit.vorige, door: "server" });
}

// ── Realtime-hub (Durable Object) ──
// Eén globale instantie houdt alle open WebSockets van de apparaten vast (met hibernation, zodat idle
// verbindingen niets kosten). Na elke schrijfactie stuurt de Worker hierheen een broadcast, die de hub
// meteen naar álle verbonden apparaten doorstuurt → wijzigingen verschijnen binnen een fractie van een sec.
//
// Dezelfde klasse doet ook het SCHRIJVEN, met één instantie per onderdeel ("schrijf:<key>"). Een Durable
// Object is één plek op de wereld; met blockConcurrencyWhile handelt hij de schrijfacties voor dat
// onderdeel één voor één af. Zo kan het niet meer gebeuren dat twee collega's tegelijk opslaan en de één
// de ander overschrijft: de tweede wordt samengevoegd met wat de eerste net heeft weggeschreven.
export class SyncHub {
  state: DurableObjectState;
  env: Env;
  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/schrijf")) {
      const v = (await request.json()) as SchrijfVerzoek;
      let uit: unknown;
      try {
        await this.state.blockConcurrencyWhile(async () => { uit = await schrijfSamengevoegd(this.env, v); });
      } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 503 });
      }
      return Response.json(uit);
    }
    if (url.pathname.endsWith("/broadcast")) {
      const msg = await request.text();
      for (const ws of this.state.getWebSockets()) {
        try { ws.send(msg); } catch { /* dode socket — hibernation ruimt op */ }
      }
      return new Response("ok");
    }
    // Account verwijderd of wachtwoord gereset: zijn open verbindingen meteen dicht, anders blijft een
    // vertrokken medewerker live wijzigingen binnenkrijgen tot hij de app sluit.
    if (url.pathname.endsWith("/kick")) {
      const email = url.searchParams.get("email") ?? "";
      for (const ws of this.state.getWebSockets()) {
        try { if ((ws.deserializeAttachment() as { email?: string } | null)?.email === email) ws.close(4001, "sessie ingetrokken"); } catch { /* noop */ }
      }
      return new Response("ok");
    }
    if (request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      this.state.acceptWebSocket(pair[1]); // hibernation API: overleeft idle-periodes gratis
      pair[1].serializeAttachment({ email: url.searchParams.get("email") ?? "" });
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return new Response("not found", { status: 404 });
  }
  // Client stuurt af en toe "ping" om de verbinding warm te houden → wij antwoorden "pong".
  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (message === "ping") { try { ws.send("pong"); } catch { /* noop */ } }
  }
  webSocketClose(ws: WebSocket): void {
    try { ws.close(); } catch { /* noop */ }
  }
  webSocketError(): void { /* niets — hibernation ruimt de socket op */ }
}

// ── Samenvoegend schrijven (draait ín de Durable Object van het onderdeel, dus nooit twee tegelijk) ──
// Drie soorten verzoeken:
//   • wijzig: alleen de records die het toestel aanpaste (nieuwe app) → in de bestaande lijst verwerken.
//   • data:   de hele lijst (oudere app, of na herschikken) → per record samenvoegen, niets van collega's kwijt.
//   • deletes: de verwijderlijst → altijd optellen; `opheffen` haalt bewust teruggezette records eruit.
// Losse objecten (bedrijf, instellingen, comm) blijven "laatste wint".
type SchrijfVerzoek = {
  key: string; nuISO: string; data?: unknown;
  wijzig?: MetId[]; achter?: string[]; tomb?: Record<string, string>; opheffen?: string[];
};
async function leesOnderdeel(env: Env, key: string): Promise<{ updated_at: string | null; waarde: unknown; kapot: boolean }> {
  const rij = await env.DB.prepare("select data, updated_at from wire_state where key = ?").bind(key).first<{ data: string; updated_at: string }>();
  if (!rij) return { updated_at: null, waarde: undefined, kapot: false };
  try {
    const w = (await herstelAllemaal(env, { [key]: JSON.parse(rij.data) }))[key];
    return { updated_at: rij.updated_at, waarde: w, kapot: w === undefined };
  } catch { return { updated_at: rij.updated_at, waarde: undefined, kapot: true }; }
}
async function schrijfSamengevoegd(env: Env, v: SchrijfVerzoek) {
  const huidig = await leesOnderdeel(env, v.key);
  // Kunnen we de huidige versie niet lezen, dan NIET schrijven: samenvoegen met "niets" zou de lijst
  // van iedereen vervangen door alleen de wijzigingen van dit toestel. Het toestel probeert het zo opnieuw.
  if (huidig.kapot) throw new Error("De huidige versie is even niet leesbaar; probeer het zo opnieuw.");
  let nieuw: unknown;
  let effectief: MetId[] | undefined;
  let teruggezet: MetId[] | undefined;
  if (v.key === "deletes") {
    const t = mergeTombstones(huidig.waarde as Tombstones | undefined, v.data as Tombstones | undefined);
    for (const id of v.opheffen ?? []) for (const slice of Object.values(t)) delete slice[id];
    nieuw = t;
  } else {
    const slice = v.key.startsWith("voorschouwen_") ? "voorschouwen" : v.key;
    const opgeslagen = (await leesOnderdeel(env, "deletes")).waarde as Tombstones | undefined;
    const tomb = { ...(opgeslagen?.[slice] ?? {}), ...(v.tomb ?? {}) };
    for (const id of v.opheffen ?? []) delete tomb[id]; // bewust teruggezet (herstel)
    if (Array.isArray(v.wijzig)) {
      if (huidig.waarde !== undefined && !heeftIds(huidig.waarde)) throw new Error(`'${v.key}' is geen lijst.`);
      const lijst = pasWijzigingenToe((huidig.waarde as MetId[] | undefined) ?? [], v.wijzig, tomb, v.achter);
      const ids = new Set(v.wijzig.map((w) => w?.id));
      const verstuurd = new Map(v.wijzig.map((w) => [w?.id, JSON.stringify(w)] as const));
      effectief = lijst.filter((x) => ids.has(x.id));
      teruggezet = effectief.filter((x) => verstuurd.get(x.id) !== JSON.stringify(x));
      nieuw = lijst;
    } else if (heeftIds(huidig.waarde) && heeftIds(v.data)) {
      nieuw = samenvoegenOpServer(huidig.waarde, v.data, tomb);
    } else {
      nieuw = v.data ?? null;
    }
  }
  const tekst = JSON.stringify(nieuw);
  if (huidig.updated_at && tekst === JSON.stringify(huidig.waarde)) {
    return { updated_at: huidig.updated_at, vorige: huidig.updated_at, ongewijzigd: true, rijen: [], nieuw };
  }
  // Tijdstempel strikt oplopend per onderdeel: apparaten gebruiken hem om te zien of ze iets misten.
  let ua = v.nuISO;
  if (huidig.updated_at && ua <= huidig.updated_at) ua = new Date(Date.parse(huidig.updated_at) + 1).toISOString();
  const { rijen } = await schrijfGesplitst(env, v.key, nieuw, ua);
  return {
    updated_at: ua, vorige: huidig.updated_at, rijen, nieuw, effectief, teruggezet,
    // Hele lijst gestuurd en de server maakte er iets anders van? Dan krijgt het toestel de uitkomst terug.
    afwijkend: v.wijzig === undefined && tekst !== JSON.stringify(v.data ?? null),
  };
}

// Stuurt een bericht naar alle verbonden apparaten (fire-and-forget; vertraagt de schrijf niet).
function broadcast(env: Env, ctx: ExecutionContext, msg: unknown): void {
  try {
    const stub = env.SYNC_HUB.get(env.SYNC_HUB.idFromName("global"));
    ctx.waitUntil(stub.fetch("https://hub/broadcast", { method: "POST", body: JSON.stringify(msg) }));
  } catch { /* realtime is een extra bovenop de poll — nooit de schrijf laten falen */ }
}

// ── CORS ── auth loopt via de Authorization-header (geen cookies). We echoën een origin uit de
// ALLOWED_ORIGINS-allowlist wanneer die is ingesteld; anders vallen we terug op '*'. Omdat er geen
// cookies in het spel zijn en de token in localStorage staat (niet cross-origin leesbaar), is dit
// afdoende — de allowlist voorkomt bovendien dat een vreemde site namens de app requests presenteert.
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

// Kiest de Access-Control-Allow-Origin voor deze request. Staat ALLOWED_ORIGINS ingesteld en matcht de
// binnenkomende Origin, dan echoën we die exact; matcht hij niet, dan de eerste toegestane origin
// (zodat de app zelf altijd werkt). Zonder allowlist: '*' (ongewijzigd gedrag).
function kiesOrigin(req: Request, env: Env): string {
  const toegestaan = (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!toegestaan.length) return "*";
  const origin = req.headers.get("Origin") ?? "";
  return toegestaan.includes(origin) ? origin : toegestaan[0];
}
function corsVoor(req: Request, env: Env): Record<string, string> {
  return { ...CORS, "Access-Control-Allow-Origin": kiesOrigin(req, env) };
}

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// ── AI-VERTALING (Anthropic-formaat ⇄ OpenAI/OpenRouter-formaat) ──────────────────────────────────
// De frontend bouwt zijn AI-verzoeken in het Anthropic-formaat (system-array, tools met input_schema,
// content-blokken met type document/image, tool_choice {type:"tool"}). OpenRouter spreekt het
// OpenAI-formaat. We vertalen hier het verzoek héén en het antwoord terug, zodat ALLE client-code
// (het opbouwen én het uitlezen van de tool_use-blokken) exact hetzelfde blijft — alleen de motor
// eronder is nu een goedkoop model in plaats van Claude.

function anthropicTekstUit(system: unknown): string {
  if (typeof system === "string") return system;
  if (Array.isArray(system)) return system.map((b) => (b as { text?: string })?.text ?? "").join("\n");
  return "";
}

// Eén Anthropic-content-blok → OpenAI-content-deel.
function blokNaarOpenAI(blok: unknown): unknown {
  const b = blok as { type?: string; text?: string; source?: { media_type?: string; data?: string } };
  if (b?.type === "text") return { type: "text", text: b.text ?? "" };
  if (b?.type === "image") {
    const url = `data:${b.source?.media_type ?? "image/jpeg"};base64,${b.source?.data ?? ""}`;
    return { type: "image_url", image_url: { url } };
  }
  if (b?.type === "document") {
    // PDF: OpenRouter neemt een "file"-deel met een data-URL. Modellen met native PDF-ondersteuning
    // (zoals Gemini) lezen 'm direct; anders draait OpenRouter er een parser overheen.
    const url = `data:${b.source?.media_type ?? "application/pdf"};base64,${b.source?.data ?? ""}`;
    return { type: "file", file: { filename: "document.pdf", file_data: url } };
  }
  return { type: "text", text: "" };
}

// Volledig Anthropic-verzoek → OpenAI/OpenRouter-verzoek.
function naarOpenAIVerzoek(body: Record<string, unknown>, model: string): Record<string, unknown> {
  const berichten: unknown[] = [];
  const sys = anthropicTekstUit(body.system);
  if (sys) berichten.push({ role: "system", content: sys });
  for (const m of (Array.isArray(body.messages) ? body.messages : []) as Array<{ role?: string; content?: unknown }>) {
    const inhoud = Array.isArray(m.content) ? (m.content as unknown[]).map(blokNaarOpenAI) : m.content;
    berichten.push({ role: m.role ?? "user", content: inhoud });
  }
  const uit: Record<string, unknown> = {
    model,
    messages: berichten,
    max_tokens: body.max_tokens ?? 4000,
  };
  if (typeof body.temperature === "number") uit.temperature = body.temperature;
  // Tools: Anthropic {name,description,input_schema} → OpenAI {type:"function",function:{...parameters}}
  if (Array.isArray(body.tools)) {
    uit.tools = (body.tools as Array<{ name: string; description?: string; input_schema?: unknown }>).map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description ?? "", parameters: t.input_schema ?? { type: "object", properties: {} } },
    }));
  }
  // tool_choice: {type:"tool",name} → {type:"function",function:{name}} ; {type:"any"} → "required"
  const tc = body.tool_choice as { type?: string; name?: string } | undefined;
  if (tc?.type === "tool" && tc.name) uit.tool_choice = { type: "function", function: { name: tc.name } };
  else if (tc?.type === "any") uit.tool_choice = "required";
  else if (tc?.type === "auto") uit.tool_choice = "auto";
  return uit;
}

// OpenAI/OpenRouter-antwoord → Anthropic-antwoordvorm { content: [ {type:"text"}|{type:"tool_use"} ] },
// precies wat de client-code verwacht (block.type==="tool_use", block.name, block.input).
function naarAnthropicAntwoord(data: unknown): { content: unknown[] } {
  const msg = (data as { choices?: Array<{ message?: { content?: string | null; tool_calls?: Array<{ function?: { name?: string; arguments?: string } }> } }> })?.choices?.[0]?.message;
  const content: unknown[] = [];
  if (msg?.content) content.push({ type: "text", text: msg.content });
  for (const tc of msg?.tool_calls ?? []) {
    let input: unknown = {};
    try { input = JSON.parse(tc.function?.arguments ?? "{}"); } catch { input = {}; }
    content.push({ type: "tool_use", name: tc.function?.name ?? "", input });
  }
  return { content };
}

// ── base64url helpers ──
function bufToB64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlToBuf(s: string): Uint8Array {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ── Wachtwoord hashen/verifiëren (PBKDF2-SHA256, 100k iteraties) ──
const PBKDF2_ITER = 100_000;
async function hashWachtwoord(wachtwoord: string, saltIn?: Uint8Array, iteraties = PBKDF2_ITER): Promise<string> {
  const salt = saltIn ?? crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(wachtwoord), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iteraties, hash: "SHA-256" }, key, 256);
  return `pbkdf2$${iteraties}$${bufToB64url(salt)}$${bufToB64url(bits)}`;
}
function tijdveiligGelijk(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let v = 0;
  for (let i = 0; i < a.length; i++) v |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return v === 0;
}
async function verifieerWachtwoord(wachtwoord: string, opgeslagen: string): Promise<boolean> {
  const delen = opgeslagen.split("$");
  if (delen.length !== 4 || delen[0] !== "pbkdf2") return false;
  // Het AANTAL ITERATIES uit de opgeslagen hash gebruiken, niet de huidige standaard. Deden we dat niet,
  // dan mislukt elke hash die met een ander aantal is gemaakt — en de app zelf rekent met 150.000
  // (src/lib/auth.ts), tegen 100.000 hier. Zonder dit kan een overgezet account nooit inloggen.
  const iteraties = Number(delen[1]);
  if (!Number.isFinite(iteraties) || iteraties < 1000 || iteraties > 1_000_000) return false;
  const salt = b64urlToBuf(delen[2]);
  const opnieuw = await hashWachtwoord(wachtwoord, salt, iteraties);
  return tijdveiligGelijk(opnieuw, opgeslagen);
}

// ── JWT (HS256) ──
async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return new Uint8Array(sig);
}
const JWT_GELDIG_SEC = 60 * 60 * 24 * 30; // 30 dagen; self-healing login verlengt vanzelf
async function maakToken(email: string, secret: string, nu: number): Promise<string> {
  const header = bufToB64url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = bufToB64url(new TextEncoder().encode(JSON.stringify({ email, iat: nu, exp: nu + JWT_GELDIG_SEC })));
  const data = `${header}.${payload}`;
  return `${data}.${bufToB64url(await hmac(secret, data))}`;
}
async function leesToken(token: string, secret: string, nu: number): Promise<{ email: string; iat: number } | null> {
  const p = token.split(".");
  if (p.length !== 3) return null;
  const verwacht = bufToB64url(await hmac(secret, `${p[0]}.${p[1]}`));
  if (!tijdveiligGelijk(p[2], verwacht)) return null;
  try {
    const body = JSON.parse(new TextDecoder().decode(b64urlToBuf(p[1]))) as { email?: string; exp?: number; iat?: number };
    if (!body.email || !body.exp || body.exp < nu) return null;
    return { email: String(body.email).toLowerCase(), iat: Number(body.iat) || 0 };
  } catch {
    return null;
  }
}

// ── Token-intrekking ── na verwijderen van een account of een wachtwoord-reset is een reeds uitgegeven
// JWT (30 dagen geldig) niets meer waard. We houden per e-mail een 'geldig_vanaf' (unix-seconden) bij;
// een token met iat vóór dat moment wordt geweigerd. Om niet elke request D1 te belasten (2s-poll +
// gratis daglimiet), cachen we de lijst ~60s per isolate.
let _revocatieCache: { op: number; kaart: Map<string, number> } | null = null;
async function geldigVanafKaart(env: Env): Promise<Map<string, number>> {
  const nu = Date.now();
  if (_revocatieCache && nu - _revocatieCache.op < 60000) return _revocatieCache.kaart;
  const kaart = new Map<string, number>();
  try {
    const { results } = await env.DB.prepare("select email, geldig_vanaf from token_revocaties").all<{ email: string; geldig_vanaf: number }>();
    for (const r of results ?? []) kaart.set(r.email, Number(r.geldig_vanaf) || 0);
  } catch { /* tabel bestaat nog niet → niets ingetrokken (fail-open, want anders sluit een ontbrekende migratie iedereen buiten) */ }
  _revocatieCache = { op: nu, kaart };
  return kaart;
}
async function tokenIngetrokken(env: Env, email: string, iat: number): Promise<boolean> {
  const vanaf = (await geldigVanafKaart(env)).get(email);
  return !!vanaf && iat < vanaf;
}
async function trekTokensIn(env: Env, email: string, nuSec: number): Promise<void> {
  try {
    await env.DB.prepare(
      "insert into token_revocaties (email, geldig_vanaf) values (?1, ?2) on conflict(email) do update set geldig_vanaf = ?2"
    ).bind(email, nuSec).run();
  } catch { /* tabel ontbreekt → migratie nog niet gedraaid; account is al uit users_auth verwijderd */ }
  _revocatieCache = null; // meteen effect in deze isolate
  try {
    await env.SYNC_HUB.get(env.SYNC_HUB.idFromName("global")).fetch(`https://hub/kick?email=${encodeURIComponent(email)}`);
  } catch { /* de socket valt anders bij de volgende herverbinding af */ }
}

// ── E-mail via Resend: nieuw wachtwoord na "wachtwoord vergeten" ──
// Stuurt een nette HTML-mail (WIRE Solutions-huisstijl) naar het account-adres. Retourneert true als
// Resend de mail heeft geaccepteerd. Zonder RESEND_API_KEY wordt deze functie niet aangeroepen.
function htmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
async function stuurWachtwoordMail(env: Env, email: string, wachtwoord: string, appUrl: string): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const from = env.RESEND_FROM || "WIRE Solutions <onboarding@resend.dev>";
  const url = appUrl || "https://wire-solutions-dashboard.vercel.app";
  const ww = htmlEscape(wachtwoord);
  const veiligeUrl = htmlEscape(url);
  const html = `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:560px;max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(16,24,40,.1);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <tr><td style="background-color:#ea580c;padding:28px 32px;">
    <span style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:.3px;">WIRE Solutions</span>
    <div style="font-size:12px;font-weight:600;color:#ffffff;opacity:.85;letter-spacing:1px;text-transform:uppercase;margin-top:4px;">Wachtwoord opnieuw ingesteld</div>
  </td></tr>
  <tr><td style="padding:32px 32px 8px 32px;">
    <p style="margin:0;font-size:16px;color:#1e293b;font-weight:700;">Nieuw wachtwoord aangevraagd</p>
    <p style="margin:12px 0 0 0;font-size:14px;line-height:1.6;color:#1e293b;">Je hebt een nieuw wachtwoord aangevraagd voor het WIRE Solutions dashboard. Hiermee log je direct weer in.</p>
  </td></tr>
  <tr><td style="padding:20px 32px 8px 32px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fff7ed;border:1px solid #e2e8f0;border-radius:12px;"><tr><td style="padding:18px 20px;">
      <p style="margin:0 0 14px 0;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#c2410c;">Jouw nieuwe inloggegevens</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#1e293b;">
        <tr><td style="padding:6px 0;color:#64748b;width:120px;">Website</td><td style="padding:6px 0;"><a href="${veiligeUrl}" style="color:#c2410c;text-decoration:none;font-weight:600;">${veiligeUrl}</a></td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">E-mailadres</td><td style="padding:6px 0;font-weight:600;">${htmlEscape(email)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Wachtwoord</td><td style="padding:6px 0;"><span style="display:inline-block;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:6px 12px;font-family:'Courier New',Courier,monospace;font-size:15px;font-weight:700;color:#1e293b;letter-spacing:.5px;">${ww}</span></td></tr>
      </table>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:12px 32px 8px 32px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background-color:#ea580c;">
      <a href="${veiligeUrl}" style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">Inloggen op het dashboard &rarr;</a>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:16px 32px 8px 32px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;line-height:1.6;color:#1e293b;">
      <tr><td style="padding:3px 0;"><span style="color:#ea580c;font-weight:800;">&#9656;</span>&nbsp; Wijzig dit wachtwoord na je login naar iets persoonlijks.</td></tr>
      <tr><td style="padding:3px 0;"><span style="color:#ea580c;font-weight:800;">&#9656;</span>&nbsp; Heb jij dit niet aangevraagd? Neem dan contact op met je leidinggevende.</td></tr>
    </table>
  </td></tr>
  <tr><td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;">
    <p style="margin:0;font-size:11px;line-height:1.5;color:#94a3b8;">Deze mail is automatisch verstuurd vanuit het WIRE Solutions dashboard.</p>
  </td></tr>
</table></td></tr></table></body></html>`;
  const tekst = [
    "WIRE Solutions — nieuw wachtwoord",
    "",
    "Je hebt een nieuw wachtwoord aangevraagd voor het WIRE Solutions dashboard.",
    "",
    `Website:    ${url}`,
    `E-mail:     ${email}`,
    `Wachtwoord: ${wachtwoord}`,
    "",
    "Wijzig dit wachtwoord na je login. Heb jij dit niet aangevraagd? Neem contact op met je leidinggevende.",
  ].join("\n");
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [email], subject: "Je nieuwe wachtwoord voor het WIRE Solutions dashboard", html, text: tekst }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

// ── Rol-helpers (lezen app_roles, net als de RLS-functies is_owner/is_boekhouding) ──
async function rolVan(env: Env, email: string): Promise<{ rol: string; boekhouding: boolean } | null> {
  const r = await env.DB.prepare("select rol, boekhouding from app_roles where email = ?").bind(email).first<{ rol: string; boekhouding: number }>();
  return r ? { rol: r.rol, boekhouding: !!r.boekhouding } : null;
}

// Wie mag "alles" op de server (rollen wijzigen, PII wissen, spiegel herstellen, admin-acties)?
// Eigenaar en HR (personeelszaken) altijd. Op verzoek van de leiding telt BEHEER hier óók mee, zodat de
// beheerders exact dezelfde volledige bevoegdheid als de eigenaar hebben. MOET gelijk lopen met magAlles
// in src/lib/rechten.ts — anders laat de app iets toe dat de Worker weigert (of omgekeerd).
// LET OP — beveiliging: elke 'beheer'-gebruiker heeft hierdoor volledige rechten, ook een toekomstige.
function magAlles(rol: string | null | undefined): boolean {
  return rol === "eigenaar" || rol === "hr" || rol === "beheer";
}

// Staat dit e-mailadres in de teamlijst (wire_state key 'users')? Alleen mensen die de beheerder in het
// dashboard heeft aangemaakt mogen een account krijgen. Zonder deze check was /auth/signup vrije
// registratie: elk willekeurig adres kreeg een token met lees- én schrijfrecht op álle bedrijfsdata.
//
// Uitzondering: is er nog GEEN teamlijst (lege database, allereerste start), dan mag de eerste
// aanmelding er wel in — anders kan niemand ooit beginnen.
async function hoortBijHetTeam(env: Env, email: string): Promise<boolean> {
  const rij = await env.DB.prepare("select data from wire_state where key = 'users'").first<{ data: string }>();
  if (!rij) return true; // nog geen teamlijst → bootstrap toestaan
  let lijst: unknown;
  try { lijst = JSON.parse(rij.data); } catch { return false; }
  if (!Array.isArray(lijst) || !lijst.length) return true; // lege lijst → ook bootstrap
  return (lijst as Array<Record<string, unknown>>).some(
    (u) => String(u?.email ?? "").trim().toLowerCase() === email
  );
}

// Hoeveel maanden bewaren we naam en telefoonnummer na afronding van een project?
const BEWAARMAANDEN = 6;

// De persoonsgegevens van een project wissen. Adres, uitkomst, datum en tijdblok blijven staan: daarmee
// kun je verantwoorden wát er is afgesproken, zonder nog te weten wie daar woonde.
async function wisPersoonsgegevens(env: Env, projectId: string, nuISO: string): Promise<{ adressen: number; afspraken: number }> {
  const a = await env.DB.prepare(
    "update bodem_adressen set bewoner = '', telefoon = '', email = '', bijgewerkt_op = ?2 where project_id = ?1 and (bewoner <> '' or telefoon <> '' or email <> '')"
  ).bind(projectId, nuISO).run();
  const b = await env.DB.prepare(
    "update bodem_afspraken set naam = '', telefoon = '', email = '' where project_id = ?1 and (naam <> '' or telefoon <> '' or email <> '')"
  ).bind(projectId).run();
  await env.DB.prepare("update bodem_projecten set gewist_op = ?2 where project_id = ?1").bind(projectId, nuISO).run();
  return { adressen: a.meta.changes ?? 0, afspraken: b.meta.changes ?? 0 };
}

// Een gebeurtenis vastleggen in het wijzigingslog. Bewust in de achtergrond: het log is belangrijk,
// maar niet zo belangrijk dat een medewerker aan de deur erop moet wachten of een fout krijgt als het
// even niet lukt.
function logBodem(
  env: Env, ctx: ExecutionContext,
  v: { projectId: string; adresId?: string; gebeurtenis: string; oud?: string; nieuw?: string; door: string; tijd: string },
): void {
  ctx.waitUntil(
    env.DB.prepare(
      "insert into bodem_log (project_id, adres_id, gebeurtenis, oud, nieuw, door, tijdstip) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
    ).bind(v.projectId, v.adresId ?? "", v.gebeurtenis, v.oud ?? "", v.nieuw ?? "", v.door, v.tijd).run()
      .then(() => undefined)
      .catch((e) => console.log("[log] wegschrijven mislukt:", String(e).slice(0, 120))),
  );
  spiegelInsert(env, ctx, "bodem_log", {
    project_id: v.projectId, adres_id: v.adresId ?? "", gebeurtenis: v.gebeurtenis,
    oud: v.oud ?? "", nieuw: v.nieuw ?? "", door: v.door, tijdstip: v.tijd,
  });
}

// Van e-mailadres naar het gebruikers-id uit de app. De Worker kent alleen het adres uit de token,
// maar adressen zijn toegewezen op id. Zonder deze vertaling kan er geen afscherming per medewerker zijn.
async function mijnUserId(env: Env, email: string): Promise<string | null> {
  const rij = await env.DB.prepare("select data from wire_state where key = 'users'").first<{ data: string }>();
  if (!rij) return null;
  try {
    const lijst = JSON.parse(rij.data) as Array<Record<string, unknown>>;
    if (!Array.isArray(lijst)) return null;
    const ik = lijst.find((u) => String(u?.email ?? "").trim().toLowerCase() === email);
    return ik ? String(ik.id) : null;
  } catch {
    return null;
  }
}

// Toegestane rollen — voorkomt dat er via een push een verzonnen rol in app_roles belandt.
const ROLLEN = new Set(["eigenaar", "hr", "beheer", "monteur"]);

// Zeeft de rollen uit een binnenkomende gebruikerslijst: elk record krijgt de rol en beheerrechten
// terug die AL in de database stonden. Zo kan een gewone medewerker via een gewone datapush nooit
// zijn eigen rol (of die van een ander) verhogen — daarvoor is de beveiligde route POST /roles, of een
// push door de eigenaar/HR. Onbekende e-mailadressen worden hoe dan ook 'monteur'.
async function zeefRollen(env: Env, binnen: unknown): Promise<unknown> {
  if (!Array.isArray(binnen)) return binnen;
  const rij = await env.DB.prepare("select data from wire_state where key = 'users'").first<{ data: string }>();
  if (!rij) return binnen; // nog geen lijst → niets om tegen af te zetten (bootstrap)
  let oud: unknown;
  try { oud = JSON.parse(rij.data); } catch { return binnen; }
  if (!Array.isArray(oud)) return binnen;

  const bekend = new Map<string, { rol: unknown; beheerRechten: unknown }>();
  for (const u of oud as Array<Record<string, unknown>>) {
    const e = String(u?.email ?? "").trim().toLowerCase();
    if (e) bekend.set(e, { rol: u?.rol, beheerRechten: u?.beheerRechten });
  }
  return (binnen as Array<Record<string, unknown>>).map((u) => {
    const e = String(u?.email ?? "").trim().toLowerCase();
    const was = bekend.get(e);
    if (!was) return { ...u, rol: "monteur", beheerRechten: undefined };
    return { ...u, rol: was.rol, beheerRechten: was.beheerRechten };
  });
}

// ── RECHTEN PER ONDERDEEL ──
// De app verbergt de boekhoud-schermen al voor een monteur, maar dat is alleen de etalage: met zijn eigen
// token kon hij 'loonstroken' of 'facturen' gewoon rechtstreeks bij de Worker opvragen. Hier dwingen we het
// echt af.
//
// LET OP hoe dit samenwerkt met de sync, anders gaat er data verloren:
//   • GET /state en POST /state/keys LATEN afgeschermde onderdelen WEG uit het antwoord.
//   • GET /state/versions NOEMT ze wel (met hun tijdstempel). Dat is essentieel: de app uploadt namelijk
//     automatisch elk onderdeel dat zij lokaal heeft maar níét in de versielijst ziet staan. Zouden we ze
//     hier weglaten, dan zou de telefoon van een monteur zijn oude kopie van de loonstroken over de echte
//     heen schrijven.
//   • POST /state weigert ze met 403.
// De app haalt de lijst op via GET /rechten en laat die onderdelen daarna met rust (en ruimt ze lokaal op).
// LET OP: hier mogen alleen onderdelen in die in de app een LIJST zijn. Losse objecten (bedrijf,
// instellingen, comm) afschermen breekt de app aan de clientkant — zie de uitleg bij het opruimen in
// src/store/AppContext.tsx. Uitgezocht op 2026-07-27: klanten, verlof, bedrijf en instellingen zijn
// bewust NIET afgeschermd omdat monteur-schermen ze nodig hebben.
const BOEKHOUD_ONDERDELEN = ["loonstroken", "facturen", "boetes"];

function afgeschermdVoor(rol: { rol: string; boekhouding: boolean } | null): Set<string> {
  if (magAlles(rol?.rol)) return new Set();              // eigenaar en HR mogen alles
  if (rol?.boekhouding) return new Set();                // beheerder mét boekhoud-rechten ook
  return new Set(BOEKHOUD_ONDERDELEN);
}

// Leidt de rol-spiegel af uit de users-blob (poort van de bootstrap in fase2.sql), zodat is_owner/is_boekhouding
// meteen kloppen zonder aparte schrijfactie vanuit de frontend.
async function seedRollenUitUsers(env: Env, users: unknown, nuISO: string, ctx?: ExecutionContext): Promise<void> {
  if (!Array.isArray(users)) return;
  const stmts: D1PreparedStatement[] = [];
  const spiegelRijen: Record<string, unknown>[] = [];
  for (const u of users as Array<Record<string, unknown>>) {
    const email = String(u?.email ?? "").trim().toLowerCase();
    if (!email) continue;
    const gevraagd = String(u?.rol ?? "monteur");
    const rol = ROLLEN.has(gevraagd) ? gevraagd : "monteur"; // onbekende rol → laagste rechten
    const rechten = Array.isArray(u?.beheerRechten) ? (u.beheerRechten as string[]) : null;
    const boekhouding =
      magAlles(rol) ||
      (rol === "beheer" && (rechten === null || rechten.some((r) => ["facturen", "loonstroken", "boetes", "medewerkers"].includes(r))));
    stmts.push(
      env.DB.prepare(
        "insert into app_roles (email, rol, boekhouding, bijgewerkt_op) values (?1, ?2, ?3, ?4) " +
        "on conflict(email) do update set rol = ?2, boekhouding = ?3, bijgewerkt_op = ?4"
      ).bind(email, rol, boekhouding ? 1 : 0, nuISO)
    );
    spiegelRijen.push({ email, rol, boekhouding, bijgewerkt_op: nuISO });
  }
  if (stmts.length) await env.DB.batch(stmts);
  if (ctx && spiegelRijen.length) spiegelUpsert(env, ctx, "app_roles", spiegelRijen, "email");
}

// ── AGENDA-ABONNEMENT ──
// Een medewerker kan in de app een persoonlijke agenda-link maken (zie Agenda → Telefoonagenda). Die link
// werkt in Apple Agenda én Google Agenda als abonnement en wordt door de telefoon zelf ververst. De sleutel
// in de link (agendaToken op de gebruiker) is het enige "wachtwoord": er is bewust geen login, want een
// agenda-app kan geen Authorization-header meesturen. Een nieuwe link maken in de app vervangt de sleutel.
// De inhoud komt uit exact dezelfde code als de Agenda-pagina (src/lib/agendaFeed.ts).
async function agendaFeedResponse(token: string, env: Env): Promise<Response> {
  const nietGevonden = () => new Response("Agenda niet gevonden.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const { results } = await env.DB.prepare(
    "select key, data from wire_state where key in ('users', 'verlof', 'agendaItems', 'mededelingen') or key like 'users deel %' or key like 'verlof deel %' or key like 'agendaItems deel %' or key like 'mededelingen deel %'"
  ).all<{ key: string; data: string }>();
  const ruw: Record<string, unknown> = {};
  for (const r of results ?? []) { try { ruw[r.key] = JSON.parse(r.data); } catch { /* rij overslaan */ } }
  const gegevens = await herstelAllemaal(env, ruw);
  const lijst = (k: string) => (Array.isArray(gegevens[k]) ? (gegevens[k] as unknown[]) : []);
  const users = lijst("users") as AgendaBronnen["users"];
  const gebruiker = users.find((u) => typeof u.agendaToken === "string" && u.agendaToken.length === token.length && tijdveiligGelijk(u.agendaToken, token));
  if (!gebruiker) return nietGevonden();

  const besl = await env.DB.prepare("select verlof_id, status from verlof_beslissingen").all<{ verlof_id: string; status: string }>();
  const verlofStatus: Record<string, string> = {};
  for (const b of besl.results ?? []) verlofStatus[b.verlof_id] = b.status;

  const { ics } = bouwPersoonlijkeFeed({
    users,
    verlof: lijst("verlof") as AgendaBronnen["verlof"],
    agendaItems: lijst("agendaItems") as AgendaBronnen["agendaItems"],
    mededelingen: lijst("mededelingen") as AgendaBronnen["mededelingen"],
    verlofStatus,
  }, gebruiker);
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="wire-solutions-agenda.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}

export default {
  // Dagelijkse opruiming: projecten die langer dan de bewaartermijn geleden zijn afgerond, verliezen
  // hun persoonsgegevens. Draait via een cron-trigger (zie wrangler.toml), zodat het ook gebeurt als
  // er niemand inlogt — een bewaartermijn die afhangt van wie er toevallig het dashboard opent, is er geen.
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const nuISO = new Date().toISOString();

    // Elk uur: mails over boetes en herinneringen (29-12-2026). De nachtelijke opruiming hieronder hoort
    // bij de 03:00-trigger en draait niet elk uur mee.
    if (event.cron === "0 * * * *") {
      ctx.waitUntil((async () => {
        try {
          const telling = await verstuurHerinneringen(env, {
            lees: async (k) => (await leesOnderdeel(env, k)).waarde,
            wijzig: (k, records) => schrijfRecords(env, ctx, k, records, new Date().toISOString()),
          }, { ookDagelijks: isDagelijksMoment() });
          if (Object.keys(telling).length) console.log("[herinneringen]", JSON.stringify(telling));
        } catch (e) { console.log("[herinneringen] mislukt", String(e).slice(0, 200)); }
      })());
      return;
    }

    // ── Foto's uit de gesynchroniseerde gegevens halen ──
    // Dit hoort niemand met de hand te doen. Elke nacht pakt hij de onderdelen waar nog foto's als
    // tekst in staan en zet ze in de fotoruimte; in de gegevens blijft alleen een verwijzing achter.
    // Een paar per nacht, zodat één onderhoudsronde nooit te lang duurt — na een aantal nachten is
    // alles over en blijft het vanzelf zo, want nieuwe foto's gaan meteen naar de fotoruimte.
    if (env.FOTOS) {
      ctx.waitUntil((async () => {
        try {
          // Kies onderdelen waar ook echt nog foto's in zitten. Stond hier eerder simpelweg "de
          // eerste vier", en dat liep vast: zodra die vier schoon waren schreef de verhuizing niets
          // meer, bleef hun plek in de lijst hetzelfde, en pakte hij elke nacht opnieuw diezelfde
          // vier. De andere 56 onderdelen zijn zo nooit aan de beurt geweest — 132 van de 133 MB
          // stond na weken nog steeds als tekst in de database.
          //
          // Let op: bij een gesplitst onderdeel is de hoofdregel leeg en zitten de foto's in de
          // brokken eronder. We kijken dus naar alle regels en rekenen ze terug naar hun hoofdsleutel.
          const { results } = await env.DB.prepare(
            "select key, instr(data, 'data:image') as foto from wire_state"
          ).all<{ key: string; foto: number }>();
          const nogTeDoen = new Set<string>();
          for (const r of results ?? []) {
            if (!r.foto) continue;
            const basis = basisSleutel(r.key);
            if (basis.startsWith("voorschouwen")) nogTeDoen.add(basis);
          }
          // Een paar per nacht: één ronde mag nooit zo lang duren dat hij zichzelf afkapt.
          const kandidaten = [...nogTeDoen].sort().slice(0, 4);
          for (const key of kandidaten) {
            const uit = await verhuisFotos(
              env,
              async (k) => {
                const rij = await env.DB.prepare("select data from wire_state where key = ?").bind(k).first<{ data: string }>();
                if (!rij) return null;
                try { return (await herstelAllemaal(env, { [k]: JSON.parse(rij.data) }))[k]; } catch { return null; }
              },
              async (k, data) => { await schrijfGesplitst(env, k, data, nuISO); },
              key,
            );
            if (uit.verplaatst) console.log("[fotos]", key, uit.verplaatst, "foto's naar de fotoruimte");
          }
        } catch (e) { console.log("[fotos] nachtelijke verhuizing mislukt", String(e).slice(0, 140)); }
      })());
    }

    const grens = new Date();
    grens.setMonth(grens.getMonth() - BEWAARMAANDEN);
    const grensISO = grens.toISOString();
    ctx.waitUntil((async () => {
      try {
        const { results } = await env.DB.prepare(
          "select project_id from bodem_projecten where afgerond_op <> '' and afgerond_op < ?1 and gewist_op = ''"
        ).bind(grensISO).all<{ project_id: string }>();
        for (const r of results ?? []) {
          const uit = await wisPersoonsgegevens(env, r.project_id, nuISO);
          console.log(`[bewaartermijn] ${r.project_id}: ${uit.adressen} adressen, ${uit.afspraken} afspraken gewist`);
          await env.DB.prepare(
            "insert into bodem_log (project_id, adres_id, gebeurtenis, oud, nieuw, door, tijdstip) values (?1, '', 'gegevens_gewist', '', ?2, 'automatisch', ?3)"
          ).bind(r.project_id, `${uit.adressen} adressen, ${uit.afspraken} afspraken`, nuISO).run();
        }
      } catch (e) {
        console.log("[bewaartermijn] opruiming mislukt:", String(e).slice(0, 200));
      }
    })());
  },

  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsVoor(req, env) });
    const nu = Math.floor(Date.now() / 1000);
    const nuISO = new Date().toISOString();
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    // ── AGENDA-ABONNEMENT (telefoon) ── publiek bereikbaar, beveiligd door de geheime sleutel in de link.
    if (path === "/agenda/status" && req.method === "GET") return json({ ok: true });
    if (req.method === "GET" && /^\/agenda\/[0-9a-f]{32}\.ics$/.test(path)) {
      try {
        return await agendaFeedResponse(path.slice("/agenda/".length, -".ics".length), env);
      } catch (e) {
        console.log("[agenda] feed mislukt:", String(e).slice(0, 200));
        return new Response("Agenda tijdelijk niet beschikbaar.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    }

    // ── FOTO'S EN ARCHIEFDOSSIERS ── vóór alles, want dit is geen JSON.
    // Zodra de body hieronder als JSON wordt gelezen, is de stroom op en kan hij niet meer worden
    // doorgegeven aan de opslag. Dat kostte een testronde: "The ReadableStream has been locked".
    //
    // AUTH OP ALLE METHODES (ook GET): de foto's zijn meterkast-/adresfoto's = persoonsgegevens. Zonder
    // deze check kon iedereen die een fotopad kende de foto ophalen zonder in te loggen. Een <img>-tag
    // kan geen Authorization-header meesturen, dus voor GET/HEAD lezen we de token uit de query (?token=),
    // net als bij /ws. POST/DELETE gebruiken de gewone Bearer-header. In beide gevallen wordt ook de
    // token-intrekking gecontroleerd, zodat een verwijderd account ook geen foto's meer kan zien.
    if (path.startsWith("/foto")) {
      const uitHeader = (req.headers.get("Authorization") ?? "").startsWith("Bearer ")
        ? (req.headers.get("Authorization") ?? "").slice(7) : "";
      const t = uitHeader || (url.searchParams.get("token") ?? "");
      const s = t ? await leesToken(t, env.JWT_SECRET, nu) : null;
      if (!s || (await tokenIngetrokken(env, s.email, s.iat))) {
        return json({ error: "Geen geldige sessie." }, 401);
      }
      const uit = await fotoRoutes(path, req.method, req, env, json);
      if (uit) return uit;
    }

    const body: Record<string, unknown> =
      req.method === "POST" || req.method === "DELETE" ? await req.json().catch(() => ({})) : {};

    try {
      // ── AUTH (geen token nodig) ──
      if (path === "/auth/signup" && req.method === "POST") {
        const email = String(body.email ?? "").trim().toLowerCase();
        const ww = String(body.wachtwoord ?? "");
        if (!email.includes("@") || ww.length < 8) return json({ error: "Ongeldige invoer." }, 400);
        const bestaand = await env.DB.prepare("select pw_hash from users_auth where email = ?").bind(email).first<{ pw_hash: string }>();
        if (bestaand) {
          // Account bestaat al → dit is gewoon een inlogpoging. Zonder het juiste wachtwoord geen token:
          // anders kon iedereen die een e-mailadres kende zich als die persoon voordoen.
          if (!(await verifieerWachtwoord(ww, bestaand.pw_hash))) return json({ error: "Onjuiste inloggegevens." }, 401);
          return json({ token: await maakToken(email, env.JWT_SECRET, nu), email });
        }
        // Nieuw account → alleen voor iemand die de beheerder in het dashboard heeft aangemaakt.
        if (!(await hoortBijHetTeam(env, email))) {
          return json({ error: "Dit e-mailadres hoort niet bij het team. Vraag de beheerder een account aan te maken." }, 403);
        }
        const hash = await hashWachtwoord(ww);
        await env.DB.prepare("insert into users_auth (email, pw_hash, created_at) values (?, ?, ?)")
          .bind(email, hash, nuISO).run();
        spiegelUpsert(env, ctx, "users_auth", [{ email, pw_hash: hash, created_at: nuISO, updated_at: nuISO }], "email");
        return json({ token: await maakToken(email, env.JWT_SECRET, nu), email });
      }

      if (path === "/auth/login" && req.method === "POST") {
        const email = String(body.email ?? "").trim().toLowerCase();
        const ww = String(body.wachtwoord ?? "");
        let hash: string | null = null;
        try {
          const rij = await env.DB.prepare("select pw_hash from users_auth where email = ?").bind(email).first<{ pw_hash: string }>();
          hash = rij?.pw_hash ?? null;
        } catch {
          // D1 hapert → probeer in te loggen via de spiegel, zodat een storing niemand buitensluit.
          const rijen = await spiegelSelect<{ pw_hash: string }>(env, "users_auth", `select=pw_hash&email=eq.${encodeURIComponent(email)}`, 12000);
          hash = rijen?.[0]?.pw_hash ?? null;
        }
        if (!hash || !(await verifieerWachtwoord(ww, hash))) return json({ error: "Onjuiste inloggegevens." }, 401);
        return json({ token: await maakToken(email, env.JWT_SECRET, nu), email });
      }

      // ── Wachtwoord vergeten ── stuurt een nieuw tijdelijk wachtwoord naar het EIGEN account-adres.
      // Antwoordt altijd "ok" (ook als het account niet bestaat), zodat niemand via dit endpoint kan
      // aftasten welke e-mailadressen wél/niet in het systeem staan.
      if (path === "/auth/wachtwoord-vergeten" && req.method === "POST") {
        const email = String(body.email ?? "").trim().toLowerCase();
        const neutraal = { ok: true, melding: "Als dit e-mailadres bij ons bekend is, ontvang je binnen enkele minuten een mail met een nieuw wachtwoord." };
        if (!email || !email.includes("@")) return json(neutraal);
        if (!env.RESEND_API_KEY) {
          // Geen mailkanaal ingesteld → we resetten NIET (anders zou het account op slot gaan zonder dat
          // iemand het nieuwe wachtwoord ontvangt). Nette melding, geen harde fout.
          return json({ ok: false, melding: "Wachtwoord-herstel per mail is nog niet ingesteld. Vraag je leidinggevende om een nieuw wachtwoord." }, 503);
        }
        // Bestaat het account? Zo niet: stilzwijgend hetzelfde neutrale antwoord.
        let bestaat = false;
        try {
          const rij = await env.DB.prepare("select email from users_auth where email = ?").bind(email).first<{ email: string }>();
          bestaat = !!rij;
        } catch { bestaat = false; }
        if (!bestaat) return json(neutraal);

        // Nieuw tijdelijk wachtwoord zetten + oude sessies intrekken.
        const nieuw = genereerWachtwoord();
        const hash = await hashWachtwoord(nieuw);
        try {
          await env.DB.prepare(
            "insert into users_auth (email, pw_hash, created_at) values (?1, ?2, ?3) on conflict(email) do update set pw_hash = ?2"
          ).bind(email, hash, new Date(nu * 1000).toISOString()).run();
          await trekTokensIn(env, email, nu);
          spiegelUpsert(env, ctx, "users_auth", [{ email, pw_hash: hash, updated_at: new Date(nu * 1000).toISOString() }], "email");
        } catch {
          return json({ ok: false, melding: "Het lukte even niet. Probeer het zo nog eens." }, 500);
        }

        // Mail versturen via Resend.
        const appUrl = env.APP_URL || (req.headers.get("Origin") ?? "");
        const verstuurd = await stuurWachtwoordMail(env, email, nieuw, appUrl);
        if (!verstuurd) return json({ ok: false, melding: "Het nieuwe wachtwoord is klaargezet, maar de mail kon niet worden verstuurd. Neem contact op met je leidinggevende." }, 502);
        return json(neutraal);
      }

      // ── WebSocket-verbinding voor realtime (token via query, want browsers kunnen geen header meesturen) ──
      if (path === "/ws") {
        const t = url.searchParams.get("token") ?? "";
        const s = t ? await leesToken(t, env.JWT_SECRET, nu) : null;
        // Ook een ingetrokken account (verwijderd / wachtwoord gereset) mag geen socket meer openen —
        // anders blijft de realtime-verbinding van een vertrokken medewerker hangen.
        if (!s || (await tokenIngetrokken(env, s.email, s.iat))) return new Response("unauthorized", { status: 401, headers: CORS });
        // E-mail meegeven (door de Worker, niet de app) zodat de hub deze verbinding kan sluiten bij intrekken.
        const naarHub = new URL(req.url);
        naarHub.searchParams.delete("token");
        naarHub.searchParams.set("email", s.email);
        return env.SYNC_HUB.get(env.SYNC_HUB.idFromName("global")).fetch(new Request(naarHub.toString(), req));
      }

      // ── Vanaf hier: geldige token vereist ──
      const auth = req.headers.get("Authorization") ?? "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      const sessie = token ? await leesToken(token, env.JWT_SECRET, nu) : null;
      if (!sessie) return json({ error: "Geen geldige sessie." }, 401);
      // Is deze token ingetrokken (account verwijderd / wachtwoord gereset ná uitgifte)? Dan weigeren,
      // ook al is de handtekening nog geldig en de vervaldatum niet verstreken.
      if (await tokenIngetrokken(env, sessie.email, sessie.iat)) {
        return json({ error: "Je sessie is ingetrokken. Log opnieuw in." }, 401);
      }
      const ikEmail = sessie.email;

      // Eigen wachtwoord wijzigen
      if (path === "/auth/wachtwoord" && req.method === "POST") {
        const ww = String(body.nieuwWachtwoord ?? "");
        if (ww.length < 8) return json({ error: "Wachtwoord te kort." }, 400);
        const hash = await hashWachtwoord(ww);
        await env.DB.prepare(
          "insert into users_auth (email, pw_hash, created_at) values (?1, ?2, ?3) on conflict(email) do update set pw_hash = ?2"
        ).bind(ikEmail, hash, nuISO).run();
        spiegelUpsert(env, ctx, "users_auth", [{ email: ikEmail, pw_hash: hash, created_at: nuISO, updated_at: nuISO }], "email");
        return json({ ok: true });
      }

      // ── SESSIE VERLENGEN ── geeft een verse token (30 dagen) terug op basis van de huidige geldige,
      // niet-ingetrokken token. Zo hoeft de app het wachtwoord NIET lokaal te bewaren om "gekoppeld te
      // blijven": zolang het toestel binnen de geldigheid opent, schuift de sessie vanzelf mee.
      if (path === "/auth/verleng" && req.method === "POST") {
        return json({ token: await maakToken(ikEmail, env.JWT_SECRET, nu), email: ikEmail });
      }

      // ── AI-PROXY ── AI-calls lopen server-side via OpenRouter, zodat de API-sleutel NOOIT op een
      // toestel belandt. De frontend stuurt zijn verzoek nog in het Anthropic-formaat; wij vertalen het
      // naar OpenRouter (OpenAI-formaat) en het antwoord terug, en plakken de secret-sleutel erop.
      // Zonder ingestelde OPENROUTER_KEY valt de app terug op de oude (client-side) sleutel, zodat er
      // niets breekt vóór de secret is gezet.
      if (path === "/ai/claude" && req.method === "POST") {
        if (!env.OPENROUTER_KEY) return json({ error: "AI staat niet aan op de server (OPENROUTER_KEY ontbreekt)." }, 503);
        if (!Array.isArray(body.messages)) return json({ error: "Ongeldige AI-aanvraag." }, 400);
        const model = env.OPENROUTER_MODEL || "~google/gemini-flash-latest";
        const openaiVerzoek = naarOpenAIVerzoek(body, model);
        let upstream: Response;
        try {
          upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "authorization": `Bearer ${env.OPENROUTER_KEY}`,
              // OpenRouter-attributie (optioneel maar netjes) — helpt bij het herkennen van het verkeer.
              "http-referer": "https://wire-solutions-dashboard.vercel.app",
              "x-title": "WIRE Solutions Dashboard",
            },
            body: JSON.stringify(openaiVerzoek),
          });
        } catch {
          return json({ error: "Kon de AI-dienst niet bereiken." }, 502);
        }
        if (!upstream.ok) {
          const foutTekst = await upstream.text();
          return new Response(foutTekst, { status: upstream.status, headers: { ...corsVoor(req, env), "Content-Type": "application/json" } });
        }
        const openaiData = await upstream.json().catch(() => ({}));
        // Terugvertalen naar het Anthropic-antwoordformaat dat de client-code verwacht.
        return json(naarAnthropicAntwoord(openaiData));
      }

      // ── STATE (gedeelde JSON-store) ── met rechten per onderdeel, zie afgeschermdVoor().
      // Eén keer de rol ophalen en hergebruiken; elke route hieronder rekent ermee.
      const mijnRechten = await rolVan(env, ikEmail).catch(() => null);
      const afgeschermd = afgeschermdVoor(mijnRechten);

      // AVG: naam en telefoonnummer van bewoners zijn persoonsgegevens. Een medewerker hoort alleen te
      // zien wat aan hem is toegewezen; de leiding ziet alles. Zonder deze grens kon iedereen met een
      // token de bewonersgegevens van elk project opvragen.
      const zietAlles = magAlles(mijnRechten?.rol) || mijnRechten?.rol === "beheer";
      const mijnId = zietAlles ? null : await mijnUserId(env, ikEmail);

      // Welke onderdelen mag ik niet zien? De app vraagt dit op zodat zij ze niet probeert te uploaden
      // en haar eigen (mogelijk oude) kopie lokaal opruimt.
      if (path === "/rechten" && req.method === "GET") {
        // `kan`: wat deze server ondersteunt. De app zet nieuwe manieren van schrijven pas aan als de server
        // ze hier noemt — dan maakt het niet uit of de app of de server eerst live gaat.
        return json({ rol: mijnRechten?.rol ?? "monteur", boekhouding: !!mijnRechten?.boekhouding, afgeschermd: [...afgeschermd], kan: ["wijzig", "boetes-mijn"] });
      }

      // ── BOETES VAN DE MEDEWERKER ZELF (29-12-2026) ──
      // De boetelijst is afgeschermd (boekhouding). Iedereen mag hier wel zijn EIGEN boetes ophalen —
      // nooit die van een ander — en alleen een eigen persoonlijke (CJIB-)boete op betaald zetten.
      if (path === "/boetes/mijn" && req.method === "GET") {
        const id = await mijnUserId(env, ikEmail);
        if (!id) return json({ boetes: [] });
        const lijst = ((await leesOnderdeel(env, "boetes")).waarde as Array<Record<string, unknown>> | undefined) ?? [];
        return json({ boetes: (Array.isArray(lijst) ? lijst : []).filter((b) => b?.medewerkerId === id) });
      }
      if (path === "/boetes/betaald" && req.method === "POST") {
        const id = await mijnUserId(env, ikEmail);
        const boeteId = String(body.id ?? "");
        const lijst = ((await leesOnderdeel(env, "boetes")).waarde as Array<Record<string, unknown>> | undefined) ?? [];
        const b = Array.isArray(lijst) ? lijst.find((x) => x?.id === boeteId) : undefined;
        if (!id || !b || b.medewerkerId !== id) return json({ error: "Deze boete is niet van jou." }, 403);
        if (b.categorie !== "persoonlijk") return json({ error: "Alleen een boete die je zelf betaalt kun je afvinken." }, 403);
        if (b.status !== "Open") return json({ boete: b });
        const vandaag = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());
        const nieuw = { ...b, status: "Betaald", betaaldOp: vandaag, bijgewerktOp: nuISO } as MetId;
        await schrijfRecords(env, ctx, "boetes", [nieuw], nuISO);
        return json({ boete: nieuw });
      }

      if (path === "/state" && req.method === "GET") {
        try {
          const { results } = await env.DB.prepare("select key, data from wire_state").all<{ key: string; data: string }>();
          const out: Record<string, unknown> = {};
          // Eén kapotte rij mag niet de héle lees laten mislukken — dan synct er niets meer.
          for (const r of results ?? []) {
            if (afgeschermd.has(r.key) || isDeelSleutel(r.key)) continue;
            try { out[r.key] = JSON.parse(r.data); } catch { /* rij overslaan */ }
          }
          // Onderdelen die te groot waren voor één rij staan in stukken; die zetten we hier weer aan
          // elkaar. De app krijgt gewoon één lijst terug en merkt van de splitsing niets.
          return json(await herstelAllemaal(env, out));
        } catch (e) {
          // D1 hapert → lees uit de Supabase-spiegel zodat het team gewoon doorwerkt.
          const rijen = await spiegelSelect<{ key: string; data: unknown }>(env, "wire_state", "select=key,data");
          if (!rijen) throw e;
          const out: Record<string, unknown> = {};
          for (const r of rijen) { if (!afgeschermd.has(r.key) && !isDeelSleutel(r.key)) out[r.key] = r.data; } // 'data' is jsonb → al geparsed
          return json(await herstelAllemaal(env, out));
        }
      }

      if (path === "/state/versions" && req.method === "GET") {
        try {
          const { results } = await env.DB.prepare("select key, updated_at from wire_state").all<{ key: string; updated_at: string }>();
          const out: Record<string, string> = {};
          // De losse stukken van een groot onderdeel horen hier niet in: de app kent ze niet en zou ze
          // anders als onbekend onderdeel gaan uploaden.
          for (const r of results ?? []) if (!isDeelSleutel(r.key)) out[r.key] = r.updated_at;
          return json(out);
        } catch (e) {
          const rijen = await spiegelSelect<{ key: string; updated_at: string }>(env, "wire_state", "select=key,updated_at");
          if (!rijen) throw e;
          const out: Record<string, string> = {};
          for (const r of rijen) if (!isDeelSleutel(r.key)) out[r.key] = r.updated_at;
          return json(out);
        }
      }

      if (path === "/state/keys" && req.method === "POST") {
        const keys = Array.isArray(body.keys) ? (body.keys as string[]).filter((k) => typeof k === "string") : [];
        const out: Record<string, unknown> = {};
        // Afgeschermde onderdelen er meteen uit filteren — dan hoeven ze niet eens uit de database.
        const mag = keys.filter((k) => !afgeschermd.has(k) && !isDeelSleutel(k));
        if (mag.length) {
          try {
            const ph = mag.map(() => "?").join(",");
            const { results } = await env.DB.prepare(`select key, data from wire_state where key in (${ph})`).bind(...mag).all<{ key: string; data: string }>();
            for (const r of results ?? []) { try { out[r.key] = JSON.parse(r.data); } catch { /* rij overslaan */ } }
          } catch (e) {
            const lijst = mag.map((k) => `"${k.replace(/"/g, '')}"`).join(",");
            const rijen = await spiegelSelect<{ key: string; data: unknown }>(env, "wire_state", `select=key,data&key=in.(${encodeURIComponent(lijst)})`);
            if (!rijen) throw e;
            for (const r of rijen) out[r.key] = r.data;
          }
        }
        return json(await herstelAllemaal(env, out));
      }

      // ── ONDERHOUD ── weesgeraakte stukken opruimen.
      // Als het opruimen bij het schrijven faalt, stapelen oude versies van een groot onderdeel zich
      // op. Deze route ruimt alles op wat niet meer bij de huidige versie hoort. Alleen voor de
      // leiding, en hij raakt uitsluitend stukken aan — nooit een gewoon onderdeel.
      if (path === "/state/opruimen" && req.method === "POST") {
        if (!magAlles(mijnRechten?.rol)) return json({ error: "Alleen de leiding mag opruimen." }, 403);
        const { results } = await env.DB.prepare("select key, data from wire_state").all<{ key: string; data: string }>();
        const alles = results ?? [];
        // Welke generatie hoort er bij elk onderdeel? Dat staat in de hoofdrij.
        const houden = new Map<string, string>();
        for (const r of alles) {
          if (isDeelSleutel(r.key)) continue;
          try {
            const m = JSON.parse(r.data) as { __wire_delen?: number; gen?: string };
            if (m && m.__wire_delen === 1 && m.gen) houden.set(r.key, m.gen);
          } catch { /* geen markering */ }
        }
        const weg = alles.map((r) => r.key).filter((k) => {
          if (!isDeelSleutel(k)) return false;
          const basis = k.slice(0, k.indexOf(" deel "));
          const gen = houden.get(basis);
          // Hoort dit stuk niet bij de huidige generatie — of is er helemaal geen hoofdrij meer —
          // dan is het een restant.
          return !gen || !k.startsWith(`${basis} deel ${gen} `);
        });
        for (let i = 0; i < weg.length; i += 20) {
          await env.DB.batch(weg.slice(i, i + 20).map((k) => env.DB.prepare("delete from wire_state where key = ?").bind(k)));
        }
        const na = await env.DB.prepare("select count(*) as n, sum(length(data)) as bytes from wire_state").first<{ n: number; bytes: number }>();
        return json({ ok: true, verwijderd: weg.length, rijenOver: na?.n ?? 0, tekensOver: na?.bytes ?? 0 });
      }

      // ── ONDERHOUD ── bestaande foto's uit de gegevens naar de fotoruimte verplaatsen.
      // Eén onderdeel per aanroep; de app roept hem net zo vaak aan tot er niets meer te doen is.
      if (path === "/state/fotos-naar-r2" && req.method === "POST") {
        if (!magAlles(mijnRechten?.rol)) return json({ error: "Alleen de leiding mag dit." }, 403);
        if (!env.FOTOS) return json({ error: "De fotoruimte staat nog niet aan." }, 503);
        const key = String(body.key ?? "");
        if (!key) return json({ error: "key ontbreekt." }, 400);
        const uit = await verhuisFotos(
          env,
          async (k) => {
            const rij = await env.DB.prepare("select data from wire_state where key = ?").bind(k).first<{ data: string }>();
            if (!rij) return null;
            try { return await herstelAllemaal(env, { [k]: JSON.parse(rij.data) }).then((o) => o[k]); }
            catch { return null; }
          },
          async (k, data) => { await schrijfGesplitst(env, k, data, nuISO); },
          key,
        );
        return json({ ok: true, ...uit });
      }

      if (path === "/state" && req.method === "POST") {
        const key = String(body.key ?? "");
        if (!key) return json({ error: "key ontbreekt." }, 400);
        if (afgeschermd.has(key)) return json({ error: `Je hebt geen toegang tot '${key}'.` }, 403);
        // De gebruikerslijst bepaalt wie wat mag. Zonder deze zeef kon iedereen met een token zichzelf
        // in die lijst tot eigenaar promoveren en daarna wachtwoorden van collega's resetten.
        // Wie geen eigenaar/HR is, mag alles aan de lijst wijzigen (naam, contract, eigen wachtwoordhash)
        // BEHALVE de rollen — die worden teruggezet op wat er al stond.
        if (key === "users" && !magAlles(mijnRechten?.rol)) {
          if (body.data !== undefined) body.data = await zeefRollen(env, body.data);
          if (Array.isArray(body.wijzig)) body.wijzig = await zeefRollen(env, body.wijzig);
        }
        if (isDeelSleutel(key)) return json({ error: "Deze naam is voor intern gebruik." }, 400);
        // Eén schrijver per onderdeel (Durable Object): leest wat er staat, voegt samen, schrijft weg.
        // Te groot voor één rij? Dan knipt schrijfGesplitst het daarbinnen in stukken.
        const verzoek: SchrijfVerzoek = {
          key, nuISO, data: body.data,
          wijzig: Array.isArray(body.wijzig) ? (body.wijzig as MetId[]) : undefined,
          achter: Array.isArray(body.achter) ? (body.achter as string[]) : undefined,
          tomb: body.tomb && typeof body.tomb === "object" ? (body.tomb as Record<string, string>) : undefined,
          opheffen: Array.isArray(body.opheffen) ? (body.opheffen as string[]) : undefined,
        };
        const antwoord = await env.SYNC_HUB.get(env.SYNC_HUB.idFromName(`schrijf:${key}`))
          .fetch("https://hub/schrijf", { method: "POST", body: JSON.stringify(verzoek) });
        const uit = (await antwoord.json()) as {
          error?: string; updated_at: string; vorige: string | null; ongewijzigd?: boolean; afwijkend?: boolean;
          rijen: { key: string; data: unknown; updated_at: string }[]; nieuw: unknown; effectief?: MetId[]; teruggezet?: MetId[];
        };
        if (!antwoord.ok) return json({ error: uit.error ?? "Opslaan mislukte, probeer het zo opnieuw." }, 503);
        if (uit.ongewijzigd) return json({ updated_at: uit.updated_at, vorige: uit.vorige, ongewijzigd: true });
        if (uit.rijen.length > 1) console.log("[delen]", key, "in", uit.rijen.length - 1, "stukken");
        // Tweede kopie naar Supabase (achtergrond — vertraagt of blokkeert deze schrijf nooit).
        spiegelUpsert(env, ctx, "wire_state", uit.rijen, "key");
        // Rol-spiegel bijwerken zodra de gebruikerslijst verandert (zodat is_owner/is_boekhouding kloppen).
        if (key === "users") await seedRollenUitUsers(env, uit.nieuw, nuISO, ctx);
        // Alle apparaten meteen op de hoogte. Bij losse wijzigingen gaan die zelf mee, dan hoeft niemand
        // de hele lijst op te halen (scheelt bij 50 man 49 verzoeken per opslag). Boekhouding nooit, want
        // de socket weet niet wie er luistert; grote wijzigingen ook niet — die halen de apparaten zelf.
        const bericht: Record<string, unknown> = { type: "changed", keys: [key], updated_at: uit.updated_at, vorige: uit.vorige, door: body.door ?? null };
        if (uit.effectief && !BOEKHOUD_ONDERDELEN.includes(key)) {
          const mee = { wijzig: uit.effectief, achter: verzoek.achter, tomb: verzoek.tomb };
          if (JSON.stringify(mee).length < 256_000) Object.assign(bericht, mee);
        }
        broadcast(env, ctx, bericht);
        return json({
          updated_at: uit.updated_at, vorige: uit.vorige,
          teruggezet: uit.teruggezet?.length ? uit.teruggezet : undefined,
          data: uit.afwijkend ? uit.nieuw : undefined,
        });
      }

      // ── VERLOF-BESLISSINGEN (iedereen leest; alleen boekhouding schrijft) ──
      if (path === "/verlof" && req.method === "GET") {
        const { results } = await env.DB.prepare("select * from verlof_beslissingen").all();
        return json({ rows: results ?? [] });
      }
      if (path === "/verlof" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!rol?.boekhouding) return json({ error: "Alleen boekhouding mag verlof beslissen." }, 403);
        const id = String(body.verlof_id ?? "");
        if (!id) return json({ error: "verlof_id ontbreekt." }, 400);
        await env.DB.prepare(
          "insert into verlof_beslissingen (verlof_id, status, beslist_door_email, beslist_door_naam, beslist_op) values (?1, ?2, ?3, ?4, ?5) " +
          "on conflict(verlof_id) do update set status = ?2, beslist_door_email = ?3, beslist_door_naam = ?4, beslist_op = ?5"
        ).bind(id, String(body.status ?? ""), String(body.beslist_door_email ?? ""), String(body.beslist_door_naam ?? ""), String(body.beslist_op ?? nuISO)).run();
        spiegelUpsert(env, ctx, "verlof_beslissingen", [{
          verlof_id: id, status: String(body.status ?? ""), beslist_door_email: String(body.beslist_door_email ?? ""),
          beslist_door_naam: String(body.beslist_door_naam ?? ""), beslist_op: String(body.beslist_op ?? nuISO),
        }], "verlof_id");
        return json({ ok: true });
      }

      // ── APP_ROLES (eigenaar/HR schrijven) ──
      if (path === "/roles" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol)) return json({ error: "Alleen de eigenaar en HR mogen rollen wijzigen." }, 403);
        const email = String(body.email ?? "").trim().toLowerCase();
        if (!email) return json({ error: "email ontbreekt." }, 400);
        const gevraagdeRol = String(body.rol ?? "monteur");
        if (!ROLLEN.has(gevraagdeRol)) return json({ error: "Onbekende rol." }, 400);
        await env.DB.prepare(
          "insert into app_roles (email, rol, boekhouding, bijgewerkt_op) values (?1, ?2, ?3, ?4) on conflict(email) do update set rol = ?2, boekhouding = ?3, bijgewerkt_op = ?4"
        ).bind(email, gevraagdeRol, body.boekhouding ? 1 : 0, nuISO).run();
        spiegelUpsert(env, ctx, "app_roles", [{ email, rol: gevraagdeRol, boekhouding: !!body.boekhouding, bijgewerkt_op: nuISO }], "email");
        return json({ ok: true });
      }
      if (path === "/roles" && req.method === "DELETE") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol)) return json({ error: "Alleen de eigenaar en HR mogen rollen verwijderen." }, 403);
        const weg = String(body.email ?? "").trim().toLowerCase();
        await env.DB.prepare("delete from app_roles where email = ?").bind(weg).run();
        spiegelVerwijder(env, ctx, "app_roles", "email", weg);
        return json({ ok: true });
      }

      // ── AUDIT (append-only; elke ingelogde gebruiker mag loggen) ──
      if (path === "/audit" && req.method === "POST") {
        await env.DB.prepare(
          "insert into admin_audit (gemaakt_op, actie, door_email, door_naam, doel_user_id, doel_email, doel_naam, details) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
        ).bind(
          nuISO, String(body.actie ?? ""), body.door_email ?? null, body.door_naam ?? null,
          body.doel_user_id ?? null, body.doel_email ?? null, body.doel_naam ?? null,
          JSON.stringify(body.details ?? {})
        ).run();
        spiegelInsert(env, ctx, "admin_audit", {
          gemaakt_op: nuISO, actie: String(body.actie ?? ""), door_email: body.door_email ?? null, door_naam: body.door_naam ?? null,
          doel_user_id: body.doel_user_id ?? null, doel_email: body.doel_email ?? null, doel_naam: body.doel_naam ?? null,
          details: body.details ?? {},
        });
        return json({ ok: true });
      }

      // ── ADMIN-ACTIES (service-role vervanger; eigenaar/HR/beheer) ──
      if (path === "/admin/reset-wachtwoord" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol) && rol?.rol !== "beheer") return json({ error: "Alleen een beheerder mag dit uitvoeren." }, 403);
        const doel = String(body.doelEmail ?? "").trim().toLowerCase();
        const nieuw = String(body.nieuwWachtwoord ?? "");
        if (!doel.includes("@") || nieuw.length < 8) return json({ error: "Ongeldige invoer." }, 400);
        const nieuweHash = await hashWachtwoord(nieuw);
        await env.DB.prepare(
          "insert into users_auth (email, pw_hash, created_at) values (?1, ?2, ?3) on conflict(email) do update set pw_hash = ?2"
        ).bind(doel, nieuweHash, nuISO).run();
        spiegelUpsert(env, ctx, "users_auth", [{ email: doel, pw_hash: nieuweHash, created_at: nuISO, updated_at: nuISO }], "email");
        await trekTokensIn(env, doel, nu); // oude sessies van het doelaccount vervallen bij een reset
        await env.DB.prepare(
          "insert into admin_audit (gemaakt_op, actie, door_email, doel_email, details) values (?1, 'wachtwoord_reset', ?2, ?3, ?4)"
        ).bind(nuISO, ikEmail, doel, JSON.stringify({ via: "worker" })).run();
        return json({ ok: true });
      }
      if (path === "/admin/wijzig-email" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol) && rol?.rol !== "beheer") return json({ error: "Alleen een beheerder mag dit uitvoeren." }, 403);
        const oud = String(body.oudEmail ?? "").trim().toLowerCase();
        const nieuw = String(body.nieuwEmail ?? "").trim().toLowerCase();
        if (!oud || !nieuw.includes("@")) return json({ error: "Ongeldige invoer." }, 400);
        const rij = await env.DB.prepare("select pw_hash from users_auth where email = ?").bind(oud).first<{ pw_hash: string }>();
        if (!rij) return json({ error: "Doelaccount niet gevonden." }, 404);
        // Nieuw record met dezelfde hash, oud verwijderen (SQLite kent geen simpele PK-rename).
        await env.DB.batch([
          env.DB.prepare("insert into users_auth (email, pw_hash, created_at) values (?1, ?2, ?3) on conflict(email) do update set pw_hash = ?2").bind(nieuw, rij.pw_hash, nuISO),
          env.DB.prepare("delete from users_auth where email = ?").bind(oud),
        ]);
        spiegelUpsert(env, ctx, "users_auth", [{ email: nieuw, pw_hash: rij.pw_hash, created_at: nuISO, updated_at: nuISO }], "email");
        spiegelVerwijder(env, ctx, "users_auth", "email", oud);
        // De rechten moeten mee verhuizen. Bleef de oude rij staan, dan hield het oude adres zijn rol —
        // en omdat het uit de gebruikerslijst verdwijnt, wordt dat een onzichtbaar spookaccount met
        // beheerrechten. Het nieuwe adres zou omgekeerd zonder rechten komen te zitten.
        const oudeRol = await env.DB.prepare("select rol, boekhouding from app_roles where email = ?")
          .bind(oud).first<{ rol: string; boekhouding: number }>();
        if (oudeRol) {
          await env.DB.batch([
            env.DB.prepare("insert into app_roles (email, rol, boekhouding, bijgewerkt_op) values (?1, ?2, ?3, ?4) on conflict(email) do update set rol = ?2, boekhouding = ?3, bijgewerkt_op = ?4")
              .bind(nieuw, oudeRol.rol, oudeRol.boekhouding, nuISO),
            env.DB.prepare("delete from app_roles where email = ?").bind(oud),
          ]);
          spiegelUpsert(env, ctx, "app_roles", [{ email: nieuw, rol: oudeRol.rol, boekhouding: !!oudeRol.boekhouding, bijgewerkt_op: nuISO }], "email");
          spiegelVerwijder(env, ctx, "app_roles", "email", oud);
        }
        await env.DB.prepare(
          "insert into admin_audit (gemaakt_op, actie, door_email, doel_email, details) values (?1, 'email_gewijzigd', ?2, ?3, ?4)"
        ).bind(nuISO, ikEmail, oud, JSON.stringify({ nieuw })).run();
        await trekTokensIn(env, oud, nu); // token op het oude adres is nergens meer geldig
        return json({ ok: true });
      }
      // Haalt het inlog-account weg. Zonder dit blijft een verwijderde medewerker gewoon inloggen op de
      // Worker (en dus alle teamdata lezen), want /auth/login kijkt alleen naar users_auth.
      if (path === "/admin/verwijder-account" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol) && rol?.rol !== "beheer") return json({ error: "Alleen een beheerder mag dit uitvoeren." }, 403);
        const doel = String(body.doelEmail ?? "").trim().toLowerCase();
        if (!doel.includes("@")) return json({ error: "Ongeldige invoer." }, 400);
        if (doel === ikEmail) return json({ error: "Je kunt je eigen account niet verwijderen." }, 400);
        await env.DB.batch([
          env.DB.prepare("delete from users_auth where email = ?").bind(doel),
          env.DB.prepare("delete from app_roles where email = ?").bind(doel),
        ]);
        spiegelVerwijder(env, ctx, "users_auth", "email", doel);
        spiegelVerwijder(env, ctx, "app_roles", "email", doel);
        await trekTokensIn(env, doel, nu); // reeds uitgegeven token van dit account meteen ongeldig maken
        await env.DB.prepare(
          "insert into admin_audit (gemaakt_op, actie, door_email, doel_email, details) values (?1, 'account_verwijderd', ?2, ?3, ?4)"
        ).bind(nuISO, ikEmail, doel, JSON.stringify({ via: "worker" })).run();
        return json({ ok: true });
      }

      // ═══ BODEMONDERZOEK — afspraken met tijdslot ═══
      // De adreslijsten zitten in de JSON-opslag (werkt zonder bereik), maar een afspraak met een
      // bewoner mag nooit verloren gaan doordat een collega toevallig later opslaat. Daarom worden
      // afspraken hier als echte rijen bewaard, met de capaciteitscontrole in de database zelf.

      // Spelregels van een project opslaan (periode, werkdagen, tijdsloten + capaciteit).
      if (path === "/bodem/project" && req.method === "POST") {
        if (!magAlles(mijnRechten?.rol) && mijnRechten?.rol !== "beheer") {
          return json({ error: "Alleen een beheerder mag de planning instellen." }, 403);
        }
        const projectId = String(body.projectId ?? "");
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        const config = JSON.stringify(body.config ?? {});
        await env.DB.prepare(
          "insert into bodem_projecten (project_id, config, bijgewerkt_op) values (?1, ?2, ?3) " +
          "on conflict(project_id) do update set config = ?2, bijgewerkt_op = ?3"
        ).bind(projectId, config, nuISO).run();
        spiegelUpsert(env, ctx, "bodem_projecten", [{ project_id: projectId, config: body.config ?? {}, bijgewerkt_op: nuISO }], "project_id");
        return json({ ok: true });
      }

      // Alles wat de app van een project nodig heeft: de spelregels, de afspraken en hoe vol elk blok zit.
      if (path === "/bodem/project" && req.method === "GET") {
        const projectId = url.searchParams.get("id") ?? "";
        if (!projectId) return json({ error: "id ontbreekt." }, 400);
        const cfg = await env.DB.prepare("select config from bodem_projecten where project_id = ?").bind(projectId).first<{ config: string }>();
        // De afsprakenlijst bevat namen en telefoonnummers; een medewerker krijgt alleen die van
        // zijn eigen adressen. De bezetting per blok hieronder is een telling zonder persoonsgegevens
        // en mag iedereen zien — die heeft hij nodig om te weten welk blok nog vrij is.
        const { results: afspraken } = zietAlles
          ? await env.DB.prepare(
              "select adres_id, datum, tijdslot, naam, telefoon, email, notitie, ingevuld_door, ingevuld_op from bodem_afspraken where project_id = ? order by datum, tijdslot"
            ).bind(projectId).all()
          : await env.DB.prepare(
              "select a.adres_id, a.datum, a.tijdslot, a.naam, a.telefoon, a.email, a.notitie, a.ingevuld_door, a.ingevuld_op " +
              "from bodem_afspraken a join bodem_adressen d on d.id = a.adres_id " +
              "where a.project_id = ?1 and d.toegewezen_aan = ?2 order by a.datum, a.tijdslot"
            ).bind(projectId, mijnId ?? "__geen__").all();
        const { results: bezet } = await env.DB.prepare(
          "select datum, tijdslot, count(*) as n from bodem_afspraken where project_id = ? group by datum, tijdslot"
        ).bind(projectId).all<{ datum: string; tijdslot: string; n: number }>();
        let config: unknown = null;
        if (cfg) { try { config = JSON.parse(cfg.config); } catch { config = null; } }
        return json({ config, afspraken: afspraken ?? [], bezetting: bezet ?? [] });
      }

      // ── Een afspraak vastleggen of verplaatsen ──
      // De capaciteitscontrole zit IN de insert: de rij wordt alleen weggeschreven als er op dat moment
      // nog plek is. Twee telefoons die tegelijk het laatste blok pakken, kunnen elkaar dus niet
      // overschrijven — de tweede krijgt netjes "blok is vol" terug in plaats van stilzwijgend te winnen.
      if (path === "/bodem/afspraak" && req.method === "POST") {
        const projectId = String(body.projectId ?? "");
        const adresId = String(body.adresId ?? "");
        const datum = String(body.datum ?? "");
        const tijdslot = String(body.tijdslot ?? "");
        if (!projectId || !adresId) return json({ error: "projectId en adresId zijn verplicht." }, 400);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return json({ error: "Ongeldige datum." }, 400);
        if (!/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(tijdslot)) return json({ error: "Ongeldig tijdslot." }, 400);
        if (!zietAlles) {
          const van = await env.DB.prepare("select toegewezen_aan from bodem_adressen where id = ?").bind(adresId).first<{ toegewezen_aan: string | null }>();
          if (van && van.toegewezen_aan !== mijnId) return json({ error: "Dit adres is niet aan jou toegewezen." }, 403);
        }

        // Spelregels ophalen en toetsen. Zonder ingestelde planning laten we de boeking door (dan is er
        // nog niets ingesteld en mag het werk niet stilvallen), maar mét planning is de server leidend.
        const cfgRij = await env.DB.prepare("select config from bodem_projecten where project_id = ?").bind(projectId).first<{ config: string }>();
        let max = Number.MAX_SAFE_INTEGER;
        if (cfgRij) {
          let cfg: { periodeStart?: string; periodeEind?: string; werkdagen?: number[]; sloten?: { slot: string; actief?: boolean; max?: number }[] } = {};
          try { cfg = JSON.parse(cfgRij.config); } catch { /* onleesbare config → geen extra eisen */ }
          if (cfg.periodeStart && datum < cfg.periodeStart) return json({ error: "Deze dag valt vóór de afgesproken periode." }, 409);
          if (cfg.periodeEind && datum > cfg.periodeEind) return json({ error: "Deze dag valt ná de afgesproken periode." }, 409);
          if (Array.isArray(cfg.werkdagen) && cfg.werkdagen.length) {
            // 0 = zondag … 6 = zaterdag, berekend zonder tijdzone-verschuiving.
            const [j, m, d] = datum.split("-").map(Number);
            const dag = new Date(Date.UTC(j, m - 1, d)).getUTCDay();
            if (!cfg.werkdagen.includes(dag)) return json({ error: "Op deze dag wordt niet gewerkt." }, 409);
          }
          const slot = cfg.sloten?.find((s) => s.slot === tijdslot);
          if (slot && slot.actief === false) return json({ error: "Dit tijdblok staat uit." }, 409);
          if (slot && typeof slot.max === "number" && slot.max >= 0) max = slot.max;
        }

        const bestaandeAfspraak = await env.DB.prepare("select datum, tijdslot from bodem_afspraken where adres_id = ?")
          .bind(adresId).first<{ datum: string; tijdslot: string }>();

        // Eén ondeelbare opdracht: tellen én wegschrijven. Het eigen adres telt niet mee, zodat een
        // bestaande afspraak verplaatsen binnen hetzelfde blok blijft werken.
        const res = await env.DB.prepare(
          "insert into bodem_afspraken (adres_id, project_id, datum, tijdslot, naam, telefoon, email, notitie, ingevuld_door, ingevuld_op) " +
          "select ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 " +
          "where (select count(*) from bodem_afspraken where project_id = ?2 and datum = ?3 and tijdslot = ?4 and adres_id <> ?1) < ?11 " +
          "on conflict(adres_id) do update set project_id = ?2, datum = ?3, tijdslot = ?4, naam = ?5, telefoon = ?6, email = ?7, notitie = ?8, ingevuld_door = ?9, ingevuld_op = ?10"
        ).bind(
          adresId, projectId, datum, tijdslot,
          String(body.naam ?? ""), String(body.telefoon ?? ""), String(body.email ?? ""), String(body.notitie ?? ""),
          ikEmail, nuISO, max,
        ).run();

        // Stond er al een afspraak? Dan is dit een verplaatsing, en dat is precies wat je later wilt
        // kunnen navertellen als de bewoner belt dat hij op een ander moment werd verwacht.
        if (res.meta.changes) {
          logBodem(env, ctx, {
            projectId, adresId, door: ikEmail, tijd: nuISO,
            gebeurtenis: bestaandeAfspraak ? "afspraak_verplaatst" : "afspraak_gemaakt",
            oud: bestaandeAfspraak ? `${bestaandeAfspraak.datum} ${bestaandeAfspraak.tijdslot}` : "",
            nieuw: `${datum} ${tijdslot}`,
          });
        }
        if (!res.meta.changes) {
          const vol = await env.DB.prepare("select count(*) as n from bodem_afspraken where project_id = ? and datum = ? and tijdslot = ?")
            .bind(projectId, datum, tijdslot).first<{ n: number }>();
          return json({ error: "Dit tijdblok is inmiddels vol.", bezet: vol?.n ?? 0, max }, 409);
        }
        spiegelUpsert(env, ctx, "bodem_afspraken", [{
          adres_id: adresId, project_id: projectId, datum, tijdslot,
          naam: String(body.naam ?? ""), telefoon: String(body.telefoon ?? ""), email: String(body.email ?? ""),
          notitie: String(body.notitie ?? ""), ingevuld_door: ikEmail, ingevuld_op: nuISO,
        }], "adres_id");
        return json({ ok: true, datum, tijdslot });
      }

      // Afspraak intrekken (bewoner belt af, of de medewerker koos per ongeluk het verkeerde adres).
      if (path === "/bodem/afspraak" && req.method === "DELETE") {
        const adresId = String(body.adresId ?? "");
        if (!adresId) return json({ error: "adresId ontbreekt." }, 400);
        const weg = await env.DB.prepare("select project_id, datum, tijdslot from bodem_afspraken where adres_id = ?")
          .bind(adresId).first<{ project_id: string; datum: string; tijdslot: string }>();
        await env.DB.prepare("delete from bodem_afspraken where adres_id = ?").bind(adresId).run();
        spiegelVerwijder(env, ctx, "bodem_afspraken", "adres_id", adresId);
        if (weg) {
          logBodem(env, ctx, {
            projectId: weg.project_id, adresId, gebeurtenis: "afspraak_ingetrokken",
            oud: `${weg.datum} ${weg.tijdslot}`, door: ikEmail, tijd: nuISO,
          });
        }
        return json({ ok: true });
      }

      // Een bezoek zonder afspraak vastleggen (niet thuis, weigert, later terugkomen, adres ongeldig).
      if (path === "/bodem/bezoek" && req.method === "POST") {
        const projectId = String(body.projectId ?? "");
        const adresId = String(body.adresId ?? "");
        const uitkomst = String(body.uitkomst ?? "");
        if (!projectId || !adresId) return json({ error: "projectId en adresId zijn verplicht." }, 400);
        if (!["niet_thuis", "weigert", "later", "ongeldig"].includes(uitkomst)) return json({ error: "Onbekende uitkomst." }, 400);
        const eerder = await env.DB.prepare("select count(*) as n from bodem_bezoeken where project_id = ? and adres_id = ?")
          .bind(projectId, adresId).first<{ n: number }>();
        const poging = (eerder?.n ?? 0) + 1;
        await env.DB.prepare(
          "insert into bodem_bezoeken (project_id, adres_id, poging, uitkomst, notitie, door, tijdstip) values (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
        ).bind(projectId, adresId, poging, uitkomst, String(body.notitie ?? ""), ikEmail, nuISO).run();
        spiegelInsert(env, ctx, "bodem_bezoeken", {
          project_id: projectId, adres_id: adresId, poging, uitkomst,
          notitie: String(body.notitie ?? ""), door: ikEmail, tijdstip: nuISO,
        });
        return json({ ok: true, poging });
      }

      // Een project afronden — vanaf dat moment loopt de bewaartermijn voor de persoonsgegevens.
      if (path === "/bodem/afronden" && req.method === "POST") {
        if (!zietAlles) return json({ error: "Alleen een beheerder mag een project afronden." }, 403);
        const projectId = String(body.projectId ?? "");
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        const terug = body.ongedaan === true;
        await env.DB.prepare(
          "insert into bodem_projecten (project_id, config, bijgewerkt_op, afgerond_op) values (?1, '{}', ?2, ?3) " +
          "on conflict(project_id) do update set afgerond_op = ?3, bijgewerkt_op = ?2"
        ).bind(projectId, nuISO, terug ? "" : nuISO).run();
        logBodem(env, ctx, { projectId, gebeurtenis: terug ? "heropend" : "afgerond", door: ikEmail, tijd: nuISO });
        return json({ ok: true, afgerondOp: terug ? "" : nuISO });
      }

      // Persoonsgegevens nu wissen — bijvoorbeeld op verzoek van een bewoner, of zodra het werk is
      // opgeleverd. Alleen de eigenaar of HR: dit is onomkeerbaar.
      if (path === "/bodem/wis-persoonsgegevens" && req.method === "POST") {
        if (!magAlles(mijnRechten?.rol)) return json({ error: "Alleen de eigenaar en HR mogen persoonsgegevens wissen." }, 403);
        const projectId = String(body.projectId ?? "");
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        const r = await wisPersoonsgegevens(env, projectId, nuISO);
        logBodem(env, ctx, { projectId, gebeurtenis: "gegevens_gewist", nieuw: `${r.adressen} adressen, ${r.afspraken} afspraken`, door: ikEmail, tijd: nuISO });
        return json({ ok: true, ...r });
      }

      // Status van de bewaartermijn: is het project afgerond, en wanneer worden de gegevens gewist?
      if (path === "/bodem/bewaartermijn" && req.method === "GET") {
        const projectId = url.searchParams.get("projectId") ?? "";
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        const r = await env.DB.prepare("select afgerond_op, gewist_op from bodem_projecten where project_id = ?")
          .bind(projectId).first<{ afgerond_op: string; gewist_op: string }>();
        let wistOp = "";
        if (r?.afgerond_op) {
          const d = new Date(r.afgerond_op);
          d.setMonth(d.getMonth() + BEWAARMAANDEN);
          wistOp = d.toISOString().slice(0, 10);
        }
        return json({ afgerondOp: r?.afgerond_op ?? "", gewistOp: r?.gewist_op ?? "", wistOp, maanden: BEWAARMAANDEN });
      }

      // Het wijzigingslog uitlezen. Alleen de leiding: er staan e-mailadressen en bewonersgegevens in.
      if (path === "/bodem/log" && req.method === "GET") {
        if (!magAlles(mijnRechten?.rol) && mijnRechten?.rol !== "beheer") {
          return json({ error: "Alleen een beheerder mag het wijzigingslog inzien." }, 403);
        }
        const projectId = url.searchParams.get("projectId") ?? "";
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        const { results } = await env.DB.prepare(
          "select id, adres_id, gebeurtenis, oud, nieuw, door, tijdstip from bodem_log where project_id = ? order by id desc limit 500"
        ).bind(projectId).all();
        return json({ regels: results ?? [] });
      }

      // ── SANEREN ── de afsprakenflow: één uitvoeringsdatum voor een heel gebouw of postcode.
      //    Eigen bestand omdat de flow wezenlijk anders is dan die van bodemonderzoek.
      if (path.startsWith("/saneer/")) {
        const uit = await saneerRoutes(path, req.method, url, body, {
          env, ikEmail, nuISO, json,
          magBeheren: magAlles(mijnRechten?.rol) || mijnRechten?.rol === "beheer",
          mijnUserId: mijnId ?? (await mijnUserId(env, ikEmail)),
          log: (v) => {
            ctx.waitUntil(
              env.DB.prepare(
                "insert into saneer_log (pd_nummer, cluster_id, adres_id, gebeurtenis, oud, nieuw, door, tijdstip) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
              ).bind(v.pd, v.clusterId ?? "", v.adresId ?? "", v.gebeurtenis, v.oud ?? "", v.nieuw ?? "", ikEmail, nuISO).run()
                .then(() => undefined)
                .catch((e) => console.log("[saneer-log]", String(e).slice(0, 120))),
            );
          },
        });
        if (uit) return uit;
      }

      // ═══ BODEMONDERZOEK — adressen als losse rijen ═══
      // Alle velden van een adres, in de volgorde die de queries hieronder gebruiken.
      const ADRES_VELDEN = [
        "id", "project_id", "volgorde", "straat", "huisnummer", "postcode", "plaats", "wijk", "perceel",
        "bewoner", "telefoon", "email", "notitie", "toegewezen_aan", "aanwezig", "datum", "tijdslot",
        "toestemming_tuin", "uitkomst", "pogingen", "afgerond", "afgerond_op", "afgerond_door",
        "verwijderd", "bijgewerkt_op",
      ] as const;

      // Ophalen. Met ?sinds=<ISO> krijg je alleen wat er daarna is gewijzigd — inclusief de zacht
      // verwijderde rijen, zodat een verwijdering ook doorkomt op een toestel dat even offline was.
      if (path === "/bodem/adressen" && req.method === "GET") {
        const projectId = url.searchParams.get("projectId") ?? "";
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        const sinds = url.searchParams.get("sinds") ?? "";
        const kolommen = ADRES_VELDEN.join(", ");
        const mij = mijnId ?? "__geen__";
        // De parameternummers lopen per tak netjes op; een gat erin laat de query mislukken.
        const { results } = sinds
          ? zietAlles
            ? await env.DB.prepare(`select ${kolommen} from bodem_adressen where project_id = ?1 and bijgewerkt_op > ?2 order by volgorde`).bind(projectId, sinds).all()
            : await env.DB.prepare(`select ${kolommen} from bodem_adressen where project_id = ?1 and bijgewerkt_op > ?2 and toegewezen_aan = ?3 order by volgorde`).bind(projectId, sinds, mij).all()
          : zietAlles
            ? await env.DB.prepare(`select ${kolommen} from bodem_adressen where project_id = ?1 and verwijderd = 0 order by volgorde`).bind(projectId).all()
            : await env.DB.prepare(`select ${kolommen} from bodem_adressen where project_id = ?1 and verwijderd = 0 and toegewezen_aan = ?2 order by volgorde`).bind(projectId, mij).all();
        return json({ adressen: results ?? [], tijd: nuISO, alleenEigen: !zietAlles });
      }

      // In bulk wegschrijven: import en het verdelen over het team. In stukjes van 40, want D1 kent een
      // maximum aantal parameters per opdracht.
      if (path === "/bodem/adressen" && req.method === "POST") {
        const projectId = String(body.projectId ?? "");
        const lijst = Array.isArray(body.adressen) ? (body.adressen as Record<string, unknown>[]) : [];
        if (!zietAlles) return json({ error: "Alleen een beheerder mag adressen importeren of verdelen." }, 403);
        if (!projectId) return json({ error: "projectId ontbreekt." }, 400);
        if (!lijst.length) return json({ ok: true, aantal: 0 });
        if (lijst.length > 5000) return json({ error: "Te veel adressen in één keer (maximaal 5000)." }, 400);

        const plaatsen = ADRES_VELDEN.map((_, i) => `?${i + 1}`).join(", ");
        const bijwerken = ADRES_VELDEN.filter((v) => v !== "id").map((v, i) => `${v} = ?${i + 2}`).join(", ");
        const sql = `insert into bodem_adressen (${ADRES_VELDEN.join(", ")}) values (${plaatsen}) on conflict(id) do update set ${bijwerken}`;

        let aantal = 0;
        for (let i = 0; i < lijst.length; i += 40) {
          const stuk = lijst.slice(i, i + 40).map((a) =>
            env.DB.prepare(sql).bind(
              String(a.id ?? ""), projectId, Number(a.volgorde ?? 0),
              String(a.straat ?? ""), String(a.huisnummer ?? ""), String(a.postcode ?? ""), String(a.plaats ?? ""),
              String(a.wijk ?? ""), String(a.perceel ?? ""),
              String(a.bewoner ?? ""), String(a.telefoon ?? ""), String(a.email ?? ""), String(a.notitie ?? ""),
              a.toegewezen_aan ? String(a.toegewezen_aan) : null,
              String(a.aanwezig ?? ""), String(a.datum ?? ""), String(a.tijdslot ?? ""),
              a.toestemming_tuin ? 1 : 0, String(a.uitkomst ?? ""), Number(a.pogingen ?? 0),
              a.afgerond ? 1 : 0, String(a.afgerond_op ?? ""), String(a.afgerond_door ?? ""),
              a.verwijderd ? 1 : 0, nuISO,
            )
          );
          await env.DB.batch(stuk);
          aantal += stuk.length;
        }
        // Tweede kopie naar Supabase (achtergrond; vertraagt of blokkeert deze schrijf nooit).
        spiegelUpsert(env, ctx, "bodem_adressen", lijst.map((a) => ({
          id: String(a.id ?? ""), project_id: projectId, volgorde: Number(a.volgorde ?? 0),
          straat: String(a.straat ?? ""), huisnummer: String(a.huisnummer ?? ""), postcode: String(a.postcode ?? ""),
          plaats: String(a.plaats ?? ""), wijk: String(a.wijk ?? ""), perceel: String(a.perceel ?? ""),
          bewoner: String(a.bewoner ?? ""), telefoon: String(a.telefoon ?? ""), email: String(a.email ?? ""),
          notitie: String(a.notitie ?? ""), toegewezen_aan: a.toegewezen_aan ?? null,
          aanwezig: String(a.aanwezig ?? ""), datum: String(a.datum ?? ""), tijdslot: String(a.tijdslot ?? ""),
          toestemming_tuin: !!a.toestemming_tuin, uitkomst: String(a.uitkomst ?? ""), pogingen: Number(a.pogingen ?? 0),
          afgerond: !!a.afgerond, afgerond_op: String(a.afgerond_op ?? ""), afgerond_door: String(a.afgerond_door ?? ""),
          verwijderd: !!a.verwijderd, bijgewerkt_op: nuISO,
        })), "id");
        // Eén regel voor de hele actie — een regel per adres maakt het log onleesbaar.
        logBodem(env, ctx, {
          projectId, gebeurtenis: lijst.some((a) => a.toegewezen_aan !== undefined) ? "verdeeld" : "geimporteerd",
          nieuw: `${aantal} adressen`, door: ikEmail, tijd: nuISO,
        });
        broadcast(env, ctx, { type: "bodem", projectId, updated_at: nuISO });
        return json({ ok: true, aantal, tijd: nuISO });
      }

      // Eén adres bijwerken — dit is de weg die de medewerker aan de deur gebruikt. Alleen de velden
      // die echt veranderen gaan mee, zodat het ook op een matige verbinding een klein berichtje blijft.
      if (path === "/bodem/adres" && req.method === "POST") {
        const id = String(body.id ?? "");
        const projectId = String(body.projectId ?? "");
        if (!id || !projectId) return json({ error: "id en projectId zijn verplicht." }, 400);
        const patch = (body.patch ?? {}) as Record<string, unknown>;

        const teZetten = Object.keys(patch).filter((k) => (ADRES_VELDEN as readonly string[]).includes(k) && k !== "id" && k !== "project_id");
        if (!teZetten.length) return json({ error: "Niets om bij te werken." }, 400);
        // Een medewerker mag alleen aan zijn eigen adressen komen.
        if (!zietAlles) {
          const van = await env.DB.prepare("select toegewezen_aan from bodem_adressen where id = ?").bind(id).first<{ toegewezen_aan: string | null }>();
          if (van && van.toegewezen_aan !== mijnId) return json({ error: "Dit adres is niet aan jou toegewezen." }, 403);
          // De toewijzing zelf mag hij niet wijzigen — anders kan hij zichzelf adressen toe-eigenen.
          if ("toegewezen_aan" in patch) return json({ error: "Alleen een beheerder mag adressen toewijzen." }, 403);
        }

        const vorige = await env.DB.prepare("select uitkomst, toegewezen_aan, verwijderd from bodem_adressen where id = ?")
          .bind(id).first();

        // Bestaat de rij nog niet (offline aangemaakt), dan zetten we hem hier alsnog neer.
        const zet = teZetten.map((k, i) => `${k} = ?${i + 3}`).join(", ");
        const waarden = teZetten.map((k) => {
          const v = patch[k];
          if (k === "toestemming_tuin" || k === "afgerond" || k === "verwijderd") return v ? 1 : 0;
          if (k === "volgorde" || k === "pogingen") return Number(v ?? 0);
          if (k === "toegewezen_aan") return v ? String(v) : null;
          return String(v ?? "");
        });
        const res = await env.DB.prepare(`update bodem_adressen set ${zet}, bijgewerkt_op = ?2 where id = ?1`)
          .bind(id, nuISO, ...waarden).run();
        if (!res.meta.changes) {
          await env.DB.prepare("insert into bodem_adressen (id, project_id, bijgewerkt_op) values (?1, ?2, ?3) on conflict(id) do nothing")
            .bind(id, projectId, nuISO).run();
          await env.DB.prepare(`update bodem_adressen set ${zet}, bijgewerkt_op = ?2 where id = ?1`).bind(id, nuISO, ...waarden).run();
        }
        if (spiegelAan(env)) {
          const rij = await env.DB.prepare(`select ${ADRES_VELDEN.join(", ")} from bodem_adressen where id = ?`).bind(id).first();
          if (rij) {
            const r = rij as Record<string, unknown>;
            spiegelUpsert(env, ctx, "bodem_adressen", [{
              ...r,
              toestemming_tuin: !!r.toestemming_tuin, afgerond: !!r.afgerond, verwijderd: !!r.verwijderd,
            }], "id");
          }
        }
        // Alleen de wijzigingen vastleggen waar later vragen over komen — niet elk ingevuld veld.
        const vorigeWaarden = (vorige ?? {}) as Record<string, unknown>;
        for (const [veld, gebeurtenis] of [["uitkomst", "uitkomst"], ["toegewezen_aan", "toegewezen"], ["verwijderd", "verwijderd"]] as const) {
          if (!(veld in patch)) continue;
          logBodem(env, ctx, {
            projectId, adresId: id, gebeurtenis,
            oud: String(vorigeWaarden[veld] ?? ""),
            nieuw: String(patch[veld] ?? ""), door: ikEmail, tijd: nuISO,
          });
        }
        broadcast(env, ctx, { type: "bodem", projectId, updated_at: nuISO });
        return json({ ok: true, tijd: nuISO });
      }

      // ── ACCOUNTS KOPPELEN ──
      // De app bewaart per medewerker een eigen PBKDF2-hash in de teamlijst (van vóór de centrale login).
      // Iemand die nog geen rij in users_auth heeft, kan daardoor alleen inloggen op een apparaat waar die
      // lijst al lokaal staat — op een nieuw of gewist toestel lukt het niet. Dat is precies de klacht
      // "accounts raken los". Hier zetten we die bestaande hashes om naar het formaat van de Worker, zodat
      // iedereen overal met zijn eigen, ongewijzigde wachtwoord kan inloggen. Niemand hoeft iets te wijzigen.
      if (path === "/admin/koppel-accounts" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol)) return json({ error: "Alleen de eigenaar en HR mogen accounts koppelen." }, 403);
        const rij = await env.DB.prepare("select data from wire_state where key = 'users'").first<{ data: string }>();
        if (!rij) return json({ error: "Geen teamlijst gevonden." }, 404);
        let lijst: unknown;
        try { lijst = JSON.parse(rij.data); } catch { return json({ error: "Teamlijst onleesbaar." }, 500); }
        if (!Array.isArray(lijst)) return json({ error: "Teamlijst heeft een onverwacht formaat." }, 500);

        const { results: bestaand } = await env.DB.prepare("select email from users_auth").all<{ email: string }>();
        const heeftAl = new Set((bestaand ?? []).map((r) => r.email));

        // Standaard-base64 (zoals de app het bewaart) → base64url (zoals de Worker het bewaart).
        const naarB64url = (s: string) => String(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

        const stmts: D1PreparedStatement[] = [];
        const spiegelRijen: Record<string, unknown>[] = [];
        const overgeslagen: string[] = [];
        for (const u of lijst as Array<Record<string, unknown>>) {
          const email = String(u?.email ?? "").trim().toLowerCase();
          if (!email || heeftAl.has(email)) continue;
          const h = String(u?.wachtwoordHash ?? ""), s = String(u?.wachtwoordSalt ?? "");
          const it = Number(u?.wachtwoordIter ?? 0);
          if (!h || !s || !Number.isFinite(it) || it < 1000) { overgeslagen.push(email); continue; }
          const pwHash = `pbkdf2$${it}$${naarB64url(s)}$${naarB64url(h)}`;
          stmts.push(
            env.DB.prepare("insert into users_auth (email, pw_hash, created_at) values (?1, ?2, ?3) on conflict(email) do nothing")
              .bind(email, pwHash, nuISO)
          );
          spiegelRijen.push({ email, pw_hash: pwHash, created_at: nuISO, updated_at: nuISO });
        }
        if (stmts.length) await env.DB.batch(stmts);
        if (spiegelRijen.length) spiegelUpsert(env, ctx, "users_auth", spiegelRijen, "email");
        await env.DB.prepare(
          "insert into admin_audit (gemaakt_op, actie, door_email, details) values (?1, 'accounts_gekoppeld', ?2, ?3)"
        ).bind(nuISO, ikEmail, JSON.stringify({ gekoppeld: stmts.length, overgeslagen })).run();
        return json({ ok: true, gekoppeld: stmts.length, aanwezig: heeftAl.size, overgeslagen });
      }

      // ── STATUS van beide databases ── voor de diagnose in de app (Instellingen → Sync & back-up).
      if (path === "/status" && req.method === "GET") {
        let d1Ok = false, d1Onderdelen = 0, d1Accounts = 0, d1Fout = "";
        try {
          const a = await env.DB.prepare("select count(*) as n from wire_state").first<{ n: number }>();
          const b = await env.DB.prepare("select count(*) as n from users_auth").first<{ n: number }>();
          d1Onderdelen = a?.n ?? 0; d1Accounts = b?.n ?? 0; d1Ok = true;
        } catch (e) { d1Fout = e instanceof Error ? e.message : String(e); }
        const spiegel = await spiegelStatus(env);
        return json({
          cloudflare: { gezond: d1Ok, onderdelen: d1Onderdelen, accounts: d1Accounts, fout: d1Fout },
          supabase: spiegel,
          gelijk: d1Ok && spiegel.gezond && spiegel.onderdelen === d1Onderdelen && spiegel.accounts === d1Accounts,
          tijd: nuISO,
        });
      }

      // ── SPIEGEL HERSTELLEN ── zet de hele D1-inhoud opnieuw in Supabase. Nodig ná een storing of
      // pauze: alles wat tijdens de downtime is gewijzigd, loopt daarna weer gelijk. Alleen eigenaar/HR.
      if (path === "/spiegel/herstel" && req.method === "POST") {
        const rol = await rolVan(env, ikEmail);
        if (!magAlles(rol?.rol)) return json({ error: "Alleen de eigenaar en HR mogen de spiegel herstellen." }, 403);
        if (!spiegelAan(env)) return json({ error: "De Supabase-spiegel staat uit (secrets niet ingesteld)." }, 400);
        const r = await herspiegelAlles(env, env.DB);
        return json(r, r.ok ? 200 : 500);
      }

      return json({ error: "Onbekende route." }, 404);
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  },
};
