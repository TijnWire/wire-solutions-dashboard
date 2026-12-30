import { URENSTAAT_AAN } from "../lib/nav";
// Demo-inzichten (22-12-2026): klopt alles wat de collega's hebben ingediend met wat het systeem laat zien?
// ─────────────────────────────────────────────────────────────────────────────
// Links staat wat de fictieve collega's hebben ingediend (het logboek, handeling voor handeling).
// Rechts staat wat het systeem zelf telt, met precies dezelfde rekenregels als de pagina's (Mijn werk,
// Gasleidingen, Saneren, Schouwafspraken, Urenstaat, Verlof). Komen ze overeen, dan staat er een vinkje.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, XCircle, FlaskConical, Play, Pause, RotateCcw, Activity, Users, BarChart3, ShieldCheck } from "lucide-react";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { Card } from "../components/ui";
import { DEMO, verlaatDemo } from "../lib/demo";
import { DEMO_MEDEWERKERS, DEMO_IEDEREEN, demoNaam, leesDemoLog, type DemoGebeurtenis, type DemoModule } from "../lib/demoData";
import { demoServerStand } from "../lib/demoServer";
import { bodemStandTotaal } from "../lib/bodemStand";
import { telling } from "../lib/gas";
import { beeldVan, kaartjes } from "../components/SaneerWerklijst";
import { useDemoLive, zetLive } from "../components/DemoLive";

const MODULE_KLEUR: Record<DemoModule, string> = {
  Bodem: "bg-amber-100 text-amber-800", Gas: "bg-orange-100 text-orange-800", Saneren: "bg-emerald-100 text-emerald-800",
  Schouw: "bg-sky-100 text-sky-800", Brieven: "bg-blue-100 text-blue-800", Uren: "bg-violet-100 text-violet-800", Verlof: "bg-pink-100 text-pink-800",
};

function useDemoLog(): DemoGebeurtenis[] {
  const [l, setL] = useState(leesDemoLog);
  useEffect(() => { const f = () => setL(leesDemoLog()); window.addEventListener("demo-log", f); return () => window.removeEventListener("demo-log", f); }, []);
  return l;
}
function useServer() {
  const [s, setS] = useState(() => demoServerStand());
  useEffect(() => { const f = () => setS({ ...demoServerStand() }); window.addEventListener("demo-server", f); return () => window.removeEventListener("demo-server", f); }, []);
  return s;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));

