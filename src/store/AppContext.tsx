import { BODEM_ADRESSEN_SEED, BODEM_VERWIJDERD, BODEM_STRAAT_CORRECTIE, BODEM_EXTRA, BODEM_BESTAAT_NIET, BODEM_VERPLAATST, BODEM_TOEVOEGING_CORRECTIE } from "../lib/bodemAdressenSeed";
import { ROTTERDAM_W49 } from "../lib/rotterdamWeek49";
import { ROTTERDAM_DANNY_W50 } from "../lib/rotterdamDannyW50";
import { ROTTERDAM_RENE_W50 } from "../lib/rotterdamReneW50";
import { ROTTERDAM_RENE_W51 } from "../lib/rotterdamReneW51";
import { ROTTERDAM_RENE_W52 } from "../lib/rotterdamReneW52";
import { ROTTERDAM_DANNY_W52 } from "../lib/rotterdamDannyW52";
import { ROTTERDAM_DANNY_W53 } from "../lib/rotterdamDannyW53";
import { ROTTERDAM_RENE_W53 } from "../lib/rotterdamReneW53";
import { DEN_HAAG_PATRICK_W53 } from "../lib/denHaagPatrickW53";
import { DEN_HAAG_PATRICK_W1 } from "../lib/denHaagPatrickW1";
import { DEN_HAAG_ANTHONY_W1 } from "../lib/denHaagAnthonyW1";
import { ROTTERDAM_RENE_W1 } from "../lib/rotterdamReneW1";
import { ROTTERDAM_DANNY_W1 } from "../lib/rotterdamDannyW1";
import { DEN_HAAG_ANTHONY_W53 } from "../lib/denHaagAnthonyW53";
import { DEN_HAAG_PATRICK_W52 } from "../lib/denHaagPatrickW52";
import { DEN_HAAG_ANTHONY_W52 } from "../lib/denHaagAnthonyW52";
import { SANEER_CHECKLIST_VOORBEELDEN } from "../lib/saneerChecklistVoorbeelden";
import { NL_NIEUW, NL_ISOLATIE } from "../lib/nieuwLekkerlandIsolatie";
import { NL_PLANNING, NL_GEDAAN_WK50 } from "../lib/nieuwLekkerlandPlanning";
import { ROTTERDAM_DANNY_W51 } from "../lib/rotterdamDannyW51";
import { DEN_HAAG_ANTHONY_W51 } from "../lib/denHaagAnthonyW51";
import { DEN_HAAG_PATRICK_W51 } from "../lib/denHaagPatrickW51";
import { normPlaats } from "../lib/schouw";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { ProjectOpmerking,
  User,
  Project,
  Taak,
  ProjectPost,
  ProjectReactie,
  Weekplanning,
  PlanningDag,
  PlanningSlot,
  Sanering,
  Buurtaanpak,
  TauwOpdracht,
  FlowStap,
  Voorschouw,
  VoorschouwMap,
  Mededeling,
  Brievenronde,
  Afspraak,
  Factuur,
  Bedrijf,
  Loonstrook,
  Boete,
  Communicatie,
  Verlof,
  Schouwafspraak,
  GasProject,
  GasAdres,
  SchouwMap,
  BlancoBrief,
  SaneerChecklist,
  Urenregel,
  AgendaItem,
  Todo,
  KennisArtikel,
  Instellingen,
  Klant,
  Opdrachtgever,
} from "../lib/types";
import { legeDag, legeSlots, PLANNING_TIJDEN } from "../lib/types";
import { verifieerWachtwoord } from "../lib/auth";
import { netjesPlaats } from "../lib/brieven";
import {
  SEED_USERS,
  SEED_PROJECTS,
  SEED_TAKEN,
  SEED_PROJECT_POSTS,
  SEED_SANERINGEN,
  SEED_TAUW,
  SEED_RONDES,
  SEED_AFSPRAKEN,
  SEED_FACTUREN,
  SEED_BEDRIJF,
  SEED_LOONSTROKEN,
  SEED_BOETES,
  SEED_COMM,
  SEED_VERLOF,
  SEED_SCHOUW,
  SEED_BLANCO,
  SEED_UREN,
  SEED_AGENDA_ITEMS,
  SEED_TODOS,
  SEED_KENNIS, KENNIS_FAQ_2212,
  SEED_INSTELLINGEN,
  SEED_KLANTEN,
  SEED_OPDRACHTGEVERS,
  SEED_BUURTAANPAK,
} from "../lib/seed";
import { idbGet, idbSet } from "./db";
import { DEMO } from "../lib/demo";
import { maakDemoStart, leesDemoLog, bewaarDemoLog } from "../lib/demoData";
import { combineerMap, mergeCollection, mergeTombstones, pasWijzigingenToe, type Tombstones } from "../lib/merge";
import { supabaseAan, sbLeesAlles, sbSchrijf, sbVersies, sbLeesKeys, sbLoginUitkomst, sbRegistreer, sbLogout, sbSessieEmail, bewaarSyncCred, wisSyncCred, sbHerstelSessie, cloudWsUrl, wisSessieGeweigerd, sbMijnRechten, TABBLAD_ID, type LoginUitkomst, type SchrijfBody } from "../lib/supabase";

// Uitkomst van een inlogpoging. Bewust géén kale boolean meer: de gebruiker moet het verschil zien tussen
// een verkeerd wachtwoord en een database die even niet bereikbaar is.
export type LoginResultaat = { ok: true } | { ok: false; melding: string };

// ── Voorschouwen sharden voor de sync ──────────────────────────────────────────────
// D1/SQLite weigert een rij groter dan ~2 MB (SQLITE_TOOBIG). Voorschouwen bevatten foto's
// en groeien makkelijk voorbij die grens. Daarom syncen we ze niet als één blob, maar over
// meerdere kleine rijen (voorschouwen_0..N), verdeeld op een hash van het id. De rest van de
// app blijft met één `voorschouwen`-lijst werken; alleen de opslag/sync is opgesplitst.
// ── Urenstaat-migratie ─────────────────────────────────────────────────────────────
// Vroeger: één regel per week met `uren: number[7]` (ma–zo). Nu: één regel per gewerkte dag,
// met begin/eindtijd. Oude regels zetten we om naar losse dagregels (tijden blijven leeg —
// die zijn nooit vastgelegd). De id's zijn afgeleid van het oude id, dus elk apparaat komt
// op exact dezelfde regels uit en de samenvoeging levert geen dubbelen op.
// Ontdubbelt ook op id. Dat is nodig omdat het omzetten vroeger ná het samenvoegen gebeurde: de
// samenvoeging vergeleek dan de nieuwe id's (ur-1-0) met de oude (ur-1), zag geen overlap en zette
// dezelfde regels er elke ronde nóg een keer bij. Resultaat: elke regel precies dubbel, en dus een
// week van 80 i.p.v. 40 uur. Bestaande dubbele data heelt zichzelf hiermee bij het inladen.
const migreerUren = (lijst: unknown): Urenregel[] => {
  if (!Array.isArray(lijst)) return [];
  const uit: Urenregel[] = [];
  const gezien = new Set<string>();
  const voegToe = (r: Urenregel) => { if (!r?.id || gezien.has(r.id)) return; gezien.add(r.id); uit.push(r); };
  for (const r of lijst) {
    const o = r as Urenregel & { week?: string; uren?: unknown };
    if (!Array.isArray(o.uren)) { if (o?.id) voegToe(o as Urenregel); continue; } // al nieuw formaat
    const week = o.week ?? "";
    if (!week) continue;
    (o.uren as number[]).forEach((u, i) => {
      const n = Number(u) || 0;
      if (n <= 0) return;
      const d = new Date(week + "T00:00:00");
      d.setDate(d.getDate() + i);
      const datum = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      voegToe({ id: `${o.id}-${i}`, medewerkerId: o.medewerkerId, datum, uren: n, projectId: o.projectId, notitie: o.notitie });
    });
  }
  return uit;
};

// ── Hoe vaak praten we met de server, en wanneer noemen we dit apparaat "gesynchroniseerd"? ──
// Deze twee horen bij elkaar en zijn eerder uit elkaar gelopen: de poll stond op 60 seconden en de
// gezondheidsgrens óók op 60 seconden. Dan valt de melding om vlak vóór elke ronde en zegt de app bij
// iedereen "niet gesynct", terwijl er niets aan de hand is. Een melding die liegt is erger dan geen
// melding — dan gaat het hele team ernaar handelen.
//
// Daarom staat de grens niet meer los ingesteld maar volgt hij uit de pollfrequentie. Ze kunnen niet
// meer uit de pas lopen, ook niet als iemand later aan de tempo's draait.
const POLL_MET_VERBINDING = 45_000;   // de WebSocket duwt zelf al; dit is het vangnet
const POLL_ZONDER_START = 5_000;      // verbinding weg: eerst snel kijken…
const POLL_ZONDER_MAX = 30_000;       // …en daarna rustiger, om de daglimiet niet op te souperen
// Drie hele rondes speling: één gemiste poll (trage verbinding, telefoon in de zak) mag nooit
// meteen "niet gesynchroniseerd" opleveren.
const GEZOND_BINNEN = POLL_MET_VERBINDING * 3;

const VS_SHARDS = 16;
const vsShard = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0; return h % VS_SHARDS; };
const vsKey = (i: number) => `voorschouwen_${i}`;
const isVsShard = (key: string) => key.startsWith("voorschouwen_");

// Oude browseropslag-sleutels — alleen nog om eenmalig naar IndexedDB te migreren.
const LS = {
  users: "wire.users",
  projects: "wire.projects",
  taken: "wire.taken",
  projectPosts: "wire.projectPosts",
  planningen: "wire.planningen",
  saneringen: "wire.saneringen",
  buurtaanpak: "wire.buurtaanpak",
  tauw: "wire.tauw",
  voorschouwen: "wire.voorschouwen",
  voorschouwMappen: "wire.voorschouwMappen",
  mededelingen: "wire.mededelingen",
  rondes: "wire.rondes",
  afspraken: "wire.afspraken",
  facturen: "wire.facturen",
  opdrachtgevers: "wire.opdrachtgevers",
  bedrijf: "wire.bedrijf",
  loonstroken: "wire.loonstroken",
  boetes: "wire.boetes",
  comm: "wire.comm",
  verlof: "wire.verlof",
  schouwafspraken: "wire.schouwafspraken",
  gasProjecten: "wire.gasProjecten",
  gasAdressen: "wire.gasAdressen",
  schouwMappen: "wire.schouwMappen",
  blancoBrieven: "wire.blancoBrieven",
  saneerChecklists: "wire.saneerChecklists",
  urenstaat: "wire.urenstaat",
  agendaItems: "wire.agendaItems",
  todos: "wire.todos",
  kennis: "wire.kennis",
  instellingen: "wire.instellingen",
  klanten: "wire.klanten",
  session: "wire.session",
};

// Laadt een onderdeel uit IndexedDB; migreert eenmalig vanuit oude browseropslag; anders seed.
// Demo (22-12-2026): de beginstand komt uit de simulatie van de fictieve collega's. Wat niet in de
// simulatie zit begint leeg — behalve vaste dingen als bedrijfsgegevens, instellingen en kennisbank.
let demoStart: ReturnType<typeof maakDemoStart> | null = null;
const DEMO_HOUDT_SEED = new Set(["bedrijf", "instellingen", "comm", "kennis", "opdrachtgevers", "deletes"]);
function demoSeed<T>(key: string, seed: T): T {
  demoStart ??= maakDemoStart();
  if (!leesDemoLog().length) bewaarDemoLog(demoStart.log);
  const m: Record<string, unknown> = {
    users: demoStart.users, schouwafspraken: demoStart.schouwafspraken, schouwMappen: demoStart.schouwMappen,
    gasProjecten: demoStart.gasProjecten, gasAdressen: demoStart.gasAdressen, urenstaat: demoStart.urenstaat,
    verlof: demoStart.verlof, rondes: demoStart.rondes, session: "d-tijn",
  };
  if (key in m) return m[key] as T;
  if (DEMO_HOUDT_SEED.has(key)) return seed;
  return (Array.isArray(seed) ? [] : seed) as T;
}

async function laadSlice<T>(key: string, lsKey: string, seed: T): Promise<T> {
  const fromIdb = await idbGet<T>(key);
  if (fromIdb !== undefined) return fromIdb;
  if (DEMO) return demoSeed(key, seed);
  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      const val = JSON.parse(raw) as T;
      await idbSet(key, val);
      return val;
    }
  } catch {
    // negeren — dan valt het terug op seed
  }
  return seed;
}

type AppState = {
  hydrated: boolean;
  synced: boolean; // true zodra dit apparaat een Supabase-sessie heeft (= cross-device sync actief)
  // true zodra de gedeelde data één keer volledig is opgehaald. Wie uit zichzelf data aanmaakt moet
  // hierop wachten, anders maakt hij iets aan wat een collega allang had staan (= dubbel).
  syncKlaar: boolean;
  backupInfo: { tijd: string; totaal: number } | null; // laatste lokale veiligheidskopie
  herstelBackup: () => Promise<boolean>; // zet de gegevens terug vanuit de lokale veiligheidskopie
  users: User[];
  projects: Project[];
  taken: Taak[];
  projectPosts: ProjectPost[];
  planningen: Weekplanning[];
  saneringen: Sanering[];
  buurtaanpak: Buurtaanpak[];
  tauwOpdrachten: TauwOpdracht[];
  voorschouwen: Voorschouw[];
  voorschouwMappen: VoorschouwMap[];
  mededelingen: Mededeling[];
  // Alleen de actieve rondes (zonder zacht verwijderde mappen), zodat élke telling en lijst in de app
  // een verwijderde opdracht meteen kwijt is (30-12-2026). Alleen "Verwijderde mappen terugzetten" in
  // Brieven en de backup-pagina gebruiken alleRondes.
  rondes: Brievenronde[];
  alleRondes: Brievenronde[];
  afspraken: Afspraak[];
  facturen: Factuur[];
  opdrachtgevers: Opdrachtgever[];
  bedrijf: Bedrijf;
  loonstroken: Loonstrook[];
  boetes: Boete[];
  comm: Communicatie;
  verlof: Verlof[];
  schouwafspraken: Schouwafspraak[];
  gasProjecten: GasProject[];
  gasAdressen: GasAdres[];
  addGasProject: (p: Omit<GasProject, "id" | "aangemaakt">, adressen: Omit<GasAdres, "id" | "projectId">[]) => string;
  updateGasProject: (id: string, patch: Partial<GasProject>) => void;
  deleteGasProject: (id: string) => void;
  updateGasAdressen: (ids: string[], patch: Partial<GasAdres> | ((a: GasAdres) => Partial<GasAdres>)) => void;
  addGasAdres: (a: Omit<GasAdres, "id">) => string;
  schouwMappen: SchouwMap[];
  blancoBrieven: BlancoBrief[];
  saneerChecklists: SaneerChecklist[];
  addSaneerChecklist: (c: SaneerChecklist) => void;
  updateSaneerChecklist: (id: string, patch: Partial<SaneerChecklist>) => void;
  deleteSaneerChecklist: (id: string) => void;
  urenstaat: Urenregel[];
  agendaItems: AgendaItem[];
  todos: Todo[];
  kennis: KennisArtikel[];
  instellingen: Instellingen;
  klanten: Klant[];
  currentUser: User | null;

  login: (email: string, wachtwoord: string) => Promise<LoginResultaat>;
  // Waarom dit apparaat niet met de centrale database verbonden is (null = verbonden of onbekend).
  // "wachtwoord": je wachtwoord werkt hier wel, maar de centrale database kent een ander wachtwoord.
  // "onbereikbaar": de server reageerde niet; de app probeert het op de achtergrond steeds opnieuw.
  syncProbleem: null | "wachtwoord" | "onbereikbaar";
  verbindOpnieuw: (wachtwoord: string) => Promise<LoginUitkomst>;
  logout: () => void;
  wisselGebruiker: (id: string) => void; // dev/demo: direct van account wisselen zonder wachtwoord

  addUser: (u: Omit<User, "id">) => string;
  updateUser: (id: string, patch: Partial<User>) => void;
  deleteUser: (id: string) => void;

  updateTaak: (id: string, patch: Partial<Taak>) => void;
  addTaak: (t: Omit<Taak, "id">) => void;
  deleteTaak: (id: string) => void;
  addProject: (p: Omit<Project, "id">) => string;
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;

  // Projectberichten (updates & vragen) en hun reacties / afhandeling
  addProjectPost: (p: Omit<ProjectPost, "id" | "aangemaakt" | "afgehandeld" | "reacties">) => string;
  deleteProjectPost: (id: string) => void;
  addProjectReactie: (postId: string, r: Omit<ProjectReactie, "id" | "aangemaakt">) => void;
  setPostAfgehandeld: (id: string, afgehandeld: boolean, doorUserId: string) => void;

  // Weekplanning per project (1:1) + Excel-export elders
  ensurePlanning: (projectId: string, jaar?: number) => void;
  updatePlanning: (projectId: string, patch: Partial<Pick<Weekplanning, "jaar">>) => void;
  deletePlanning: (projectId: string) => void;
  addPlanningDag: (projectId: string, datum: string) => void;
  deletePlanningDag: (projectId: string, dagId: string) => void;
  updatePlanningDag: (projectId: string, dagId: string, patch: Partial<Pick<PlanningDag, "dna" | "datum">>) => void;
  updatePlanningSlot: (projectId: string, dagId: string, slotId: string, patch: Partial<PlanningSlot>) => void;
  leegPlanningSlot: (projectId: string, dagId: string, slotId: string) => void;

  // Saneren-projecten (wijk + adressenlijst)
  addSanering: (s: Omit<Sanering, "id">) => string;
  updateSanering: (id: string, patch: Partial<Sanering>) => void;
  deleteSanering: (id: string) => void;
  addBuurtaanpak: (b: Omit<Buurtaanpak, "id">) => string;
  updateBuurtaanpak: (id: string, patch: Partial<Buurtaanpak>) => void;
  deleteBuurtaanpak: (id: string) => void;

  // TAUW-opdrachten + werkstroomstappen
  addTauw: (t: Omit<TauwOpdracht, "id">) => string;
  updateTauw: (id: string, patch: Partial<TauwOpdracht>) => void;
  deleteTauw: (id: string) => void;
  updateTauwStap: (id: string, key: string, patch: Partial<FlowStap>) => void;

  addVoorschouw: (v: Omit<Voorschouw, "id">) => string;
  updateVoorschouw: (id: string, patch: Partial<Voorschouw>) => void;
  deleteVoorschouw: (id: string) => void;
  addVoorschouwMap: (naam: string) => string;
  updateVoorschouwMap: (id: string, patch: Partial<Omit<VoorschouwMap, "id">>) => void;
  deleteVoorschouwMap: (id: string) => void;
  addMededeling: (m: Omit<Mededeling, "id" | "aangemaakt" | "gezienDoor">) => string;
  deleteMededeling: (id: string) => void;
  toggleMededelingGezien: (id: string, userId: string) => void;
  toggleMededelingPin: (id: string) => void;

  addRonde: (r: Omit<Brievenronde, "id">) => string;
  updateRonde: (id: string, patch: Partial<Brievenronde>) => void;
  deleteRonde: (id: string) => void;

  addAfspraak: (a: Omit<Afspraak, "id">) => string;
  updateAfspraak: (id: string, patch: Partial<Afspraak>) => void;
  deleteAfspraak: (id: string) => void;

  addFactuur: (f: Omit<Factuur, "id">) => string;
  updateFactuur: (id: string, patch: Partial<Factuur>) => void;
  deleteFactuur: (id: string) => void;
  addOpdrachtgever: (o: Omit<Opdrachtgever, "id">) => string;
  updateOpdrachtgever: (id: string, patch: Partial<Opdrachtgever>) => void;
  // Voegt een lijst kant-en-klare opdrachtgevers (mét id) toe, maar alleen die waarvan het id nog niet
  // bestaat. Idempotent: nogmaals aanroepen doet niets. Geeft het aantal daadwerkelijk toegevoegde terug.
  voegOpdrachtgeversToe: (lijst: Opdrachtgever[]) => number;
  deleteOpdrachtgever: (id: string) => void;
  updateBedrijf: (patch: Partial<Bedrijf>) => void;

  addLoonstrook: (l: Omit<Loonstrook, "id">) => string;
  updateLoonstrook: (id: string, patch: Partial<Loonstrook>) => void;
  deleteLoonstrook: (id: string) => void;

  addBoete: (b: Omit<Boete, "id">) => string;
  updateBoete: (id: string, patch: Partial<Boete>) => void;
  deleteBoete: (id: string) => void;

  updateComm: (patch: Partial<Communicatie>) => void;

  addVerlof: (v: Omit<Verlof, "id">) => string;
  updateVerlof: (id: string, patch: Partial<Verlof>) => void;
  deleteVerlof: (id: string) => void;

  addSchouw: (s: Omit<Schouwafspraak, "id" | "aangemaakt">) => string;
  updateSchouw: (id: string, patch: Partial<Schouwafspraak>) => void;
  deleteSchouw: (id: string) => void;
  addSchouwMap: (naam: string, soort?: "bodem") => string;
  updateSchouwMap: (id: string, patch: Partial<Omit<SchouwMap, "id">>) => void;
  deleteSchouwMap: (id: string) => void;

  addBlanco: (b: Omit<BlancoBrief, "id" | "aangemaakt">) => string;
  updateBlanco: (id: string, patch: Partial<BlancoBrief>) => void;
  deleteBlanco: (id: string) => void;

  addUren: (u: Omit<Urenregel, "id">) => string;
  updateUren: (id: string, patch: Partial<Urenregel>) => void;
  deleteUren: (id: string) => void;

  addAgendaItem: (a: Omit<AgendaItem, "id" | "aangemaakt">) => string;
  updateAgendaItem: (id: string, patch: Partial<AgendaItem>) => void;
  deleteAgendaItem: (id: string) => void;

  addTodo: (t: Omit<Todo, "id" | "aangemaakt">) => string;
  updateTodo: (id: string, patch: Partial<Todo>) => void;
  deleteTodo: (id: string) => void;

  addKennis: (k: Omit<KennisArtikel, "id">) => string;
  updateKennis: (id: string, patch: Partial<KennisArtikel>) => void;
  deleteKennis: (id: string) => void;

  updateInstellingen: (patch: Partial<Instellingen>) => void;

  addKlant: (k: Omit<Klant, "id">) => string;
  updateKlant: (id: string, patch: Partial<Klant>) => void;
  deleteKlant: (id: string) => void;
};

