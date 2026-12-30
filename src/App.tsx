import { leesTekstgrootte, pasTekstgrootteToe } from "./lib/tekstgrootte";
import { SyncTestModal } from "./components/SyncTestPaneel";
import { bodemTeFactureren } from "./lib/schouw";
import { useEffect, useState, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import { sbMijnBoetes, supabaseAan } from "./lib/supabase";
import { DEMO } from "./lib/demo";
import type { Boete } from "./lib/types";
import { X } from "lucide-react";
import { useSaneerAdressen } from "./lib/saneerAdresCache";
import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { DevSwitcher } from "./components/DevSwitcher";
import { Login } from "./pages/Login";
import { WachtwoordWijzigen } from "./pages/WachtwoordWijzigen";
import { Overzicht } from "./pages/Overzicht";
import { MijnWerk } from "./pages/MijnWerk";
import { Team } from "./pages/Team";
import { Projecten } from "./pages/Projecten";
import { Projectbeheer } from "./pages/Projectbeheer";
import { Planning } from "./pages/Planning";
import { Voorschouwen } from "./pages/Voorschouwen";
import { Saneren } from "./pages/Saneren";
import { PosterHerinnering } from "./components/PosterHerinnering";
import { NieuweVersie } from "./components/NieuweVersie";
import { Buurtaanpak } from "./pages/Buurtaanpak";
import { Bodemonderzoeken } from "./pages/Bodemonderzoeken";
import { Brieven } from "./pages/Brieven";
import { Urenstaat } from "./pages/Urenstaat";
import { VrijeDagen } from "./pages/VrijeDagen";
import { Afspraken } from "./pages/Afspraken";
import { Communicatie } from "./pages/Communicatie";
import { Documenten } from "./pages/Documenten";
import { Facturen } from "./pages/Facturen";
import { Loonstroken } from "./pages/Loonstroken";
import { Boetes } from "./pages/Boetes";
import { Medewerkers } from "./pages/Medewerkers";
import { Agenda } from "./pages/Agenda";
import { Mededelingen } from "./pages/Mededelingen";
import { Schouwafspraken } from "./pages/Schouwafspraken";
import { Gasleidingen } from "./pages/Gasleidingen";
import { Verlof } from "./pages/Verlof";
import { Kennisbank } from "./pages/Kennisbank";
import { WerkprocessenPagina } from "./components/Werkprocessen";
import { AdresDetail } from "./components/AdresDetail";
import { Klantgegevens } from "./pages/Klantgegevens";
import { PaginaSleutel } from "./components/PaginaIcoon";
import { scrollNaarBoven } from "./lib/scroll";
import { Dagafspraken } from "./pages/Dagafspraken";
import { Instellingen } from "./pages/Instellingen";
import { DemoInzichten } from "./pages/DemoInzichten";
import { DemoBalk, DemoLive } from "./components/DemoLive";
import { meldingenVoor, type Melding } from "./lib/meldingen";
import { zoekResultaten, type ZoekItem, type AdresRegel } from "./lib/zoeken";
import { GebruikersToegang } from "./pages/GebruikersToegang";
import { Module } from "./pages/Module";
import { OfflineBanner } from "./components/OfflineBanner";
import { NAV, magZien, URENSTAAT_AAN } from "./lib/nav";
import { HOOFDINHOUD_ID } from "./lib/scroll";
import { useApp } from "./store/AppContext";
import { NavContext, type NavTarget } from "./store/NavContext";

function Splash() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 bg-white text-ink-500">
      <img src="/wire-logo.png" alt="WIRE Solutions" className="h-28 w-auto animate-pulse" />
      <div className="text-sm">Bezig met laden…</div>
    </div>
  );
}

const LAATSTE_PAGINA = "wire.laatstePagina";
const LAATST_ACTIEF = "wire.laatstActief";
const STARTPAGINA_NA_MS = 30 * 60 * 1000; // waar je gebleven was, zodat verversen je niet terugzet

// Pagina's in het donkere thema van "Vraag het" (14-12-2026).
const DONKER = new Set(["agenda", "mededelingen", "werkprocessen", "overzicht", "projectbeheer", "team", "dagafspraken", "klanten"]);

