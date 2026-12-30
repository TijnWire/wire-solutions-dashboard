export type Role = "eigenaar" | "beheer" | "hr" | "monteur";

export type User = {
  id: string;
  naam: string;
  initialen: string;
  email: string;
  // Wachtwoord wordt nooit als platte tekst bewaard — alleen een PBKDF2-salted hash (zie lib/auth.ts).
  wachtwoordHash: string;
  wachtwoordSalt: string;
  wachtwoordIter: number;
  rol: Role;
  functie: string;
  werknemer?: boolean; // beheerder die óók veldwerk doet
  beheerRechten?: string[]; // welke onderdelen een beheerder mag beheren (nav-keys); undefined = alles
  // Door de beheerder afgedwongen wachtwoordwissel: bij de eerstvolgende login moet de medewerker een
  // nieuw eigen wachtwoord kiezen (na een admin-reset). Wordt daarna weer op false gezet.
  moetWachtwoordWijzigen?: boolean;
  // Werknemer-toegang: welke werk-onderdelen (nav-keys) deze medewerker mag zien. undefined = alles.
  // Zie WERKNEMER_TOEGANG in lib/nav.ts en de Toegang-pagina.
  toegang?: string[];
  // Doet de facturatie: ziet Facturen en krijgt een melding zodra een project klaar is om te factureren.
  boekhouder?: boolean;
  // Vast contract / standaardloon — wordt automatisch in een nieuwe loonstrook ingevuld.
  contract?: { periodeType?: PeriodeType; bruto?: number; bijtelling?: number; netto?: number; uren?: number };
  // Aantal vrije dagen per jaar (voor het vrije-dagen-overzicht in de Urenstaat). undefined = standaard 25.
  verlofDagenPerJaar?: number;
  // Tijdstip van de laatste wijziging aan dit account. Cruciaal voor het samenvoegen tussen apparaten:
  // zonder stempel wint bij een gedeeld id altijd de centrale versie, en kan een net gewijzigd wachtwoord
  // of een net aangepaste rol worden teruggedraaid door een apparaat dat nog een oudere lijst had.
  // Zie mergeCollection in lib/merge.ts.
  bijgewerktOp?: string; // ISO
  // Geboortedatum (yyyy-mm-dd) — alleen voor de verjaardag in de agenda van collega's. Optioneel.
  geboortedatum?: string;
  // Geheime sleutel voor de persoonlijke agenda-link (telefoonagenda). Wie de link heeft, kan de agenda
  // lezen; "nieuwe link maken" vervangt de sleutel en maakt de oude link meteen ongeldig.
  agendaToken?: string;
  // Saneren: de regio waarvoor deze medewerker als laatste een saneerformulier indiende. Bij het openen
  // van Saneren staat die regio dan meteen aangevinkt (op elk toestel van deze medewerker).
  saneerRegio?: string;
};

// Onderdelen die een beheerder van de eigenaar mag beheren
export const BEHEER_GEBIEDEN: { key: string; label: string }[] = [
  { key: "overzicht", label: "Dashboard" },
  { key: "team", label: "Team" },
  { key: "projecten", label: "Projecten" },
  { key: "afspraken", label: "Afspraken" },
  { key: "brieven", label: "Brieven" },
  { key: "documenten", label: "Documenten" },
  { key: "communicatie", label: "Communicatie" },
  { key: "klanten", label: "Klanten & Documenten" },
  { key: "facturen", label: "Facturen" },
  { key: "loonstroken", label: "Loonstroken" },
  { key: "boetes", label: "Boetes" },
  { key: "agenda", label: "Agenda" },
  { key: "medewerkers", label: "Medewerkers" },
  { key: "beheer", label: "Gebruikersbeheer" },
];

export type TaakStatus = "Te doen" | "Mee bezig" | "Klaar";

export const TAAK_STATUSSEN: TaakStatus[] = ["Te doen", "Mee bezig", "Klaar"];

export type Taak = {
  id: string;
  projectId: string;
  titel: string;
  toegewezenAan: string; // user id
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  deadline: string;
  status: TaakStatus;
  notitie: string;
};

// Status richting de boekhouding: doorgeschakeld om te factureren, of al gefactureerd.
export type BoekhoudStatus = "te_factureren" | "gefactureerd";
export type Project = {
  id: string;
  naam: string;
  wijk: string;
  toegewezenAan: string[]; // user ids
  pdNummer?: string; // Stedin PD-nummer dat aan dit project hangt
  opdrachtgeverId?: string; // gekoppelde klant/opdrachtgever (met adres + mailadres voor de factuur)
  uurtarief?: number; // uurtarief (€) waarmee dit project op uren gefactureerd wordt
  afgerondOp?: string; // ISO — wanneer het project als afgerond is gemarkeerd (klaar voor de boekhouding)
  boekhouding?: BoekhoudStatus; // leeg = nog niet doorgeschakeld naar de boekhouding
  doorgestuurdOp?: string; // ISO — wanneer als afgerond naar de boekhouding gestuurd
  gefactureerdOp?: string; // ISO
  // Koppelingen naar werk in andere onderdelen (Brieven & Routes, Saneren, Voorschouwen, TAUW)
  koppelingen?: {
    brievenronde?: string; // Brievenronde.id
    sanering?: string; // Sanering.id
    voorschouwMap?: string; // VoorschouwMap.id
    tauw?: string; // TauwOpdracht.id
  };
};

// ── Projectberichten: updates ("afgerond") en vragen, met reacties en afhandeling door de leiding ──
export type ProjectPostType = "update" | "vraag";
export const PROJECT_POST_TYPES: ProjectPostType[] = ["update", "vraag"];

export type ProjectReactie = {
  id: string;
  auteurId: string; // user id
  tekst: string;
  aangemaakt: string; // ISO
};

export type ProjectPost = {
  id: string;
  projectId: string;
  type: ProjectPostType; // "update" = iets gemeld/afgerond, "vraag" = vraag aan team/leiding
  auteurId: string; // user id
  tekst: string;
  aangemaakt: string; // ISO
  afgehandeld: boolean; // door de leiding afgehandeld
  afgehandeldDoor?: string; // user id
  afgehandeldOp?: string; // ISO
  reacties: ProjectReactie[];
};

// ── Mededelingen: prikbord van de beheerder naar de werknemers ──
export type Mededeling = {
  id: string;
  auteurId: string; // beheerder/eigenaar die de mededeling plaatste
  tekst: string;
  projectId?: string; // optioneel gekoppeld project
  gerichtAan?: string; // user id; leeg = hele team  (oud: één persoon — nieuwe mededelingen gebruiken gerichtAanIds)
  gerichtAanIds?: string[]; // meerdere personen aangevinkt; leeg/afwezig (en geen gerichtAan) = hele team
  alleenVoor?: string[]; // strikt: alleen deze mensen (ook geen andere leiding), bijv. een teruggestuurd project
  belangrijk: boolean; // "let op" — extra opvallend
  deadline?: string; // ISO yyyy-mm-dd — optionele deadline voor de taak
  vastgepind?: boolean; // bovenaan vastgezet
  aangemaakt: string; // ISO
  gezienDoor: string[]; // user ids die "gezien" hebben getikt
};