const AppCtx = createContext<AppState | null>(null);

let idCounter = Date.now();
const nextId = (prefix: string) => `${prefix}-${++idCounter}`;

const VERWIJDERDE_GEBRUIKERS = ["u-nathalie"]; // Nathalie Kerdel
const VERWIJDERDE_NAMEN = ["nathalie kerdel"];
// Alles van vóór dit moment is opgeruimd: fictieve brieven en Riedermorgen (zie de opruiming in AppProvider).
const OPRUIM_GRENS = "2026-11-10T14:50:00.000Z";

const OPM_STASH = "wire.opmStash-20261203";
// Vangnet per toestel: het laatst bekende PD-nummer en alle opmerkingen per bodem-plaats (zie hieronder).
const BODEM_VEILIG = "wire.bodemVeilig";
type BodemVeilig = Record<string, { naam: string; pd?: string; pdOp?: string; opm: Record<string, ProjectOpmerking>; weg: string[] }>;

export function AppProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [users, setUsers] = useState<User[]>(SEED_USERS);
  const [projects, setProjects] = useState<Project[]>(SEED_PROJECTS);
  const [taken, setTaken] = useState<Taak[]>(SEED_TAKEN);
  const [projectPosts, setProjectPosts] = useState<ProjectPost[]>(SEED_PROJECT_POSTS);
  const [planningen, setPlanningen] = useState<Weekplanning[]>([]);
  const [saneringen, setSaneringen] = useState<Sanering[]>(SEED_SANERINGEN);
  const [buurtaanpak, setBuurtaanpak] = useState<Buurtaanpak[]>(SEED_BUURTAANPAK);
  const [tauwOpdrachten, setTauwOpdrachten] = useState<TauwOpdracht[]>(SEED_TAUW);
  const [voorschouwen, setVoorschouwen] = useState<Voorschouw[]>([]);
  const [voorschouwMappen, setVoorschouwMappen] = useState<VoorschouwMap[]>([]);
  const [mededelingen, setMededelingen] = useState<Mededeling[]>([]);
  const [rondes, setRondes] = useState<Brievenronde[]>(SEED_RONDES);
  const [afspraken, setAfspraken] = useState<Afspraak[]>(SEED_AFSPRAKEN);
  const [facturen, setFacturen] = useState<Factuur[]>(SEED_FACTUREN);
  const [opdrachtgevers, setOpdrachtgevers] = useState<Opdrachtgever[]>(SEED_OPDRACHTGEVERS);
  const [bedrijf, setBedrijf] = useState<Bedrijf>(SEED_BEDRIJF);
  const [loonstroken, setLoonstroken] = useState<Loonstrook[]>(SEED_LOONSTROKEN);
  const [boetes, setBoetes] = useState<Boete[]>(SEED_BOETES);
  const [comm, setComm] = useState<Communicatie>(SEED_COMM);
  const [verlof, setVerlof] = useState<Verlof[]>(SEED_VERLOF);
  const [schouwafspraken, setSchouwafspraken] = useState<Schouwafspraak[]>(SEED_SCHOUW);
  const [gasProjecten, setGasProjecten] = useState<GasProject[]>([]);
  const [gasAdressen, setGasAdressen] = useState<GasAdres[]>([]);
  const [schouwMappen, setSchouwMappen] = useState<SchouwMap[]>([]);
  const [blancoBrieven, setBlancoBrieven] = useState<BlancoBrief[]>(SEED_BLANCO);
  const [saneerChecklists, setSaneerChecklists] = useState<SaneerChecklist[]>([]);
  const [urenstaat, setUrenstaat] = useState<Urenregel[]>(SEED_UREN);
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>(SEED_AGENDA_ITEMS);
  const [todos, setTodos] = useState<Todo[]>(SEED_TODOS);
  const [kennis, setKennis] = useState<KennisArtikel[]>(SEED_KENNIS);
  const [instellingen, setInstellingen] = useState<Instellingen>(SEED_INSTELLINGEN);
  const [klanten, setKlanten] = useState<Klant[]>(SEED_KLANTEN);
  // Tombstones: welke records verwijderd zijn (per onderdeel). Zo brengt een samenvoeging een
  // verwijderd record niet terug, maar blijft alle overige data behouden.
  const [deletes, setDeletes] = useState<Tombstones>({});
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  // Supabase: actieve sessie + bijhouden wat we al gesynct hebben (tegen terugkaats-lussen).
  const [sbSessie, setSbSessie] = useState(false);
  const [syncProbleem, setSyncProbleem] = useState<null | "wachtwoord" | "onbereikbaar">(null);
  // Het wachtwoord van deze inlog, ALLEEN in het geheugen (nooit opgeslagen): lukt verbinden met de
  // centrale database bij het inloggen niet door een haperende verbinding, dan proberen we het hiermee
  // op de achtergrond opnieuw — zonder dat iemand opnieuw hoeft in te loggen.
  const geheugenWw = useRef<{ email: string; ww: string } | null>(null);
  // Eerste volledige ophaal binnen? Alleen dán weet je zeker dat je ziet wat collega's al hebben staan.
  // Nodig voor acties die uit zichzelf data aanmaken (zie de automatische weekvulling in Urenstaat).
  const [syncKlaar, setSyncKlaar] = useState(false);
  const [syncGezond, setSyncGezond] = useState(false);
  const sync = useRef<{
    klaar: boolean; gezien: Record<string, string>; bezig: Set<string>; laatsteFout: string;
    versies: Record<string, string>; vuil: Set<string>;
    laatsteOk: number;                       // wanneer de server voor het laatst écht antwoordde
    wachtrij: Map<string, unknown>;          // per onderdeel de laatste waarde die nog weg moet
    afgeschermd: Set<string>;                // onderdelen waar dit account niet bij mag (server bepaalt dit)
    basis: Record<string, Map<string, string>>; // per lijst: id → JSON zoals de server hem heeft (voor "alleen wat ik wijzigde")
    gemist: Set<string>;                     // live-bericht binnengekomen terwijl we zelf schreven → daarna ophalen
    timers: Record<string, ReturnType<typeof setTimeout>>; // korte wachttijd per onderdeel (typen = één schrijf)
    opheffen: string[];                      // records die bewust uit de prullenbak terugkomen (herstel)
    kanWijzig: boolean;                      // server snapt "alleen wijzigingen" (zegt hij via /rechten)
  }>({ klaar: false, gezien: {}, bezig: new Set(), laatsteFout: "", versies: {}, vuil: new Set(), laatsteOk: 0, wachtrij: new Map(), afgeschermd: new Set(), basis: {}, gemist: new Set(), timers: {}, opheffen: [], kanWijzig: false });
  // Laatst-gepushte referentie per slice — zo serialiseren we alleen de slice die écht wijzigde (niet alle 23 per klik).
  const pushRef = useRef<Record<string, unknown>>({});

  // Eenmalig inladen vanuit de lokale database (IndexedDB).
  useEffect(() => {
    let actief = true;
    (async () => {
      let [u, p, t, pp, pl, san, tw, v, r, af, fac, bed, loon, boe, communicatie, verl, kn, inst, kl, s, vm, med, og, ba, del, sch, ai, td, bl, ur, schm, scl, gp, ga] = await Promise.all([
        laadSlice<User[]>("users", LS.users, SEED_USERS),
        laadSlice<Project[]>("projects", LS.projects, SEED_PROJECTS),
        laadSlice<Taak[]>("taken", LS.taken, SEED_TAKEN),
        laadSlice<ProjectPost[]>("projectPosts", LS.projectPosts, SEED_PROJECT_POSTS),
        laadSlice<Weekplanning[]>("planningen", LS.planningen, []),
        laadSlice<Sanering[]>("saneringen", LS.saneringen, SEED_SANERINGEN),
        laadSlice<TauwOpdracht[]>("tauw", LS.tauw, SEED_TAUW),
        laadSlice<Voorschouw[]>("voorschouwen", LS.voorschouwen, []),
        laadSlice<Brievenronde[]>("rondes", LS.rondes, SEED_RONDES),
        laadSlice<Afspraak[]>("afspraken", LS.afspraken, SEED_AFSPRAKEN),
        laadSlice<Factuur[]>("facturen", LS.facturen, SEED_FACTUREN),
        laadSlice<Bedrijf>("bedrijf", LS.bedrijf, SEED_BEDRIJF),
        laadSlice<Loonstrook[]>("loonstroken", LS.loonstroken, SEED_LOONSTROKEN),
        laadSlice<Boete[]>("boetes", LS.boetes, SEED_BOETES),
        laadSlice<Communicatie>("comm", LS.comm, SEED_COMM),
        laadSlice<Verlof[]>("verlof", LS.verlof, SEED_VERLOF),
        laadSlice<KennisArtikel[]>("kennis", LS.kennis, SEED_KENNIS),
        laadSlice<Instellingen>("instellingen", LS.instellingen, SEED_INSTELLINGEN),
        laadSlice<Klant[]>("klanten", LS.klanten, SEED_KLANTEN),
        laadSlice<string | null>("session", LS.session, null),
        laadSlice<VoorschouwMap[]>("voorschouwMappen", LS.voorschouwMappen, []),
        laadSlice<Mededeling[]>("mededelingen", LS.mededelingen, []),
        laadSlice<Opdrachtgever[]>("opdrachtgevers", LS.opdrachtgevers, SEED_OPDRACHTGEVERS),
        laadSlice<Buurtaanpak[]>("buurtaanpak", LS.buurtaanpak, SEED_BUURTAANPAK),
        laadSlice<Tombstones>("deletes", "wire.deletes", {}),
        laadSlice<Schouwafspraak[]>("schouwafspraken", LS.schouwafspraken, SEED_SCHOUW),
        laadSlice<AgendaItem[]>("agendaItems", LS.agendaItems, SEED_AGENDA_ITEMS),
        laadSlice<Todo[]>("todos", LS.todos, SEED_TODOS),
        laadSlice<BlancoBrief[]>("blancoBrieven", LS.blancoBrieven, SEED_BLANCO),
        laadSlice<Urenregel[]>("urenstaat", LS.urenstaat, SEED_UREN),
        laadSlice<SchouwMap[]>("schouwMappen", LS.schouwMappen, []),
        laadSlice<SaneerChecklist[]>("saneerChecklists", LS.saneerChecklists, []),
        laadSlice<GasProject[]>("gasProjecten", LS.gasProjecten, []),
        laadSlice<GasAdres[]>("gasAdressen", LS.gasAdressen, []),
      ]);
      if (!actief) return;
      // Eenmalige schoonmaak: verwijder de voorbeeld-/demoprojecten en bijbehorende data, zodat het
      // team met eigen projecten begint. Draait één keer per tag; alles wat je daarna zelf toevoegt
      // blijft staan. Team, bedrijfsgegevens, kennisbank en sjablonen worden NIET gewist.
      const SCHOON_TAG = "2026-06-eigen-start";
      if (!DEMO && typeof localStorage !== "undefined" && localStorage.getItem("wire.schoon") !== SCHOON_TAG) {
        p = []; t = []; pp = []; pl = []; san = []; tw = []; v = []; r = []; af = []; fac = []; loon = []; boe = []; verl = []; kl = []; vm = [];
        localStorage.setItem("wire.schoon", SCHOON_TAG);
      }
      // Migratie: oude (platte-tekst) accounts zonder versleuteld wachtwoord vervangen door het echte team.
      let basisUsers = u.length === 0 || u.some((x) => !x.wachtwoordHash) ? SEED_USERS : u;
      // Eenmalige wachtwoord-sync: bestaande apparaten nemen de (opnieuw ingestelde) wachtwoorden uit
      // de seed over, per account-id. Draait één keer per tag, zodat latere wijzigingen blijven staan.
      const CRED_SYNC_TAG = "2026-06-pwreset";
      if (!DEMO && typeof localStorage !== "undefined" && localStorage.getItem("wire.credsSync") !== CRED_SYNC_TAG) {
        const seedById = new Map(SEED_USERS.map((s) => [s.id, s]));
        basisUsers = basisUsers.map((x) => {
          const s = seedById.get(x.id);
          return s ? { ...x, wachtwoordHash: s.wachtwoordHash, wachtwoordSalt: s.wachtwoordSalt, wachtwoordIter: s.wachtwoordIter } : x;
        });
        localStorage.setItem("wire.credsSync", CRED_SYNC_TAG);
      }
      // Iedereen heet "Medewerker": oude functies "Monteur" en "Werknemer" worden omgezet.
      setUsers(basisUsers.map((x) => (x.functie === "Monteur" || x.functie === "Werknemer" ? { ...x, functie: "Medewerker" } : x)));
      setProjects(p);
      setTaken(t);
      // Repareer oudere posts zonder reacties-array
      setProjectPosts(pp.map((x) => ({ ...x, reacties: x.reacties ?? [] })));
      // Normaliseer elke dag naar exact 8 sloten in de vaste tijd-volgorde (defensief bij oude/incomplete data).
      setPlanningen(
        pl.map((wp) => ({
          ...wp,
          dagen: (wp.dagen ?? []).map((d) => {
            const reserve = legeSlots(nextId);
            return {
              ...d,
              slots: PLANNING_TIJDEN.map((tijd, i) => d.slots?.find((sl) => sl.tijd === tijd) ?? reserve[i]),
            };
          }),
        }))
      );
      // Migreer oude enkel-adres-saneringen (intake + checklist) naar het nieuwe project-model (wijk + adressenlijst).
      setSaneringen(
        san.map((s) => {
          if (Array.isArray(s.adressen)) return { ...s, naam: s.naam || s.regio || "Sanering", regio: s.regio ?? "", status: s.status ?? (s.toegewezenAan ? "toegewezen" : "nieuw"), adressen: s.adressen };
          const o = s as unknown as { klantNaam?: string; straat?: string; huisnummer?: string; postcode?: string; plaats?: string; telefoon?: string; referentie?: string };
          const heeftAdres = !!(o.straat || o.huisnummer || o.klantNaam || o.postcode);
          return {
            id: s.id,
            aangemaakt: s.aangemaakt,
            naam: s.naam || o.plaats || o.referentie || o.straat || o.klantNaam || "Sanering",
            regio: s.regio ?? "",
            toegewezenAan: s.toegewezenAan,
            status: s.toegewezenAan ? "toegewezen" : "nieuw",
            adressen: heeftAdres
              ? [{ id: nextId("sad"), straat: o.straat ?? "", huisnummer: o.huisnummer ?? "", postcode: o.postcode ?? "", plaats: o.plaats ?? "", naam: o.klantNaam ?? "", telefoon: o.telefoon ?? "", datum: "", tijd: "", bevestigd: false, notitie: "" }]
              : [],
            afgerondOp: s.afgerondOp,
            gearchiveerd: s.gearchiveerd,
            gearchiveerdOp: s.gearchiveerdOp,
          };
        })
      );
      // Repareer oudere TAUW-opdrachten van vóór het type/levenscyclus-model.
      setTauwOpdrachten(
        tw.map((o) => ({
          ...o,
          type: o.type ?? "bodemonderzoek",
          adressen: o.adressen ?? [],
          stappen: o.stappen ?? [],
          // Invariant: heeft de opdracht een toegewezene, dan staat hij "bij werknemer"; anders "nieuw".
          status: o.status ?? (o.toegewezenAan ? "toegewezen" : "nieuw"),
        }))
      );
      setVoorschouwen(v);
      setVoorschouwMappen(vm);
      setMededelingen(med.map((m) => ({ ...m, gezienDoor: m.gezienDoor ?? [], belangrijk: !!m.belangrijk })));
      // Repareer oudere brievenrondes van vóór het levenscyclus-model: leid status af uit de oude fase/velden.
      setRondes(
        r.map((o) => ({
          ...o,
          plaats: netjesPlaats(o.plaats), // nette plaatsnaam i.p.v. HOOFDLETTERS (bruikbaar in Google Maps)
          status: o.status ?? (
            o.mailVerstuurdOp || o.factuurId || o.fase === "gefactureerd" ? "verstuurd"
              : o.fase === "bevestigd" || o.fase === "gecontroleerd" ? "gecontroleerd"
                : o.toegewezenAan ? "toegewezen"
                  : "nieuw"
          ),
        }))
      );
      // Repareer oudere afspraken zonder locatie/soort (van vóór het groep-model)
      setAfspraken(
        af.map((a) => ({
          ...a,
          locatie: a.locatie && a.locatie.trim() ? a.locatie : a.straat || a.plaats || "Onbekend",
          soort: a.soort ?? "straat",
        }))
      );
      setFacturen(fac);
      setOpdrachtgevers(og);
      setBuurtaanpak(ba);
      // Start met de echte bedrijfsgegevens en zet daar de (niet-lege) opgeslagen waarden overheen.
      // Zo ontbreken vaste velden als BTW/IBAN/BIC nooit — ook niet bij oudere, onvolledige lokale data.
      const schoonBed: Bedrijf = { ...SEED_BEDRIJF };
      (Object.entries(bed) as [keyof Bedrijf, unknown][]).forEach(([k, v]) => { if (v && v !== "12345678") (schoonBed as Record<string, unknown>)[k] = v; });
      setBedrijf(schoonBed);
      // Repareer oudere loonstroken zonder de nieuwe velden
      setLoonstroken(
        loon.map((l) => ({
          ...l,
          periodeType: l.periodeType ?? "Maand",
          refDatum: l.refDatum ?? "2026-05-01",
          bijtelling: l.bijtelling ?? 0,
          boetes: l.boetes ?? 0,
        }))
      );
      setBoetes(boe);
      setComm({ ...SEED_COMM, ...communicatie });
      setVerlof(verl);
      setSchouwafspraken(sch ?? []);
      setSchouwMappen(schm ?? []);
      // Opmerkingen van bodem-mappen zoals ze lokaal staan vóór de ophaal: voor het eenmalige herstel hieronder.
      try {
        if (!localStorage.getItem(OPM_STASH)) {
          const stash: Record<string, { naam: string; opmerkingen: ProjectOpmerking[] }> = {};
          for (const m of schm ?? []) if (m.soort === "bodem" && m.opmerkingen?.length) {
            const k = normPlaats(m.naam), al = stash[k]?.opmerkingen ?? [];
            stash[k] = { naam: m.naam, opmerkingen: [...al, ...m.opmerkingen.filter((o) => !al.some((x) => x.id === o.id))] };
          }
          localStorage.setItem(OPM_STASH, JSON.stringify(stash));
        }
      } catch { /* opslag niet beschikbaar */ }
      setGasProjecten(gp ?? []);
      setGasAdressen(ga ?? []);
      setSaneerChecklists(scl ?? []);
      setBlancoBrieven(bl ?? []);
      setUrenstaat(migreerUren(ur));
      setAgendaItems(ai ?? []);
      setTodos(td ?? []);
      setKennis(kn);
      setInstellingen({ ...SEED_INSTELLINGEN, ...inst });
      setKlanten(kl);
      setDeletes(del ?? {});
      setCurrentUserId(s);
      setHydrated(true);
    })();
    return () => {
      actief = false;
    };
  }, []);

  // Opslaan in de lokale database bij elke wijziging (pas ná inladen).
  useEffect(() => {
    if (hydrated) void idbSet("users", users);
  }, [users, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("projects", projects);
  }, [projects, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("taken", taken);
  }, [taken, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("projectPosts", projectPosts);
  }, [projectPosts, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("planningen", planningen);
  }, [planningen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("saneringen", saneringen);
  }, [saneringen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("buurtaanpak", buurtaanpak);
  }, [buurtaanpak, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("tauw", tauwOpdrachten);
  }, [tauwOpdrachten, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("voorschouwen", voorschouwen);
  }, [voorschouwen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("voorschouwMappen", voorschouwMappen);
  }, [voorschouwMappen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("mededelingen", mededelingen);
  }, [mededelingen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("rondes", rondes);
  }, [rondes, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("afspraken", afspraken);
  }, [afspraken, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("facturen", facturen);
  }, [facturen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("opdrachtgevers", opdrachtgevers);
  }, [opdrachtgevers, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("bedrijf", bedrijf);
  }, [bedrijf, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("loonstroken", loonstroken);
  }, [loonstroken, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("boetes", boetes);
  }, [boetes, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("comm", comm);
  }, [comm, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("verlof", verlof);
  }, [verlof, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("schouwafspraken", schouwafspraken);
  }, [schouwafspraken, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("gasProjecten", gasProjecten);
  }, [gasProjecten, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("gasAdressen", gasAdressen);
  }, [gasAdressen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("schouwMappen", schouwMappen);
  }, [schouwMappen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("blancoBrieven", blancoBrieven);
  }, [blancoBrieven, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("saneerChecklists", saneerChecklists);
  }, [saneerChecklists, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("urenstaat", urenstaat);
  }, [urenstaat, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("agendaItems", agendaItems);
  }, [agendaItems, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("todos", todos);
  }, [todos, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("kennis", kennis);
  }, [kennis, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("instellingen", instellingen);
  }, [instellingen, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("klanten", klanten);
  }, [klanten, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("session", currentUserId);
  }, [currentUserId, hydrated]);
  useEffect(() => {
    if (hydrated) void idbSet("deletes", deletes);
  }, [deletes, hydrated]);

  // Voorschouwen verdeeld over de sync-shards (zie VS_SHARDS). Gememoiseerd zodat ongewijzigde
  // shards dezelfde referentie houden en niet onnodig opnieuw geserialiseerd/gepusht worden.
  const vsShards = useMemo(() => {
    const arr: Voorschouw[][] = Array.from({ length: VS_SHARDS }, () => []);
    for (const v of voorschouwen) arr[vsShard(v.id)].push(v);
    return arr;
  }, [voorschouwen]);

  // ── Centrale database (Supabase) — alle onderdelen synchroniseren tussen apparaten ──
  // Per onderdeel: een setter (om binnenkomende data toe te passen) en de huidige waarde (om te pushen).
  const setters: Record<string, (v: unknown) => void> = {
    users: (v) => setUsers(v as User[]),
    projects: (v) => setProjects(v as Project[]),
    taken: (v) => setTaken(v as Taak[]),
    projectPosts: (v) => setProjectPosts(v as ProjectPost[]),
    planningen: (v) => setPlanningen(v as Weekplanning[]),
    saneringen: (v) => setSaneringen(v as Sanering[]),
    buurtaanpak: (v) => setBuurtaanpak(v as Buurtaanpak[]),
    tauw: (v) => setTauwOpdrachten(v as TauwOpdracht[]),
    voorschouwMappen: (v) => setVoorschouwMappen(v as VoorschouwMap[]),
    mededelingen: (v) => setMededelingen(v as Mededeling[]),
    rondes: (v) => setRondes((v as Brievenronde[]).map((o) => ({ ...o, plaats: netjesPlaats(o.plaats) }))),
    afspraken: (v) => setAfspraken(v as Afspraak[]),
    facturen: (v) => setFacturen(v as Factuur[]),
    opdrachtgevers: (v) => setOpdrachtgevers(v as Opdrachtgever[]),
    bedrijf: (v) => setBedrijf(v as Bedrijf),
    loonstroken: (v) => setLoonstroken(v as Loonstrook[]),
    boetes: (v) => setBoetes(v as Boete[]),
    comm: (v) => setComm(v as Communicatie),
    verlof: (v) => setVerlof(v as Verlof[]),
    schouwafspraken: (v) => setSchouwafspraken(v as Schouwafspraak[]),
    gasProjecten: (v) => setGasProjecten(v as GasProject[]),
    gasAdressen: (v) => setGasAdressen(v as GasAdres[]),
    schouwMappen: (v) => setSchouwMappen(v as SchouwMap[]),
    blancoBrieven: (v) => setBlancoBrieven(v as BlancoBrief[]),
    saneerChecklists: (v) => setSaneerChecklists(v as SaneerChecklist[]),
    urenstaat: (v) => setUrenstaat(migreerUren(v)),
    agendaItems: (v) => setAgendaItems(v as AgendaItem[]),
    todos: (v) => setTodos(v as Todo[]),
    kennis: (v) => setKennis(v as KennisArtikel[]),
    instellingen: (v) => setInstellingen(v as Instellingen),
    klanten: (v) => setKlanten(v as Klant[]),
    deletes: (v) => setDeletes((prev) => mergeTombstones(prev, v as Tombstones)),
  };
  // Voorschouwen: één setter per shard; elke setter vervangt alléén de records van zijn eigen shard.
  for (let i = 0; i < VS_SHARDS; i++) {
    const idx = i;
    setters[vsKey(idx)] = (v) => setVoorschouwen((prev) => [...prev.filter((x) => vsShard(x.id) !== idx), ...(v as Voorschouw[])]);
  }
  const waarden: Record<string, unknown> = {
    users, projects, taken, projectPosts, planningen, saneringen, tauw: tauwOpdrachten,
    voorschouwMappen, mededelingen, rondes, afspraken, facturen, bedrijf,
    loonstroken, boetes, comm, verlof, schouwafspraken, schouwMappen, blancoBrieven, saneerChecklists, urenstaat, agendaItems, todos, kennis, instellingen, klanten, opdrachtgevers, buurtaanpak,
    gasProjecten, gasAdressen,
    deletes,
  };
  // Voorschouwen per shard toevoegen aan de te-pushen waarden (los van de rest).
  for (let i = 0; i < VS_SHARDS; i++) waarden[vsKey(i)] = vsShards[i];
  // Altijd de NIEUWSTE lokale waarden beschikbaar in de sync-effecten (die niet bij elke data-wijziging
  // opnieuw opgebouwd worden). Nodig voor de wipe-bescherming hieronder.
  const waardenRef = useRef(waarden);
  waardenRef.current = waarden;
  const deletesRef = useRef(deletes);
  deletesRef.current = deletes;

  // Onderdelen die een lijst van records met een `id` zijn — deze voegen we per record samen (nooit iets kwijt).
  // De overige onderdelen (bedrijf, comm, instellingen) zijn losse objecten: daar wint de laatste versie.
  const COLLECTIONS = new Set([
    "users", "projects", "taken", "projectPosts", "planningen", "saneringen", "buurtaanpak", "tauw",
    "voorschouwMappen", "mededelingen", "rondes", "afspraken", "facturen",
    "opdrachtgevers", "loonstroken", "boetes", "verlof", "schouwafspraken", "schouwMappen", "gasProjecten", "gasAdressen", "blancoBrieven", "saneerChecklists", "urenstaat", "agendaItems", "todos", "kennis", "klanten",
  ]);
  for (let i = 0; i < VS_SHARDS; i++) COLLECTIONS.add(vsKey(i));

  // Past binnenkomende centrale data toe: lijsten worden per record samengevoegd met wat er lokaal staat
  // (zo verdwijnt een record nooit), verwijderde records blijven verwijderd. Losse objecten: laatste wint.
  const applyRemote = (key: string, val: unknown) => {
    if (key === "deletes") {
      // Ref meteen (synchroon) bijwerken zodat lijst-samenvoegingen verderop in dezelfde ronde de
      // nieuwe tombstones al meenemen — anders zou een net-verwijderd record heel even terugkomen.
      deletesRef.current = mergeTombstones(deletesRef.current, val as Tombstones);
      setDeletes(deletesRef.current);
      return;
    }
    if (!(key in setters)) return;
    if (COLLECTIONS.has(key)) {
      // Urenstaat éérst omzetten naar het nieuwe formaat (één rij per dag). Doen we dat pas ná het
      // samenvoegen, dan legt het samenvoegen de nieuwe id's (ur-1-0) naast de oude (ur-1), ziet het
      // geen overlap en zet het dezelfde regels er elke ronde nóg een keer bij → dubbele uren.
      const binnen = key === "urenstaat" ? migreerUren(val) : val;
      let merged = mergeCollection(
        waardenRef.current[key] as { id: string }[] | undefined,
        binnen as { id: string }[] | undefined,
        deletesRef.current[isVsShard(key) ? "voorschouwen" : key]
      );
      // Mappen: PD-nummer en opmerkingen per veld samenvoegen (zie combineerMap), zodat een oudere kopie
      // ze niet meer kan wissen. Wijkt het resultaat af van de server, dan stuurt dit toestel het terug.
      if (key === "schouwMappen") {
        const lokaal = new Map((waardenRef.current[key] as SchouwMap[] | undefined ?? []).map((m) => [m.id, m] as const));
        const server = new Map(((binnen as SchouwMap[] | undefined) ?? []).map((m) => [m.id, m] as const));
        merged = (merged as SchouwMap[]).map((m) => {
          const l = lokaal.get(m.id), sv = server.get(m.id);
          if (!l || !sv) return m;
          const c = combineerMap(m, m === l ? sv : l);
          return JSON.stringify(c) === JSON.stringify(m) ? m : { ...c, bijgewerktOp: [l.bijgewerktOp ?? "", sv.bijgewerktOp ?? ""].sort().pop() || m.bijgewerktOp };
        });
      }
      zetBasis(key, binnen);
      setters[key](merged);
    } else {
      setters[key](val);
    }
  };

  // ── Wat staat er op de server? ── Per lijst onthouden we elk record zoals de server het heeft. Daarmee
  // kan dit toestel bij het opslaan precies de records sturen die het zelf veranderde, in plaats van de
  // hele lijst (waarin ook verouderde kopieën van andermans records zitten).
  const zetBasis = (key: string, lijst: unknown) => {
    if (!Array.isArray(lijst)) return;
    const m = new Map<string, string>();
    for (const x of lijst as { id?: string }[]) if (x && x.id != null) m.set(x.id, JSON.stringify(x));
    sync.current.basis[key] = m;
  };
  // Zelfde volgorde-regels als de server (pasWijzigingenToe): nieuw bovenaan, of onderaan als 'achter'.
  const basisNa = (key: string, wijzig: { id: string }[], tomb?: Record<string, string>, achter?: string[]) => {
    const b = sync.current.basis[key];
    if (!b) return;
    const lijst = [...b].map(([id, j]) => ({ id, j }));
    const uit = pasWijzigingenToe(lijst, wijzig.map((w) => ({ id: w.id, j: JSON.stringify(w) })), tomb, achter);
    sync.current.basis[key] = new Map(uit.map((x) => [x.id, x.j]));
  };
  const sliceVan = (key: string) => (isVsShard(key) ? "voorschouwen" : key);

  // Losse wijzigingen van een collega (via het live-bericht) verwerken: alleen díe records vervangen.
  const pasDeltaToe = (key: string, wijzig: { id: string }[], tomb?: Record<string, string>, achter?: string[]) => {
    if (!(key in setters) || !COLLECTIONS.has(key)) return;
    const binnen = (key === "urenstaat" ? migreerUren(wijzig) : wijzig) as { id: string }[];
    const dood = { ...(deletesRef.current[sliceVan(key)] ?? {}), ...(tomb ?? {}) };
    const lijst = pasWijzigingenToe(waardenRef.current[key] as { id: string }[] | undefined, binnen, dood, achter);
    basisNa(key, binnen, dood, achter);
    waardenRef.current = { ...waardenRef.current, [key]: lijst };
    sync.current.gezien[key] = JSON.stringify(lijst);
    setters[key](lijst);
  };

  // Eén onderdeel opnieuw ophalen (na een gemist live-bericht).
  const haalOp = (key: string) => {
    void sbLeesKeys([key]).then((d) => {
      if (!(key in d)) return;
      if (drukBezig(key)) { sync.current.gemist.add(key); return; } // straks na onze eigen schrijf
      const j = JSON.stringify(d[key]);
      if (sync.current.gezien[key] === j) return;
      sync.current.gezien[key] = j;
      applyRemote(key, d[key]);
    }).catch(() => { sync.current.vuil.add(key); /* de poll vangt het op */ });
  };

  // Wat sturen we? Voor een lijst waarvan we de serverversie kennen: alleen de records die anders zijn,
  // plus welke records dit toestel weggooide. Is de volgorde van bestaande records veranderd (slepen),
  // dan de hele lijst — de server voegt die per record samen, dus ook dan gaat er niets verloren.
  const maakVerzoek = (key: string, waarde: unknown): SchrijfBody | null => {
    if (key === "deletes") {
      const opheffen = sync.current.opheffen;
      return opheffen.length ? { data: waarde, opheffen } : { data: waarde };
    }
    const basis = sync.current.basis[key];
    if (!COLLECTIONS.has(key) || !basis || !Array.isArray(waarde) || !sync.current.kanWijzig) return { data: waarde };
    const lokaal = (waarde as { id: string }[]).filter((x) => x && x.id != null);
    const ids = new Set(lokaal.map((x) => x.id));
    const tombs = deletesRef.current[sliceVan(key)] ?? {};
    const tomb: Record<string, string> = {};
    for (const id of basis.keys()) if (!ids.has(id) && tombs[id]) tomb[id] = tombs[id];
    const heeftTomb = Object.keys(tomb).length > 0;
    const gemeen = lokaal.filter((x) => basis.has(x.id)).map((x) => x.id).join("\n");
    const basisGemeen = [...basis.keys()].filter((id) => ids.has(id)).join("\n");
    if (gemeen !== basisGemeen) return heeftTomb ? { data: waarde, tomb } : { data: waarde };
    const eersteBekend = lokaal.findIndex((x) => basis.has(x.id));
    const wijzig: { id: string }[] = [];
    const achter: string[] = [];
    lokaal.forEach((x, i) => {
      if (basis.get(x.id) === JSON.stringify(x)) return;
      wijzig.push(x);
      if (!basis.has(x.id) && eersteBekend >= 0 && i > eersteBekend) achter.push(x.id);
    });
    if (!wijzig.length && !heeftTomb) return null; // niets van onszelf — alleen andermans wijzigingen verwerkt
    // Net uit de prullenbak teruggezet? Dan moet de server de verwijdering hier ook negeren, ook als de
    // bijgewerkte prullenbak pas na deze schrijf aankomt.
    const opheffen = sync.current.opheffen.length ? { opheffen: sync.current.opheffen } : {};
    return { wijzig, ...(achter.length ? { achter } : {}), ...(heeftTomb ? { tomb } : {}), ...opheffen };
  };

  // ── Schrijven naar de centrale database, één tegelijk per onderdeel ──
  // Vroeger ging elke wijziging meteen als losse POST de deur uit. Typ je '24' in een urenveld, dan zijn dat
  // twee POSTs met de héle lijst; landt de trage eerste ('2') als laatste in de database, dan staat er voor
  // iedereen 2 en merkt niemand het. Nu geldt per onderdeel: loopt er al een schrijfactie, dan onthouden we
  // alleen de LAATSTE waarde en sturen die zodra de vorige klaar is.
  const schrijfKey = (key: string, waarde: unknown): void => {
    // Onderdelen waar dit account niet bij mag, nooit terugsturen: de server weigert ze toch (403) en
    // anders zou een verouderde lokale kopie de echte gegevens kunnen overschrijven.
    if (sync.current.afgeschermd.has(key)) return;
    if (sync.current.bezig.has(key)) { sync.current.wachtrij.set(key, waarde); return; }
    const verzoek = maakVerzoek(key, waarde);
    if (!verzoek) { sync.current.vuil.delete(key); return; }
    sync.current.bezig.add(key);
    const versieVoor = sync.current.versies[key];
    let ophalen = false;
    void sbSchrijf(key, verzoek)
      .then((r) => {
        sync.current.versies[key] = r.updated_at;
        sync.current.vuil.delete(key);
        sync.current.laatsteOk = Date.now();
        sync.current.laatsteFout = "";
        if (key === "deletes" && verzoek.opheffen) sync.current.opheffen = sync.current.opheffen.filter((id) => !verzoek.opheffen!.includes(id));
        if (verzoek.wijzig) {
          basisNa(key, verzoek.wijzig as { id: string }[], verzoek.tomb, verzoek.achter);
          // Had een collega dit record al nieuwer opgeslagen, dan hield de server dat. Neem het over.
          if (r.teruggezet?.length) pasDeltaToe(key, r.teruggezet);
        } else if (r.data !== undefined) {
          // De server maakte er iets anders van (records van collega's erbij): die uitkomst overnemen.
          sync.current.gezien[key] = JSON.stringify(r.data);
          applyRemote(key, r.data);
        } else if (COLLECTIONS.has(key)) {
          zetBasis(key, key === "urenstaat" ? migreerUren(waarde) : waarde);
        }
        // Zat er tussen onze vorige versie en deze schrijf iets van een collega? Dan dat alsnog ophalen.
        if (r.vorige != null && r.vorige !== versieVoor) ophalen = true;
      })
      .catch((e) => {
        sync.current.laatsteFout = String((e as Error)?.message ?? e);
        sync.current.vuil.add(key); // retry-vangnet in de poll pakt 'm op
      })
      .finally(() => {
        sync.current.bezig.delete(key);
        // Is er ondertussen iets nieuwers binnengekomen voor dit onderdeel? Dan dat alsnog versturen.
        if (sync.current.wachtrij.has(key)) {
          const volgende = sync.current.wachtrij.get(key);
          sync.current.wachtrij.delete(key);
          sync.current.gezien[key] = JSON.stringify(volgende);
          schrijfKey(key, volgende);
        }
        const gemist = sync.current.gemist.delete(key);
        if (ophalen || gemist) haalOp(key);
      });
  };

  // Korte wachttijd vóór het opslaan: wie typt, stuurt na de laatste toets één keer in plaats van per
  // letter. Scheelt bij vijftig man duizenden verzoeken per dag. Gaat de app naar de achtergrond, dan
  // gaat alles meteen de deur uit (zie het effect hieronder).
  const SCHRIJF_WACHT = 400;
  const planSchrijf = (key: string) => {
    clearTimeout(sync.current.timers[key]);
    sync.current.timers[key] = setTimeout(() => {
      delete sync.current.timers[key];
      schrijfKey(key, waardenRef.current[key]);
    }, SCHRIJF_WACHT);
  };
  const drukBezig = (key: string) => sync.current.bezig.has(key) || key in sync.current.timers;
  useEffect(() => {
    const nuWeg = () => {
      if (document.visibilityState !== "hidden") return;
      for (const key of Object.keys(sync.current.timers)) {
        clearTimeout(sync.current.timers[key]);
        delete sync.current.timers[key];
        schrijfKey(key, waardenRef.current[key]);
      }
    };
    document.addEventListener("visibilitychange", nuWeg);
    window.addEventListener("pagehide", nuWeg);
    return () => { document.removeEventListener("visibilitychange", nuWeg); window.removeEventListener("pagehide", nuWeg); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Onthoud dat records verwijderd zijn, zodat een samenvoeging (van dit of een ander apparaat) ze niet terugbrengt.
  const tomb = (slice: string, ...ids: string[]) => {
    if (!ids.length) return;
    const nu = new Date().toISOString();
    // Ref meteen bijwerken (synchroon) zodat de opschoon-effecten en samenvoegingen de verwijdering direct kennen.
    const volgend: Tombstones = { ...deletesRef.current, [slice]: { ...(deletesRef.current[slice] ?? {}) } };
    for (const id of ids) volgend[slice][id] = nu;
    deletesRef.current = volgend;
    setDeletes(volgend);
  };

  // Houd verwijderde records altijd uit de lijsten — ook als de verwijdering (tombstone) via een ander
  // apparaat binnenkomt vóór of ná de bijbehorende lijst-update. Idempotent: draait alleen als er iets weg moet.
  useEffect(() => {
    if (!hydrated) return;
    for (const key of COLLECTIONS) {
      const tombs = deletes[key];
      const setter = setters[key];
      if (!tombs || !setter) continue;
      const arr = waardenRef.current[key] as { id: string }[] | undefined;
      if (Array.isArray(arr) && arr.some((it) => it && tombs[it.id])) {
        setter(arr.filter((it) => !(it && tombs[it.id])));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deletes, hydrated]);

  // ── Automatische veiligheidskopie (lokaal, IndexedDB) ──
  // Bewaart periodiek én vóór elke synchronisatie een back-up van alle gegevens. Een lege/kleinere staat
  // overschrijft nooit een vollere back-up, zodat data nooit verloren gaat — ook niet bij een onbekende fout.
  const [backupInfo, setBackupInfo] = useState<{ tijd: string; totaal: number } | null>(null);
  const totaalRecords = (d: Record<string, unknown>) => Object.values(d).reduce<number>((s, v) => s + (Array.isArray(v) ? v.length : 0), 0);
  const maakSnapshot = async () => {
    try {
      const data: Record<string, unknown> = { ...waardenRef.current };
      const totaal = totaalRecords(data);
      if (totaal === 0) return; // niets zinnigs om te bewaren
      const bestaand = await idbGet<{ totaal: number }>("backup");
      if (bestaand && bestaand.totaal > totaal) return; // bestaande back-up is voller → niet overschrijven
      const snap = { tijd: new Date().toISOString(), totaal, data };
      await idbSet("backup", snap);
      setBackupInfo({ tijd: snap.tijd, totaal });
    } catch { /* back-up is niet kritisch voor de werking */ }
  };
  // Terugzetten voegt ALLEEN TOE. Wat er nu staat blijft staan zoals het staat.
  // ─────────────────────────────────────────────────────────────────────────────
  // Hij zette eerst de hele toestand van tien minuten geleden terug. Dat maakte ook álles ongedaan wat
  // je daarna had gedaan: mappen die je netjes had gearchiveerd stonden ineens weer in de actieve lijst,
  // en een bewust weggegooide map kwam terug. Dan is de herstelknop gevaarlijker dan het probleem.
  //
  // Nu doet hij precies één ding: records die er nú niet meer zijn, komen terug. Een record dat er wél
  // is wordt niet aangeraakt — dus archiveren, hernoemen en toewijzen van ná de kopie blijven staan.
  // Alleen van de records die hij terugzet, haalt hij de "verwijderd"-markering weg; anders zou de
  // opschoning ze meteen weer weghalen.
  const herstelBackup = async (): Promise<boolean> => {
    try {
      const snap = await idbGet<{ tijd: string; data: Record<string, unknown> }>("backup");
      if (!snap?.data) return false;

      const terugGezet: Record<string, string[]> = {};
      for (const [key, val] of Object.entries(snap.data)) {
        if (key === "deletes" || !(key in setters)) continue;
        if (!Array.isArray(val)) continue;   // niet-lijsten (instellingen, bedrijf) met rust laten
        const huidig = waardenRef.current[key];
        const nu = Array.isArray(huidig) ? (huidig as { id: string }[]) : [];
        const aanwezig = new Set(nu.map((x) => x?.id).filter(Boolean));
        const missend = (val as { id: string }[]).filter((x) => x?.id && !aanwezig.has(x.id));
        if (missend.length === 0) continue;
        terugGezet[key] = missend.map((x) => x.id);
        // mergeCollection met de HUIDIGE lijst als "incoming": bij een gedeeld id wint wat er nu staat,
        // en wat alleen in de kopie zat komt erbij. Geen tombstones meegeven — die halen we hieronder weg.
        setters[key]?.(mergeCollection(val as never[], nu as never[]));
      }

      // De "verwijderd"-markering van precies deze records opheffen. De rest blijft verwijderd.
      const ids = new Set(Object.values(terugGezet).flat());
      if (ids.size > 0) {
        const schoon: Tombstones = {};
        for (const [slice, perId] of Object.entries(deletesRef.current ?? {})) {
          const over: Record<string, string> = {};
          for (const [id, tijd] of Object.entries(perId)) if (!ids.has(id)) over[id] = tijd;
          if (Object.keys(over).length > 0) schoon[slice] = over;
        }
        deletesRef.current = schoon;
        sync.current.opheffen = [...sync.current.opheffen, ...ids]; // ook op de server uit de prullenbak
        setDeletes(schoon);
      }
      return true;
    } catch { return false; }
  };
  const maakSnapshotRef = useRef(maakSnapshot);
  maakSnapshotRef.current = maakSnapshot;

  // Periodieke back-up: bij opstart + elke 10 minuten. Laadt ook de bestaande back-up-info voor de UI.
  useEffect(() => {
    if (!hydrated) return;
    void idbGet<{ tijd: string; totaal: number }>("backup").then((s) => { if (s) setBackupInfo({ tijd: s.tijd, totaal: s.totaal }); });
    const t = setTimeout(() => void maakSnapshotRef.current(), 4000); // even na het laden
    const iv = setInterval(() => void maakSnapshotRef.current(), 10 * 60 * 1000);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [hydrated]);

  // 1) Houd bij of er een Supabase-sessie is — en herstel die bij opstart automatisch met de lokaal
  //    bewaarde inloggegevens, zodat dit apparaat na heropenen vanzelf weer gekoppeld is.
  useEffect(() => {
    if (!supabaseAan) return;
    let actief = true;
    void sbHerstelSessie().then((ok) => { if (actief) setSbSessie(ok); });
    // Probeer het ook opnieuw zodra het apparaat weer online komt of het tabblad weer zichtbaar wordt.
    const opnieuw = () => { if (actief) void sbHerstelSessie().then((ok) => { if (actief && ok) setSbSessie(true); }); };
    window.addEventListener("online", opnieuw);
    document.addEventListener("visibilitychange", opnieuw);
    return () => { actief = false; window.removeEventListener("online", opnieuw); document.removeEventListener("visibilitychange", opnieuw); };
  }, []);

  // 2) Bij een actieve sessie: haal de gedeelde data op, zet ontbrekende onderdelen klaar,
  //    bepaal wie is ingelogd, en luister naar realtime-wijzigingen van andere apparaten.
  useEffect(() => {
    if (!supabaseAan || !sbSessie || !hydrated) return;
    let actief = true;
    // Past binnenkomende remote-data toe — alleen écht gewijzigde slices, en niet terwijl we die zelf
    // aan het wegschrijven zijn (anders zou een net-gemaakte wijziging worden teruggedraaid).
    const pasToe = (remote: Record<string, unknown>) => {
      // Tombstones eerst toepassen, zodat verwijderde records niet heel even terugkomen.
      if ("deletes" in remote) {
        const j = JSON.stringify(remote.deletes);
        if (sync.current.gezien.deletes !== j) { sync.current.gezien.deletes = j; applyRemote("deletes", remote.deletes); }
      }
      for (const [key, val] of Object.entries(remote)) {
        if (key === "deletes" || !(key in setters)) continue;
        if (drukBezig(key)) { sync.current.gemist.add(key); continue; }
        const j = JSON.stringify(val);
        if (sync.current.gezien[key] === j) continue;
        sync.current.gezien[key] = j;
        applyRemote(key, val); // lijsten worden samengevoegd → een gevulde lokale lijst raakt nooit records kwijt
      }
    };
    void maakSnapshotRef.current(); // veiligheidskopie vóór we remote data toepassen

    // De eerste volledige lees. Mislukt die (op 4G is /state al snel tientallen MB's door de
    // voorschouwfoto's), dan bleef `klaar` op false staan — en dan pushte dit apparaat de RÉST VAN DE DAG
    // niets meer, terwijl de topbalk vrolijk "Gesynchroniseerd" bleef melden. Nu proberen we het opnieuw
    // met oplopende pauzes, en vallen we terug op per-onderdeel ophalen (kleine stukjes) zodat de sync
    // altijd op gang komt.
    const eersteLees = async (): Promise<boolean> => {
      // Eerst vragen wat dit account mag zien. Doen we dat later, dan zou de eerste ronde de
      // boekhoud-onderdelen nog als "ontbrekend" zien en de lokale kopie uploaden.
      const rechten = await sbMijnRechten();
      if (!actief) return false;
      if (rechten) {
        sync.current.afgeschermd = new Set(rechten.afgeschermd);
        // Een oudere server negeert `wijzig` en zou dan een lege lijst opslaan. Dus alleen als hij het zegt.
        sync.current.kanWijzig = !!rechten.kan?.includes("wijzig");
        // Staat er nog oude boekhoud-data op dit toestel van vóór de afscherming? Die hoort hier niet meer
        // en wordt lokaal opgeruimd. De centrale database houdt het origineel — we sturen dus niets terug.
        //
        // ALLEEN LIJSTEN. Een los object (bedrijf, instellingen, comm) op leeg zetten is levensgevaarlijk:
        // die waarde belandt via het opslag-effect in IndexedDB, en bij de volgende start leest de hydratie
        // hem terug in plaats van de standaardwaarde. Een `null` laat `Object.entries(...)` in de hydratie
        // klappen, waardoor `hydrated` nooit true wordt en de gebruiker voorgoed op het laadscherm blijft
        // hangen — niet eens meer uit te loggen. Zo'n onderdeel afschermen kan alleen samen met een
        // null-veilige hydratie; tot die tijd slaan we het hier bewust over.
        for (const key of sync.current.afgeschermd) {
          if (!(key in setters)) continue;
          const lokaal = waardenRef.current[key];
          if (!Array.isArray(lokaal) || lokaal.length === 0) continue;
          sync.current.gezien[key] = "[]";
          setters[key]([]);
        }
      }
      let remote: Record<string, unknown>;
      try {
        remote = await sbLeesAlles();
      } catch (e) {
        sync.current.laatsteFout = String((e as Error)?.message ?? e);
        // Plan B: alleen de versielijst (piepklein) en daarna de onderdelen stuk voor stuk.
        try {
          const versies = await sbVersies();
          if (!actief) return false;
          remote = {};
          for (const key of Object.keys(versies)) {
            if (!(key in setters) && key !== "deletes") continue;
            try {
              const stuk = await sbLeesKeys([key]);
              if (!actief) return false;
              Object.assign(remote, stuk);
            } catch { /* dit onderdeel later; de poll haalt het alsnog op */ }
          }
        } catch { return false; }
      }
      if (!actief) return false;
      // Tombstones eerst, zodat verwijderde records niet via de samenvoeging terugkomen.
      if ("deletes" in remote) { sync.current.gezien.deletes = JSON.stringify(remote.deletes); applyRemote("deletes", remote.deletes); }
      for (const [key, val] of Object.entries(remote)) {
        if (key === "deletes" || !(key in setters)) continue;
        // Lokaal + centraal per record samenvoegen: een gevulde lokale lijst raakt nooit records kwijt,
        // en records die alleen centraal staan komen erbij. Push (stap 3) stuurt de samenvoeging terug.
        sync.current.gezien[key] = JSON.stringify(val);
        applyRemote(key, val);
      }
      for (const key of Object.keys(setters)) {
        if (key in remote || sync.current.afgeschermd.has(key)) continue;
        sync.current.gezien[key] = JSON.stringify(waardenRef.current[key]);
        schrijfKey(key, waardenRef.current[key]);
      }
      const email = await sbSessieEmail();
      if (actief && email) {
        const lijst = (remote.users as User[] | undefined) ?? users;
        const ik = lijst.find((u) => u.email.toLowerCase() === email.toLowerCase());
        if (ik) setCurrentUserId(ik.id);
      }
      try { sync.current.versies = { ...sync.current.versies, ...(await sbVersies()) }; } catch { /* tijdstempels niet kritisch */ }
      sync.current.klaar = true;
      sync.current.laatsteOk = Date.now();
      setSyncKlaar(true);
      sync.current.laatsteFout = "";
      return true;
    };

    // Blijven proberen tot de eerste lees lukt: 2s, 4s, 8s, … maximaal 30s ertussen.
    (async () => {
      let pauze = 2000;
      while (actief && !sync.current.klaar) {
        if (await eersteLees()) break;
        if (!actief) return;
        await new Promise((r) => setTimeout(r, pauze));
        pauze = Math.min(pauze * 2, 30000);
      }
    })();
    // ── Realtime via WebSocket (Durable Object) ── directe push: zodra iemand iets wijzigt, krijgen álle
    // apparaten binnen een fractie van een seconde bericht en halen ze precies dat onderdeel op.
    let ws: WebSocket | null = null;
    let wsHerverbind: ReturnType<typeof setTimeout> | null = null;
    let wsPing: ReturnType<typeof setInterval> | null = null;
    let backoff = 1000;
    const wsStatus = { verbonden: false };
    const sluitWs = () => { if (wsPing) { clearInterval(wsPing); wsPing = null; } try { ws?.close(); } catch { /* noop */ } ws = null; };
    const verbindWs = () => {
      if (!actief) return;
      if (wsHerverbind) { clearTimeout(wsHerverbind); wsHerverbind = null; }
      if (ws && ws.readyState <= 1) return; // al aan het (ver)binden
      const url = cloudWsUrl();
      if (!url) { wsHerverbind = setTimeout(verbindWs, 3000); return; } // nog geen token → zo weer proberen
      try { ws = new WebSocket(url); } catch { wsHerverbind = setTimeout(verbindWs, backoff); backoff = Math.min(backoff * 2, 15000); return; }
      ws.onopen = () => { wsStatus.verbonden = true; backoff = 1000; pollMislukt = 0; sync.current.laatsteOk = Date.now(); wsPing = setInterval(() => { try { ws?.send("ping"); } catch { /* noop */ } }, 25000); };
      ws.onmessage = (ev) => {
        // Er komt iets binnen, dus de verbinding leeft. Dat telt als teken van leven — anders hangt
        // de melding volledig aan de poll, en die mag juist rustig zijn zolang de socket staat.
        sync.current.laatsteOk = Date.now();
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg?.type === "changed" && Array.isArray(msg.keys)) {
            if (msg.door && msg.door === TABBLAD_ID) return; // ons eigen opslaan — dat weten we al
            // Gingen de wijzigingen zelf mee én sluit dit bericht aan op wat wij hebben? Dan direct verwerken,
            // zonder de hele lijst op te halen. Missen we iets (verbinding even weg), dan wél ophalen.
            const k0 = msg.keys[0] as string;
            if (Array.isArray(msg.wijzig) && msg.keys.length === 1 && k0 in setters && !sync.current.afgeschermd.has(k0)) {
              if (drukBezig(k0)) { sync.current.gemist.add(k0); return; }
              if (sync.current.versies[k0] === msg.vorige) {
                pasDeltaToe(k0, msg.wijzig, msg.tomb, msg.achter);
                sync.current.versies[k0] = msg.updated_at;
                return;
              }
            }
            for (const k of msg.keys as string[]) if (drukBezig(k)) sync.current.gemist.add(k);
            const teHalen = (msg.keys as string[]).filter((k) => k in setters && !drukBezig(k) && !sync.current.afgeschermd.has(k));
            if (teHalen.length) void sbLeesKeys(teHalen).then((d) => { if (actief) pasToe(d); }).catch(() => { /* de poll vangt het op */ });
          }
        } catch { /* onbekend bericht — negeren */ }
      };
      const herstart = () => { wsStatus.verbonden = false; if (wsPing) { clearInterval(wsPing); wsPing = null; } if (actief) { wsHerverbind = setTimeout(verbindWs, backoff); backoff = Math.min(backoff * 2, 15000); } };
      ws.onclose = herstart;
      ws.onerror = () => { try { ws?.close(); } catch { /* noop */ } };
    };
    verbindWs();

    // Vangnet-poll: is de WebSocket verbonden, dan alleen af en toe (12s) als controle; is hij weg
    // (bv. telefoon zonder bereik), dan elke 2s zodat wijzigingen tóch snel binnenkomen. Haalt vooraf een
    // piepkleine tijdstempel-check op en daarna alléén de daadwerkelijk gewijzigde onderdelen.
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const pollTick = async () => {
      try {
        const versies = await sbVersies();
        if (!actief) return;
        const gewijzigd = Object.keys(versies).filter((k) => k in setters && !drukBezig(k) && !sync.current.afgeschermd.has(k) && versies[k] !== sync.current.versies[k]);
        if (gewijzigd.length) {
          const data = await sbLeesKeys(gewijzigd);
          if (!actief) return;
          pasToe(data);
        }
        for (const k of gewijzigd) sync.current.versies[k] = versies[k];
        // Veiligheidsnet: lokale onderdelen die data hebben maar nog NIET in de centrale database staan,
        // worden vanzelf geüpload (geen handmatige actie nodig). Eenmaal geüpload staan ze in 'versies'.
        for (const key of Object.keys(setters)) {
          if (key in versies || sync.current.bezig.has(key) || sync.current.afgeschermd.has(key)) continue;
          const lokaal = waardenRef.current[key];
          const heeftData = Array.isArray(lokaal) ? lokaal.length > 0 : !!lokaal;
          if (!heeftData) continue;
          schrijfKey(key, lokaal);
        }
        // Retry-vangnet: onderdelen waarvan de vorige push mislukte (bv. een time-out) opnieuw proberen,
        // óók als ze al met OUDERE data op de server staan — anders blijft de nieuwe data lokaal hangen.
        for (const key of [...sync.current.vuil]) {
          if (sync.current.bezig.has(key)) continue;
          if (sync.current.afgeschermd.has(key)) { sync.current.vuil.delete(key); continue; }
          const lokaal = waardenRef.current[key];
          const heeftData = Array.isArray(lokaal) ? lokaal.length > 0 : !!lokaal;
          if (!heeftData) { sync.current.vuil.delete(key); continue; }
          sync.current.gezien[key] = JSON.stringify(lokaal);
          schrijfKey(key, lokaal);
        }
        sync.current.laatsteOk = Date.now(); // de server heeft geantwoord → de sync leeft
        sync.current.laatsteFout = "";
      } catch (e) { sync.current.laatsteFout = String((e as Error)?.message ?? e); }
    };
    // ── Hoe vaak vragen we de server om nieuws? ──
    // Dit bepaalt bijna in z'n eentje hoeveel verzoeken het hele team per dag doet, en op 29-07-2026
    // liep dat mis: het gratis Workers-plan geeft 100.000 verzoeken per dag, en die waren halverwege
    // de middag op. Daarna weigert Cloudflare álles met foutcode 1027 — in de browser zichtbaar als
    // "Failed to fetch", en dus een team dat niet meer synchroniseert.
    //
    // Rekensom met zestien apparaten, tien uur per dag:
    //   elke 12 s met verbinding →  16 × 3000 = 48.000 verzoeken, plus lezen en schrijven → eroverheen
    //   elke 60 s met verbinding →  16 ×  600 =  9.600 verzoeken → ruim binnen
    //
    // Staat de WebSocket, dan duwt die wijzigingen zelf door en is de poll alleen een vangnet: dan mag
    // hij rustig. Valt de verbinding weg, dan kijken we eerst snel (5 s) en lopen daarna op tot een
    // halve minuut — genoeg om niets te missen, zonder de limiet op te souperen.
    let pollMislukt = 0;
    const pollPauze = () => {
      if (wsStatus.verbonden) return POLL_MET_VERBINDING;
      pollMislukt = Math.min(pollMislukt + 1, 6);
      return Math.min(POLL_ZONDER_START * pollMislukt, POLL_ZONDER_MAX);
    };

    const planPoll = () => {
      if (!actief) return;
      pollTimer = setTimeout(async () => {
        if (actief && sync.current.klaar) await pollTick();
        planPoll();
      }, pollPauze());
    };
    planPoll();
    return () => { actief = false; sync.current.klaar = false; setSyncKlaar(false); if (pollTimer) clearTimeout(pollTimer); if (wsHerverbind) clearTimeout(wsHerverbind); sluitWs(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabaseAan, sbSessie, hydrated]);

  // 3) Push elke lokale wijziging naar de cloud (alleen ná de eerste synchronisatie).
  //    LET OP de `syncKlaar` in de dep-lijst hieronder: dat is state, `sync.current.klaar` is een ref.
  //    Zonder die state draaide dit effect NIET opnieuw op het moment dat de eerste lees klaar was, en bleef
  //    de allereerste samenvoeging (bv. 12 's avonds offline ingevulde adressen) voorgoed lokaal staan.
  useEffect(() => {
    if (!supabaseAan || !sbSessie || !hydrated || !sync.current.klaar) return;
    for (const key of Object.keys(setters)) {
      if (pushRef.current[key] === waarden[key]) continue; // referentie ongewijzigd → slice niet veranderd, niet serialiseren
      pushRef.current[key] = waarden[key];
      const j = JSON.stringify(waarden[key]);
      if (sync.current.gezien[key] === j) continue;
      // Wipe-bescherming: een lijst die net leeg is geraakt mag een gevulde remote NIET overschrijven
      // (bijna altijd ongewenst dataverlies, bv. door een opschoning op een ander apparaat).
      if (Array.isArray(waarden[key]) && (waarden[key] as unknown[]).length === 0 && sync.current.gezien[key] && sync.current.gezien[key] !== "[]") {
        sync.current.laatsteFout = `Wissen van ${key} geblokkeerd (lokaal leeg, centraal gevuld).`;
        continue;
      }
      sync.current.gezien[key] = j;
      planSchrijf(key); // korte wachttijd, daarna via de wachtrij: nooit twee schrijfacties tegelijk op hetzelfde onderdeel
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabaseAan, sbSessie, hydrated, syncKlaar, users, projects, taken, projectPosts, planningen, saneringen, tauwOpdrachten, voorschouwen, voorschouwMappen, mededelingen, rondes, afspraken, facturen, bedrijf, loonstroken, boetes, comm, verlof, schouwafspraken, schouwMappen, blancoBrieven, saneerChecklists, urenstaat, agendaItems, todos, kennis, instellingen, klanten, opdrachtgevers, buurtaanpak, gasProjecten, gasAdressen, deletes]);

  // Bewaakt of de sync écht loopt. `sbSessie` betekende alleen "we hebben ooit een token gekregen" — dat
  // bolletje stond dus groen terwijl er in werkelijkheid uren niets meer heen en weer ging (verlopen token,
  // klok van het apparaat verkeerd, eerste lees mislukt). Nu telt: sessie + eerste lees gelukt + de server
  // heeft in de afgelopen minuut geantwoord.
  useEffect(() => {
    if (!supabaseAan) return;
    const meet = () => {
      const gezond = sbSessie && sync.current.klaar && Date.now() - sync.current.laatsteOk < GEZOND_BINNEN;
      setSyncGezond((was) => (was === gezond ? was : gezond));
    };
    meet();
    const iv = setInterval(meet, 5000);
    return () => clearInterval(iv);
  }, [sbSessie, syncKlaar]);

  const currentUser = users.find((u) => u.id === currentUserId) ?? null;
  const currentUserIdRef = useRef<string | undefined>(undefined);
  currentUserIdRef.current = currentUserId ?? undefined;

  // Is dit account uit de teamlijst verdwenen (beheerder heeft het verwijderd), dan koppelt dit apparaat
  // zichzelf los: bewaarde inloggegevens weg, sessie weg, terug naar het inlogscherm. Zonder dit bleef de
  // telefoon van een vertrokken medewerker gewoon meedraaien tot zijn token verliep.
  // Bewust pas ná een geslaagde synchronisatie én met een gevulde lijst, zodat een half geladen app
  // niemand ten onrechte uitlogt.
  useEffect(() => {
    if (!syncKlaar || !currentUserId || users.length === 0) return;
    if (users.some((u) => u.id === currentUserId)) return;
    if (supabaseAan) { void sbLogout(); wisSyncCred(); setSbSessie(false); }
    setCurrentUserId(null);
  }, [syncKlaar, currentUserId, users]);

  const login: AppState["login"] = async (email, wachtwoord) => {
    const e = email.trim().toLowerCase();
    // Eerst via de centrale database. Lukt dat, dan is er meteen een sessie en synct dit apparaat.
    let cloud: LoginUitkomst = "onbereikbaar";
    if (supabaseAan) {
      cloud = await sbLoginUitkomst(e, wachtwoord);
      if (cloud === "ok") {
        setSbSessie(true);
        setSyncProbleem(null);
        geheugenWw.current = null;
        wisSessieGeweigerd();
        bewaarSyncCred(e, wachtwoord); // lokaal bewaren → blijft vanzelf gekoppeld na heropenen
        let u = users.find((x) => x.email.toLowerCase() === e);
        // Nieuw apparaat: de teamlijst staat er lokaal nog niet, dus hoort deze persoon "nergens bij".
        // Haal alleen die lijst even op (klein en snel) in plaats van te wachten op de volledige lees —
        // die kan tientallen MB's zijn en duurt op 4G soms minuten.
        if (!u) {
          try {
            const d = await sbLeesKeys(["users"]);
            const lijst = d.users as User[] | undefined;
            if (Array.isArray(lijst) && lijst.length) {
              applyRemote("users", lijst);
              sync.current.gezien.users = JSON.stringify(lijst);
              u = lijst.find((x) => x.email.toLowerCase() === e);
            }
          } catch { /* lukt niet? dan valt hij hieronder in de duidelijke melding */ }
        }
        if (u) { setCurrentUserId(u.id); return { ok: true }; }
        return { ok: false, melding: "Je inloggegevens kloppen, maar je staat nog niet in de teamlijst. Vraag de beheerder om je account af te ronden." };
      }
    }
    const u = users.find((x) => x.email.toLowerCase() === e);
    // Kent dit apparaat de persoon niet én kon de centrale database niets bevestigen, dan is dat een
    // verbindingsprobleem — geen verkeerd wachtwoord. Dat verschil moet de gebruiker te zien krijgen.
    if (!u) {
      return cloud === "fout"
        ? { ok: false, melding: "E-mailadres of wachtwoord klopt niet." }
        : { ok: false, melding: "Geen verbinding met de centrale database. Probeer het zo nog eens — op dit apparaat staan nog geen gegevens om op terug te vallen." };
    }
    const ok = await verifieerWachtwoord(wachtwoord, u);
    if (!ok) return { ok: false, melding: "E-mailadres of wachtwoord klopt niet." };
    // Lokaal correct → METEEN inloggen. Nooit wachten op Supabase: ligt de database eruit of reageert hij
    // traag, dan mag dat de login niet blokkeren (de app is local-first).
    setCurrentUserId(u.id);
    // Self-healing sync op de ACHTERGROND: zorg dat dit apparaat óók bij de centrale database aankoppelt zodra
    // die er (weer) is, zodat collega's de wijzigingen zien. Faalt dit (storing/signup uit), dan werkt de app
    // gewoon lokaal door en probeert hij het later opnieuw (bij online/zichtbaar worden).
    if (supabaseAan) {
      bewaarSyncCred(e, wachtwoord); // lokaal bewaren → automatisch herstellen bij volgende start/online
      // sbRegistreer is hier nog steeds goed: het maakt het inlog-account aan voor iemand die wél in de
      // teamlijst staat maar nog nooit bij de centrale database is geweest (de oorspronkelijke medewerkers).
      // De Worker weigert nu onbekende e-mailadressen, dus dit kan geen vreemde accounts meer opleveren.
      // Weigert de centrale database dit wachtwoord ("fout"), dan zeggen we dat duidelijk: anders werkt
      // iemand dagen lokaal zonder dat er iets wordt gedeeld (zo ging het bij Roxanne, 21-12-2026).
      setSyncProbleem(cloud === "fout" ? "wachtwoord" : "onbereikbaar");
      geheugenWw.current = cloud === "fout" ? null : { email: e, ww: wachtwoord };
      void (async () => {
        try {
          await sbRegistreer(e, wachtwoord);
          const u2 = await sbLoginUitkomst(e, wachtwoord);
          if (u2 === "ok") { setSbSessie(true); setSyncProbleem(null); geheugenWw.current = null; wisSessieGeweigerd(); }
          else if (u2 === "fout") { setSyncProbleem("wachtwoord"); geheugenWw.current = null; }
        } catch { /* lokaal blijven werken; de achtergrondpoging hieronder neemt het over */ }
      })();
    }
    return { ok: true };
  };

  const logout = () => { if (supabaseAan) { void sbLogout(); wisSyncCred(); setSbSessie(false); } geheugenWw.current = null; setSyncProbleem(null); setCurrentUserId(null); };

  // Opnieuw verbinden met de centrale database met het eigen wachtwoord (vanuit "Sync testen").
  const verbindOpnieuw: AppState["verbindOpnieuw"] = async (wachtwoord) => {
    const email = currentUser?.email?.trim().toLowerCase();
    if (!supabaseAan || !email) return "onbereikbaar";
    const uit = await sbLoginUitkomst(email, wachtwoord);
    if (uit === "ok") {
      setSbSessie(true); setSyncProbleem(null); geheugenWw.current = null;
      wisSessieGeweigerd(); bewaarSyncCred(email, wachtwoord);
    } else setSyncProbleem(uit === "fout" ? "wachtwoord" : "onbereikbaar");
    return uit;
  };

  // Lukte verbinden bij het inloggen niet door de verbinding, blijf het dan op de achtergrond proberen:
  // elke 20 seconden, en meteen zodra het apparaat weer online komt of het tabblad weer zichtbaar wordt.
  useEffect(() => {
    if (!supabaseAan || sbSessie || syncProbleem !== "onbereikbaar") return;
    let actief = true;
    const probeer = async () => {
      const g = geheugenWw.current;
      if (!actief || !g) return;
      const uit = await sbLoginUitkomst(g.email, g.ww);
      if (!actief) return;
      if (uit === "ok") { setSbSessie(true); setSyncProbleem(null); geheugenWw.current = null; wisSessieGeweigerd(); }
      else if (uit === "fout") { setSyncProbleem("wachtwoord"); geheugenWw.current = null; }
    };
    const iv = setInterval(() => void probeer(), 20000);
    window.addEventListener("online", probeer);
    document.addEventListener("visibilitychange", probeer);
    return () => { actief = false; clearInterval(iv); window.removeEventListener("online", probeer); document.removeEventListener("visibilitychange", probeer); };
  }, [sbSessie, syncProbleem]);

  // Een geslaagde sessie (ook via het automatisch herstellen) ruimt een oude melding op.
  useEffect(() => { if (sbSessie) setSyncProbleem(null); }, [sbSessie]);
  // Demo-switcher: direct als een ander account verdergaan (alle data is gedeeld in dezelfde store).
  const wisselGebruiker: AppState["wisselGebruiker"] = (id) => { if (users.some((u) => u.id === id)) setCurrentUserId(id); };

  // Elke wijziging aan een account krijgt een tijdstempel mee. Daarmee kan het samenvoegen zien welke
  // versie de nieuwste is; zonder stempel won bij een gedeeld id altijd de centrale versie en kon een
  // apparaat met een iets oudere lijst een net gewijzigd wachtwoord of een nieuwe rol terugdraaien.
  const addUser: AppState["addUser"] = (u) => {
    const id = nextId("u");
    setUsers((prev) => [...prev, { ...u, id, bijgewerktOp: new Date().toISOString() }]);
    return id;
  };

  const updateUser: AppState["updateUser"] = (id, patch) =>
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch, bijgewerktOp: new Date().toISOString() } : u)));

  const deleteUser: AppState["deleteUser"] = (id) => {
    setUsers((prev) => prev.filter((u) => u.id !== id));
    tomb("users", id);
    // Verwijder de medewerker ook uit alle projecttoewijzingen
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        toegewezenAan: p.toegewezenAan.filter((uid) => uid !== id),
      }))
    );
  };

  // De bedrijfsnaam schrijven we overal als "WIRE Solutions" (ook in al opgeslagen instellingen).
  useEffect(() => {
    if (hydrated && /\b[Ww]ire [Ss]olutions\b/.test(bedrijf.naam ?? "") && !/WIRE Solutions/.test(bedrijf.naam ?? "")) {
      setBedrijf((prev) => ({ ...prev, naam: (prev.naam ?? "").replace(/\b[Ww]ire [Ss]olutions\b/g, "WIRE Solutions") }));
    }
  }, [hydrated, bedrijf.naam]);

  // Ook wat via de centrale database binnenkomt: "Werknemer"/"Monteur" als functie wordt "Medewerker".
  useEffect(() => {
    if (!hydrated || DEMO) return;
    if (users.some((u) => u.functie === "Werknemer" || u.functie === "Monteur")) {
      setUsers((prev) => prev.map((u) => (u.functie === "Werknemer" || u.functie === "Monteur" ? { ...u, functie: "Medewerker" } : u)));
    }
  }, [hydrated, users]);

  // 21-12-2026: Roxanne krijgt dezelfde machtigingen als Tijn (rol eigenaar) en de functie Leiding.
  // Alleen zolang ze nog op de oude rol staat, zodat een latere wijziging via Gebruikers blijft staan.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const rox = users.find((u) => u.id === "u-roxanne");
    if (!rox || rox.rol !== "monteur") return;
    setUsers((prev) => prev.map((u) => (u.id === "u-roxanne" ? { ...u, rol: "eigenaar", functie: "Leiding", bijgewerktOp: new Date().toISOString() } : u)));
  }, [hydrated, sbSessie, syncKlaar, users]);

  // Op verzoek uit het systeem gehaald (10-11-2026). Het grafsteentje zorgt dat het account ook op de
  // server en op andere toestellen verdwijnt en niet terugkomt bij het samenvoegen.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const weg = users.filter((u) => VERWIJDERDE_GEBRUIKERS.includes(u.id) || VERWIJDERDE_NAMEN.includes(u.naam.trim().toLowerCase()));
    for (const u of weg) deleteUser(u.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, users]);

  const updateProject: AppState["updateProject"] = (id, patch) =>
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  // Project verwijderen + de bijbehorende taken en projectberichten opruimen (geen wezen).
  const deleteProject: AppState["deleteProject"] = (id) => {
    const takenWeg = taken.filter((t) => t.projectId === id).map((t) => t.id);
    const postsWeg = projectPosts.filter((p) => p.projectId === id).map((p) => p.id);
    const planningWeg = planningen.filter((pl) => pl.projectId === id).map((pl) => pl.id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setTaken((prev) => prev.filter((t) => t.projectId !== id));
    setProjectPosts((prev) => prev.filter((p) => p.projectId !== id));
    setPlanningen((prev) => prev.filter((pl) => pl.projectId !== id));
    tomb("projects", id);
    if (takenWeg.length) tomb("taken", ...takenWeg);
    if (postsWeg.length) tomb("projectPosts", ...postsWeg);
    if (planningWeg.length) tomb("planningen", ...planningWeg);
  };

  const updateTaak: AppState["updateTaak"] = (id, patch) =>
    setTaken((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const addTaak: AppState["addTaak"] = (t) =>
    setTaken((prev) => [...prev, { ...t, id: nextId("t") }]);

  const deleteTaak: AppState["deleteTaak"] = (id) => {
    setTaken((prev) => prev.filter((t) => t.id !== id));
    tomb("taken", id);
  };

  const addProject: AppState["addProject"] = (p) => {
    const id = nextId("p");
    setProjects((prev) => [{ ...p, id }, ...prev]); // nieuw project bovenaan
    return id;
  };

  const addProjectPost: AppState["addProjectPost"] = (p) => {
    const id = nextId("pp");
    const post: ProjectPost = { ...p, id, aangemaakt: new Date().toISOString(), afgehandeld: false, reacties: [] };
    setProjectPosts((prev) => [post, ...prev]);
    return id;
  };

  const deleteProjectPost: AppState["deleteProjectPost"] = (id) => {
    setProjectPosts((prev) => prev.filter((p) => p.id !== id));
    tomb("projectPosts", id);
  };

  const addProjectReactie: AppState["addProjectReactie"] = (postId, r) =>
    setProjectPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, reacties: [...p.reacties, { ...r, id: nextId("pr"), aangemaakt: new Date().toISOString() }] }
          : p
      )
    );

  const setPostAfgehandeld: AppState["setPostAfgehandeld"] = (id, afgehandeld, doorUserId) =>
    setProjectPosts((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              afgehandeld,
              afgehandeldDoor: afgehandeld ? doorUserId : undefined,
              afgehandeldOp: afgehandeld ? new Date().toISOString() : undefined,
            }
          : p
      )
    );

  // Weekplanning — upsert: maakt de planning aan als die nog niet bestaat, zodat acties nooit crashen.
  const muteerPlanning = (projectId: string, fn: (pl: Weekplanning) => Weekplanning) =>
    setPlanningen((prev) => {
      const nu = new Date().toISOString();
      const bestaand = prev.find((p) => p.projectId === projectId);
      const basis: Weekplanning = bestaand ?? { id: nextId("wp"), projectId, jaar: new Date().getFullYear(), aangemaakt: nu, bijgewerkt: nu, dagen: [] };
      const volgend = { ...fn(basis), bijgewerkt: nu };
      return bestaand ? prev.map((p) => (p.projectId === projectId ? volgend : p)) : [volgend, ...prev];
    });

  const ensurePlanning: AppState["ensurePlanning"] = (projectId, jaar) =>
    muteerPlanning(projectId, (pl) => (jaar !== undefined ? { ...pl, jaar } : pl));

  const updatePlanning: AppState["updatePlanning"] = (projectId, patch) =>
    muteerPlanning(projectId, (pl) => ({ ...pl, ...patch }));

  const deletePlanning: AppState["deletePlanning"] = (projectId) => {
    const weg = planningen.filter((p) => p.projectId === projectId).map((p) => p.id);
    setPlanningen((prev) => prev.filter((p) => p.projectId !== projectId));
    if (weg.length) tomb("planningen", ...weg);
  };

  const addPlanningDag: AppState["addPlanningDag"] = (projectId, datum) =>
    muteerPlanning(projectId, (pl) =>
      pl.dagen.some((d) => d.datum === datum)
        ? pl
        : { ...pl, dagen: [...pl.dagen, legeDag(datum, nextId)].sort((a, b) => a.datum.localeCompare(b.datum)) }
    );

  const deletePlanningDag: AppState["deletePlanningDag"] = (projectId, dagId) =>
    muteerPlanning(projectId, (pl) => ({ ...pl, dagen: pl.dagen.filter((d) => d.id !== dagId) }));

  const updatePlanningDag: AppState["updatePlanningDag"] = (projectId, dagId, patch) =>
    muteerPlanning(projectId, (pl) => ({
      ...pl,
      dagen: pl.dagen.map((d) => (d.id === dagId ? { ...d, ...patch } : d)).sort((a, b) => a.datum.localeCompare(b.datum)),
    }));

  const updatePlanningSlot: AppState["updatePlanningSlot"] = (projectId, dagId, slotId, patch) =>
    muteerPlanning(projectId, (pl) => ({
      ...pl,
      dagen: pl.dagen.map((d) => (d.id === dagId ? { ...d, slots: d.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)) } : d)),
    }));

  const leegPlanningSlot: AppState["leegPlanningSlot"] = (projectId, dagId, slotId) =>
    muteerPlanning(projectId, (pl) => ({
      ...pl,
      dagen: pl.dagen.map((d) =>
        d.id === dagId
          ? { ...d, slots: d.slots.map((s) => (s.id === slotId ? { ...legeSlots(nextId)[0], id: s.id, tijd: s.tijd } : s)) }
          : d
      ),
    }));

  const addSanering: AppState["addSanering"] = (s) => {
    const id = nextId("san");
    setSaneringen((prev) => [{ ...s, id }, ...prev]);
    return id;
  };
  const updateSanering: AppState["updateSanering"] = (id, patch) =>
    setSaneringen((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const deleteSanering: AppState["deleteSanering"] = (id) => {
    setSaneringen((prev) => prev.filter((s) => s.id !== id));
    tomb("saneringen", id);
  };

  // ── Eenmalige opruiming (10-11-2026, op verzoek van de eigenaar) ──
  // De brieven tot nu toe waren fictief en Riedermorgen hoort niet meer bij Saneren. Alles wat vóór dit
  // moment is aangemaakt gaat weg; wat daarna wordt toegevoegd blijft gewoon staan. Via de grafsteentjes
  // verdwijnt het ook op de server en op andere toestellen, ook als het daar pas later binnenkomt.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const oud = rondes.filter((r) => !r.aangemaakt || r.aangemaakt < OPRUIM_GRENS);
    if (oud.length) {
      setRondes((prev) => prev.filter((r) => r.aangemaakt && r.aangemaakt >= OPRUIM_GRENS));
      tomb("rondes", ...oud.map((r) => r.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, rondes]);
  // Teamlijst november 2026: namen, e-mail (voornaam@wiresolutions.nl) en verjaardagen bijwerken, en
  // de nieuwe medewerkers toevoegen. Eenmalig per apparaat; de verjaardagen staan daarna vanzelf in
  // ieders agenda. Nieuwe accounts komen uit de seed (met een tijdelijk wachtwoord dat bij de eerste
  // keer inloggen gewijzigd moet worden).
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const TAG = "2026-11-team";
    try { if (localStorage.getItem("wire.teamSync") === TAG) return; } catch { /* geen opslag: gewoon doen */ }
    const team: Record<string, Partial<User>> = {"u-edilson": {"naam": "Edilson dos Santos", "initialen": "ES", "email": "edilson@wiresolutions.nl", "geboortedatum": "1987-07-11"}, "u-wesley": {"naam": "Wesley Bout", "initialen": "WB", "email": "wesley@wiresolutions.nl", "geboortedatum": "1979-12-02"}, "u-melany": {"naam": "Melany Bout-van der Hulst", "initialen": "MB", "email": "melany@wiresolutions.nl", "geboortedatum": "1977-06-05"}, "u-brandon": {"naam": "Brandon Santos Cabral", "initialen": "BC", "email": "brandon@wiresolutions.nl", "geboortedatum": "1992-07-09"}, "u-mitchell": {"naam": "Mitchel Korving", "initialen": "MK", "email": "mitchel@wiresolutions.nl", "geboortedatum": "1992-11-09"}, "u-tijn": {"naam": "Tijn den Haan", "initialen": "TH", "email": "tijn@wiresolutions.nl", "geboortedatum": "2005-05-07"}, "u-jackie": {"naam": "Jackie Klijnoot", "initialen": "JK", "email": "jackie@wiresolutions.nl", "geboortedatum": "2001-08-06"}, "u-roxanne": {"naam": "Roxanne van Heijst", "initialen": "RH", "email": "roxanne@wiresolutions.nl", "geboortedatum": "1996-11-24"}, "u-stefano": {"naam": "Stefano Waremann", "initialen": "SW", "email": "stefano@wiresolutions.nl", "geboortedatum": "1999-10-16"}, "u-guus": {"naam": "Guus Zaal", "initialen": "GZ", "email": "guus@wiresolutions.nl", "geboortedatum": "1961-10-06"}, "u-adi": {"naam": "Adilcao Mendes Moreira", "initialen": "AM", "email": "adilcao@wiresolutions.nl", "geboortedatum": "1993-06-27"}, "u-denilcao": {"naam": "Danilcao Mendes Moreira", "initialen": "DM", "email": "danilcao@wiresolutions.nl", "geboortedatum": "1999-08-02"}, "u-patrick": {"naam": "Patrick Ruter", "initialen": "PR", "email": "patrick@wiresolutions.nl", "geboortedatum": "1968-10-05"}, "u-anthony": {"naam": "Anthony Lopes Pereira", "initialen": "AP", "email": "anthony@wiresolutions.nl", "geboortedatum": "1999-10-18"}, "u-rene": {"naam": "Rene Heeneman", "initialen": "RH", "email": "rene@wiresolutions.nl", "geboortedatum": "1965-04-23"}, "u-danny": {"naam": "Danny Steer", "initialen": "DS", "email": "danny@wiresolutions.nl", "geboortedatum": "1974-10-22"}};
    const nu = new Date().toISOString();
    setUsers((prev) => {
      const ids = new Set(prev.map((u) => u.id));
      const bij = SEED_USERS.filter((u) => team[u.id] && !ids.has(u.id)).map((u) => ({ ...u, bijgewerktOp: nu }));
      return [...prev.map((u) => (team[u.id] ? { ...u, ...team[u.id], bijgewerktOp: nu } : u)), ...bij];
    });
    try { localStorage.setItem("wire.teamSync", TAG); } catch { /* */ }
  }, [hydrated]);

  // Roxanne doet de facturatie: zij ziet Facturen en krijgt de meldingen van afgeronde projecten.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const r = users.find((u) => u.id === "u-roxanne");
    if (r && r.boekhouder === undefined) updateUser(r.id, { boekhouder: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, users]);

  // Den Haag genummerd (27-11-2026): "Den Haag Patrick" → "Den Haag (1) Patrick" en "Den Haag Anthony" →
  // "Den Haag (2) Anthony", mappen én afspraken. Draait opnieuw als een oude versie de oude naam terugzet.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    // Rotterdam genummerd (03-12-2026): "Rotterdam Rene" → "Rotterdam (1) Rene".
    const NIEUW: Record<string, string> = { "den haag patrick": "Den Haag (1) Patrick", "den haag anthony": "Den Haag (2) Anthony", "rotterdam rene": "Rotterdam (1) Rene" };
    const nieuwVan = (n?: string) => NIEUW[(n ?? "").trim().replace(/\s+/g, " ").toLowerCase()];
    const mappen = schouwMappen.some((m) => m.soort !== "bodem" && nieuwVan(m.naam));
    const afs = schouwafspraken.some((a) => a.soort !== "bodem" && nieuwVan(a.plaats));
    if (!mappen && !afs) return;
    const nu = new Date().toISOString();
    if (mappen) {
      const bestaand = new Set(schouwMappen.map((m) => m.naam.trim().toLowerCase()));
      const dubbel = schouwMappen.filter((m) => m.soort !== "bodem" && nieuwVan(m.naam) && bestaand.has(nieuwVan(m.naam).toLowerCase())).map((m) => m.id);
      setSchouwMappen((prev) => prev.filter((m) => !dubbel.includes(m.id)).map((m) => (m.soort !== "bodem" && nieuwVan(m.naam) ? { ...m, naam: nieuwVan(m.naam), bijgewerktOp: nu } : m)));
      if (dubbel.length) tomb("schouwMappen", ...dubbel);
    }
    if (afs) setSchouwafspraken((prev) => prev.map((a) => (a.soort !== "bodem" && nieuwVan(a.plaats) ? { ...a, plaats: nieuwVan(a.plaats) } : a)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, schouwMappen, schouwafspraken]);

  // Opschonen (07-12-2026, op verzoek van de eigenaar):
  //  • concept-facturen gaan weg (de omzet begint op 0); latere nieuwe concepten blijven staan, want dit
  //    draait per apparaat maar één keer (vlag in localStorage) en pas na de eerste volledige ophaal;
  //  • opdrachtgever FUES verdwijnt uit het systeem (er wordt niet meer mee samengewerkt).
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const VLAG = "wire.opruim-20261207";
    const isFues = (t?: string) => /\bfues\b/i.test(t ?? "");
    let gedaan = false;
    try { gedaan = localStorage.getItem(VLAG) === "1"; } catch { /* */ }
    if (!gedaan) {
      const concepten = facturen.filter((f) => f.status === "Concept").map((f) => f.id);
      if (concepten.length) {
        setFacturen((prev) => prev.filter((f) => !concepten.includes(f.id)));
        tomb("facturen", ...concepten);
        // Brievenrondes die naar zo'n concept wezen, verliezen die koppeling.
        const nu = new Date().toISOString();
        setRondes((prev) => prev.map((r) => (r.factuurId && concepten.includes(r.factuurId) ? { ...r, factuurId: undefined, bijgewerktOp: nu } : r)));
      }
      try { localStorage.setItem(VLAG, "1"); } catch { /* */ }
    }
    // FUES: altijd weg (ook als iemand 'm later opnieuw zou importeren uit een oude lijst).
    const fuesOg = opdrachtgevers.filter((o) => isFues(o.naam) || isFues(o.afdeling)).map((o) => o.id);
    if (fuesOg.length) { setOpdrachtgevers((prev) => prev.filter((o) => !fuesOg.includes(o.id))); tomb("opdrachtgevers", ...fuesOg); }
    const fuesKlant = klanten.filter((k) => isFues(k.naam)).map((k) => k.id);
    if (fuesKlant.length) { setKlanten((prev) => prev.filter((k) => !fuesKlant.includes(k.id))); tomb("klanten", ...fuesKlant); }
    if (buurtaanpak.some((b) => isFues(b.opdrachtgever))) {
      const nu = new Date().toISOString();
      setBuurtaanpak((prev) => prev.map((b) => (isFues(b.opdrachtgever) ? { ...b, opdrachtgever: b.opdrachtgever.replace(/\s*[/,&+-]?\s*fues\b/gi, "").trim() || "Stedin", bijgewerktOp: nu } : b)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, syncKlaar, sbSessie, facturen, opdrachtgevers, buurtaanpak, klanten]);

  // Schouwafspraken Rotterdam (26-11-2026): de map heet voortaan "Rotterdam Rene" (afspraken verhuizen mee)
  // en de handgeschreven planning van week 49 wordt ingelezen. Vaste id's: geen dubbele afspraken op
  // meerdere apparaten; een afspraak die iemand weggooit, komt niet terug. Pas na de eerste volledige
  // ophaal, zodat we zien wat collega's al hebben staan.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const isR = (n?: string) => (n ?? "").trim().replace(/\s+/g, " ").toLowerCase() === "rotterdam";
    const oud = schouwMappen.find((m) => m.soort !== "bodem" && isR(m.naam));
    const losse = schouwafspraken.some((a) => a.soort !== "bodem" && isR(a.plaats));
    const weg = deletes["schouwafspraken"] ?? {};
    const ontbreekt = ROTTERDAM_W49.map((r, i) => ({ r, id: `sa-rot-rene-w49-${i + 1}` })).filter(({ id }) => !weg[id] && !schouwafspraken.some((a) => a.id === id));
    if (!oud && !losse && !ontbreekt.length) return;
    const nu = new Date().toISOString();
    if (oud) {
      const heeftRene = schouwMappen.some((m) => m.soort !== "bodem" && ["rotterdam rene", "rotterdam (1) rene"].includes(m.naam.trim().toLowerCase()));
      if (heeftRene) { setSchouwMappen((prev) => prev.filter((m) => m.id !== oud.id)); tomb("schouwMappen", oud.id); }
      else setSchouwMappen((prev) => prev.map((m) => (m.id === oud.id ? { ...m, naam: "Rotterdam (1) Rene", bijgewerktOp: nu } : m)));
    }
    setSchouwafspraken((prev) => [
      ...ontbreekt.map(({ r: [datum, blok, tijd, straat, huisnummer, telefoon, notitie], id }): Schouwafspraak => ({
        id, straat, huisnummer, postcode: "", plaats: "Rotterdam (1) Rene", contactNaam: "", telefoon, datum, tijd,
        ...(blok === 2 ? { blok: 2 as const } : {}), toegewezenAan: "u-rene", status: "Ingepland", notitie, aangemaakt: nu,
      })).filter((n) => !prev.some((x) => x.id === n.id)),
      ...prev.map((a) => (a.soort !== "bodem" && isR(a.plaats) ? { ...a, plaats: "Rotterdam (1) Rene" } : a)),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwMappen, schouwafspraken]);

  // Rotterdam (2) Danny, week 50 (03-12-2026): de handgeschreven planning inlezen. Vaste id's (geen dubbele
  // afspraken op meerdere apparaten; wat iemand weggooit komt niet terug) en pas na de eerste volledige ophaal.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const weg = deletes["schouwafspraken"] ?? {};
    // Ook Rotterdam (1) Rene, week 50 (03-12-2026), op dezelfde manier.
    const bronnen = [
      { regels: ROTTERDAM_DANNY_W50, prefix: "sa-rot-danny-w50", plaats: "Rotterdam (2) Danny", wie: "u-danny" },
      { regels: ROTTERDAM_RENE_W50, prefix: "sa-rot-rene-w50", plaats: "Rotterdam (1) Rene", wie: "u-rene" },
      // Week 51 (10-12-2026), zelfde manier.
      { regels: ROTTERDAM_RENE_W51, prefix: "sa-rot-rene-w51", plaats: "Rotterdam (1) Rene", wie: "u-rene" },
      { regels: ROTTERDAM_DANNY_W51, prefix: "sa-rot-danny-w51", plaats: "Rotterdam (2) Danny", wie: "u-danny" },
      { regels: DEN_HAAG_ANTHONY_W51, prefix: "sa-dh-anthony-w51", plaats: "Den Haag (2) Anthony", wie: "u-anthony" },
      { regels: DEN_HAAG_PATRICK_W51, prefix: "sa-dh-patrick-w51", plaats: "Den Haag (1) Patrick", wie: "u-patrick" },
      { regels: ROTTERDAM_RENE_W52, prefix: "sa-rot-rene-w52", plaats: "Rotterdam (1) Rene", wie: "u-rene" },
      { regels: ROTTERDAM_DANNY_W52, prefix: "sa-rot-danny-w52", plaats: "Rotterdam (2) Danny", wie: "u-danny" },
      // Week 53 (24-12-2026), zelfde manier.
      { regels: ROTTERDAM_DANNY_W53, prefix: "sa-rot-danny-w53", plaats: "Rotterdam (2) Danny", wie: "u-danny" },
      { regels: ROTTERDAM_RENE_W53, prefix: "sa-rot-rene-w53", plaats: "Rotterdam (1) Rene", wie: "u-rene" },
      { regels: DEN_HAAG_PATRICK_W53, prefix: "sa-dh-patrick-w53", plaats: "Den Haag (1) Patrick", wie: "u-patrick" },
      { regels: DEN_HAAG_ANTHONY_W53, prefix: "sa-dh-anthony-w53", plaats: "Den Haag (2) Anthony", wie: "u-anthony" },
      { regels: DEN_HAAG_PATRICK_W52, prefix: "sa-dh-patrick-w52", plaats: "Den Haag (1) Patrick", wie: "u-patrick" },
      { regels: DEN_HAAG_ANTHONY_W52, prefix: "sa-dh-anthony-w52", plaats: "Den Haag (2) Anthony", wie: "u-anthony" },
      // Week 1 van 2027 (30-12-2026), zelfde manier.
      { regels: DEN_HAAG_PATRICK_W1, prefix: "sa-dh-patrick-w1-2027", plaats: "Den Haag (1) Patrick", wie: "u-patrick" },
      { regels: DEN_HAAG_ANTHONY_W1, prefix: "sa-dh-anthony-w1-2027", plaats: "Den Haag (2) Anthony", wie: "u-anthony" },
      { regels: ROTTERDAM_RENE_W1, prefix: "sa-rot-rene-w1-2027", plaats: "Rotterdam (1) Rene", wie: "u-rene" },
      { regels: ROTTERDAM_DANNY_W1, prefix: "sa-rot-danny-w1-2027", plaats: "Rotterdam (2) Danny", wie: "u-danny" },
    ];
    // Ingelezen afspraken zijn door de schouwer zelf gemaakt, niet door "onbekend" (30-12-2026). Ook de al
    // eerder ingelezen weken krijgen alsnog de juiste maker, zonder iets anders aan te raken.
    const zonderMaker = bronnen.flatMap((b) => b.regels.map((_, i) => ({ id: `${b.prefix}-${i + 1}`, wie: b.wie })))
      .filter(({ id }) => schouwafspraken.some((a) => a.id === id && !a.aangemaaktDoor));
    if (zonderMaker.length) {
      const maker = new Map(zonderMaker.map((z) => [z.id, z.wie]));
      setSchouwafspraken((prev) => prev.map((a) => (maker.has(a.id) && !a.aangemaaktDoor ? { ...a, aangemaaktDoor: maker.get(a.id) } : a)));
    }
    const ontbreekt = bronnen.flatMap((b) => b.regels.map((r, i) => ({ r, b, id: `${b.prefix}-${i + 1}` }))).filter(({ id }) => !weg[id] && !schouwafspraken.some((a) => a.id === id));
    if (!ontbreekt.length) return;
    const nu = new Date().toISOString();
    setSchouwafspraken((prev) => [
      ...ontbreekt.map(({ r: [datum, tijd, straat, huisnummer, telefoon, notitie], b, id }): Schouwafspraak => ({
        id, straat, huisnummer, postcode: "", plaats: b.plaats, contactNaam: "", telefoon, datum, tijd,
        toegewezenAan: b.wie, aangemaaktDoor: b.wie, status: "Ingepland", notitie, aangemaakt: nu,
      })).filter((n) => !prev.some((x) => x.id === n.id)),
      ...prev,
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwafspraken]);

  // Rotterdam (2) Danny (03-12-2026): tweede Rotterdam-map in precies dezelfde opzet als die van Rene
  // (zelfde planning en tijdvakken, zonder afspraken en opmerkingen). Vast id en pas na de eerste volledige
  // ophaal, zodat meerdere apparaten geen dubbele map maken; een weggegooide map komt niet terug.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const naamVan = (m: SchouwMap) => m.naam.trim().replace(/\s+/g, " ").toLowerCase();
    if (schouwMappen.some((m) => m.soort !== "bodem" && (m.id === "smap-rotterdam-danny" || naamVan(m) === "rotterdam (2) danny"))) return;
    if ((deletes["schouwMappen"] ?? {})["smap-rotterdam-danny"]) return;
    const rene = schouwMappen.find((m) => m.soort !== "bodem" && ["rotterdam (1) rene", "rotterdam rene"].includes(naamVan(m)));
    const nu = new Date().toISOString();
    // Zonder map van Rene (bv. een nieuw apparaat zonder Supabase) krijgt Danny de vaste Rotterdam-indeling.
    const { id: _id, naam: _naam, aangemaakt: _a, bijgewerktOp: _b, opmerkingen: _o, pdNummer: _pd, boekhouding: _bk, afgerondOp: _ao, gefactureerdOp: _go, ...opzet } = rene ?? ({} as SchouwMap);
    setSchouwMappen((prev) => (prev.some((m) => m.id === "smap-rotterdam-danny") ? prev : [...prev, { ...opzet, id: "smap-rotterdam-danny", naam: "Rotterdam (2) Danny", aangemaakt: nu, bijgewerktOp: nu }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwMappen]);

  // Bodemonderzoeken (25-11-2026): de adreslijst van Stedin/TAUW per plaats inlezen, zodat per map de
  // huizen kunnen worden afgevinkt (brief, afgesproken, weigert). De adressen hangen aan de plaats
  // ("bodem:<plaats>") en hebben vaste id's, zodat meerdere apparaten geen dubbele lijst maken. Een
  // oude tijdstempel zorgt dat afvinkwerk van andere apparaten altijd voorgaat.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const ontbreekt = Object.keys(BODEM_ADRESSEN_SEED).filter((pl) => !gasAdressen.some((a) => a.projectId === `bodem:${normPlaats(pl)}`));
    if (!ontbreekt.length) return;
    const t = "2026-11-25T00:00:00.000Z";
    const nieuw: GasAdres[] = ontbreekt.flatMap((pl) => BODEM_ADRESSEN_SEED[pl].map(([straat0, huisnummer, toevoeging, postcode, opmerking], i) => ({
      id: `bodem-${normPlaats(pl).replace(/[^a-z0-9]+/g, "-")}-${i + 1}`, projectId: `bodem:${normPlaats(pl)}`, volgorde: i + 1,
      straat: BODEM_STRAAT_CORRECTIE[`bodem-${normPlaats(pl).replace(/[^a-z0-9]+/g, "-")}-${i + 1}`] ?? straat0,
      huisnummer, toevoeging, postcode, plaats: pl, status: "open" as const, ...(opmerking ? { opmerking } : {}), bijgewerktOp: t,
    })).filter((a) => !BODEM_VERWIJDERD.includes(a.id)));
    setGasAdressen((prev) => [...prev, ...nieuw.filter((n) => !prev.some((x) => x.id === n.id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, gasAdressen.length]);

  // Lexmond (01-12-2026): adressen die van de lijst af zijn, weghalen; Kortenhoevendijk 59 heet Kortenhoevenseweg 59.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const bestaatNiet = (a: GasAdres) => BODEM_BESTAAT_NIET.some(([p, st, nr]) => a.projectId === p && a.straat.trim().toLowerCase() === st && `${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, "").toLowerCase() === nr);
    const weg = gasAdressen.filter((a) => BODEM_VERWIJDERD.includes(a.id) || bestaatNiet(a)).map((a) => a.id);
    const tv = (a: GasAdres) => BODEM_TOEVOEGING_CORRECTIE[a.id] !== undefined && a.toevoeging !== BODEM_TOEVOEGING_CORRECTIE[a.id];
    const fout = gasAdressen.filter((a) => (BODEM_STRAAT_CORRECTIE[a.id] && a.straat !== BODEM_STRAAT_CORRECTIE[a.id]) || tv(a));
    if (!weg.length && !fout.length) return;
    const nu = new Date().toISOString();
    setGasAdressen((prev) => prev.filter((a) => !weg.includes(a.id)).map((a) => ((BODEM_STRAAT_CORRECTIE[a.id] && a.straat !== BODEM_STRAAT_CORRECTIE[a.id]) || tv(a) ? { ...a, straat: BODEM_STRAAT_CORRECTIE[a.id] ?? a.straat, toevoeging: BODEM_TOEVOEGING_CORRECTIE[a.id] ?? a.toevoeging, bijgewerktOp: nu } : a)));
    if (weg.length) tomb("gasAdressen", ...weg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, gasAdressen]);

  // Adressen naar de map van een andere plaats verplaatsen (status, brief en notities blijven behouden).
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const doel = (a: GasAdres) => BODEM_VERPLAATST.find(([p, st, nr]) => a.projectId === p && a.straat.trim().toLowerCase() === st && `${a.huisnummer}${a.toevoeging}`.replace(/\s+/g, "").toLowerCase() === nr)?.[3];
    if (!gasAdressen.some((a) => doel(a))) return;
    const nu = new Date().toISOString();
    setGasAdressen((prev) => prev.map((a) => { const pl = doel(a); return pl ? { ...a, projectId: `bodem:${normPlaats(pl)}`, plaats: pl, volgorde: 999, bijgewerktOp: nu } : a; }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, gasAdressen]);

  // Losse adressen die later (weer) op een bodem-lijst zijn gekomen.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const weg = deletes["gasAdressen"] ?? {};
    const nieuw = BODEM_EXTRA.filter(([id]) => !weg[id] && !gasAdressen.some((a) => a.id === id));
    if (!nieuw.length) return;
    const t = "2026-12-01T00:00:00.000Z";
    setGasAdressen((prev) => [...prev, ...nieuw.filter(([id]) => !prev.some((a) => a.id === id)).map(([id, pl, straat, huisnummer, toevoeging, postcode, opmerking], i): GasAdres => ({
      id, projectId: `bodem:${normPlaats(pl)}`, volgorde: 1000 + i, straat, huisnummer, toevoeging, postcode, plaats: pl, status: "open", ...(opmerking ? { opmerking } : {}), bijgewerktOp: t,
    }))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, gasAdressen.length]);

  // Lexmond (30-11-2026): een eigen bodem-map, zodat de adreslijst er direct staat. Vast id, en pas na de
  // eerste volledige ophaal, zodat er geen tweede map ontstaat als een collega hem al heeft.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    if (schouwMappen.some((m) => m.soort === "bodem" && normPlaats(m.naam) === "lexmond")) return;
    if ((deletes["schouwMappen"] ?? {})["smap-bodem-lexmond"]) return;
    const nu = new Date().toISOString();
    setSchouwMappen((prev) => (prev.some((m) => m.id === "smap-bodem-lexmond") ? prev : [...prev, { id: "smap-bodem-lexmond", naam: "Lexmond", soort: "bodem", aangemaakt: nu, bijgewerktOp: nu }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwMappen.length]);

  // Berkel en Rodenrijs & Bleiswijk (14-12-2026): eigen bodem-map, zelfde aanpak als Lexmond.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    if (schouwMappen.some((m) => m.soort === "bodem" && (normPlaats(m.naam) === "berkel en rodenrijs & bleiswijk" || m.id === "smap-bodem-berkel"))) return;
    if ((deletes["schouwMappen"] ?? {})["smap-bodem-berkel"]) return;
    const nu = new Date().toISOString();
    setSchouwMappen((prev) => (prev.some((m) => m.id === "smap-bodem-berkel") ? prev : [...prev, { id: "smap-bodem-berkel", naam: "Berkel en Rodenrijs & Bleiswijk", soort: "bodem", aangemaakt: nu, bijgewerktOp: nu }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwMappen.length]);

  // Herstel (17-12-2026): de factuur van PD295533 (bodemonderzoek Vreeland) is per ongeluk verwijderd.
  // Staat de map nog op "gefactureerd" en is er geen factuur met dat PD-nummer, dan terug naar "te factureren".
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    if (facturen.some((f) => pdKaal(f.pdNummer) === "PD295533")) return;
    if (!schouwMappen.some((m) => m.boekhouding === "gefactureerd" && pdKaal(m.pdNummer) === "PD295533")) return;
    const nu = new Date().toISOString();
    setSchouwMappen((prev) => prev.map((m) => (m.boekhouding === "gefactureerd" && pdKaal(m.pdNummer) === "PD295533" ? { ...m, boekhouding: "te_factureren", gefactureerdOp: undefined, bijgewerktOp: nu } : m)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, facturen.length, schouwMappen]);

  // Loenersloot (15-12-2026): eigen bodem-map met 21 adressen uit de Stedin-lijst.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    if (schouwMappen.some((m) => m.soort === "bodem" && (normPlaats(m.naam) === "loenersloot" || m.id === "smap-bodem-loenersloot"))) return;
    if ((deletes["schouwMappen"] ?? {})["smap-bodem-loenersloot"]) return;
    const nu = new Date().toISOString();
    setSchouwMappen((prev) => (prev.some((m) => m.id === "smap-bodem-loenersloot") ? prev : [...prev, { id: "smap-bodem-loenersloot", naam: "Loenersloot", soort: "bodem", aangemaakt: nu, bijgewerktOp: nu }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwMappen.length]);

  // Hernoemd (14-12-2026): "Berkel en Rodenrijs" → "Berkel en Rodenrijs & Bleiswijk". Map, adressen
  // (met hun status) en eventuele afspraken gaan mee naar de nieuwe naam.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const OUD = "berkel en rodenrijs", NIEUW = "Berkel en Rodenrijs & Bleiswijk";
    const oudId = "bodem-berkel-en-rodenrijs-", nieuwId = "bodem-berkel-en-rodenrijs-bleiswijk-";
    const nu = new Date().toISOString();
    if (schouwMappen.some((m) => m.soort === "bodem" && normPlaats(m.naam) === OUD))
      setSchouwMappen((prev) => prev.map((m) => (m.soort === "bodem" && normPlaats(m.naam) === OUD ? { ...m, naam: NIEUW, bijgewerktOp: nu } : m)));
    if (schouwafspraken.some((a) => a.soort === "bodem" && normPlaats(a.plaats) === OUD))
      setSchouwafspraken((prev) => prev.map((a) => (a.soort === "bodem" && normPlaats(a.plaats) === OUD ? { ...a, plaats: NIEUW, bijgewerktOp: nu } : a)));
    const oude = gasAdressen.filter((a) => a.projectId === `bodem:${OUD}`);
    if (!oude.length) return;
    setGasAdressen((prev) => {
      let lijst = prev.filter((a) => a.projectId !== `bodem:${OUD}`);
      for (const a of oude) {
        const id = a.id.startsWith(oudId) ? nieuwId + a.id.slice(oudId.length) : a.id;
        const bestaand = lijst.find((x) => x.id === id);
        const verhuisd = { ...a, id, projectId: `bodem:${normPlaats(NIEUW)}`, plaats: NIEUW, bijgewerktOp: nu };
        // Een open seed-adres op de nieuwe plek krijgt de status die al op de oude plek was ingevuld.
        lijst = bestaand ? lijst.map((x) => (x.id === id && (x.status === "open" || (a.bijgewerktOp ?? "") > (x.bijgewerktOp ?? "")) ? verhuisd : x)) : [...lijst, verhuisd];
      }
      return lijst;
    });
    tomb("gasAdressen", ...oude.map((a) => a.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, gasAdressen, schouwMappen.length, schouwafspraken.length]);

  // Vangnet PD-nummer en opmerkingen bodem-mappen (04-12-2026). Elk toestel onthoudt lokaal wat het ooit
  // aan PD-nummer en opmerkingen per plaats heeft gezien. Valt er na het ophalen iets weg (een ander toestel
  // schreef een oudere kopie terug), dan zet dit toestel het terug. Bewust verwijderde opmerkingen
  // (opmerkingenWeg) en een bewust gewijzigd PD-nummer (nieuwere pdOp) worden gerespecteerd.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    let veilig: BodemVeilig = {};
    try { veilig = JSON.parse(localStorage.getItem(BODEM_VEILIG) || "{}"); } catch { /* */ }
    // Eenmalig: de opmerkingen uit de bewaarde stash van 03-12 ook meenemen.
    try {
      const stash = JSON.parse(localStorage.getItem(OPM_STASH) || "{}") as Record<string, { naam: string; opmerkingen: ProjectOpmerking[] }>;
      for (const [k, v] of Object.entries(stash)) { const e = veilig[k] ?? { naam: v.naam, opm: {}, weg: [] }; for (const o of v.opmerkingen ?? []) if (!e.opm[o.id]) e.opm[o.id] = o; veilig[k] = e; }
    } catch { /* */ }
    // 1) Bijwerken met wat er nu staat
    for (const m of schouwMappen) {
      if (m.soort !== "bodem") continue;
      const k = normPlaats(m.naam);
      const e = veilig[k] ?? { naam: m.naam, opm: {}, weg: [] };
      e.weg = [...new Set([...e.weg, ...(m.opmerkingenWeg ?? [])])];
      for (const o of m.opmerkingen ?? []) if (!e.weg.includes(o.id) && (!e.opm[o.id] || (o.bewerktOp ?? "") >= (e.opm[o.id].bewerktOp ?? ""))) e.opm[o.id] = o;
      for (const id of e.weg) delete e.opm[id];
      const mOp = m.pdOp ?? "";
      if (mOp > (e.pdOp ?? "") || (!e.pd && !e.pdOp && m.pdNummer)) { e.pd = m.pdNummer; e.pdOp = m.pdOp; }
      veilig[k] = e;
    }
    try { localStorage.setItem(BODEM_VEILIG, JSON.stringify(veilig)); } catch { /* */ }
    // 2) Terugzetten wat ontbreekt — pas na de eerste volledige ophaal
    if (supabaseAan && sbSessie && !syncKlaar) return;
    const nu = new Date().toISOString();
    const patch = new Map<string, Partial<SchouwMap>>();
    for (const m of schouwMappen) {
      if (m.soort !== "bodem") continue;
      const e = veilig[normPlaats(m.naam)];
      if (!e) continue;
      const bekend = new Set((m.opmerkingen ?? []).map((o) => o.id));
      const missend = Object.values(e.opm).filter((o) => !bekend.has(o.id) && !(m.opmerkingenWeg ?? []).includes(o.id));
      const p: Partial<SchouwMap> = {};
      // Een oudere tekst van een bewerkte opmerking (teruggeschreven door een ander toestel) vervangen.
      const verouderd = (m.opmerkingen ?? []).some((o) => e.opm[o.id] && (e.opm[o.id].bewerktOp ?? "") > (o.bewerktOp ?? ""));
      if (missend.length || verouderd) p.opmerkingen = [...(m.opmerkingen ?? []).map((o) => (e.opm[o.id] && (e.opm[o.id].bewerktOp ?? "") > (o.bewerktOp ?? "") ? e.opm[o.id] : o)), ...missend].sort((a, b) => (a.op ?? "").localeCompare(b.op ?? ""));
      if (e.pd && e.pd !== m.pdNummer && (!m.pdOp || (e.pdOp ?? "") > m.pdOp)) { p.pdNummer = e.pd; if (e.pdOp) p.pdOp = e.pdOp; }
      if (Object.keys(p).length) patch.set(m.id, p);
    }
    if (patch.size) setSchouwMappen((prev) => prev.map((m) => (patch.has(m.id) ? { ...m, ...patch.get(m.id), bijgewerktOp: nu } : m)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, schouwMappen]);

  // Herstel opmerkingen bodem-mappen (03-12-2026). Het automatisch samenvoegen van dubbele bodem-mappen
  // (V20.91) kon op twee toestellen tegelijk elk een andere map weggooien, waardoor de opmerkingen van
  // Lexmond verdwenen. Dat samenvoegen is eruit. Elk toestel dat de opmerkingen nog lokaal had (bewaard bij
  // het opstarten, vóór de ophaal), zet ze één keer terug op de map van die plaats; ontbreekt de map, dan
  // komt er een nieuwe. Alleen opmerkingen die er nog niet staan (op id), dus nooit dubbel.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const VLAG = "wire.opmHerstel-20261203";
    let stash: Record<string, { naam: string; opmerkingen: ProjectOpmerking[] }> = {};
    try { if (localStorage.getItem(VLAG)) return; stash = JSON.parse(localStorage.getItem(OPM_STASH) || "{}"); } catch { return; }
    const nu = new Date().toISOString();
    let veranderd = false;
    let lijst = [...schouwMappen];
    for (const [sleutel, { naam, opmerkingen }] of Object.entries(stash)) {
      if (!opmerkingen?.length) continue;
      const mappen = lijst.filter((m) => m.soort === "bodem" && normPlaats(m.naam) === sleutel);
      const bekend = new Set(mappen.flatMap((m) => (m.opmerkingen ?? []).map((o) => o.id)));
      const missend = opmerkingen.filter((o) => !bekend.has(o.id));
      if (!missend.length) continue;
      veranderd = true;
      if (!mappen.length) { lijst = [...lijst, { id: `smap-herstel-${sleutel.replace(/[^a-z0-9]+/g, "-")}`, naam, soort: "bodem", aangemaakt: nu, bijgewerktOp: nu, opmerkingen: missend }]; continue; }
      const ids = new Set(mappen.map((m) => m.id));
      lijst = lijst.map((m) => (ids.has(m.id) ? { ...m, opmerkingen: [...(m.opmerkingen ?? []), ...missend.filter((o) => !(m.opmerkingen ?? []).some((x) => x.id === o.id))], bijgewerktOp: nu } : m));
    }
    try { localStorage.setItem(VLAG, nu); } catch { /* */ }
    if (veranderd) setSchouwMappen(lijst);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar]);

  // Schouwafspraken Den Haag is gesplitst (23-11-2026): de bestaande map heet nu "Den Haag Patrick" (met al
  // zijn afspraken) en er is een tweede map "Den Haag Anthony" in precies dezelfde opzet (zelfde planning en
  // tijdvakken, zonder afspraken). Draait opnieuw zodra er ergens weer een losse "Den Haag" opduikt (bv. van
  // een apparaat met een oude versie), zodat alles netjes onder Patrick blijft. De nieuwe map heeft een vast
  // id, zodat meerdere apparaten geen dubbele map maken.
  useEffect(() => {
    if (!hydrated || DEMO) return;
    const isDH = (n?: string) => (n ?? "").trim().replace(/\s+/g, " ").toLowerCase() === "den haag";
    const oud = schouwMappen.find((m) => m.soort !== "bodem" && isDH(m.naam));
    const losseAfspraken = schouwafspraken.some((a) => a.soort !== "bodem" && isDH(a.plaats));
    if (!oud && !losseAfspraken) return;
    const nu = new Date().toISOString();
    if (losseAfspraken) setSchouwafspraken((prev) => prev.map((a) => (a.soort !== "bodem" && isDH(a.plaats) ? { ...a, plaats: "Den Haag (1) Patrick" } : a)));
    if (oud) {
      const heeftPatrick = schouwMappen.some((m) => m.soort !== "bodem" && ["den haag patrick", "den haag (1) patrick"].includes(m.naam.trim().toLowerCase()));
      const heeftAnthony = schouwMappen.some((m) => m.soort !== "bodem" && ["den haag anthony", "den haag (2) anthony"].includes(m.naam.trim().toLowerCase()));
      setSchouwMappen((prev) => {
        let lijst = heeftPatrick ? prev.filter((m) => m.id !== oud.id) : prev.map((m) => (m.id === oud.id ? { ...m, naam: "Den Haag (1) Patrick", bijgewerktOp: nu } : m));
        if (!heeftAnthony) {
          const { id: _id, naam: _naam, aangemaakt: _a, bijgewerktOp: _b, pdNummer: _pd, boekhouding: _bk, afgerondOp: _ao, gefactureerdOp: _go, ...opzet } = oud;
          lijst = [...lijst, { ...opzet, id: "smap-den-haag-anthony", naam: "Den Haag (2) Anthony", aangemaakt: nu, bijgewerktOp: nu }];
        }
        return lijst;
      });
      if (heeftPatrick) tomb("schouwMappen", oud.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, schouwMappen, schouwafspraken]);

  // De bodemonderzoek-opdrachten uit de vorige opzet zijn op verzoek van de eigenaar weggehaald
  // (19-11-2026); bodemonderzoeken lopen nu via dezelfde planning als Schouwafspraken.
  useEffect(() => {
    if (!hydrated || DEMO || tauwOpdrachten.length === 0) return;
    for (const o of tauwOpdrachten) deleteTauw(o.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, tauwOpdrachten.length]);
  // Ook Oesterbank 19 is op verzoek van de eigenaar uit Saneren gehaald (11-11-2026).
  const WEG_UIT_SANEREN = /riedermorgen|oesterbank\s*19(?!\d)/i;
  useEffect(() => {
    if (!hydrated || DEMO) return;
    for (const s of saneringen) {
      const enigAdres = s.adressen?.length === 1 ? `${s.adressen[0].straat} ${s.adressen[0].huisnummer}` : "";
      // Ook eerder "verwijderde" projecten (de oude prullenbak) gaan nu echt uit de database (07-12-2026).
      if (s.verwijderd || WEG_UIT_SANEREN.test(`${s.naam} ${s.regio} ${enigAdres}`)) deleteSanering(s.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, saneringen]);
  useEffect(() => {
    if (!hydrated || DEMO) return;
    for (const c of saneerChecklists) if (WEG_UIT_SANEREN.test(Object.values(c.velden ?? {}).join(" "))) deleteSaneerChecklist(c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, saneerChecklists]);
  // Drie voorbeeldchecklists "Checklist Consument Saneren" (18-12-2026, fictief). Wat iemand weggooit komt niet terug.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const weg = deletes["saneerChecklists"] ?? {};
    const ontbreekt = SANEER_CHECKLIST_VOORBEELDEN.filter((c) => !weg[c.id] && !saneerChecklists.some((x) => x.id === c.id));
    if (ontbreekt.length) setSaneerChecklists((prev) => [...prev, ...ontbreekt.filter((c) => !prev.some((x) => x.id === c.id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, saneerChecklists]);
  // Saneerdossiers staan op de server: een eigenaar/beheerder ruimt ze daar op (één keer per sessie).
  useEffect(() => {
    if (!supabaseAan || !currentUser || !["eigenaar", "beheer", "hr"].includes(currentUser.rol)) return;
    try { if (sessionStorage.getItem("wire.opruim.saneren2")) return; sessionStorage.setItem("wire.opruim.saneren2", "1"); } catch { /* geen opslag: gewoon proberen */ }
    void (async () => {
      const { haalDossiers, verwijderDossier } = await import("../lib/saneerflow");
      for (const d of await haalDossiers()) {
        if (WEG_UIT_SANEREN.test(`${d.gebouw} ${d.omschrijving} ${d.pd_nummer}`)) await verwijderDossier(d.pd_nummer);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  // Gasleidingen Nieuw-Lekkerland (21-12-2026): eenmalig de lijst van de opdrachtgever verwerken.
  // 1) De 25 adressen die nog ontbraken erbij (714 → 739), elk in zijn eigen straat.
  // 2) "Veenweideweg 10 / 8" was bij het inlezen verkeerd geknipt: dat is Veenweideweg 108.
  // 3) Alle adressen met isolatie ("Ja, aangebracht" / "Ja, reeds aanwezig") op Isolatie (rood).
  //    Een adres dat al is afgesproken laten we staan, met een opmerking erbij.
  // Het project krijgt een stempel, zodat dit op geen enkel apparaat nog eens gebeurt (ook niet als
  // iemand later een isolatie weer open zet).
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const p = gasProjecten.find((x) => x.naam.toLowerCase().replace(/[^a-z]/g, "") === "nieuwlekkerland" && !x.gearchiveerd);
    if (!p || p.isolatieImport) return;
    const eigen = gasAdressen.filter((a) => a.projectId === p.id);
    if (eigen.length < 700) return; // de lijst is (nog) niet volledig binnen: niets doen
    const sleutel = (straat: string, nr: string, toev: string) => `${straat.toLowerCase()}|${nr}|${toev.toUpperCase()}`;
    const iso = new Set(NL_ISOLATIE);
    const weg = deletes["gasAdressen"] ?? {};
    const nu = new Date().toISOString();
    const bekend = new Set(eigen.map((a) => sleutel(a.straat, a.huisnummer, a.toevoeging)));
    let volg = Math.max(0, ...eigen.map((a) => a.volgorde || 0));
    const nieuw: GasAdres[] = NL_NIEUW
      .filter(([straat, nr, toev]) => !bekend.has(sleutel(straat, nr, toev)))
      .map(([straat, nr, toev, postcode, isolatie]) => ({
        id: `gas-nl-${straat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${nr}${toev.toLowerCase()}`,
        projectId: p.id, volgorde: ++volg, straat, huisnummer: nr, toevoeging: toev, postcode, plaats: "Nieuw-Lekkerland",
        status: isolatie ? "weigert" as const : "open" as const, bijgewerktOp: nu,
      }))
      .filter((a) => !weg[a.id]);
    setGasAdressen((prev) => [
      ...prev.map((a) => {
        if (a.projectId !== p.id) return a;
        let b = a;
        if (b.straat === "Veenweideweg 10" && b.huisnummer === "8") b = { ...b, straat: "Veenweideweg", huisnummer: "108", bijgewerktOp: nu };
        if (iso.has(sleutel(a.straat, a.huisnummer, a.toevoeging))) {
          if (b.status === "afgesproken") {
            if (!/isolatie/i.test(b.opmerking ?? "")) b = { ...b, opmerking: [b.opmerking, "LET OP: isolatie aangebracht (lijst opdrachtgever)"].filter(Boolean).join(" · "), bijgewerktOp: nu };
          } else if (b.status !== "weigert") {
            b = { ...b, status: "weigert", datum: undefined, blok: undefined, bijgewerktOp: nu };
          }
        }
        return b;
      }),
      ...nieuw.filter((n) => !prev.some((x) => x.id === n.id)),
    ]);
    setGasProjecten((prev) => prev.map((x) => (x.id === p.id ? { ...x, isolatieImport: nu, bijgewerktOp: nu } : x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, gasProjecten, gasAdressen]);

  // Gasleidingen Nieuw-Lekkerland (21-12-2026): eenmalig alle afspraken uit "Planning gasleidingen wk 40
  // t/m wk 2" erin zetten — datum, ochtend/middag, telefoonnummer en de opmerkingen uit de controle.
  // Een adres dat (nog) niet in het project staat, komt erbij. Draait pas na de isolatie-import, zodat
  // die een afgesproken adres niet meer terugzet.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const p = gasProjecten.find((x) => x.naam.toLowerCase().replace(/[^a-z]/g, "") === "nieuwlekkerland" && !x.gearchiveerd);
    if (!p || !p.isolatieImport || p.planningImport) return;
    const eigen = gasAdressen.filter((a) => a.projectId === p.id);
    if (eigen.length < 700) return;
    const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    const sleutel = (straat: string, nr: string, toev: string) => `${norm(straat)}|${norm(nr)}${norm(toev)}`;
    const nu = new Date().toISOString();
    const plan = new Map(NL_PLANNING.map((r) => [sleutel(r[0], r[1], ""), r]));
    const gevonden = new Set<string>();
    const zet = (a: GasAdres, r: (typeof NL_PLANNING)[number]): GasAdres => {
      const [, , datum, blok, tijd, tel, opm] = r;
      // Stond hij op Isolatie, dan blijft dat zichtbaar als opmerking.
      const notitie = [tijd && tijd !== "8.00" && tijd !== "12.00" ? `om ${tijd} uur` : "", a.status === "weigert" ? "Isolatie volgens lijst opdrachtgever" : "", opm].filter(Boolean).join(" · ");
      const opmerking = notitie && !(a.opmerking ?? "").includes(notitie) ? [a.opmerking, notitie].filter(Boolean).join(" · ") : a.opmerking;
      return { ...a, status: "afgesproken", datum, blok, via: "telefoon", telefoon: tel || a.telefoon, opmerking, afgesprokenOp: a.afgesprokenOp ?? nu, bijgewerktOp: nu };
    };
    const bijgewerkt = gasAdressen.map((a) => {
      if (a.projectId !== p.id) return a;
      const k = sleutel(a.straat, a.huisnummer, a.toevoeging);
      const r = plan.get(k);
      if (!r) return a;
      gevonden.add(k);
      return zet(a, r);
    });
    let volg = Math.max(0, ...eigen.map((a) => a.volgorde || 0));
    const weg = deletes["gasAdressen"] ?? {};
    const nieuw: GasAdres[] = [...plan.entries()].filter(([k]) => !gevonden.has(k)).map(([, r]) => zet({
      id: `gas-nl-${r[0].toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${r[1]}`,
      projectId: p.id, volgorde: ++volg, straat: r[0], huisnummer: r[1], toevoeging: "", postcode: "", plaats: "Nieuw-Lekkerland", status: "open",
    }, r)).filter((a) => !weg[a.id] && !gasAdressen.some((x) => x.id === a.id));
    setGasAdressen([...bijgewerkt, ...nieuw]);
    setGasProjecten((prev) => prev.map((x) => (x.id === p.id ? { ...x, planningImport: nu, bijgewerktOp: nu } : x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, gasProjecten, gasAdressen]);

  // Herstel Nieuw-Lekkerland (21-12-2026, op verzoek van Tijn): de isolatielijst is leidend voor het aantal
  // isolatie — alle 209 adressen weer op Isolatie, ook als ze in de planning stonden (die afspraak blijft
  // als opmerking staan). De adressen "gedaan t/m week 50" zijn afgesproken. En alles wat afgesproken is,
  // staat ook op "brief bezorgd".
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const p = gasProjecten.find((x) => x.naam.toLowerCase().replace(/[^a-z]/g, "") === "nieuwlekkerland" && !x.gearchiveerd);
    if (!p || !p.planningImport || p.planningHerstel) return;
    const iso = new Set(NL_ISOLATIE);
    const isoSleutel = (a: GasAdres) => `${a.straat.toLowerCase()}|${a.huisnummer}|${a.toevoeging.toUpperCase()}`;
    const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    const gedaan = new Set(Object.entries(NL_GEDAAN_WK50).flatMap(([straat, nrs]) => nrs.map((n) => `${norm(straat)}|${n}`)));
    const nu = new Date().toISOString();
    const dagNL = (d: string) => d.split("-").reverse().join("-");
    setGasAdressen((prev) => prev.map((a) => {
      if (a.projectId !== p.id) return a;
      let b = a;
      if (iso.has(isoSleutel(a))) {
        if (b.status !== "weigert") {
          const was = b.status === "afgesproken" && b.datum ? `Stond gepland: ${dagNL(b.datum)} ${b.blok === "middag" ? "middag" : "ochtend"}` : "";
          const opm = [(b.opmerking ?? "").split(" · ").filter((x) => x && x !== "Isolatie volgens lijst opdrachtgever").join(" · "), was].filter(Boolean).join(" · ");
          b = { ...b, status: "weigert", datum: undefined, blok: undefined, opmerking: opm || undefined, bijgewerktOp: nu };
        }
      } else if (gedaan.has(`${norm(a.straat)}|${norm(a.huisnummer)}${norm(a.toevoeging)}`) && b.status !== "afgesproken") {
        b = { ...b, status: "afgesproken", afgesprokenOp: b.afgesprokenOp ?? nu, bijgewerktOp: nu };
      }
      if (b.status === "afgesproken" && !b.briefOp) b = { ...b, briefOp: nu, bijgewerktOp: nu };
      return b;
    }));
    setGasProjecten((prev) => prev.map((x) => (x.id === p.id ? { ...x, planningHerstel: nu, bijgewerktOp: nu } : x)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, gasProjecten, gasAdressen]);

  // Straatnaam goed schrijven (21-12-2026): "Dirk Iii Straat" → "Dirk III Straat". Zet alleen iets om als
  // het nog fout staat, dus dit kan gewoon blijven draaien.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const fout = (t: string) => /^dirk\s*iii[\s-]*straat$/i.test(t.trim()) && t !== "Dirk III Straat";
    if (!gasAdressen.some((a) => fout(a.straat))) return;
    const nu = new Date().toISOString();
    setGasAdressen((prev) => prev.map((a) => (fout(a.straat) ? { ...a, straat: "Dirk III Straat", bijgewerktOp: nu } : a)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, gasAdressen]);

  // Nieuwe veelgestelde vragen (22-12-2026) één keer toevoegen aan de kennisbank. Wat al bestaat of
  // bewust verwijderd is, komt niet terug; bestaande artikelen krijgen hun extra onderwerpen.
  useEffect(() => {
    if (!hydrated || DEMO || (supabaseAan && sbSessie && !syncKlaar)) return;
    const weg = deletesRef.current["kennis"] ?? {};
    const ontbreekt = KENNIS_FAQ_2212.filter((a) => !weg[a.id] && !kennis.some((k) => k.id === a.id));
    const zonderOnderwerp = KENNIS_FAQ_2212.filter((a) => kennis.some((k) => k.id === a.id && !k.ookIn));
    if (!ontbreekt.length && !zonderOnderwerp.length) return;
    setKennis((prev) => [
      ...ontbreekt.filter((a) => !prev.some((k) => k.id === a.id)),
      ...prev.map((k) => { const n = KENNIS_FAQ_2212.find((a) => a.id === k.id); return n && !k.ookIn ? { ...k, ookIn: n.ookIn } : k; }),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, sbSessie, syncKlaar, kennis]);

  const addBuurtaanpak: AppState["addBuurtaanpak"] = (b) => {
    const id = nextId("ba");
    setBuurtaanpak((prev) => [{ ...b, id }, ...prev]);
    return id;
  };
  const updateBuurtaanpak: AppState["updateBuurtaanpak"] = (id, patch) =>
    setBuurtaanpak((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const deleteBuurtaanpak: AppState["deleteBuurtaanpak"] = (id) => {
    setBuurtaanpak((prev) => prev.filter((b) => b.id !== id));
    tomb("buurtaanpak", id);
  };
  const addTauw: AppState["addTauw"] = (t) => {
    const id = nextId("tauw");
    setTauwOpdrachten((prev) => [{ ...t, id }, ...prev]);
    return id;
  };
  const updateTauw: AppState["updateTauw"] = (id, patch) =>
    setTauwOpdrachten((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const deleteTauw: AppState["deleteTauw"] = (id) => {
    setTauwOpdrachten((prev) => prev.filter((t) => t.id !== id));
    tomb("tauw", id);
  };
  const updateTauwStap: AppState["updateTauwStap"] = (id, key, patch) =>
    setTauwOpdrachten((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nu = new Date().toISOString();
        // Upsert: voeg de stap toe als die (bij oudere opdrachten) nog niet bestaat, zodat de actie niet stil verloren gaat.
        if (t.stappen.some((st) => st.key === key)) {
          return { ...t, stappen: t.stappen.map((st) => (st.key === key ? { ...st, ...patch, bijgewerkt: nu } : st)) };
        }
        const nieuw: FlowStap = { key, status: "open", notitie: "", ...patch, bijgewerkt: nu };
        return { ...t, stappen: [...t.stappen, nieuw] };
      })
    );

  const addVoorschouw: AppState["addVoorschouw"] = (v) => {
    const id = nextId("vs");
    setVoorschouwen((prev) => [{ ...v, id }, ...prev]);
    return id;
  };

  const updateVoorschouw: AppState["updateVoorschouw"] = (id, patch) =>
    setVoorschouwen((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));

  const deleteVoorschouw: AppState["deleteVoorschouw"] = (id) => {
    setVoorschouwen((prev) => prev.filter((v) => v.id !== id));
    tomb("voorschouwen", id);
  };
  const addVoorschouwMap: AppState["addVoorschouwMap"] = (naam) => {
    const id = nextId("vmap");
    const nu = new Date().toISOString();
    setVoorschouwMappen((prev) => {
      const maxVolgorde = prev.reduce((m, x) => Math.max(m, x.volgorde ?? -1), -1);
      return [...prev, { id, naam: naam.trim() || "Nieuwe map", volgorde: maxVolgorde + 1, aangemaakt: nu, bijgewerktOp: nu }];
    });
    return id;
  };
  // bijgewerktOp bij ELKE wijziging meestempelen: zo wint deze wijziging (archiveren, hernoemen, toewijzen)
  // bij het samenvoegen van een ietsje oudere versie op de centrale database. Zie mergeCollection.
  const updateVoorschouwMap: AppState["updateVoorschouwMap"] = (id, patch) =>
    setVoorschouwMappen((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch, naam: (patch.naam ?? m.naam).trim() || m.naam, bijgewerktOp: new Date().toISOString() } : m)));
  const deleteVoorschouwMap: AppState["deleteVoorschouwMap"] = (id) => {
    setVoorschouwMappen((prev) => prev.filter((m) => m.id !== id));
    tomb("voorschouwMappen", id);
    // Adressen in deze map losmaken (de voorschouwen zelf blijven bestaan).
    setVoorschouwen((prev) => prev.map((v) => (v.mapId === id ? { ...v, mapId: undefined } : v)));
  };

  const addMededeling: AppState["addMededeling"] = (m) => {
    const id = nextId("med");
    setMededelingen((prev) => [{ ...m, id, aangemaakt: new Date().toISOString(), gezienDoor: [] }, ...prev]);
    return id;
  };
  const deleteMededeling: AppState["deleteMededeling"] = (id) => {
    setMededelingen((prev) => prev.filter((m) => m.id !== id));
    tomb("mededelingen", id);
  };
  const toggleMededelingGezien: AppState["toggleMededelingGezien"] = (id, userId) =>
    setMededelingen((prev) => prev.map((m) => (m.id === id ? { ...m, gezienDoor: m.gezienDoor.includes(userId) ? m.gezienDoor.filter((u) => u !== userId) : [...m.gezienDoor, userId] } : m)));
  const toggleMededelingPin: AppState["toggleMededelingPin"] = (id) =>
    setMededelingen((prev) => prev.map((m) => (m.id === id ? { ...m, vastgepind: !m.vastgepind } : m)));

  const addRonde: AppState["addRonde"] = (r) => {
    const id = nextId("r");
    setRondes((prev) => [{ ...r, id, bijgewerktOp: new Date().toISOString() }, ...prev]);
    return id;
  };

  // Bij het opslaan van adressen stempelen we het moment waarop een brief "Gegooid" wordt, zodat het
  // dashboard per maand kan tellen. Gaat hij terug naar een andere status, dan vervalt de stempel.
  const updateRonde: AppState["updateRonde"] = (id, patch) =>
    setRondes((prev) => prev.map((r) => {
      if (r.id !== id) return r;
      const nu = new Date().toISOString();
      if (!patch.adressen) return { ...r, ...patch, bijgewerktOp: nu };
      const oud = new Map(r.adressen.map((a) => [a.id, a]));
      const adressen = patch.adressen.map((a) => {
        if (a.status !== "Gegooid") return a.gegooidOp ? { ...a, gegooidOp: undefined, gegooidDoor: undefined } : a;
        if (a.gegooidOp) return a;
        // Wie hem gooit, staat erbij: zo zie je bij meerdere medewerkers in één opdracht wie wat deed.
        const was = oud.get(a.id);
        return was?.status === "Gegooid" ? { ...a, gegooidOp: was.gegooidOp, gegooidDoor: was.gegooidDoor } : { ...a, gegooidOp: nu, gegooidDoor: currentUserIdRef.current };
      });
      return { ...r, ...patch, adressen, bijgewerktOp: nu };
    }));

  const deleteRonde: AppState["deleteRonde"] = (id) => {
    setRondes((prev) => prev.filter((r) => r.id !== id));
    tomb("rondes", id);
  };

  const addAfspraak: AppState["addAfspraak"] = (a) => {
    const id = nextId("af");
    setAfspraken((prev) => [...prev, { ...a, id }]);
    return id;
  };

  const updateAfspraak: AppState["updateAfspraak"] = (id, patch) =>
    setAfspraken((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  const deleteAfspraak: AppState["deleteAfspraak"] = (id) => {
    setAfspraken((prev) => prev.filter((a) => a.id !== id));
    tomb("afspraken", id);
  };

  const addFactuur: AppState["addFactuur"] = (f) => {
    const id = nextId("f");
    setFacturen((prev) => [{ ...f, id }, ...prev]);
    return id;
  };

  const updateFactuur: AppState["updateFactuur"] = (id, patch) =>
    setFacturen((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  // Factuur verwijderd (17-12-2026): het werk met hetzelfde PD-nummer dat door deze factuur op "gefactureerd"
  // stond, komt weer bij "te factureren" — tenzij er nog een andere factuur met dat PD-nummer is.
  const pdKaal = (v?: string) => (v ?? "").replace(/\s+/g, "").toUpperCase();
  const deleteFactuur: AppState["deleteFactuur"] = (id) => {
    const weg = facturen.find((f) => f.id === id);
    setFacturen((prev) => prev.filter((f) => f.id !== id));
    tomb("facturen", id);
    const pd = pdKaal(weg?.pdNummer);
    if (!pd || facturen.some((f) => f.id !== id && pdKaal(f.pdNummer) === pd)) return;
    const nu = new Date().toISOString();
    const terug = { boekhouding: "te_factureren" as const, gefactureerdOp: undefined, bijgewerktOp: nu };
    setSchouwMappen((prev) => prev.map((m) => (m.boekhouding === "gefactureerd" && pdKaal(m.pdNummer) === pd ? { ...m, ...terug } : m)));
    setRondes((prev) => prev.map((x) => (x.boekhouding === "gefactureerd" && pdKaal(x.pdNummer) === pd ? { ...x, ...terug } : x)));
    setBuurtaanpak((prev) => prev.map((x) => (x.boekhouding === "gefactureerd" && pdKaal(x.pdNummer) === pd ? { ...x, ...terug } : x)));
  };

  const addOpdrachtgever: AppState["addOpdrachtgever"] = (o) => {
    const id = nextId("og");
    setOpdrachtgevers((prev) => [...prev, { ...o, id }]);
    return id;
  };
  const updateOpdrachtgever: AppState["updateOpdrachtgever"] = (id, patch) =>
    setOpdrachtgevers((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  // Idempotente bulk-toevoeging: voegt alleen opdrachtgevers toe waarvan het id nog niet bestaat.
  // Zo kan de standaardlijst veilig (her)geïmporteerd worden zonder dubbelingen of overschrijvingen.
  const voegOpdrachtgeversToe: AppState["voegOpdrachtgeversToe"] = (lijst) => {
    let toegevoegd = 0;
    setOpdrachtgevers((prev) => {
      const bestaat = new Set(prev.map((o) => o.id));
      const nieuw = lijst.filter((o) => !bestaat.has(o.id));
      toegevoegd = nieuw.length;
      return nieuw.length ? [...prev, ...nieuw] : prev;
    });
    return toegevoegd;
  };
  const deleteOpdrachtgever: AppState["deleteOpdrachtgever"] = (id) => {
    setOpdrachtgevers((prev) => prev.filter((o) => o.id !== id));
    tomb("opdrachtgevers", id);
  };

  const updateBedrijf: AppState["updateBedrijf"] = (patch) =>
    setBedrijf((prev) => ({ ...prev, ...patch }));

  const addLoonstrook: AppState["addLoonstrook"] = (l) => {
    const id = nextId("ls");
    setLoonstroken((prev) => [{ ...l, id }, ...prev]);
    return id;
  };
  const updateLoonstrook: AppState["updateLoonstrook"] = (id, patch) =>
    setLoonstroken((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const deleteLoonstrook: AppState["deleteLoonstrook"] = (id) => {
    setLoonstroken((prev) => prev.filter((l) => l.id !== id));
    tomb("loonstroken", id);
  };

  const addBoete: AppState["addBoete"] = (b) => {
    const id = nextId("bo");
    setBoetes((prev) => [{ ...b, id }, ...prev]);
    return id;
  };
  const updateBoete: AppState["updateBoete"] = (id, patch) =>
    setBoetes((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const deleteBoete: AppState["deleteBoete"] = (id) => {
    setBoetes((prev) => prev.filter((b) => b.id !== id));
    tomb("boetes", id);
  };

  const updateComm: AppState["updateComm"] = (patch) =>
    setComm((prev) => ({ ...prev, ...patch }));

  const addVerlof: AppState["addVerlof"] = (vl) => {
    const id = nextId("vl");
    setVerlof((prev) => [{ ...vl, id }, ...prev]);
    return id;
  };
  const updateVerlof: AppState["updateVerlof"] = (id, patch) =>
    setVerlof((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteVerlof: AppState["deleteVerlof"] = (id) => {
    setVerlof((prev) => prev.filter((x) => x.id !== id));
    tomb("verlof", id);
  };

  const addSchouw: AppState["addSchouw"] = (s) => {
    const id = nextId("sa");
    setSchouwafspraken((prev) => [{ ...s, id, aangemaakt: new Date().toISOString(), aangemaaktDoor: s.aangemaaktDoor ?? currentUserIdRef.current }, ...prev]);
    return id;
  };
  const updateSchouw: AppState["updateSchouw"] = (id, patch) =>
    setSchouwafspraken((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const addSchouwMap: AppState["addSchouwMap"] = (naam, soort) => {
    const id = nextId("smap");
    const nu = new Date().toISOString();
    setSchouwMappen((prev) => [...prev, { id, naam: naam.trim() || "Nieuwe map", aangemaakt: nu, bijgewerktOp: nu, ...(soort ? { soort } : {}) }]);
    return id;
  };
  // bijgewerktOp bij ELKE wijziging meestempelen, zodat deze wijziging wint bij het samenvoegen op de centrale database.
  const updateSchouwMap: AppState["updateSchouwMap"] = (id, patch) =>
    setSchouwMappen((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch, bijgewerktOp: new Date().toISOString() } : m)));
  const deleteSchouwMap: AppState["deleteSchouwMap"] = (id) => {
    setSchouwMappen((prev) => prev.filter((m) => m.id !== id));
    tomb("schouwMappen", id);
  };
  // Gasleidingen: project + adressen als losse records, zodat collega's tegelijk kunnen afvinken
  // zonder elkaars werk te overschrijven (samenvoegen gaat per adres, nieuwste bijgewerktOp wint).
  const addGasProject: AppState["addGasProject"] = (p, adressen) => {
    const id = nextId("gas");
    const nu = new Date().toISOString();
    setGasProjecten((prev) => [...prev, { ...p, id, aangemaakt: nu, bijgewerktOp: nu }]);
    setGasAdressen((prev) => [...prev, ...adressen.map((a, i) => ({ ...a, id: `${id}-a${i + 1}`, projectId: id, bijgewerktOp: nu }))]);
    return id;
  };
  const updateGasProject: AppState["updateGasProject"] = (id, patch) =>
    setGasProjecten((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch, bijgewerktOp: new Date().toISOString() } : p)));
  const deleteGasProject: AppState["deleteGasProject"] = (id) => {
    const weg = gasAdressen.filter((a) => a.projectId === id).map((a) => a.id);
    setGasProjecten((prev) => prev.filter((p) => p.id !== id));
    setGasAdressen((prev) => prev.filter((a) => a.projectId !== id));
    tomb("gasProjecten", id);
    if (weg.length) tomb("gasAdressen", ...weg);
  };
  const updateGasAdressen: AppState["updateGasAdressen"] = (ids, patch) => {
    const set = new Set(ids);
    const nu = new Date().toISOString();
    // Afgesproken betekent ook: de brief is bezorgd (21-12-2026).
    setGasAdressen((prev) => prev.map((a) => {
      if (!set.has(a.id)) return a;
      const b = { ...a, ...(typeof patch === "function" ? patch(a) : patch), bijgewerktOp: nu };
      return b.status === "afgesproken" && !b.briefOp ? { ...b, briefOp: nu } : b;
    }));
  };
  // Los adres toevoegen (bijv. een bodemadres dat niet op de lijst stond en meteen weigert of vrij inplant).
  const addGasAdres: AppState["addGasAdres"] = (a) => {
    const id = nextId("ga");
    setGasAdressen((prev) => [...prev, { ...a, id, bijgewerktOp: new Date().toISOString() }]);
    return id;
  };
  const deleteSchouw: AppState["deleteSchouw"] = (id) => {
    setSchouwafspraken((prev) => prev.filter((x) => x.id !== id));
    tomb("schouwafspraken", id);
  };

  const addBlanco: AppState["addBlanco"] = (b) => {
    const id = nextId("bl");
    setBlancoBrieven((prev) => [{ ...b, id, aangemaakt: new Date().toISOString() }, ...prev]);
    return id;
  };
  const updateBlanco: AppState["updateBlanco"] = (id, patch) =>
    setBlancoBrieven((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteBlanco: AppState["deleteBlanco"] = (id) => {
    setBlancoBrieven((prev) => prev.filter((x) => x.id !== id));
    tomb("blancoBrieven", id);
  };

  const addSaneerChecklist: AppState["addSaneerChecklist"] = (c) => setSaneerChecklists((prev) => [...prev, c]);
  const updateSaneerChecklist: AppState["updateSaneerChecklist"] = (id, patch) =>
    setSaneerChecklists((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch, bijgewerktOp: new Date().toISOString() } : x)));
  const deleteSaneerChecklist: AppState["deleteSaneerChecklist"] = (id) => {
    setSaneerChecklists((prev) => prev.filter((x) => x.id !== id));
    tomb("saneerChecklists", id);
  };

  const addUren: AppState["addUren"] = (u) => {
    const id = nextId("ur");
    setUrenstaat((prev) => [{ ...u, id }, ...prev]);
    return id;
  };
  const updateUren: AppState["updateUren"] = (id, patch) =>
    setUrenstaat((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteUren: AppState["deleteUren"] = (id) => {
    setUrenstaat((prev) => prev.filter((x) => x.id !== id));
    tomb("urenstaat", id);
  };

  const addAgendaItem: AppState["addAgendaItem"] = (a) => {
    const id = nextId("ag");
    setAgendaItems((prev) => [{ ...a, id, aangemaakt: new Date().toISOString() }, ...prev]);
    return id;
  };
  const updateAgendaItem: AppState["updateAgendaItem"] = (id, patch) =>
    setAgendaItems((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteAgendaItem: AppState["deleteAgendaItem"] = (id) => {
    setAgendaItems((prev) => prev.filter((x) => x.id !== id));
    tomb("agendaItems", id);
  };

  const addTodo: AppState["addTodo"] = (t) => {
    const id = nextId("todo");
    setTodos((prev) => [{ ...t, id, aangemaakt: new Date().toISOString() }, ...prev]);
    return id;
  };
  const updateTodo: AppState["updateTodo"] = (id, patch) =>
    setTodos((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteTodo: AppState["deleteTodo"] = (id) => {
    setTodos((prev) => prev.filter((x) => x.id !== id));
    tomb("todos", id);
  };

  const addKennis: AppState["addKennis"] = (k) => {
    const id = nextId("kb");
    setKennis((prev) => [{ ...k, id }, ...prev]);
    return id;
  };
  const updateKennis: AppState["updateKennis"] = (id, patch) =>
    setKennis((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteKennis: AppState["deleteKennis"] = (id) => {
    setKennis((prev) => prev.filter((x) => x.id !== id));
    tomb("kennis", id);
  };

  const updateInstellingen: AppState["updateInstellingen"] = (patch) =>
    setInstellingen((prev) => ({ ...prev, ...patch }));

  const addKlant: AppState["addKlant"] = (k) => {
    const id = nextId("kl");
    setKlanten((prev) => [{ ...k, id }, ...prev]);
    return id;
  };
  const updateKlant: AppState["updateKlant"] = (id, patch) =>
    setKlanten((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const deleteKlant: AppState["deleteKlant"] = (id) => {
    setKlanten((prev) => prev.filter((x) => x.id !== id));
    tomb("klanten", id);
  };

  const actieveRondes = useMemo(() => rondes.filter((r) => !r.verwijderd), [rondes]);

  return (
    <AppCtx.Provider
      value={{
        hydrated,
        synced: supabaseAan && sbSessie && syncGezond,
        syncProbleem,
        verbindOpnieuw,
        syncKlaar: !supabaseAan || syncKlaar, // zonder centrale database is er niets om op te wachten
        backupInfo,
        herstelBackup,
        users,
        projects,
        taken,
        projectPosts,
        planningen,
        saneringen,
        buurtaanpak,
        tauwOpdrachten,
        voorschouwen,
        voorschouwMappen,
        mededelingen,
        rondes: actieveRondes,
        alleRondes: rondes,
        afspraken,
        facturen,
        opdrachtgevers,
        bedrijf,
        loonstroken,
        boetes,
        comm,
        verlof,
        schouwafspraken,
        schouwMappen,
        gasProjecten,
        gasAdressen,
        addGasProject,
        updateGasProject,
        deleteGasProject,
        updateGasAdressen,
        addGasAdres,
        blancoBrieven,
        saneerChecklists,
        addSaneerChecklist,
        updateSaneerChecklist,
        deleteSaneerChecklist,
        urenstaat,
        agendaItems,
        todos,
        kennis,
        instellingen,
        klanten,
        currentUser,
        login,
        logout,
        wisselGebruiker,
        addUser,
        updateUser,
        deleteUser,
        updateTaak,
        addTaak,
        deleteTaak,
        addProject,
        updateProject,
        deleteProject,
        addProjectPost,
        deleteProjectPost,
        addProjectReactie,
        setPostAfgehandeld,
        ensurePlanning,
        updatePlanning,
        deletePlanning,
        addPlanningDag,
        deletePlanningDag,
        updatePlanningDag,
        updatePlanningSlot,
        leegPlanningSlot,
        addSanering,
        updateSanering,
        deleteSanering,
        addBuurtaanpak,
        updateBuurtaanpak,
        deleteBuurtaanpak,
        addTauw,
        updateTauw,
        deleteTauw,
        updateTauwStap,
        addVoorschouw,
        updateVoorschouw,
        deleteVoorschouw,
        addVoorschouwMap,
        updateVoorschouwMap,
        deleteVoorschouwMap,
        addMededeling,
        deleteMededeling,
        toggleMededelingGezien,
        toggleMededelingPin,
        addRonde,
        updateRonde,
        deleteRonde,
        addAfspraak,
        updateAfspraak,
        deleteAfspraak,
        addFactuur,
        updateFactuur,
        deleteFactuur,
        addOpdrachtgever,
        updateOpdrachtgever,
        voegOpdrachtgeversToe,
        deleteOpdrachtgever,
        updateBedrijf,
        addLoonstrook,
        updateLoonstrook,
        deleteLoonstrook,
        addBoete,
        updateBoete,
        deleteBoete,
        updateComm,
        addVerlof,
        updateVerlof,
        deleteVerlof,
        addSchouw,
        updateSchouw,
        deleteSchouw,
        addSchouwMap,
        updateSchouwMap,
        deleteSchouwMap,
        addBlanco,
        updateBlanco,
        deleteBlanco,
        addUren,
        updateUren,
        deleteUren,
        addAgendaItem,
        updateAgendaItem,
        deleteAgendaItem,
        addTodo,
        updateTodo,
        deleteTodo,
        addKennis,
        updateKennis,
        deleteKennis,
        updateInstellingen,
        addKlant,
        updateKlant,
        deleteKlant,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp moet binnen AppProvider gebruikt worden");
  return ctx;
}