export function DemoInzichten() {
  const { gasAdressen, schouwafspraken, urenstaat, verlof, rondes } = useApp();
  const { navigeer } = useNav();
  const log = useDemoLog();
  const server = useServer();
  const live = useDemoLive();
  const vandaag = new Date().toISOString().slice(0, 10);

  // Ingediend: optellen per sleutel (waarde, anders 1).
  const ingediend = useMemo(() => {
    const t: Record<string, number> = {};
    for (const g of log) t[g.sleutel] = (t[g.sleutel] ?? 0) + (g.waarde ?? 1);
    return (k: string) => t[k] ?? 0;
  }, [log]);

  // Wat het systeem telt — dezelfde functies als op de pagina's.
  const systeem = useMemo(() => {
    const bodem = bodemStandTotaal(gasAdressen, schouwafspraken, vandaag);
    const bodemLijst = gasAdressen.filter((a) => a.projectId.startsWith("bodem:"));
    const gas = telling(gasAdressen.filter((a) => a.projectId === "gp-demo-lindewijk"));
    const schouw = schouwafspraken.filter((a) => a.soort !== "bodem" && a.plaats === "Rotterdam Demo");
    const sAdr = server.adressen.filter((a) => !a.verwijderd);
    return {
      bodemBrief: bodemLijst.filter((a) => a.briefOp).length,
      bodemAf: bodem.gepland + bodem.gedaan,
      bodemOpen: bodem.open,
      bodemWeigert: bodem.weigert,
      bodemTotaal: bodem.open + bodem.gepland + bodem.gedaan,
      gas,
      schouwGepland: schouw.filter((a) => a.datum).length,
      schouwInTePlannen: schouw.filter((a) => !a.datum).length,
      schouwUitgevoerd: schouw.filter((a) => a.status === "Uitgevoerd").length,
      schouwGeannuleerd: schouw.filter((a) => a.status === "Geannuleerd").length,
      saneerAkkoord: sAdr.filter((a) => beeldVan(a) === "klaar").length,
      saneerKaartjes: sAdr.reduce((n, a) => n + kaartjes(a).length, 0),
      saneerTotaal: sAdr.length,
      uren: urenstaat.filter((u) => DEMO_IEDEREEN.some((p) => p.id === u.medewerkerId)).reduce((n, u) => n + u.uren, 0),
      briefGegooid: rondes.filter((r) => r.mapNaam === "Lindewijk centrum (demo)").reduce((n, r) => n + r.adressen.filter((a) => a.status === "Gegooid").length, 0),
      briefBlanco: rondes.filter((r) => r.mapNaam === "Lindewijk centrum (demo)").reduce((n, r) => n + (r.blancoGegooid ?? 0), 0),
      verlofOpen: verlof.filter((v) => v.status === "Aangevraagd").length,
      verlofGoed: verlof.filter((v) => v.status === "Goedgekeurd").length,
    };
  }, [gasAdressen, schouwafspraken, urenstaat, verlof, rondes, server, vandaag]);

  const controles: { groep: DemoModule; wat: string; ingediend: number; systeem: number; waar: string; nav: string }[] = [
    { groep: "Bodem", wat: "Brieven bezorgd", ingediend: ingediend("bodem.brief"), systeem: systeem.bodemBrief, waar: "Bodemonderzoeken › plaats", nav: "tauw" },
    { groep: "Bodem", wat: "Afgesproken (incl. zelf vrij inplannen)", ingediend: ingediend("bodem.afspraak") + ingediend("bodem.vrij"), systeem: systeem.bodemAf, waar: "Mijn werk › kop (Afgesproken)", nav: "mijnwerk" },
    { groep: "Bodem", wat: "Weigert", ingediend: ingediend("bodem.weigert"), systeem: systeem.bodemWeigert, waar: "Bodemonderzoeken › plaats", nav: "tauw" },
    { groep: "Gas", wat: "Brieven bezorgd", ingediend: ingediend("gas.brief"), systeem: systeem.gas.brief, waar: "Gasleidingen › Lindewijk (demo)", nav: "gas" },
    { groep: "Gas", wat: "Afgesproken", ingediend: ingediend("gas.afspraak"), systeem: systeem.gas.afgesproken, waar: "Gasleidingen › Lindewijk (demo)", nav: "gas" },
    { groep: "Gas", wat: "Niet thuis", ingediend: ingediend("gas.nietThuis"), systeem: systeem.gas.nietThuis, waar: "Gasleidingen › Lindewijk (demo)", nav: "gas" },
    { groep: "Gas", wat: "Isolatie", ingediend: ingediend("gas.isolatie"), systeem: systeem.gas.weigert, waar: "Gasleidingen › Lindewijk (demo)", nav: "gas" },
    { groep: "Schouw", wat: "Schouwen met een datum", ingediend: ingediend("schouw.gepland"), systeem: systeem.schouwGepland, waar: "Schouwafspraken › Rotterdam Demo", nav: "schouwafspraken" },
    { groep: "Schouw", wat: "Uitgevoerd", ingediend: ingediend("schouw.uitgevoerd"), systeem: systeem.schouwUitgevoerd, waar: "Schouwafspraken › Rotterdam Demo", nav: "schouwafspraken" },
    { groep: "Schouw", wat: "Geannuleerd", ingediend: ingediend("schouw.geannuleerd"), systeem: systeem.schouwGeannuleerd, waar: "Schouwafspraken › Rotterdam Demo", nav: "schouwafspraken" },
    { groep: "Schouw", wat: "Nog in te plannen", ingediend: ingediend("schouw.inTePlannen"), systeem: systeem.schouwInTePlannen, waar: "Schouwafspraken › Rotterdam Demo", nav: "schouwafspraken" },
    { groep: "Saneren", wat: "Afgesproken (akkoord)", ingediend: ingediend("saneer.akkoord"), systeem: systeem.saneerAkkoord, waar: "Saneren › dossier › Adressen", nav: "saneren" },
    { groep: "Saneren", wat: "Kaartjes in de bus", ingediend: ingediend("saneer.kaartje"), systeem: systeem.saneerKaartjes, waar: "Saneren › dossier › Adressen", nav: "saneren" },
    { groep: "Brieven", wat: "Brieven gegooid (2 medewerkers)", ingediend: ingediend("brief.gegooid"), systeem: systeem.briefGegooid, waar: "Brieven › Lindewijk centrum (demo)", nav: "brieven" },
    { groep: "Brieven", wat: "Blanco's gegooid", ingediend: ingediend("brief.blanco"), systeem: systeem.briefBlanco, waar: "Brieven › Blanco's gegooid", nav: "brieven" },
    ...(!URENSTAAT_AAN ? [] : [{ groep: "Uren" as const, wat: "Gewerkte uren (totaal)", ingediend: ingediend("uren.uren"), systeem: systeem.uren, waar: "Urenstaat", nav: "urenstaat" }]),
    { groep: "Verlof", wat: "Openstaande aanvragen", ingediend: ingediend("verlof.open"), systeem: systeem.verlofOpen, waar: "Verlof", nav: "verlof" },
    { groep: "Verlof", wat: "Goedgekeurd (incl. ziek)", ingediend: ingediend("verlof.goed"), systeem: systeem.verlofGoed, waar: "Verlof", nav: "verlof" },
  ];
  const goed = controles.filter((c) => Math.abs(c.ingediend - c.systeem) < 0.001).length;

  // Per medewerker: wat heeft ieder gedaan?
  const perPersoon = useMemo(() => DEMO_MEDEWERKERS.map((m) => {
    const eigen = log.filter((g) => g.wie === m.id);
    const tel = (k: string) => eigen.filter((g) => g.sleutel === k).reduce((n, g) => n + (g.waarde ?? 1), 0);
    return { ...m, brieven: tel("bodem.brief") + tel("gas.brief") + tel("brief.gegooid"), afspraken: tel("bodem.afspraak") + tel("gas.afspraak") + tel("saneer.akkoord"), kaartjes: tel("saneer.kaartje"), uren: tel("uren.uren"), totaal: eigen.length };
  }), [log]);
  const maxAfspraken = Math.max(1, ...perPersoon.map((p) => p.afspraken));

  // Inzichten
  const inzichten = useMemo(() => {
    const brieven = ingediend("bodem.brief") + ingediend("gas.brief");
    const afspraken = ingediend("bodem.afspraak") + ingediend("gas.afspraak");
    const conversie = brieven ? Math.round((afspraken / brieven) * 100) : 0;
    const viaDeur = systeem.gas.viaDeur, viaTel = systeem.gas.viaTelefoon;
    const besteMw = [...perPersoon].sort((a, b) => b.afspraken - a.afspraken)[0];
    const komend = schouwafspraken.filter((a) => a.datum >= vandaag && a.status === "Ingepland").length + gasAdressen.filter((a) => a.projectId === "gp-demo-lindewijk" && a.status === "afgesproken" && (a.datum ?? "") >= vandaag).length;
    const urenPP = perPersoon.length ? perPersoon.reduce((n, p) => n + p.uren, 0) / perPersoon.length : 0;
    const saneerPct = systeem.saneerTotaal ? Math.round((systeem.saneerAkkoord / systeem.saneerTotaal) * 100) : 0;
    return [
      { kop: `${conversie}%`, tekst: "van de bezorgde brieven (bodem + gas) leidt tot een afspraak" },
      { kop: `${viaTel} : ${viaDeur}`, tekst: "gas-afspraken via de telefoon tegenover aan de deur" },
      { kop: `${systeem.bodemOpen}`, tekst: "bodemadressen nog af te spreken — daar moet nog gebeld worden" },
      { kop: `${saneerPct}%`, tekst: `van de saneeradressen is akkoord (${systeem.saneerAkkoord} van ${systeem.saneerTotaal})` },
      { kop: besteMw ? besteMw.naam.split(" ")[0] : "—", tekst: `maakte de meeste afspraken (${besteMw?.afspraken ?? 0})` },
      { kop: `${komend}`, tekst: "afspraken staan vanaf vandaag in de planning (bodem, schouw en gas)" },
      { kop: fmt(urenPP), tekst: "uur gemiddeld per medewerker ingevuld in de urenstaat" },
      { kop: `${systeem.verlofOpen}`, tekst: "verlofaanvraag wacht op een beslissing" },
    ];
  }, [ingediend, systeem, perPersoon, schouwafspraken, gasAdressen, vandaag]);

  if (!DEMO) return <div className="p-8 text-center text-sm text-ink-500">Deze pagina bestaat alleen in de demo-omgeving.</div>;

  return (
    <div className="space-y-5">
      <section className="mw-paneel relative overflow-hidden rounded-3xl p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-400 to-fuchsia-600"><FlaskConical className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-[.2em] text-violet-200">Demo-omgeving</div>
            <h1 className="text-2xl font-extrabold tracking-tight">Klopt alles?</h1>
            <p className="text-sm text-white/70">{DEMO_MEDEWERKERS.length} fictieve medewerkers, {log.length} handelingen ingediend. Links wat zij invoerden, rechts wat het systeem zelf telt.</p>
          </div>
          <div className={`rounded-2xl px-4 py-3 text-center ${goed === controles.length ? "bg-green-500/20 ring-1 ring-green-400/40" : "bg-red-500/20 ring-1 ring-red-400/40"}`}>
            <div className="text-3xl font-extrabold tabular-nums">{goed}/{controles.length}</div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/70">controles kloppen</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4 text-sm font-semibold">
          <button type="button" onClick={() => zetLive(!live)} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 hover:bg-white/25">
            {live ? <><Pause className="h-4 w-4" /> Collega's pauzeren</> : <><Play className="h-4 w-4" /> Collega's live laten werken</>}
          </button>
          <button type="button" onClick={() => void verlaatDemo(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 hover:bg-white/20">
            <RotateCcw className="h-4 w-4" /> Demo opnieuw beginnen
          </button>
          {live && <span className="inline-flex items-center gap-1.5 text-xs font-normal text-white/70"><span className="h-2 w-2 animate-pulse rounded-full bg-green-400" /> Elke paar seconden doet een collega iets; de cijfers hieronder (en op elke pagina) lopen mee.</span>}
        </div>
      </section>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3 text-sm font-bold text-ink-900"><ShieldCheck className="h-4 w-4 text-brand-600" /> Controle: ingediend tegenover wat het systeem toont</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-ink-50 text-left text-xs font-semibold text-ink-500">
              <tr><th className="px-4 py-2">Onderdeel</th><th className="px-2 py-2">Wat</th><th className="px-2 py-2 text-right">Ingediend</th><th className="px-2 py-2 text-right">Systeem</th><th className="px-2 py-2" /><th className="px-4 py-2">Te zien op</th></tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {controles.map((c) => {
                const ok = Math.abs(c.ingediend - c.systeem) < 0.001;
                return (
                  <tr key={c.groep + c.wat} className={ok ? "" : "bg-red-50"}>
                    <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${MODULE_KLEUR[c.groep]}`}>{c.groep}</span></td>
                    <td className="px-2 py-2 text-ink-800">{c.wat}</td>
                    <td className="px-2 py-2 text-right font-bold tabular-nums">{fmt(c.ingediend)}</td>
                    <td className="px-2 py-2 text-right font-bold tabular-nums">{fmt(c.systeem)}</td>
                    <td className="px-2 py-2">{ok ? <CheckCircle2 className="h-5 w-5 text-green-600" /> : <XCircle className="h-5 w-5 text-red-600" />}</td>
                    <td className="px-4 py-2"><button type="button" onClick={() => navigeer(c.nav)} className="text-xs font-semibold text-brand-700 hover:underline">{c.waar} →</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div>
        <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-ink-700"><BarChart3 className="h-4 w-4 text-brand-600" /> Inzichten</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {inzichten.map((z) => (
            <Card key={z.tekst} className="p-4">
              <div className="text-2xl font-extrabold tracking-tight text-ink-900">{z.kop}</div>
              <div className="mt-1 text-xs leading-snug text-ink-500">{z.tekst}</div>
            </Card>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3 text-sm font-bold text-ink-900"><Users className="h-4 w-4 text-brand-600" /> Per medewerker</div>
        <div className="divide-y divide-ink-100">
          {perPersoon.map((p) => (
            <div key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[180px_1fr_auto]">
              <div className="font-semibold text-ink-900">{p.naam}</div>
              <div className="order-3 col-span-2 sm:order-none sm:col-span-1">
                <div className="h-2.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-green-500" style={{ width: `${(p.afspraken / maxAfspraken) * 100}%` }} /></div>
              </div>
              <div className="flex gap-3 text-xs text-ink-600 tabular-nums">
                <span><b className="text-ink-900">{p.afspraken}</b> afspraken</span>
                <span><b className="text-ink-900">{p.brieven}</b> brieven</span>
                <span><b className="text-ink-900">{p.kaartjes}</b> kaartjes</span>
                <span><b className="text-ink-900">{fmt(p.uren)}</b> uur</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3 text-sm font-bold text-ink-900"><Activity className="h-4 w-4 text-brand-600" /> Wat er is ingediend (nieuwste eerst)</div>
        <div className="max-h-[420px] divide-y divide-ink-100 overflow-y-auto">
          {[...log].reverse().slice(0, 80).map((g) => (
            <div key={g.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${MODULE_KLEUR[g.module]}`}>{g.module}</span>
              <span className="min-w-0 flex-1 truncate"><b className="text-ink-900">{demoNaam(g.wie)}</b> <span className="text-ink-600">· {g.actie} · {g.wat}</span></span>
              <span className="shrink-0 text-xs tabular-nums text-ink-400">{new Date(g.op).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