export const ROL_LABEL: Record<Role, string> = {
  eigenaar: "Eigenaar",
  beheer: "Beheer",
  hr: "HR",
  monteur: "Medewerker",
};

// ── Voorschouw (Stedin "Informatie voorschouw" formulier) ──
export type JaNee = "JA" | "NEE" | "";

export type VoorschouwStatus = "Concept" | "Ingediend";

// Zelf-benoemde map om voorschouwen te groeperen (buurt, wijk, gemeente, postcode, …).
export type VoorschouwMap = {
  id: string;
  naam: string;
  toegewezenAan?: string; // user id — de medewerker die deze map moet oppakken
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  volgorde?: number; // handmatige positie in de actieve lijst (lager = hoger); ontbreekt → achteraan
  aangemaakt?: string; // ISO — voor "nieuwste eerst"-sortering
  gearchiveerd?: boolean; // naar de database verstuurd → uit de actieve lijst, bewaard onder "Voorschouwen"
  gearchiveerdOp?: string; // ISO
  // Bij archiveren wordt het hele dossier als één PDF vastgelegd in de fotoruimte — met de foto's
  // erin gebakken. Daarna mogen de losse foto's uit de gesynchroniseerde gegevens: wat je van een
  // afgehandelde map nog nodig hebt is precies dat bestand.
  archiefPdf?: string;      // "r2:archief/<datum>/<naam>.pdf"
  archiefOp?: string;       // ISO — wanneer het is vastgelegd
  gereedVoorStedin?: boolean; // klaargezet op de controle-/verstuurpagina "Klaar voor Stedin"
  gereedOp?: string; // ISO
  verzondenOp?: string; // ISO — wanneer daadwerkelijk naar Stedin verstuurd
  // Tijdstip van de laatste wijziging (archiveren, hernoemen, toewijzen …). Nodig voor de sync: bij het
  // samenvoegen wint de nieuwste versie, zodat een net gearchiveerde map niet terugkomt doordat een ander
  // apparaat een ietsje oudere lijst terugschrijft. Zie mergeCollection in lib/merge.ts.
  bijgewerktOp?: string; // ISO
};

export type Voorschouw = {
  id: string;
  ingevuldDoor: string; // user id
  aangemaakt: string; // ISO datum
  status: VoorschouwStatus;
  mapId?: string; // optionele eigen map (VoorschouwMap)

  // Algemene informatie
  straatnaam: string;
  postcode: string;
  plaats: string;
  meerdereStraten: JaNee;
  aantalWoningen: string;
  aantalEntrees: string;
  namenHuisbaasVVE: string;
  adressenHuisbaasVVE: string;
  gasloos: JaNee;
  blokverwarming: JaNee;
  bijzondereLocatieZorg: string; // verzorgingstehuis / woon- of leefgroep
  bijzondereLocatieKeuken: string; // zelfvoorzienend / 1 centrale keuken

  // Technische informatie
  aantalStijgleidingen: string;
  fotos: string[]; // data-URL's (gecomprimeerd)
};

// ── Brieven & Routes ──
export type AdresType = "woning" | "bedrijf";
export type BriefStatus = "Te doen" | "Gegooid" | "Blanco" | "Niet thuis";

export const BRIEF_STATUSSEN: BriefStatus[] = ["Te doen", "Gegooid", "Blanco", "Niet thuis"];

export type Adres = {
  id: string;
  huisnummer: number;
  toevoeging: string; // bijv. "A", "bis", "1"
  type: AdresType;
  status: BriefStatus;
  ontbreekt: boolean; // huisnummer mist / onbekend (te melden aan Stedin)
  notitie: string;
  gegooidOp?: string; // ISO — wanneer de brief op "Gegooid" is gezet (voor de maandcijfers op het dashboard)
  gegooidDoor?: string; // user id — wie hem gooide (meerdere medewerkers in één opdracht, 22-12-2026)
};

// Fase in de Brieven-werkstroom (concept → gecontroleerd → bevestigd → gefactureerd).
export type RondeFase = "concept" | "gecontroleerd" | "bevestigd" | "gefactureerd";

export type Brievenronde = {
  id: string;
  // Laatste wijziging (07-12-2026). Zonder dit stempel won bij het synchroniseren altijd de centrale
  // versie, waardoor net afgegooide adressen (bijv. via "Hele straat") weer op "Te doen" sprongen.
  bijgewerktOp?: string;
  straat: string;
  postcode: string;
  plaats: string;
  projectId?: string;
  toegewezenAan?: string; // user id — de medewerker die deze ronde moet lopen
  opdrachtgever?: { naam: string; email: string }; // verplicht bij een nieuwe brievenronde (29-12-2026); gaat mee naar de factuur
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  blancoGegooid?: number; // blanco brieven die de medewerker in deze straat heeft gegooid (22-12-2026)
  blancoDoor?: string;     // user id — wie dat het laatst invulde
  aangemaakt: string;
  adressen: Adres[];
  // ── Rol-gebaseerde levenscyclus (zelfde stappen als TAUW — zie TauwStatus) ──
  status: TauwStatus;
  toegewezenOp?: string; // ISO
  deadline?: string; // ISO yyyy-mm-dd — door de beheerder ingesteld
  gecontroleerdDoor?: string; // user id
  gecontroleerdOp?: string; // ISO
  verstuurdOp?: string; // ISO
  // ── Werkstroom-extra's (optioneel) ──
  regio?: string;
  mapNaam?: string; // groepeert rondes uit dezelfde import samen in één map
  pdNummer?: string; // Stedin-ordernummer (bijv. PD137103), per import-map
  fase?: RondeFase; // legacy — alleen nog voor migratie naar status
  parkeerNotitie?: string;
  bevestigdOp?: string; // ISO
  mailVerstuurdOp?: string; // ISO — bevestigingsmail verstuurd
  factuurId?: string; // gekoppelde concept-factuur
  // ── Boekhouding: gezet zodra de ronde is afgerond → verschijnt bij Facturen + als melding ──
  boekhouding?: BoekhoudStatus;
  doorgestuurdOp?: string; // ISO — wanneer naar de boekhouding gestuurd (= afgerond)
  gefactureerdOp?: string; // ISO
  gearchiveerd?: boolean; // naar de database verstuurd → uit de actieve lijst, bewaard onder "Brieven & Routes"
  gearchiveerdOp?: string; // ISO
  verwijderd?: boolean; // zacht verwijderd: weg uit het overzicht, maar de data blijft bewaard in de database
  verwijderdOp?: string; // ISO
};