export default function App() {
  const { currentUser, hydrated, bedrijf, instellingen, verlof, taken, rondes, afspraken, voorschouwen, voorschouwMappen, klanten, facturen, users, kennis, projects, projectPosts, tauwOpdrachten, saneringen, buurtaanpak, schouwMappen, schouwafspraken, boetes, gasProjecten, gasAdressen, logout, synced, syncProbleem } = useApp();
  const saneerAdressen = useSaneerAdressen(!!currentUser);
  const [active, setActive] = useState("mijnwerk");
  const [target, setTarget] = useState<NavTarget>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Open je de app opnieuw (of ververs je), dan kom je terug op de pagina waar je gebleven was —
  // anders moet je elke keer weer terugklikken. Mag je die pagina niet (meer) zien, of ken ik hem
  // niet, dan val je terug op "Mijn werk". Het onthouden zelf gebeurt in navigeer().
  useEffect(() => {
    if (!currentUser) return;
    pasTekstgrootteToe(leesTekstgrootte(currentUser.id));
    let laatste = "";
    try { laatste = localStorage.getItem(LAATSTE_PAGINA) ?? ""; } catch { /* opslag niet beschikbaar */ }
    // Langer dan 30 minuten niet in de app geweest? Dan altijd weer beginnen op "Mijn werk" (25-12-2026).
    let weg = 0;
    try { weg = Date.now() - Number(localStorage.getItem(LAATST_ACTIEF) || 0); } catch { /* opslag niet beschikbaar */ }
    const item = NAV.find((n) => n.key === laatste);
    setActive(weg < STARTPAGINA_NA_MS && item && magZien(currentUser, item) ? laatste : "mijnwerk");
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bijhouden wanneer de app voor het laatst open was. Komt hij na meer dan 30 minuten weer naar voren
  // (telefoon uit de zak, tabblad terug), dan springt hij naar "Mijn werk".
  useEffect(() => {
    if (!currentUser) return;
    const stempel = () => { try { localStorage.setItem(LAATST_ACTIEF, String(Date.now())); } catch { /* */ } };
    const terug = () => {
      if (document.visibilityState !== "visible") { stempel(); return; }
      let weg = 0;
      try { weg = Date.now() - Number(localStorage.getItem(LAATST_ACTIEF) || 0); } catch { /* */ }
      if (weg >= STARTPAGINA_NA_MS) { setActive("mijnwerk"); setTarget(null); setMenuOpen(false); try { localStorage.setItem(LAATSTE_PAGINA, "mijnwerk"); } catch { /* */ } }
      stempel();
    };
    stempel();
    const tik = window.setInterval(() => { if (document.visibilityState === "visible") stempel(); }, 60_000);
    document.addEventListener("visibilitychange", terug);
    window.addEventListener("pagehide", stempel);
    window.addEventListener("focus", terug);
    return () => { window.clearInterval(tik); document.removeEventListener("visibilitychange", terug); window.removeEventListener("pagehide", stempel); window.removeEventListener("focus", terug); };
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stabiele callbacks + gememoiseerde afgeleiden, zodat de app-shell (Sidebar/BottomNav/Topbar)
  // en useNav-consumenten NIET hertekenen bij een data-wijziging (bv. een vinkje in Buurtaanpak).
  const navigeer = useCallback((key: string, t: NavTarget = null) => {
    setActive(key); setTarget(t); setMenuOpen(false);
    // Onthouden bij het navigeren zelf (en niet in een effect): zo kan een effect bij het opstarten
    // de bewaarde pagina nooit overschrijven vóór hij hersteld is.
    try { localStorage.setItem(LAATSTE_PAGINA, key); } catch { /* opslag niet beschikbaar */ }
  }, []);
  const ga = useCallback((key: string) => navigeer(key), [navigeer]);
  const onMenu = useCallback(() => setMenuOpen(true), []);
  // Het wolkje rechtsboven opent voor iedereen "Synchronisatie testen" (21-12-2026).
  const [syncOpen, setSyncOpen] = useState(false);
  const onSync = useCallback(() => setSyncOpen(true), []);
  const logoutRef = useRef(logout); logoutRef.current = logout;
  const onLogout = useCallback(() => logoutRef.current(), []);
  const onMelding = useCallback((m: Melding) => { if (m.navKey) navigeer(m.navKey, m.target ?? null); }, [navigeer]);
  // Een adres opent eerst een venster met alle info; vandaar ga je door naar het onderdeel.
  const [adresOpen, setAdresOpen] = useState<AdresRegel | null>(null);
  const onResultaat = useCallback((it: ZoekItem) => { if (it.adres) setAdresOpen(it.adres); else navigeer(it.navKey, it.target ?? null); }, [navigeer]);
  const zoekRef = useRef({ afspraken, rondes, voorschouwen, klanten, facturen, users, kennis, projects, currentUser, schouwafspraken, buurtaanpak, saneringen, saneerAdressen, gasProjecten, gasAdressen });
  zoekRef.current = { afspraken, rondes, voorschouwen, klanten, facturen, users, kennis, projects, currentUser, schouwafspraken, buurtaanpak, saneringen, saneerAdressen, gasProjecten, gasAdressen };
  const onZoek = useCallback((zoekterm: string) => {
    const z = zoekRef.current;
    return zoekResultaten(zoekterm, { afspraken: z.afspraken, rondes: z.rondes, voorschouwen: z.voorschouwen, klanten: z.klanten, facturen: z.facturen, users: z.users, kennis: z.kennis, projects: z.projects, schouwafspraken: z.schouwafspraken, buurtaanpak: z.buurtaanpak, saneringen: z.saneringen, saneerAdressen: z.saneerAdressen, gasProjecten: z.gasProjecten, gasAdressen: z.gasAdressen }, z.currentUser);
  }, []);
  const navContextValue = useMemo(() => ({ navigeer }), [navigeer]);
  // Ander kopje geopend → altijd bovenaan de nieuwe pagina beginnen (15-12-2026).
  useLayoutEffect(() => { scrollNaarBoven(); }, [active, target]);
  // Aantal afgerond werk dat naar de boekhouding is gestuurd en nog gefactureerd moet worden → badge op Facturen.
  const teFactureren = useMemo(
    () =>
      projects.filter((p) => p.boekhouding === "te_factureren").length +
      buurtaanpak.filter((b) => b.boekhouding === "te_factureren").length +
      // Brievenrondes tellen per map (mapNaam), niet per straat.
      new Set(rondes.filter((r) => r.boekhouding === "te_factureren").map((r) => r.mapNaam || r.id)).size +
      bodemTeFactureren(schouwMappen).length,
    [projects, buurtaanpak, rondes, schouwMappen]
  );
  const sidebarBadges = useMemo<Record<string, number>>(() => ({ facturen: teFactureren }), [teFactureren]);
  // Weggeklikte meldingen (per gebruiker, op dit apparaat). Komt dezelfde situatie later opnieuw voor
  // (bijv. een volgende PV-herinnering), dan heeft die melding een nieuw id en verschijnt hij weer.
  const wegSleutel = currentUser ? `wire.meldingWeg.${currentUser.id}` : "";
  // Eigen boetes van de server (30-12-2026): medewerkers hebben de boetelijst niet lokaal, maar moeten wel
  // een melding krijgen als er een nieuwe boete voor ze is. Elke 10 minuten opnieuw ophalen.
  const [mijnBoetes, setMijnBoetes] = useState<Boete[]>([]);
  useEffect(() => {
    if (!currentUser || DEMO || !supabaseAan) { setMijnBoetes([]); return; }
    let aan = true;
    const haal = () => { void sbMijnBoetes().then((l) => { if (aan && l) setMijnBoetes(l); }).catch(() => {}); };
    haal();
    const t = setInterval(haal, 10 * 60 * 1000);
    return () => { aan = false; clearInterval(t); };
  }, [currentUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const boetesVoorMelding = useMemo(() => {
    if (!mijnBoetes.length) return boetes;
    const ids = new Set(boetes.map((b) => b.id));
    return [...boetes, ...mijnBoetes.filter((b) => !ids.has(b.id))];
  }, [boetes, mijnBoetes]);
  const [meldingWeg, setMeldingWeg] = useState<string[]>([]);
  useEffect(() => {
    try { setMeldingWeg(wegSleutel ? JSON.parse(localStorage.getItem(wegSleutel) || "[]") : []); } catch { setMeldingWeg([]); }
  }, [wegSleutel]);
  const onMeldingWeg = useCallback((ids: string[]) => {
    setMeldingWeg((oud) => {
      const nieuw = [...new Set([...oud, ...ids])].slice(-300);
      try { if (wegSleutel) localStorage.setItem(wegSleutel, JSON.stringify(nieuw)); } catch { /* */ }
      return nieuw;
    });
  }, [wegSleutel]);
  const alleMeldingen = useMemo(
    () => (currentUser ? meldingenVoor(currentUser, { taken, rondes, afspraken, voorschouwen, voorschouwMappen, projects, projectPosts, tauwOpdrachten, saneringen, buurtaanpak, users, bedrijf, instellingen, verlof, schouwMappen, facturen, boetes: boetesVoorMelding }) : []),
    [currentUser, taken, rondes, afspraken, voorschouwen, voorschouwMappen, projects, projectPosts, tauwOpdrachten, saneringen, buurtaanpak, users, bedrijf, instellingen, verlof, schouwMappen, facturen, boetesVoorMelding]
  );
  const meldingen = useMemo(() => { const w = new Set(meldingWeg); return alleMeldingen.filter((m) => !w.has(m.id)); }, [alleMeldingen, meldingWeg]);

  if (!hydrated) return <Splash />;
  if (!currentUser) return <><Login /><DevSwitcher /></>;
  // Door de beheerder afgedwongen wachtwoordwissel: eerst zelf een nieuw wachtwoord kiezen.
  if (currentUser.moetWachtwoordWijzigen) return <WachtwoordWijzigen />;

  const item = NAV.find((n) => n.key === active);
  const titel = active === "overzicht" ? "Dashboard" : active === "planning" ? "Weekplanning" : active === "projecten" ? "Projecten" : item?.label ?? "Dashboard";

  const render = () => {
    // Vangnet: onderdelen die deze gebruiker niet mag zien, ook niet via een omweg openen.
    if (item && !magZien(currentUser, item)) {
      return <div className="p-8 text-center text-sm text-ink-500">Je hebt geen toegang tot dit onderdeel.</div>;
    }
    switch (active) {
      case "overzicht":
        return <Overzicht />;
      case "mijnwerk":
        return <MijnWerk initieelProject={target?.project} />;
      case "team":
        return <Team />;
      case "projecten":
        return <Projecten key={target?.project ?? "lijst"} initieelProject={target?.project} />;
      case "projectbeheer":
        return <Projectbeheer />;
      case "planning":
        return <Planning key={target?.project ?? "geen"} projectId={target?.project} />;
      case "voorschouwen":
        return <Voorschouwen key={target?.voorschouwMap ?? "lijst"} initieelMap={target?.voorschouwMap} />;
      case "saneren":
        return <Saneren key={target?.saneringId ?? target?.saneerPd ?? "lijst"} initieelSanering={target?.saneringId} initieelPd={target?.saneerPd} />;
      case "buurtaanpak":
        return <Buurtaanpak key={target?.buurtaanpakId ?? "lijst"} initieelId={target?.buurtaanpakId} />;
      case "tauw":
        return <Bodemonderzoeken key={target?.schouwMap ?? "lijst"} initieelMap={target?.schouwMap} />;
      case "agenda":
        return <Agenda />;
      case "verlof":
        return <Verlof />;
      case "mededelingen":
        return <Mededelingen />;
      case "schouwafspraken":
        return <Schouwafspraken key={target?.schouwMap ?? "lijst"} initieelMap={target?.schouwMap} />;
      case "gas":
        return <Gasleidingen key={target?.gasProject ?? "lijst"} initieelProject={target?.gasProject} />;
      case "brieven":
        return <Brieven key={target?.ronde ?? target?.brievenMap ?? "lijst"} initieelRonde={target?.ronde} initieelMap={target?.brievenMap} />;
      case "afspraken":
        return <Afspraken key={target?.locatie ?? "lijst"} initieelLocatie={target?.locatie} />;
      case "communicatie":
        return <Communicatie />;
      case "klanten":
        return <Klantgegevens zoek={onZoek} onAdres={setAdresOpen} />;
      case "documenten":
        return <Documenten />;
      case "facturen":
        return <Facturen key={target?.nieuwFactuurProject ?? target?.factuur ?? "lijst"} initieelFactuur={target?.factuur} nieuwFactuurProject={target?.nieuwFactuurProject} />;
      case "urenstaat":
        // Staat uit (30-12-2026) — oude links/bladwijzers komen op Mijn werk uit.
        return URENSTAAT_AAN ? <Urenstaat /> : <MijnWerk initieelProject={target?.project} />;
      case "vrijedagen":
        return <VrijeDagen />;
      case "loonstroken":
        return <Loonstroken key={target?.loonWeek ?? "lijst"} loonWeek={target?.loonWeek} />;
      case "boetes":
        return <Boetes />;
      case "medewerkers":
        return <Medewerkers initieelMedewerker={target?.medewerker} />;
      case "kennisbank":
        return <Kennisbank />;
      case "werkprocessen":
        return <WerkprocessenPagina />;
      case "dagafspraken":
        return <Dagafspraken />;
      case "instellingen":
        return <Instellingen />;
      case "demo":
        return <DemoInzichten />;
      case "beheer":
        return <GebruikersToegang />;
      default:
        return <Module moduleKey={active} />;
    }
  };

  return (
    <NavContext.Provider value={navContextValue}>
    {/* Herinnering om de aankondiging in het gebouw op te hangen. Staat hier en niet op de
        saneerpagina: je moet hem zien ook als je met iets anders bezig bent. */}
    <PosterHerinnering />
    {adresOpen && <AdresDetail adres={adresOpen} afspraken={schouwafspraken} onSluit={() => setAdresOpen(null)} onOpen={(b) => { setAdresOpen(null); navigeer(b.navKey, b.target ?? null); }} />}
    {/* Meldt een nieuwe versie ook als de service worker zich niet laat vernieuwen — het geval op
        iOS waarbij de app anders van het beginscherm gegooid moest worden. */}
    <NieuweVersie />
    <div className="flex h-full overflow-hidden bg-ink-100">
      {/* Vaste zijbalk op desktop */}
      <div className="hidden md:flex">
        <Sidebar active={active} onSelect={ga} currentUser={currentUser} onLogout={onLogout} badges={sidebarBadges} />
      </div>

      {/* Uitschuifmenu op mobiel */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute left-0 top-0 h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="absolute right-3 top-4 z-10 rounded-lg p-2 text-ink-400 hover:bg-ink-100"
              title="Sluiten"
            >
              <X className="h-5 w-5" />
            </button>
            <Sidebar active={active} onSelect={ga} currentUser={currentUser} onLogout={onLogout} badges={sidebarBadges} />
          </div>
        </div>
      )}

      <div className={`flex min-w-0 flex-1 flex-col ${DONKER.has(active) ? "thema-donker" : ""}`}>
        <Topbar
          title={titel}
          onMenu={onMenu}
          meldingen={meldingen}
          onMelding={onMelding}
          onMeldingWeg={onMeldingWeg}
          onZoek={onZoek}
          onResultaat={onResultaat}
          synced={synced}
          onSync={onSync}
        />
        <DemoBalk />
        <DemoLive />
        <OfflineBanner />
        {/* Kan dit apparaat niet verbinden omdat de centrale database een ander wachtwoord kent, dan zeggen
            we dat meteen — anders werkt iemand lokaal door zonder dat er iets wordt gedeeld. */}
        {currentUser && !synced && syncProbleem === "wachtwoord" && (
          <button type="button" onClick={() => setSyncOpen(true)}
            className="flex w-full items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-left text-sm text-red-800 hover:bg-red-100">
            <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
            <span className="min-w-0 flex-1"><b>Dit apparaat synchroniseert niet.</b> De centrale database kent een ander wachtwoord voor jouw account. Tik hier om het op te lossen.</span>
          </button>
        )}
        <SyncTestModal open={syncOpen} onSluit={() => setSyncOpen(false)} onInstellingen={() => { setSyncOpen(false); navigeer("instellingen"); }} />
        {/* De key zorgt dat elke nieuwe pagina opnieuw mount, waardoor de schuif-animatie afspeelt. */}
        {/* id: deze kolom is wat er scrollt — zie lib/scroll.ts (detailpagina's beginnen bovenaan). */}
        <main id={HOOFDINHOUD_ID} className={`scrollbar-thin flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:p-6 md:pb-6`}>
          <PaginaSleutel.Provider value={active}><div key={active} className="animate-slide-in-right">{render()}</div></PaginaSleutel.Provider>
        </main>
      </div>

      <DevSwitcher />
    </div>
    </NavContext.Provider>
  );
}
