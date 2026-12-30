import { URENSTAAT_AAN } from "../lib/nav";
// Demo-omgeving: de balk bovenin en de "live" collega's (22-12-2026).
// Staat de live simulatie aan, dan doet elke paar seconden een fictieve collega iets in het systeem:
// een brief bezorgen, een afspraak maken, een kaartje in de bus doen, uren invullen. Dat gaat via
// dezelfde functies als wanneer een echte medewerker op de knop drukt — en het komt in het logboek.
// Zo zie je op elke pagina de cijfers live meelopen en kan de controle ze naast het logboek leggen.
import { useEffect, useRef, useState } from "react";
import { FlaskConical, Play, Pause, LogOut } from "lucide-react";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { DEMO, verlaatDemo } from "../lib/demo";
import { DEMO_MEDEWERKERS, demoNaam, voegDemoLogToe, werkdag, leesDemoLog } from "../lib/demoData";
import { demoServerStand, demoServerWijzigAdres } from "../lib/demoServer";

const LIVE_KEY = "wire.demoLive";
export const leesLive = () => { try { return localStorage.getItem(LIVE_KEY) === "1"; } catch { return false; } };
export const zetLive = (aan: boolean) => { try { localStorage.setItem(LIVE_KEY, aan ? "1" : "0"); } catch { /* */ } window.dispatchEvent(new Event("demo-live")); };

export function useDemoLive(): boolean {
  const [aan, setAan] = useState(leesLive);
  useEffect(() => { const f = () => setAan(leesLive()); window.addEventListener("demo-live", f); return () => window.removeEventListener("demo-live", f); }, []);
  return aan;
}

export function DemoBalk() {
  const live = useDemoLive();
  const { navigeer } = useNav();
  const [laatste, setLaatste] = useState(() => leesDemoLog().slice(-1)[0]);
  useEffect(() => { const f = () => setLaatste(leesDemoLog().slice(-1)[0]); window.addEventListener("demo-log", f); return () => window.removeEventListener("demo-log", f); }, []);
  if (!DEMO) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 bg-gradient-to-r from-violet-700 to-fuchsia-700 px-4 py-2 text-xs font-semibold text-white">
      <FlaskConical className="h-4 w-4 shrink-0" />
      <button type="button" onClick={() => navigeer("demo")} className="underline-offset-2 hover:underline">Demo-omgeving · fictieve collega's · niets gaat naar de echte database</button>
      {live && laatste && <span className="hidden min-w-0 truncate font-normal text-white/80 md:inline">· {demoNaam(laatste.wie)}: {laatste.actie} — {laatste.wat}</span>}
      <span className="ml-auto flex items-center gap-1.5">
        <button type="button" onClick={() => zetLive(!live)} className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25">
          {live ? <><Pause className="h-3.5 w-3.5" /> Pauzeer collega's</> : <><Play className="h-3.5 w-3.5" /> Collega's live laten werken</>}
        </button>
        <button type="button" onClick={() => void verlaatDemo()} className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 hover:bg-white/25">
          <LogOut className="h-3.5 w-3.5" /> Demo verlaten
        </button>
      </span>
    </div>
  );
}

export function DemoLive() {
  const app = useApp();
  const live = useDemoLive();
  const ref = useRef(app);
  ref.current = app;
  useEffect(() => {
    if (!DEMO || !live) return;
    const t = setInterval(() => { try { stap(ref.current); } catch { /* volgende keer beter */ } }, 3500);
    return () => clearInterval(t);
  }, [live]);
  return null;
}