// ── Afspraken ──
export type AfspraakStatus = "Open" | "Bevestigd" | "Afgerond" | "Geannuleerd";
export const AFSPRAAK_STATUSSEN: AfspraakStatus[] = [
  "Open",
  "Bevestigd",
  "Afgerond",
  "Geannuleerd",
];

export type AfspraakSoort = "woonwijk" | "straat" | "appartement";

export type Afspraak = {
  id: string;
  locatie: string; // naam van de woonwijk / straat / appartement (de groep)
  soort: AfspraakSoort;
  klantNaam: string;
  telefoon: string;
  straat: string;
  huisnummer: string;
  postcode: string;
  plaats: string;
  type: AdresType;
  datum: string; // "2026-06-03"
  tijd: string; // "14:00"
  toegewezenAan?: string; // monteur (user id)
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  status: AfspraakStatus;
  notitie: string;
  email?: string; // e-mail van de klant (o.a. om te informeren bij annulering)
  annuleringGemeld?: boolean; // true zodra de betrokkenen zijn geïnformeerd over het vervallen
};

// ── Agenda-items (snelle losse agenda-notities met tijd) ──
export type AgendaItem = {
  id: string;
  titel: string;
  datum: string; // ISO
  tijd: string;  // "HH:MM" ("" = hele dag)
  toegewezenAan?: string; // user id
  notitie?: string;
  klaar?: boolean;
  aangemaakt: string; // ISO
};

// ── Persoonlijke to-do's (afvinkbare checklist) ──
export type Todo = {
  id: string;
  tekst: string;
  klaar: boolean;
  userId: string;   // eigenaar van de to-do
  datum?: string;   // optioneel gekoppeld aan een agenda-dag (ISO)
  aangemaakt: string; // ISO
};

// ── Documenten / Facturen ──
export type Bedrijf = {
  naam: string;
  adres: string;
  postcodePlaats: string;
  telefoon: string;
  email: string;
  kvk: string;
  btw: string;
  iban: string;
  bic?: string;
  logo?: string; // eigen logo als data-URL (instelbaar in de app); leeg = het standaard wire-logo.png
  factuurPresets?: FactuurPreset[]; // standaard factuurregels (Brieven, Uren, …) met aanpasbare prijs
  factuurStartNummer?: number;      // doorlopende factuurnummering vanaf dit getal (bv. 1685 uit oud systeem)
  uursoorten?: Uursoort[];          // zelf beheerde uursoorten voor de urenstaat
  // Factuurmails (29-12-2026). Teksten aanpasbaar in Instellingen; {naam}, {factuurnummer} en {bedrag}
  // worden per factuur ingevuld.
  factuurMails?: Partial<Record<FactuurMailSoort, MailSjabloon>>;
  stedinEmail?: string;          // adres van de financiële administratie van Stedin (goedgekeurde facturen)
  aiAdresInstructies?: string;     // uitleg voor de AI bij adressen op CHECKLISTS (Checklist Consument Saneren) — Instellingen → AI-uitlezen
  aiAdreslijstInstructies?: string; // uitleg voor de AI bij ADRESLIJSTEN (andere opzet)
  herinneringenAan?: boolean;    // automatische herinneringen door de server (standaard uit)
};

export type MailSjabloon = { onderwerp: string; tekst: string };
export type FactuurMailSoort = "opdrachtgever" | "stedin" | "goedkeuringHerinnering" | "betaalHerinnering";

// Standaard factuurregel-knop (bijv. "Brieven" € 2,20). Prijs is per plek aan te passen bij Facturen → Tarieven.
export type FactuurPreset = {
  id: string;
  label: string;
  prijs: number; // per stuk, excl. btw
};

export type FactuurRegel = {
  omschrijving: string;
  aantal: number;
  prijs: number; // per stuk, excl. btw
};

export type FactuurStatus = "Concept" | "Goedgekeurd" | "Verstuurd" | "Betaald";

export type Factuur = {
  id: string;
  nummer: string;
  datum: string; // ISO "2026-06-01"
  klantNaam: string;
  afdeling?: string; // afdeling van de opdrachtgever (bijv. Stedin — Aansluitingen)
  klantAdres: string;
  klantPostcodePlaats: string;
  tav?: string; // t.a.v. contactpersoon
  relatienummer?: string; // relatienummer bij de klant (bv. Stedin) — alleen nog op oude facturen
  crediteurennummer?: string; // vast nummer op nieuwe facturen (29-12-2026): "30771" — vervangt het relatienummer
  // Opdrachtgever: wie de opdracht bij Remon aanvroeg en de factuur goedkeurt (met een SIN-nummer).
  // Komt mee vanuit de brievenronde; op de factuur ingevuld of gekozen.
  opdrachtgever?: { naam: string; email: string };
  aangemaaktOp?: string; // ISO-datum waarop de factuur is aangemaakt
  betaaldOp?: string;    // ISO-datum waarop de betaling binnen was
  email?: string; // adres waar de factuur naartoe moet
  pdNummer?: string; // PD-nummer als kopregel op de factuur
  betaaltermijn?: number; // dagen (standaard 14)
  regels: FactuurRegel[];
  btwPercentage: number;
  status: FactuurStatus;
  notitie: string;
  fase?: FactuurFase | OudeFactuurFase; // oude handmatige fase (vóór 29-12-2026); nieuwe facturen volgen de stappen in `pv`
  pv?: PvStaat; // goedkeuringsroute: naar de opdrachtgever → SIN-nummer terug → ingediend bij Stedin
};

// Stappen van een factuur (29-12-2026): Aangemaakt → Verstuurd (= ligt ter goedkeuring bij de
// opdrachtgever) → Goedgekeurd (SIN-nummer binnen) of Afgekeurd → Bij financiële administratie → Betaald.
export type FactuurFase = "Aangemaakt" | "Verstuurd" | "Goedgekeurd" | "Afgekeurd" | "Bij financiële administratie" | "Betaald";
// Oude fases (tot 29-12-2026) — staan nog in bestaande gegevens en worden bij het lezen omgezet.
export type OudeFactuurFase = "Concept" | "PV-staat bij projectleider" | "PV-staat retour" | "Bij administratie";

// Goedkeuringsroute van een factuur. De veldnamen zijn historisch (PV-staat / projectleider): de waarden
// zijn nu de opdrachtgever (naam + e-mail) en het SIN-nummer (`code`, precies 11 cijfers, als tekst).
export type PvStaat = {
  projectleider: string;      // naam van de opdrachtgever
  email: string;              // e-mailadres van de opdrachtgever
  verstuurdOp: string;        // ISO-datum waarop de factuur ter goedkeuring naar de opdrachtgever ging
  herinneringen?: string[];   // ISO-datums van goedkeuringsherinneringen aan de opdrachtgever
  code?: string;              // SIN-nummer (11 cijfers, als tekst zodat voorloopnullen blijven)
  goedgekeurdOp?: string;     // ISO-datum waarop de goedgekeurde factuur (met SIN) terugkwam
  goedgekeurdBestand?: string;     // de goedgekeurde factuur (pdf/foto) als data-URL
  goedgekeurdBestandsnaam?: string;
  afgekeurdOp?: string;       // ISO-datum waarop de opdrachtgever de factuur afkeurde
  afkeurReden?: string;
  naarAdministratieOp?: string; // ISO-datum waarop Rox de goedgekeurde factuur naar Stedin mailde
  betaalHerinneringen?: string[]; // ISO-datums van betalingsherinneringen aan de financiële administratie van Stedin
};

// Vaste opdrachtgever-gegevens — per factuur te kiezen zodat de klantvelden automatisch invullen.
export type Opdrachtgever = {
  id: string;
  naam: string;
  afdeling?: string; // bijv. Stedin per afdeling (Aansluitingen, Sanering, …)
  relatienummer: string;
  adres: string;
  postcodePlaats: string;
  email: string; // waar de factuur naartoe moet
  tav?: string;
  // Medewerkers die voor deze opdrachtgever werken, met hun uurtarief — hiermee kun je automatisch
  // een factuur op basis van de gewerkte uren (Urenstaat) genereren.
  personen?: { userId: string; uurtarief: number }[];
};

// ── Loonstroken ──
export type PeriodeType = "Week" | "Maand" | "Jaar";
export const PERIODE_TYPES: PeriodeType[] = ["Week", "Maand", "Jaar"];

export type Loonstrook = {
  id: string;
  medewerkerId: string;
  periodeType: PeriodeType;
  refDatum: string; // ISO-datum binnen de periode (voor sorteren)
  periode: string; // label, bijv. "Mei 2026" / "Week 22 2026" / "2026"
  bruto: number;
  bijtelling: number; // bijtelling auto
  netto: number;
  boetes: number; // ingehouden boetes (€)
  // Welke boetes er precies zijn ingehouden, zodat op de loonstrook terug te zien is waarvoor
  // het geld is ingehouden (en bij termijnen: de hoeveelste termijn het was).
  boeteRegels?: { boeteId: string; omschrijving: string; bedrag: number; termijn?: string }[];
  uren: number;
  notitie: string;
  bestand?: string; // data-URL van geüploade loonstrook (PDF/afbeelding)
  bestandsnaam?: string;
};

// ── Boetes ──
// "Via loon" = in termijnen inhouden op de loonstrook. Bij elke loonstrook gaat er een termijn af;
// zodra het hele bedrag binnen is, springt de boete vanzelf op "Betaald".
export type BoeteStatus = "Open" | "Via loon" | "Ingehouden" | "Betaald" | "Kwijtgescholden";
// Categorie (29-12-2026). Werk = gemeentelijke boete (bv. parkeren), wordt ingehouden op het loon.
// Persoonlijk = CJIB-boete (bv. snelheid), betaalt de medewerker zelf. Oude boetes hebben nog geen categorie.
export type BoeteCategorie = "werk" | "persoonlijk";
export const BOETE_STATUSSEN: BoeteStatus[] = ["Open", "Via loon", "Betaald", "Kwijtgescholden"];

export type Boete = {
  id: string;
  medewerkerId: string;
  datum: string; // ISO
  omschrijving: string;
  bedrag: number;
  status: BoeteStatus;
  termijnBedrag?: number; // bij "Via loon": hoeveel er per loonstrook wordt ingehouden
  ingehouden?: number;    // hoeveel er al via loonstroken is ingehouden
  notitie: string;
  bestand?: string;       // data-URL van de binnengekomen boete (PDF/foto)
  bestandsnaam?: string;
  categorie?: BoeteCategorie;
  uitersteBetaaldatum?: string; // ISO — daarna volgt een verhoging (CJIB)
  betaaldOp?: string;           // ISO — wanneer de medewerker "Ik heb betaald" aanvinkte
  ingehoudenOp?: string;        // ISO — wanneer een werkboete volledig is ingehouden
  herinneringen?: string[];     // ISO-datums van verstuurde herinneringen aan de medewerker
  bijgewerktOp?: string;
};

// Wat er nog openstaat van een boete.
export const boeteRest = (b: Boete) => Math.max(0, Math.round((b.bedrag - (b.ingehouden ?? 0)) * 100) / 100);
// Hoeveel er bij de eerstvolgende loonstrook afgaat: bij "Via loon" één termijn, anders de hele rest.
export const boeteTermijn = (b: Boete) => {
  const rest = boeteRest(b);
  if (b.status !== "Via loon") return rest;
  const t = b.termijnBedrag && b.termijnBedrag > 0 ? b.termijnBedrag : rest;
  return Math.min(t, rest);
};

// ── Communicatie ──
export type FaqItem = { id: string; vraag: string; antwoord: string };

export type Communicatie = {
  herinneringAan: boolean; // 24-uur automatische herinnering aan/uit
  fallbackTelefoon: string; // doorschakelnummer (afspraakmaker)
  sjabloonBevestiging: string;
  sjabloonHerinnering: string;
  sjabloonStatus: string;
  faq: FaqItem[];
};

// ── Agenda / Verlof ──
export type VerlofType = "Vakantie" | "Verlof" | "Ziek";
export const VERLOF_TYPES: VerlofType[] = ["Vakantie", "Verlof", "Ziek"];

export type VerlofStatus = "Aangevraagd" | "Goedgekeurd" | "Afgewezen";

export type Verlof = {
  id: string;
  medewerkerId: string;
  type: VerlofType;
  van: string; // ISO datum
  tot: string; // ISO datum
  status: VerlofStatus;
  notitie: string;
};

// ── Urenstaat: één regel per gewerkte periode (medewerker + dag + tijden) ──
export type Urenregel = {
  id: string;
  medewerkerId: string;
  datum: string;        // ISO-dag (yyyy-mm-dd)
  uursoortId?: string;  // uit de zelf beheerde lijst (zie Bedrijf.uursoorten)
  begin?: string;       // "09:00" — leeg bij oude, omgezette regels
  eind?: string;        // "17:30"
  pauze?: number;       // minuten
  uren: number;         // totaal gewerkte uren (uit begin/eind/pauze, of handmatig)
  projectId?: string;   // onderdeel (Brieven & Routes, Voorschouwen, …); leeg = algemeen
  notitie?: string;     // "Opmerking"
};

// Zelf te beheren uursoorten (Instellingen bij de Urenstaat), bijv. "UT35061 · UT Level II Engineer".
export type Uursoort = {
  id: string;
  code: string;   // bijv. "UT35061"
  label: string;  // bijv. "UT Level II Engineer"
};