type App = ReturnType<typeof useApp>;
function stap(app: App) {
  const nu = new Date();
  const kies = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
  const tel = () => `06${Math.floor(10000000 + Math.random() * 89999999)}`;
  const opties: (() => boolean)[] = [
    // Gasleidingen: brief bezorgen of een afspraak maken
    () => {
      const open = app.gasAdressen.filter((a) => a.projectId === "gp-demo-lindewijk" && (a.status === "open" || a.status === "niet_thuis"));
      if (!open.length) return false;
      const a = kies(open);
      const wie = kies(["d-daan", "d-priya"]);
      const adres = `${a.straat} ${a.huisnummer}`;
      if (!a.briefOp) {
        app.updateGasAdressen([a.id], { briefOp: nu.toISOString(), briefDoor: wie });
        voegDemoLogToe({ op: nu.toISOString(), wie, module: "Gas", actie: "Brief bezorgd", wat: adres, sleutel: "gas.brief" });
      } else {
        const datum = werkdag(nu, 2 + Math.floor(Math.random() * 10));
        const blok = Math.random() < 0.5 ? "ochtend" : "middag";
        const via = Math.random() < 0.7 ? "telefoon" : "deur";
        const wasNietThuis = a.status === "niet_thuis";
        app.updateGasAdressen([a.id], { status: "afgesproken", datum, blok, via, telefoon: a.telefoon || tel(), afgesprokenOp: nu.toISOString(), afgesprokenDoor: wie });
        voegDemoLogToe({ op: nu.toISOString(), wie, module: "Gas", actie: `Afspraak (${via})`, wat: `${adres} · ${datum} ${blok}`, sleutel: "gas.afspraak" });
        // Wie eerst "niet thuis" was, telt daar niet meer mee.
        if (wasNietThuis) voegDemoLogToe({ op: nu.toISOString(), wie, module: "Gas", actie: "Niet thuis → nu afgesproken", wat: adres, sleutel: "gas.nietThuis", waarde: -1 });
      }
      return true;
    },
    // Bodemonderzoek: gebeld, afspraak in de planning
    () => {
      const metAfspraak = new Set(app.schouwafspraken.filter((x) => x.soort === "bodem" && x.status !== "Geannuleerd").map((x) => `${x.straat}|${x.huisnummer}`));
      const open = app.gasAdressen.filter((a) => a.projectId.startsWith("bodem:") && a.briefOp && a.status === "open" && !metAfspraak.has(`${a.straat}|${a.huisnummer}`));
      if (!open.length) return false;
      const a = kies(open);
      const map = app.schouwMappen.find((m) => m.soort === "bodem" && m.naam.toLowerCase() === a.projectId.slice(6));
      const wie = map?.toegewezenAan ?? "d-sanne";
      const datum = werkdag(nu, 1 + Math.floor(Math.random() * 8));
      app.addSchouw({ straat: a.straat, huisnummer: a.huisnummer, postcode: a.postcode, plaats: a.plaats, contactNaam: "Fam. Demo", telefoon: tel(), datum, tijd: kies(["08:00", "10:00", "13:00", "15:00"]), soort: "bodem", toegewezenAan: wie, status: "Ingepland", notitie: "", pdNummer: map?.pdNummer });
      voegDemoLogToe({ op: nu.toISOString(), wie, module: "Bodem", actie: "Afspraak gemaakt", wat: `${a.straat} ${a.huisnummer}, ${a.plaats} · ${datum}`, sleutel: "bodem.afspraak" });
      return true;
    },
    // Saneren: bewoner gebeld en akkoord, of een kaartje in de bus
    () => {
      const open = demoServerStand().adressen.filter((a) => !a.verwijderd && a.belstatus !== "akkoord");
      if (!open.length) return false;
      const a = kies(open);
      const wie = a.pd_nummer === "PD900102" ? "d-sanne" : "d-priya";
      const adres = `${a.straat} ${a.huisnummer}`;
      if (!a.telefoon.trim() && Math.random() < 0.5) {
        const k = [...(a.kaartje_op ?? "").split(",").filter(Boolean), nu.toISOString().slice(0, 10)];
        demoServerWijzigAdres(a.id, { kaartje_op: k.join(","), bezoeken: (a.bezoeken || 0) + 1 });
        voegDemoLogToe({ op: nu.toISOString(), wie, module: "Saneren", actie: "Kaartje in de bus", wat: adres, sleutel: "saneer.kaartje" });
      } else {
        demoServerWijzigAdres(a.id, { belstatus: "akkoord", telefoon: a.telefoon || tel() });
        voegDemoLogToe({ op: nu.toISOString(), wie, module: "Saneren", actie: "Afgesproken (gebeld)", wat: adres, sleutel: "saneer.akkoord" });
      }
      return true;
    },
    // Uren: wie vandaag nog niets heeft ingevuld
    () => {
      const vandaag = new Date().toISOString().slice(0, 10);
      if (!URENSTAAT_AAN) return false; // urenstaat staat uit (30-12-2026)
      const nog = DEMO_MEDEWERKERS.filter((m) => !app.urenstaat.some((u) => u.medewerkerId === m.id && u.datum === vandaag));
      if (!nog.length) return false;
      const m = kies(nog);
      const uren = Math.random() < 0.3 ? 7.5 : 8;
      app.addUren({ medewerkerId: m.id, datum: vandaag, begin: "08:00", eind: uren === 8 ? "16:30" : "16:00", pauze: 30, uren });
      voegDemoLogToe({ op: nu.toISOString(), wie: m.id, module: "Uren", actie: "Uren ingevuld", wat: `${vandaag} · ${String(uren).replace(".", ",")} uur`, sleutel: "uren.uren", waarde: uren });
      return true;
    },
  ];
  // Willekeurige volgorde; de eerste die iets kan doen, doet het.
  for (const o of opties.sort(() => Math.random() - 0.5)) if (o()) return;
}