// ── Blanco brieven (buurt/wijk lopen; tik aan welk huisnummer je hebt gehad) ──
export type BlancoBrief = {
  id: string;
  straat: string;
  plaats: string;      // buurt/wijk of gemeente
  toegewezenAan?: string; // user id
  nummers: { nr: string; gedaan: boolean }[];
  aangemaakt: string;  // ISO
};

// ── Schouwafspraken (planning van voorschouw-/schouwbezoeken) ──
export type SchouwStatus = "In te plannen" | "Ingepland" | "Uitgevoerd" | "Geannuleerd";
export const SCHOUW_STATUSSEN: SchouwStatus[] = ["In te plannen", "Ingepland", "Uitgevoerd", "Geannuleerd"];

export type Schouwafspraak = {
  id: string;
  straat: string;
  huisnummer: string;
  postcode: string;
  plaats: string;
  contactNaam: string;
  telefoon: string;
  datum: string; // ISO datum ("" = nog niet ingepland)
  tijd: string;  // "HH:MM" ("" = geen tijd)
  blok?: 2; // tweede planning van de dag (Rotterdam); leeg = eerste planning
  duur?: number; // bodemonderzoek: aantal opeenvolgende tijdvakken (bijv. 2 bij een boring van 2 uur); leeg = 1
  soort?: "bodem"; // leeg = schouwafspraak; "bodem" = afspraak voor een bodemonderzoek (zelfde planning, met naam)
  toegewezenAan?: string; // user id van de schouwer
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  status: SchouwStatus;
  notitie: string;
  aangemaakt: string; // ISO
  aangemaaktDoor?: string; // user id — wie de afspraak in het systeem zette (logboek projectbeheer, 22-12-2026)
  pdNummer?: string; // optioneel Stedin PD-nummer — koppelt de schouw aan de boekhouding
  gearchiveerd?: boolean;   // uit de actieve lijst, bewaard onder "Archief" — nooit weggegooid
  gearchiveerdOp?: string;  // ISO
};

// Map per stad / plaats voor de schouwafspraken. De afspraken zelf staan in `schouwafspraken` en horen bij
// een map via hun `plaats` (zonder hoofdletter- en spatieverschillen). De week volgt automatisch uit de datum.
// `weken` bewaart alleen de AANGEPASTE tijdvakken van een week; zonder invoer gelden de standaardtijden.
export type SchouwWeekTijden = Record<string, string[]>; // ISO-datum → tijden ("HH:MM"), op volgorde
export type SchouwMap = {
  id: string;
  naam: string;        // stad / plaats
  aangemaakt: string;  // ISO
  bijgewerktOp: string; // ISO — bij elke wijziging bijgewerkt, nodig om versies samen te voegen
  weken?: Record<string, SchouwWeekTijden>; /* key = maandag ISO */
  verwijderdeDagen?: Record<string, string[]>; /* key = maandag ISO → ISO-datums die in die week niet doorgaan */ // sleutel = maandag van de week (ISO)
  tijdenVersie?: number; // eenmalige omzetting naar nieuwe vaste tijdvakken van een plaats is gedaan
  opmerkingen?: ProjectOpmerking[]; // belangrijke opmerkingen binnen dit project (bv. sleutel bij buurman, hond, parkeren)
  soort?: "bodem"; // leeg = map van Schouwafspraken; "bodem" = map van Bodemonderzoeken
  // Bodemonderzoek: PD-nummer van de opdracht en de koppeling met Facturen. Zodra het project als
  // afgerond wordt aangevinkt, staat het bij de boekhouding (Roxanne) klaar om te factureren.
  pdNummer?: string;
  pdOp?: string;            // ISO — wanneer het PD-nummer is ingevuld/gewijzigd (het nieuwste wint bij samenvoegen)
  // Bodemonderzoek: aan wie de map is toegewezen (14-12-2026). Zelfde opzet als bij brievenrondes.
  toegewezenAan?: string;
  extraToegewezen?: string[];
  opmerkingenWeg?: string[]; // id's van bewust verwijderde opmerkingen (zodat ze niet terugkomen)
  boekhouding?: BoekhoudStatus;
  afgerondOp?: string;
  gefactureerdOp?: string;
  // Eigen planning, net als bij Bodemonderzoeken: welke dagen (van–tot of losse dagen) en welke
  // tijdblokken. Zonder planning gelden de vaste tijdvakken van de plaats.
  planning?: {
    losseDagen?: boolean; start?: string; eind?: string; werkdagen?: number[]; dagen?: string[];
    tijden?: { van: string; tot: string; minuten: number };
  };
};

// ── Klanten & Database ──
export type Klant = {
  id: string;
  naam: string;
  straat: string;
  huisnummer: string;
  postcode: string;
  plaats: string;
  telefoon: string;
  email?: string; // e-mail van het adres/bewoner (wordt met toekomstige projecten aangevuld)
  notitie: string;
  fotos: string[]; // meterkast-foto's (data-URL)
};

// ── Instellingen / integraties ──
export type Instellingen = {
  supabaseUrl: string;
  supabaseKey: string;
  googleMapsKey: string;
  whatsappToken: string;
  claudeKey: string;
  adresNegeer?: string[]; // straat-sleutels waarvoor de "dit adres kennen we al"-melding is uitgezet
};

// ── Kennisbank ──
export type KennisArtikel = {
  id: string;
  categorie: string;
  /** Extra onderwerpen waaronder het artikel ook staat (bijv. "Stedin-procedures"). */
  ookIn?: string[];
  titel: string;
  inhoud: string;
};

export function legeVoorschouw(): Omit<Voorschouw, "id" | "ingevuldDoor" | "aangemaakt" | "status"> {
  return {
    straatnaam: "",
    postcode: "",
    plaats: "",
    meerdereStraten: "",
    aantalWoningen: "",
    aantalEntrees: "",
    namenHuisbaasVVE: "",
    adressenHuisbaasVVE: "",
    gasloos: "",
    blokverwarming: "",
    bijzondereLocatieZorg: "",
    bijzondereLocatieKeuken: "",
    aantalStijgleidingen: "",
    fotos: [],
  };
}

// ── Stedin-weekplanning (1 per project, in te vullen in de app en te exporteren naar .xlsx) ──
export type Straatwerk = "" | "tegels" | "klinkers";
export const STRAATWERK_OPTIES: Straatwerk[] = ["", "tegels", "klinkers"];

// Vaste tijdsloten uit de template (kolom "tijd"). Bepaalt de rij-volgorde in de editor én de export.
export const PLANNING_TIJDEN = ["8.00", "9.00", "10.00", "11.00", "12.00", "13.00", "14.00", "15.00"] as const;
export type PlanningTijd = (typeof PLANNING_TIJDEN)[number];

export type PlanningSlot = {
  id: string;
  tijd: PlanningTijd; // vast label, bepaalt de rij
  bijzonderheden: string; // kolom Bijzonderheden
  adres: string; // kolom Adres (straat)
  huisnummer: string; // kolom Huisnummer
  telefoon: string; // kolom Tel nr
  monteurId: string; // kolom Monteur — user id, "" = niet gekozen
  monteurVrij: string; // vrije-tekst alternatief (wint bij export als gevuld)
  straatwerk: Straatwerk; // kolom Straatwerk tegels/klinkers
  m2: string; // kolom aantal m2 (string zodat leeg echt leeg blijft)
};

export type PlanningDag = {
  id: string;
  datum: string; // ISO "2026-06-02"; dagnaam + label worden afgeleid
  dna: JaNee; // kolom Werkzaamheden DNA op de gele dagrij
  slots: PlanningSlot[]; // altijd 8, volgorde = PLANNING_TIJDEN
};

export type Weekplanning = {
  id: string;
  projectId: string; // 1:1 met een project
  jaar: number; // titelblok rechtsboven
  aangemaakt: string; // ISO
  bijgewerkt: string; // ISO
  dagen: PlanningDag[]; // chronologisch op datum
};

// Factories — id's via de meegegeven nextId, zodat de store de enige id-bron blijft.
export function legeSlots(maakId: (prefix: string) => string): PlanningSlot[] {
  return PLANNING_TIJDEN.map((tijd) => ({
    id: maakId("psl"),
    tijd,
    bijzonderheden: "",
    adres: "",
    huisnummer: "",
    telefoon: "",
    monteurId: "",
    monteurVrij: "",
    straatwerk: "" as Straatwerk,
    m2: "",
  }));
}

export function legeDag(datum: string, maakId: (prefix: string) => string): PlanningDag {
  return { id: maakId("pdag"), datum, dna: "", slots: legeSlots(maakId) };
}

// ── Gedeelde werkstroom-stappen (FlowBoard voor Saneren & TAUW) ──
export type StapStatus = "open" | "bezig" | "klaar";
export const STAP_STATUSSEN: StapStatus[] = ["open", "bezig", "klaar"];

export type FlowStap = {
  key: string; // matcht de StapDef-key uit lib/flow.ts
  status: StapStatus;
  notitie: string;
  bijgewerkt?: string; // ISO
};

// ── Saneren: één project per wijk/buurt/gemeente met een lijst adressen om afspraken mee te maken ──
// (geïmporteerd uit Excel, net als TAUW; per adres bel/WhatsApp je de bewoner en zet je datum/tijd).
export type SaneerAdres = {
  id: string;
  straat: string;
  huisnummer: string;
  postcode: string;
  plaats: string;
  naam: string; // bewoner / contactpersoon
  telefoon: string;
  datum: string; // afspraakdatum (ISO of leeg)
  tijd: string; // "HH:MM" of leeg
  bevestigd: boolean; // afspraak gemaakt/bevestigd
  notitie: string;
  herinnerVerstuurdOp?: string; // ISO — wanneer de bevestigings-sms (24u vooraf) is verstuurd
};

export type Sanering = {
  id: string;
  aangemaakt: string; // ISO
  naam: string; // projectnaam = wijk / buurt / gemeente
  regio: string;
  toegewezenAan?: string; // user id (werknemer die de afspraken maakt)
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  // Rol-gebaseerde levenscyclus (zelfde stappen als TAUW — zie TauwStatus).
  status: TauwStatus;
  toegewezenOp?: string; // ISO — wanneer het project aan de werknemer is afgegeven
  deadline?: string; // ISO yyyy-mm-dd — door de beheerder gezet
  gecontroleerdDoor?: string; // user id (beheerder)
  gecontroleerdOp?: string; // ISO
  verstuurdOp?: string; // ISO
  adressen: SaneerAdres[];
  afgerondOp?: string; // ISO — wanneer alle afspraken gemaakt waren
  // Historie van het oude stappenplan; niet meer in beeld, wel bewaard.
  stappen?: SaneerStapStatus[];
  gearchiveerd?: boolean; // naar de database verstuurd → uit de actieve lijst, bewaard onder "Saneren"
  gearchiveerdOp?: string; // ISO
  verwijderd?: boolean; // zacht verwijderd: weg uit het overzicht, maar de data blijft bewaard in de database
  verwijderdOp?: string; // ISO
};

// Eén "Checklist Consument Saneren" (één gebouw/postcode). `velden` volgt CHECKLIST_VELDEN in
// lib/checklistVelden.ts (key → waarde; bij keuzevelden het gekozen label, bv. "Ja" of "GPLK").
export type DossierLogRegel = { id: string; op: string; door?: string; soort: "opmerking" | "uitvoeringsdatum" | "wijziging"; tekst: string };
export type ChecklistBewoner = { huisnr: string; naam: string; telefoon: string; opmerking: string; afgesproken?: boolean };
export type SaneerChecklist = {
  id: string;
  aangemaakt: string; // ISO
  bijgewerktOp: string; // ISO
  bron: "pdf" | "ai" | "handmatig"; // hoe hij erin kwam: tekst-PDF uitgelezen, foto/scan via AI, of leeg begonnen
  soort?: "consument" | "ma"; // welk formulier: Checklist Consument Saneren (standaard) of Checklist M&A Saneren
  pdfData?: string;     // het ingelezen PDF-formulier zelf (data-URL): basis voor "Formulier (PDF)"
  logboek?: DossierLogRegel[]; // opmerkingen en wijzigingen (o.a. uitvoeringsdatum) bij dit dossier
  posterNodig?: "ja" | "nee";  // gevraagd bij Dossier bevestigen
  uitgehaald?: string;         // ISO: formulier eruit gehaald (nog niet afgesproken) → Archief › Niet afgesproken
  pdNummer?: string;   // hoort bij dit saneerdossier (PD-nummer)…
  saneringId?: string; // …of bij deze (oudere) sanering
  bestandNaam?: string;
  velden: Record<string, string>;
  bewoners: ChecklistBewoner[];
  opmerkingen: string;
};

// Het stappenplan met de vijf fases is uit het scherm gehaald. Wat teams eerder hebben afgevinkt
// blijft wél bewaard: het type en het veld hieronder houden die gegevens intact, zodat een oude
// sanering niets kwijtraakt en het terug te zetten is als het ooit weer nodig blijkt.
export type SaneerStapStatus = { gedaan: boolean[]; toegewezenAan?: string; afgerond?: boolean };

export function legeSaneerAdres(id: string): SaneerAdres {
  return { id, straat: "", huisnummer: "", postcode: "", plaats: "", naam: "", telefoon: "", datum: "", tijd: "", bevestigd: false, notitie: "" };
}

// ── Buurtaanpak (Stedin-wijkplanning): Excel-planning → afspraken per straat,
//    hele-dag vs. korte werkzaamheden, SMS-herinnering bewoner + WhatsApp-bevestiging opdrachtgever ──
export type BuurtSoort = "heledag" | "kort";
export const BUURT_SOORTEN: BuurtSoort[] = ["heledag", "kort"];
export const BUURT_SOORT_LABEL: Record<BuurtSoort, string> = {
  heledag: "Hele dag · 08:00–16:00 (secundair → primair)",
  kort: "Kort tot 09:30 (primair, kabel losnemen)",
};
export const BUURT_SOORT_KORT: Record<BuurtSoort, string> = { heledag: "Hele dag", kort: "Tot 09:30" };

export type BuurtAdres = {
  id: string;
  straat: string;
  huisnummer: string;
  postcode: string;
  soort: BuurtSoort;
  datum: string; // ISO yyyy-mm-dd — uitvoerdatum uit de planning
  telefoon: string;
  bijzonderheid: string; // TVM / boorder / aggregaat / sleutel / medicatie, enz.
  bevestigd: boolean; // afspraak bevestigd met de bewoner
  uitgevoerd: boolean;
  herinnerVerstuurdOp?: string; // ISO — SMS-herinnering verstuurd
  handmatig?: boolean; // niet uit de Excel, maar handmatig toegevoegd → blijft behouden bij her-import + gemarkeerd in de export
};

export function legeBuurtAdres(id: string): BuurtAdres {
  return { id, straat: "", huisnummer: "", postcode: "", soort: "heledag", datum: "", telefoon: "", bijzonderheid: "", bevestigd: false, uitgevoerd: false };
}

export type Buurtaanpak = {
  id: string;
  aangemaakt: string; // ISO
  naam: string; // wijk/buurt
  regio: string;
  opdrachtgever: string; // bv. "Stedin"
  toegewezenAan?: string; // user id
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  adressen: BuurtAdres[];
  deadline?: string; // ISO yyyy-mm-dd
  afgerondOp?: string; // ISO — klaar, klaar voor de boekhouding
  // Boekhouding (zelfde stappen als een project)
  pdNummer?: string;
  boekhouding?: BoekhoudStatus;
  doorgestuurdOp?: string; // ISO
  gefactureerdOp?: string; // ISO
  // Per dag bijhouden of de WhatsApp-bevestiging al naar de opdrachtgever is gestuurd (datum ISO → verstuurd-ISO).
  whatsappVerstuurd?: Record<string, string>;
  // Archief (Database)
  gearchiveerd?: boolean;
  gearchiveerdOp?: string;
};

// ── TAUW (bodemonderzoek): meerdere adressen, route over lange afstanden, Excel-planning ──
// Wil de bewoner erbij zijn als de aannemer het bodemonderzoek in zijn tuin uitvoert?
// "" = nog niet aan de deur geweest. "ja" → er moet een datum + tijdslot geprikt worden.
// "nee" → de aannemer mag zonder de bewoner aan de slag; naam en telefoonnummer volstaan.
export type BewonerKeuze = "" | "ja" | "nee";

// Hoe een adres is afgesloten. Niet elke deur levert een afspraak op, en die uitkomsten moeten
// zichtbaar blijven zodat er niets tussen wal en schip valt.
export type AdresUitkomst =
  | "afgerond"    // bewoner gesproken, keuze vastgelegd
  | "niet_thuis"  // niemand thuis; de pogingteller loopt op
  | "weigert"     // bewoner wil niet meewerken
  | "later"       // terugkomen op een ander moment (met notitie)
  | "ongeldig";   // adres bestaat niet, leegstand, sloop

export const UITKOMST_LABEL: Record<AdresUitkomst, string> = {
  afgerond: "Afgerond",
  niet_thuis: "Niet thuis",
  weigert: "Weigert",
  later: "Later terugkomen",
  ongeldig: "Adres ongeldig",
};

export type TauwAdres = {
  id: string;
  straat: string;
  huisnummer: string;
  postcode: string;
  plaats: string;
  bewoner: string;
  telefoon: string;
  datum: string; // afspraakdatum (uit Stedin-planning of zelf ingepland), ISO of label
  tijd: string; // afspraaktijd in "HH:MM" (bv. "08:00"); in de Stedin-export getoond als "8.00"
  bevestigd: boolean; // bewoner heeft het bodemonderzoek bevestigd
  notitie: string; // Bijzonderheden

  // ── Bodemonderzoek: de ronde langs de deuren ──
  toegewezenAan?: string; // user id — wie dit adres langsgaat (los van de map als geheel)
  aanwezig?: BewonerKeuze; // antwoord van de bewoner
  tijdslot?: string; // gekozen blok, bv. "08:00-09:00" (alleen bij aanwezig = "ja")
  afgerond?: boolean; // formulier bij dit adres helemaal ingevuld
  afgerondOp?: string; // ISO
  afgerondDoor?: string; // user id
  wijk?: string;        // wijk of buurt, uit het aanleverbestand — om op te filteren bij het verdelen
  perceel?: string;     // perceelnummer, uit het aanleverbestand
  email?: string;           // optioneel e-mailadres van de bewoner
  uitkomst?: AdresUitkomst; // hoe dit adres is afgesloten
  toestemmingTuin?: boolean; // bewoner geeft toestemming voor toegang tot de tuin (bij "nee")
  // De afspraak is aan de deur gemaakt maar nog niet door de server bevestigd (geen bereik).
  afspraakWacht?: boolean;
  // De server kon de afspraak niet plaatsen (blok inmiddels vol). De afspraak blijft staan, maar
  // kantoor moet de bewoner bellen om te verzetten — vandaar de reden erbij.
  afspraakConflict?: string;
  geenGehoor?: boolean; // niemand thuis — komt terug in de lijst "nog langs"
  pogingen?: number; // hoe vaak er is aangebeld zonder resultaat
  bijgewerktOp?: string; // ISO — voor het samenvoegen tussen apparaten
};

// Twee soorten TAUW-opdrachten — bepalen de werknemer-stappen én hoe het bestand wordt gescand.
// De twee partijen die bodemonderzoek laten uitvoeren.
export type TauwOpdrachtgever = "TAUW" | "Van der Helm";
export const TAUW_OPDRACHTGEVERS: TauwOpdrachtgever[] = ["TAUW", "Van der Helm"];

// Het afsprakenvenster: vanaf welke dag, en hoeveel weken vooruit de bewoner mag kiezen.
// De beheerder zet dit vóórdat het personeel op pad gaat, zodat aan de deur alleen geldige dagen
// gekozen kunnen worden.
export type TauwSlot = {
  slot: string;      // "08:00-09:00"
  actief?: boolean;  // uit = niet aan te bieden aan de deur (bv. lunchblok). Ontbreekt = aan.
  max?: number;      // hoeveel afspraken er tegelijk in passen (aantal onderzoeksploegen). Ontbreekt = onbeperkt.
};

export type TauwVenster = {
  start: string;          // ISO jjjj-mm-dd
  weken: 1 | 2 | 3;       // snelkeuze; wordt genegeerd zodra `eind` is ingevuld
  eind?: string;          // vrije einddatum (ISO); heeft voorrang op `weken`
  werkdagen?: number[];   // 0 = zondag … 6 = zaterdag. Ontbreekt = ma t/m vr.
  sloten?: TauwSlot[];    // per tijdblok aan/uit + capaciteit. Ontbreekt = alle blokken aan, onbeperkt.
  losseDagen?: boolean;   // true = alleen de dagen in `dagen` (bijv. ma 17-11, di 18-11 en vr 21-11)
  dagen?: string[];       // ISO-datums bij losse dagen
  tijden?: { van: string; tot: string; minuten: number }; // waaruit de tijdblokken zijn gemaakt
};

export type TauwType = "bodemonderzoek" | "bezoekronde";
export const TAUW_TYPES: TauwType[] = ["bodemonderzoek", "bezoekronde"];
export const TAUW_TYPE_LABEL: Record<TauwType, string> = {
  bodemonderzoek: "Bodemonderzoek",
  bezoekronde: "Klantgegevens",
};

// Rol-gebaseerde levenscyclus: beheerder importeert → werknemer werkt af → beheerder controleert → doorsturen.
export type TauwStatus = "nieuw" | "toegewezen" | "ter_controle" | "gecontroleerd" | "verstuurd";
export const TAUW_STATUS_VOLGORDE: TauwStatus[] = ["nieuw", "toegewezen", "ter_controle", "gecontroleerd", "verstuurd"];
export const TAUW_STATUS_LABEL: Record<TauwStatus, string> = {
  nieuw: "Geïmporteerd",
  toegewezen: "Bij werknemer",
  ter_controle: "Klaar voor controle",
  gecontroleerd: "Goedgekeurd",
  verstuurd: "Verstuurd",
};

export type TauwOpdracht = {
  id: string;
  aangemaakt: string; // ISO
  type: TauwType;
  status: TauwStatus;
  referentie: string;
  regio: string;
  pdNummer?: string; // optioneel Stedin PD-nummer — koppelt de opdracht aan de boekhouding
  toegewezenAan?: string; // user id (werknemer)
  extraToegewezen?: string[]; // overige medewerkers naast toegewezenAan (zie lib/toewijzing.ts)
  toegewezenOp?: string; // ISO — wanneer de map aan de werknemer is afgegeven
  deadline?: string; // ISO yyyy-mm-dd — door de beheerder gezet
  adressen: TauwAdres[];
  stappen: FlowStap[];
  // ── Bodemonderzoek ──
  opdrachtgever?: TauwOpdrachtgever; // wie het onderzoek laat doen
  team?: string[]; // user ids die samen deze adressen aflopen (naast het enkele toegewezenAan)
  venster?: TauwVenster; // binnen welke periode de bewoners een moment mogen kiezen
  gecontroleerdDoor?: string; // user id (beheerder)
  gecontroleerdOp?: string; // ISO
  verstuurdOp?: string; // ISO
  gearchiveerd?: boolean; // naar de database verstuurd → uit de actieve lijst, bewaard onder "TAUW"
  gearchiveerdOp?: string; // ISO
};

// ── Projectarchief (Klanten & Database): de 4 mappen waarin afgeronde projecten worden bewaard ──
export type ProjectCategorie = "brieven" | "saneren" | "voorschouwen" | "tauw";
export const PROJECT_CATEGORIE_LABEL: Record<ProjectCategorie, string> = {
  brieven: "Brieven",
  saneren: "Saneren",
  voorschouwen: "Voorschouwen",
  tauw: "TAUW",
};

// ── Gasleidingen (vervangen gas): per plaats een project met alle adressen uit de lijst van Stedin ──
// Werkvolgorde: brieven bezorgen (afvinken per adres of per straat) → bewoners bellen zelf om een
// afspraak te maken, de rest wordt aan de deur afgesproken → planning per dag in twee tijdsblokken
// (08:00–12:00 en 12:00–16:00), met per blok één afspraak per ploeg van Stedin.
export type GasBlok = "ochtend" | "middag";
// "vrij" (09-12-2026): de bewoner plant zelf vrij in (geen vaste datum/tijd) — telt als afgesproken: hier hoeft niemand meer langs.
export type GasStatus = "open" | "afgesproken" | "niet_thuis" | "weigert" | "vrij";
export type GasProject = {
  id: string;
  naam: string;          // bv. "Nieuw-Lekkerland"
  aangemaakt: string;    // ISO
  bijgewerktOp?: string; // ISO
  ploegen: number;       // aantal ploegen van Stedin = afspraken per tijdsblok
  vanaf?: string;        // ISO yyyy-mm-dd — eerste dag van de uitvoering
  tot?: string;          // ISO yyyy-mm-dd — laatste dag (leeg = doorlopend)
  vrijeDagen?: string[]; // ISO-dagen binnen de periode waarop niet gewerkt wordt
  belnummer?: string;    // het nummer dat in de brief staat
  pdNummer?: string;
  toegewezenAan?: string;
  extraToegewezen?: string[];
  gearchiveerd?: boolean;
  gearchiveerdOp?: string;
  isolatieImport?: string; // ISO — wanneer de isolatielijst van de opdrachtgever is verwerkt (eenmalig)
  planningImport?: string; // ISO — wanneer de planning wk 40 t/m wk 2 is verwerkt (eenmalig)
  planningHerstel?: string; // ISO — isolatie (209) hersteld + afgesproken t/m wk 50 + brief bezorgd (eenmalig)
};
export type GasBezoek = { op: string; door?: string };
export type GasAdres = {
  id: string;
  projectId: string;
  volgorde: number;      // volgorde uit het bronbestand
  straat: string;
  huisnummer: string;
  toevoeging: string;
  postcode: string;
  plaats: string;
  briefOp?: string;      // ISO — brief bezorgd
  briefDoor?: string;    // user id
  status: GasStatus;
  datum?: string;        // ISO yyyy-mm-dd — afspraak
  blok?: GasBlok;
  via?: "telefoon" | "deur";
  telefoon?: string;
  naam?: string;         // naam bewoner (o.a. bij "vrij in te plannen")
  opmerking?: string;
  bezoeken?: GasBezoek[]; // keren aangebeld zonder afspraak
  afgesprokenOp?: string;
  afgesprokenDoor?: string;
  bijgewerktOp?: string;
};

// Een opmerking binnen een project (eerst bij Bodemonderzoeken). Vastgezette opmerkingen staan bovenaan.
export type ProjectOpmerking = { id: string; tekst: string; door: string; op: string; vast?: boolean; bewerktOp?: string; bewerktDoor?: string };
