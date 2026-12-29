import { pdTekst } from "../lib/pd";
// Rapportage — een BI-dashboard (in de geest van Power BI) bovenop de data van de app zelf.
// ─────────────────────────────────────────────────────────────────────────────
// Eén filterbalk (periode + opdrachtgever) stuurt alle tegels, grafieken en de tabel tegelijk aan.
// Alles wordt hier in de browser uitgerekend uit dezelfde gegevens die de rest van de app gebruikt:
// facturen (met PV-staten), brievenrondes, schouw- en bodemafspraken, de urenstaat en verlof.
import { useMemo, useState } from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line, Cell,
} from "recharts";
import { Download, Euro, Hourglass, Landmark, Mailbox, CalendarCheck, Clock, TrendingUp, Timer, Filter } from "lucide-react";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import type { Factuur, Verlof } from "../lib/types";
import { pvFase, vervaldatum, dagenTussen, vandaagISO } from "../lib/pvStaten";

const KLEUR = { oranje: "#fb923c", groen: "#a3e635", amber: "#fbbf24", blauw: "#38bdf8", grijs: "#94a3b8", rood: "#f43f5e", paars: "#a78bfa", donker: "#e7e5e4" };
const NL_MAAND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

const euro = (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euroKort = (n: number) => (Math.abs(n) >= 1000 ? `€${(n / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}k` : `€${Math.round(n)}`);
const excl = (f: Factuur) => f.regels.reduce((s, r) => s + (Number(r.aantal) || 0) * (Number(r.prijs) || 0), 0);
const incl = (f: Factuur) => excl(f) * (1 + (f.btwPercentage ?? 21) / 100);
const isoDag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Periode = "maand" | "kwartaal" | "jaar" | "12m" | "alles";
const PERIODES: { key: Periode; label: string }[] = [
  { key: "maand", label: "Deze maand" },
  { key: "kwartaal", label: "Dit kwartaal" },
  { key: "jaar", label: "Dit jaar" },
  { key: "12m", label: "12 maanden" },
  { key: "alles", label: "Alles" },
];

function grenzen(p: Periode): { van: string; tot: string } {
  const nu = new Date();
  const tot = isoDag(nu);
  if (p === "maand") return { van: isoDag(new Date(nu.getFullYear(), nu.getMonth(), 1)), tot };
  if (p === "kwartaal") return { van: isoDag(new Date(nu.getFullYear(), Math.floor(nu.getMonth() / 3) * 3, 1)), tot };
  if (p === "jaar") return { van: `${nu.getFullYear()}-01-01`, tot };
  if (p === "12m") return { van: isoDag(new Date(nu.getFullYear(), nu.getMonth() - 11, 1)), tot };
  return { van: "0000-01-01", tot: "9999-12-31" };
}

// Maanden die de grafieken laten zien: binnen de periode, maximaal 12 (bij "deze maand" de laatste 6 voor context).
function maandenVoor(p: Periode): { sleutel: string; label: string }[] {
  const n = p === "maand" ? 6 : p === "kwartaal" ? 6 : p === "jaar" ? new Date().getMonth() + 1 : 12;
  const nu = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(nu.getFullYear(), nu.getMonth() - (n - 1 - i), 1);
    return { sleutel: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${NL_MAAND[d.getMonth()]}` };
  });
}

// Werkdagen (ma–vr) van een verlofperiode, per maand.
function werkdagenPerMaand(v: Verlof): Map<string, number> {
  const uit = new Map<string, number>();
  if (!v.van) return uit;
  const d = new Date(v.van + "T12:00:00");
  const eind = new Date((v.tot || v.van) + "T12:00:00");
  for (let i = 0; d <= eind && i < 400; i++) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) { const k = isoDag(d).slice(0, 7); uit.set(k, (uit.get(k) ?? 0) + 1); }
    d.setDate(d.getDate() + 1);
  }
  return uit;
}

const FASE_LABEL: Record<string, string> = { wacht: "Ter goedkeuring bij opdrachtgever", afgekeurd: "Afgekeurd", goedgekeurd: "Goedgekeurd", administratie: "Bij financiële administratie", geen: "Verstuurd" };

function Tegel({ icon: Icon, label, waarde, sub, kleur, onClick }: { icon: typeof Euro; label: string; waarde: string; sub?: string; kleur: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="rap-paneel group p-4 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-white/20">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border" style={{ background: kleur + "14", borderColor: kleur + "40", color: kleur }}><Icon className="h-4 w-4" /></span>
        <span className="min-w-0 text-xs font-semibold leading-tight text-white/65">{label}</span>
      </div>
      <div className="rap-cijfer mt-2.5 text-2xl font-bold tracking-tight sm:text-[1.7rem]">{waarde}</div>
      {sub && <div className="mt-0.5 text-xs text-white/45">{sub}</div>}
    </button>
  );
}

const tooltipStijl = { borderRadius: 12, border: "1px solid rgba(255,255,255,.12)", background: "rgba(31,15,4,.95)", color: "#fff", boxShadow: "0 12px 30px -12px rgba(0,0,0,.6)", fontSize: 12 };

export function Rapportage() {
  const { facturen, rondes, schouwafspraken, verlof, users, gasAdressen, gasProjecten } = useApp();
  const gasActief = useMemo(() => new Set(gasProjecten.filter((g) => !g.gearchiveerd).map((g) => g.id)), [gasProjecten]);
  const { navigeer } = useNav();
  const [periode, setPeriode] = useState<Periode>("12m");
  const [klant, setKlant] = useState("");
  const { van, tot } = grenzen(periode);
  const inPeriode = (d?: string) => !!d && d.slice(0, 10) >= van && d.slice(0, 10) <= tot;
  const vandaag = vandaagISO();
  const maanden = useMemo(() => maandenVoor(periode), [periode]);
  const naam = (id: string) => users.find((u) => u.id === id)?.naam ?? "Onbekend";

  const klanten = useMemo(() => [...new Set(facturen.map((f) => f.klantNaam).filter(Boolean))].sort((a, b) => a.localeCompare(b, "nl")), [facturen]);
  const fac = useMemo(() => facturen.filter((f) => !klant || f.klantNaam === klant), [facturen, klant]);

  const c = useMemo(() => {
    const echt = fac.filter((f) => f.status !== "Concept");
    const periodeF = echt.filter((f) => inPeriode(f.datum));
    const gefactureerd = periodeF.reduce((s, f) => s + excl(f), 0);
    const ontvangen = periodeF.filter((f) => f.status === "Betaald").reduce((s, f) => s + excl(f), 0);
    const open = echt.filter((f) => f.status !== "Betaald");
    const openBedrag = open.reduce((s, f) => s + incl(f), 0);
    const pvWacht = fac.filter((f) => pvFase(f) === "wacht");
    const pvWachtBedrag = pvWacht.reduce((s, f) => s + incl(f), 0);
    const pvGemOpen = pvWacht.length ? Math.round(pvWacht.reduce((s, f) => s + dagenTussen(f.pv!.verstuurdOp, vandaag), 0) / pvWacht.length) : 0;
    const goedgekeurd = fac.filter((f) => f.pv?.goedgekeurdOp && inPeriode(f.pv.goedgekeurdOp));
    const doorloop = goedgekeurd.length ? Math.round(goedgekeurd.reduce((s, f) => s + dagenTussen(f.pv!.verstuurdOp, f.pv!.goedgekeurdOp!), 0) / goedgekeurd.length) : null;
    const teLaat = fac.filter((f) => pvFase(f) === "administratie" && vervaldatum(f) < vandaag);

    // Productie
    let brieven = 0;
    for (const r of rondes) {
      if ((r as { verwijderd?: boolean }).verwijderd) continue;
      const terug = r.doorgestuurdOp ?? r.gecontroleerdOp ?? r.verstuurdOp ?? r.toegewezenOp ?? r.aangemaakt;
      for (const a of r.adressen) if (!a.ontbreekt && a.status === "Gegooid" && inPeriode(a.gegooidOp ?? terug)) brieven++;
    }
    // Afspraken gemaakt (op afspraakdatum in de periode) — de uitvoering bewaakt de opdrachtgever.
    // Alle afspraken samen (25-12-2026): schouw, bodemonderzoek én gasleidingen — zonder projecten te noemen.
    const afspraken = schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && inPeriode(a.datum)).length
      + gasAdressen.filter((a) => a.status === "afgesproken" && gasActief.has(a.projectId) && inPeriode(a.datum)).length;
    let afwezigDagen = 0;
    for (const v of verlof) {
      if (v.status === "Afgewezen" || (v.type !== "Ziek" && v.status !== "Goedgekeurd")) continue;
      for (const [k, n] of werkdagenPerMaand(v)) if (inPeriode(`${k}-15`)) afwezigDagen += n;
    }
    return { gefactureerd, ontvangen, open, openBedrag, pvWacht, pvWachtBedrag, pvGemOpen, doorloop, teLaat, brieven, afspraken, afwezigDagen, aantalF: periodeF.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fac, rondes, schouwafspraken, gasAdressen, gasActief, verlof, van, tot, vandaag]);

  // Omzet per maand, opgesplitst naar waar het geld nu staat.
  const omzetMaand = useMemo(() => maanden.map((m) => {
    const fs = fac.filter((f) => f.status !== "Concept" && f.datum.slice(0, 7) === m.sleutel);
    const som = (pred: (f: Factuur) => boolean) => Math.round(fs.filter(pred).reduce((s, f) => s + excl(f), 0));
    return {
      maand: m.label,
      Betaald: som((f) => f.status === "Betaald"),
      "Bij financiële administratie": som((f) => f.status !== "Betaald" && pvFase(f) !== "wacht" && pvFase(f) !== "goedgekeurd"),
      "Goedgekeurd": som((f) => pvFase(f) === "goedgekeurd"),
      "Ter goedkeuring": som((f) => pvFase(f) === "wacht"),
    };
  }), [fac, maanden]);

  // Waar staat het openstaande geld (incl. btw)?
  const geldStroom = useMemo(() => {
    const open = fac.filter((f) => f.status !== "Concept" && f.status !== "Betaald");
    const som = (fs: Factuur[]) => Math.round(fs.reduce((s, f) => s + incl(f), 0));
    const adm = open.filter((f) => pvFase(f) === "administratie");
    return [
      { naam: "Ter goedkeuring bij opdrachtgever", bedrag: som(open.filter((f) => pvFase(f) === "wacht")), kleur: KLEUR.amber },
      { naam: "Goedgekeurd", bedrag: som(open.filter((f) => pvFase(f) === "goedgekeurd")), kleur: KLEUR.groen },
      { naam: "Bij financiële administratie — op tijd", bedrag: som(adm.filter((f) => vervaldatum(f) >= vandaag)), kleur: KLEUR.blauw },
      { naam: "Bij financiële administratie — te laat", bedrag: som(adm.filter((f) => vervaldatum(f) < vandaag)), kleur: KLEUR.rood },
      { naam: "Verstuurd (zonder goedkeuringsroute)", bedrag: som(open.filter((f) => pvFase(f) === "geen")), kleur: KLEUR.grijs },
    ];
  }, [fac, vandaag]);

  // Ouderdom van openstaande facturen (dagen sinds factuurdatum).
  const ouderdom = useMemo(() => {
    const bakken = [{ naam: "0–14 d", max: 14 }, { naam: "15–30 d", max: 30 }, { naam: "31–60 d", max: 60 }, { naam: "61–90 d", max: 90 }, { naam: "90+ d", max: Infinity }];
    const open = fac.filter((f) => f.status !== "Concept" && f.status !== "Betaald");
    const telling = bakken.map((b) => ({ naam: b.naam, bedrag: 0, aantal: 0 }));
    for (const f of open) {
      const d = dagenTussen(f.datum, vandaag);
      const i = bakken.findIndex((b) => d <= b.max);
      telling[i].bedrag += incl(f); telling[i].aantal++;
    }
    return telling.map((t) => ({ ...t, bedrag: Math.round(t.bedrag) }));
  }, [fac, vandaag]);

  // Omzet per opdrachtgever (excl. btw, in de periode).
  const perKlant = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of facturen) if (f.status !== "Concept" && inPeriode(f.datum)) m.set(f.klantNaam || "Onbekend", (m.get(f.klantNaam || "Onbekend") ?? 0) + excl(f));
    return [...m.entries()].map(([naam, bedrag]) => ({ naam, bedrag: Math.round(bedrag) })).sort((a, b) => b.bedrag - a.bedrag).slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facturen, van, tot]);

  // Productie per maand: brieven bezorgd en afspraken gemaakt.
  const productie = useMemo(() => maanden.map((m) => {
    let brieven = 0;
    for (const r of rondes) {
      if ((r as { verwijderd?: boolean }).verwijderd) continue;
      const terug = r.doorgestuurdOp ?? r.gecontroleerdOp ?? r.verstuurdOp ?? r.toegewezenOp ?? r.aangemaakt;
      for (const a of r.adressen) if (!a.ontbreekt && a.status === "Gegooid" && (a.gegooidOp ?? terug ?? "").slice(0, 7) === m.sleutel) brieven++;
    }
    const sch = schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && a.datum.slice(0, 7) === m.sleutel);
    return { maand: m.label, Brieven: brieven, Schouwafspraken: sch.filter((a) => a.soort !== "bodem").length, Bodemonderzoek: sch.filter((a) => a.soort === "bodem").length };
  }), [maanden, rondes, schouwafspraken, vandaag]);

  // Afwezigheid per maand (werkdagen), goedgekeurd verlof + alle ziekmeldingen.
  const afwezig = useMemo(() => {
    const t = new Map(maanden.map((m) => [m.sleutel, { Vakantie: 0, Verlof: 0, Ziek: 0 }]));
    for (const v of verlof) {
      if (v.status === "Afgewezen" || (v.type !== "Ziek" && v.status !== "Goedgekeurd")) continue;
      for (const [k, n] of werkdagenPerMaand(v)) { const r = t.get(k); if (r) r[v.type] += n; }
    }
    return maanden.map((m) => ({ maand: m.label, ...t.get(m.sleutel)! }));
  }, [verlof, maanden]);
  // Zelfde, maar per medewerker × maand — voor de heatmap.
  const afwezigPerMw = useMemo(() => {
    const rijen = new Map<string, Map<string, { Vakantie: number; Verlof: number; Ziek: number }>>();
    for (const v of verlof) {
      if (v.status === "Afgewezen" || (v.type !== "Ziek" && v.status !== "Goedgekeurd")) continue;
      for (const [k, n] of werkdagenPerMaand(v)) {
        if (!maanden.some((m) => m.sleutel === k)) continue;
        const r = rijen.get(v.medewerkerId) ?? new Map(); rijen.set(v.medewerkerId, r);
        const c = r.get(k) ?? { Vakantie: 0, Verlof: 0, Ziek: 0 }; c[v.type] += n; r.set(k, c);
      }
    }
    return [...rijen.entries()].map(([id, r]) => ({ id, naam: naam(id), cellen: r, totaal: [...r.values()].reduce((s, c) => s + c.Vakantie + c.Verlof + c.Ziek, 0) }))
      .sort((a, b) => b.totaal - a.totaal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verlof, maanden, users]);

  // Tabel: oudste openstaande facturen.
  const openLijst = useMemo(() => fac.filter((f) => f.status !== "Concept" && f.status !== "Betaald")
    .map((f) => ({ f, dagen: Math.max(0, dagenTussen(f.datum, vandaag)), fase: pvFase(f), laat: pvFase(f) === "administratie" && vervaldatum(f) < vandaag }))
    .sort((a, b) => b.dagen - a.dagen).slice(0, 8), [fac, vandaag]);

  const exporteer = () => {
    const kop = ["Factuurnummer", "Datum", "Klant", "PD-nummer", "Status", "Fase", "Excl. btw", "Incl. btw", "Opdrachtgever (keurt goed)", "Ter goedkeuring verstuurd", "SIN-nummer", "Goedgekeurd op", "Bij financiële administratie", "Vervaldatum"];
    const rij = (f: Factuur) => [f.nummer, f.datum, f.klantNaam, f.pdNummer ?? "", f.status, FASE_LABEL[pvFase(f)] ?? pvFase(f), excl(f).toFixed(2).replace(".", ","), incl(f).toFixed(2).replace(".", ","),
      f.pv?.projectleider ?? "", f.pv?.verstuurdOp ?? "", f.pv?.code ?? "", f.pv?.goedgekeurdOp ?? "", f.pv?.naarAdministratieOp ?? "", f.pv?.naarAdministratieOp ? vervaldatum(f) : ""];
    const csv = [kop, ...fac.map(rij)].map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `WIRE_facturen_${vandaag}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const periodeLabel = PERIODES.find((p) => p.key === periode)!.label.toLowerCase();
  const leeg = (t: string) => <div className="flex h-[220px] items-center justify-center text-sm text-white/40">{t}</div>;
  const heeftOmzet = omzetMaand.some((m) => m.Betaald + m["Bij financiële administratie"] + m["Goedgekeurd"] + m["Ter goedkeuring"] > 0);
  const as = { tick: { fontSize: 11, fill: "rgba(255,255,255,.5)" }, tickLine: false, axisLine: false } as const;
  const raster = <CartesianGrid strokeDasharray="2 6" vertical={false} stroke="rgba(255,255,255,.09)" />;
  const legenda = <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: "rgba(255,255,255,.7)" }} />;
  const afwTot = afwezig.reduce((t, m) => ({ Vakantie: t.Vakantie + m.Vakantie, Verlof: t.Verlof + m.Verlof, Ziek: t.Ziek + m.Ziek }), { Vakantie: 0, Verlof: 0, Ziek: 0 });
  const AFW_KLEUR = { Vakantie: "#38bdf8", Verlof: "#a78bfa", Ziek: "#f43f5e" } as const;

  return (
    <div className="rap-futur relative overflow-hidden rounded-3xl p-3 text-white sm:p-6">
      <style>{`
        .rap-futur{background:
          radial-gradient(700px 380px at 12% -8%, rgba(234,88,12,.32), transparent 60%),
          linear-gradient(135deg, #3b1e07 0%, rgba(40,19,4,0) 55%),
          linear-gradient(180deg,#2a1505 0%,#190b02 100%);
          box-shadow:0 24px 60px -32px rgba(79,42,8,.75);}
        .rap-futur:before{content:"";position:absolute;inset:0;pointer-events:none;
          background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);
          background-size:36px 36px;mask-image:linear-gradient(180deg,#000 0%,transparent 85%);}
        .rap-paneel{position:relative;border-radius:1.25rem;border:1px solid rgba(255,255,255,.1);background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.025));
          box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 24px 60px -36px rgba(0,0,0,.7)}
        .rap-paneel:after{content:"";position:absolute;left:18px;right:18px;top:-1px;height:1px;background:linear-gradient(90deg,transparent,rgba(251,146,60,.7),transparent)}
        .rap-cijfer{background:linear-gradient(180deg,#fff,#fed7aa);-webkit-background-clip:text;background-clip:text;color:transparent;font-variant-numeric:tabular-nums}
        .rap-futur .recharts-tooltip-wrapper .recharts-default-tooltip{background:rgba(31,15,4,.95)!important;border:1px solid rgba(255,255,255,.12)!important;border-radius:12px;color:#fff}
      `}</style>
      <div className="relative space-y-4 sm:space-y-5">
      {/* Kop + filterbalk */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.25em] text-orange-300/80"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-400 shadow-[0_0_10px_#fb923c]" /> Live rapportage</div>
          <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">WIRE in cijfers</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-white/40" />
          <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
            {PERIODES.map((p) => (
              <button key={p.key} type="button" onClick={() => setPeriode(p.key)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${periode === p.key ? "bg-orange-500 text-white shadow-[0_0_18px_rgba(249,115,22,.55)]" : "text-white/60 hover:text-white"}`}>{p.label}</button>
            ))}
          </div>
          <select value={klant} onChange={(e) => setKlant(e.target.value)} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-white outline-none focus:border-orange-400 [&>option]:text-ink-900">
            <option value="">Alle opdrachtgevers</option>
            {klanten.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <button type="button" onClick={exporteer} className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10" title="Alle facturen met goedkeuringsgegevens als CSV (opent in Excel of Power BI)">
            <Download className="h-4 w-4" /> Exporteren
          </button>
        </div>
      </div>

      {/* KPI-tegels */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tegel icon={Euro} kleur={KLEUR.oranje} label="Gefactureerd (excl. btw)" waarde={euro(c.gefactureerd)} sub={`${c.aantalF} facturen · ${periodeLabel}`} onClick={() => navigeer("facturen")} />
        <Tegel icon={TrendingUp} kleur="#22c55e" label="Daarvan betaald" waarde={euro(c.ontvangen)} sub={c.gefactureerd ? `${Math.round((c.ontvangen / c.gefactureerd) * 100)}% van gefactureerd` : "—"} />
        <Tegel icon={Landmark} kleur="#38bdf8" label="Nog te ontvangen (incl. btw)" waarde={euro(c.openBedrag)} sub={c.teLaat.length ? `${c.teLaat.length} over de betaaltermijn` : `${c.open.length} openstaande facturen`} onClick={() => navigeer("facturen")} />
        <Tegel icon={Hourglass} kleur="#fbbf24" label="Wacht op goedkeuring" waarde={String(c.pvWacht.length)} sub={c.pvWacht.length ? `${euro(c.pvWachtBedrag)} · gem. ${c.pvGemOpen} dagen open` : "Niets in afwachting"} onClick={() => navigeer("facturen")} />
        <Tegel icon={Timer} kleur="#a78bfa" label="Doorlooptijd goedkeuring" waarde={c.doorloop === null ? "—" : `${c.doorloop} dagen`} sub="gemiddeld, verstuurd → retour" />
        <Tegel icon={Mailbox} kleur={KLEUR.oranje} label="Brieven bezorgd" waarde={c.brieven.toLocaleString("nl-NL")} sub={periodeLabel} onClick={() => navigeer("brieven")} />
        <Tegel icon={CalendarCheck} kleur="#22c55e" label="Afspraken totaal" waarde={c.afspraken.toLocaleString("nl-NL")} sub={periodeLabel} onClick={() => navigeer("schouwafspraken")} />
        <Tegel icon={Clock} kleur="#f43f5e" label="Afwezigheid" waarde={`${c.afwezigDagen} d`} sub={`werkdagen verlof + ziek · ${periodeLabel}`} onClick={() => navigeer("verlof")} />
      </div>

      {/* Omzet + waar staat het geld */}
      <div className="grid gap-4 xl:grid-cols-5">
        <Paneel className="xl:col-span-3" titel="Omzet per maand" sub="Excl. btw, op factuurdatum — gekleurd naar waar het geld nu staat">
          <div className="h-[280px]">
            {!heeftOmzet ? leeg("Nog geen facturen in deze maanden.") : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={omzetMaand} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  {raster}
                  <XAxis dataKey="maand" {...as} interval={0} tick={{ fontSize: 10, fill: "rgba(255,255,255,.5)" }} tickMargin={6} />
                  <YAxis tickFormatter={euroKort} {...as} width={44} tick={{ fontSize: 10, fill: "rgba(255,255,255,.45)" }} />
                  <Tooltip formatter={(v: number) => euro(v)} contentStyle={tooltipStijl} cursor={{ fill: "rgba(251,146,60,.08)" }} />
                  <Bar isAnimationActive={false} maxBarSize={36} dataKey="Betaald" stackId="a" fill="#22c55e" />
                  <Bar isAnimationActive={false} maxBarSize={36} dataKey="Bij financiële administratie" stackId="a" fill="#38bdf8" />
                  <Bar isAnimationActive={false} maxBarSize={36} dataKey="Goedgekeurd" stackId="a" fill="#a3e635" />
                  <Bar isAnimationActive={false} maxBarSize={36} dataKey="Ter goedkeuring" stackId="a" fill="#fbbf24" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          {/* Eigen legenda: kleine blokjes, neutrale tekst, netjes in een raster (25-12-2026). */}
          {heeftOmzet && (
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-white/[.07] pt-3 sm:grid-cols-4">
              {([["Betaald", "#22c55e"], ["Bij financiële administratie", "#38bdf8"], ["Goedgekeurd", "#a3e635"], ["Ter goedkeuring", "#fbbf24"]] as const).map(([n, k]) => (
                <span key={n} className="flex items-center gap-2 text-[11px] font-medium text-white/65"><span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: k }} />{n}</span>
              ))}
            </div>
          )}
        </Paneel>
        <Paneel className="xl:col-span-2" titel="Waar staat het openstaande geld?" sub="Incl. btw — van PV-staat tot betaling">
          <div className="space-y-3.5 pt-1">
            {(() => {
              const max = Math.max(1, ...geldStroom.map((g) => g.bedrag));
              return geldStroom.map((g) => (
                <div key={g.naam}>
                  <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium text-white/75">{g.naam}</span><span className="font-bold tabular-nums">{euro(g.bedrag)}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[.07]"><div className="h-full rounded-full" style={{ width: `${(g.bedrag / max) * 100}%`, background: g.kleur, boxShadow: `0 0 12px ${g.kleur}` }} /></div>
                </div>
              ));
            })()}
          </div>
        </Paneel>
      </div>

      {/* Ouderdom + per opdrachtgever */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Paneel titel="Ouderdom openstaande facturen" sub="Dagen sinds factuurdatum, incl. btw">
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ouderdom} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                {raster}
                <XAxis dataKey="naam" {...as} />
                <YAxis tickFormatter={euroKort} {...as} width={52} />
                <Tooltip formatter={(v: number, _n, p) => [`${euro(v)} (${(p.payload as { aantal: number }).aantal}×)`, "Openstaand"]} contentStyle={tooltipStijl} cursor={{ fill: "rgba(251,146,60,.08)" }} />
                <Bar isAnimationActive={false} maxBarSize={44} dataKey="bedrag" radius={[6, 6, 0, 0]}>
                  {ouderdom.map((_, i) => <Cell key={i} fill={["#22c55e", "#a3e635", "#fbbf24", "#fb923c", "#f43f5e"][i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Paneel>
        <Paneel titel="Omzet per opdrachtgever" sub={`Excl. btw · ${periodeLabel}`}>
          <div className="h-[240px]">
            {!perKlant.length ? leeg("Geen facturen in deze periode.") : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perKlant} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <defs><linearGradient id="rapOranje" x1="0" x2="1" y1="0" y2="0"><stop offset="0%" stopColor="#ea580c" /><stop offset="100%" stopColor="#fdba74" /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="2 6" horizontal={false} stroke="rgba(255,255,255,.09)" />
                  <XAxis type="number" tickFormatter={euroKort} {...as} />
                  <YAxis type="category" dataKey="naam" width={120} {...as} />
                  <Tooltip formatter={(v: number) => euro(v)} contentStyle={tooltipStijl} cursor={{ fill: "rgba(251,146,60,.08)" }} />
                  <Bar isAnimationActive={false} maxBarSize={28} dataKey="bedrag" name="Omzet" fill="url(#rapOranje)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Paneel>
      </div>

      {/* Productie */}
      <Paneel titel="Productie per maand" sub="Brieven bezorgd en afspraken gemaakt">
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={productie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              {raster}
              <XAxis dataKey="maand" {...as} />
              <YAxis yAxisId="b" {...as} width={40} />
              <YAxis yAxisId="a" orientation="right" {...as} width={32} />
              <Tooltip contentStyle={tooltipStijl} />
              {legenda}
              <Line isAnimationActive={false} yAxisId="b" type="monotone" dataKey="Brieven" stroke="#fb923c" strokeWidth={2.5} dot={{ r: 3, fill: "#fb923c" }} />
              <Line isAnimationActive={false} yAxisId="a" type="monotone" dataKey="Schouwafspraken" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 3, fill: "#38bdf8" }} />
              <Line isAnimationActive={false} yAxisId="a" type="monotone" dataKey="Bodemonderzoek" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 3, fill: "#22c55e" }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Paneel>

      {/* Afwezigheid: totalen per soort + heatmap per medewerker en maand */}
      <Paneel titel="Afwezigheid" sub="Werkdagen per medewerker per maand · goedgekeurd verlof en ziekmeldingen">
        <div className="mb-4 grid grid-cols-3 gap-2">
          {(["Vakantie", "Verlof", "Ziek"] as const).map((t) => (
            <div key={t} className="rounded-xl border border-white/10 bg-white/[.03] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white/60"><span className="h-2 w-2 rounded-full" style={{ background: AFW_KLEUR[t], boxShadow: `0 0 8px ${AFW_KLEUR[t]}` }} /> {t}</div>
              <div className="mt-0.5 text-xl font-bold tabular-nums">{afwTot[t]} <span className="text-xs font-medium text-white/50">dagen</span></div>
            </div>
          ))}
        </div>
        {afwezigPerMw.length === 0 ? (
          <div className="py-8 text-center text-sm text-white/40">Geen afwezigheid in deze maanden.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-separate border-spacing-1 text-xs">
              <thead><tr>
                <th className="w-32 px-1 text-left font-semibold text-white/50">Medewerker</th>
                {maanden.map((m) => <th key={m.sleutel} className="font-semibold text-white/50">{m.label}</th>)}
                <th className="w-12 text-right font-semibold text-white/50">Totaal</th>
              </tr></thead>
              <tbody>
                {afwezigPerMw.map((r) => (
                  <tr key={r.id}>
                    <td className="truncate px-1 font-semibold text-white/85">{r.naam.split(" ")[0]}</td>
                    {maanden.map((m) => {
                      const c = r.cellen.get(m.sleutel);
                      const n = c ? c.Vakantie + c.Verlof + c.Ziek : 0;
                      const soort = c ? (["Ziek", "Verlof", "Vakantie"] as const).reduce((a, b) => (c[b] > c[a] ? b : a), "Vakantie" as "Vakantie" | "Verlof" | "Ziek") : "Vakantie";
                      const kl = AFW_KLEUR[soort];
                      return (
                        <td key={m.sleutel} className="p-0">
                          <div title={c ? `Vakantie ${c.Vakantie} · Verlof ${c.Verlof} · Ziek ${c.Ziek}` : "Geen"} className="flex h-8 items-center justify-center rounded-md font-bold tabular-nums"
                            style={n ? { background: `${kl}${Math.round(Math.min(1, 0.25 + n / 10) * 255).toString(16).padStart(2, "0")}`, color: n >= 4 ? "#0b0908" : "#fff", boxShadow: `0 0 14px -4px ${kl}` } : { background: "rgba(255,255,255,.04)", color: "rgba(255,255,255,.2)" }}>
                            {n || "·"}
                          </div>
                        </td>
                      );
                    })}
                    <td className="text-right font-bold tabular-nums text-white">{r.totaal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Paneel>

      {/* Oudste openstaande facturen */}
      <Paneel titel="Oudste openstaande facturen" sub="Waar zit het geld het langst vast?" geenPadding>
        {!openLijst.length ? <p className="px-5 pb-5 text-sm text-white/50">Geen openstaande facturen.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="border-y border-white/10 text-left text-xs font-semibold text-white/50">
                <th className="px-5 py-2">Factuur</th><th className="px-4 py-2">Opdrachtgever</th><th className="px-4 py-2">Fase</th><th className="px-4 py-2 text-right">Bedrag</th><th className="px-5 py-2 text-right">Dagen</th>
              </tr></thead>
              <tbody className="divide-y divide-white/[.06]">
                {openLijst.map(({ f, dagen, fase, laat }) => (
                  <tr key={f.id} onClick={() => navigeer("facturen", { factuur: f.id })} className="cursor-pointer hover:bg-white/[.04]">
                    <td className="px-5 py-2.5"><div className="font-semibold">{f.nummer}</div>{f.pdNummer && <div className="text-xs text-white/40">{pdTekst(f.pdNummer)}</div>}</td>
                    <td className="px-4 py-2.5 text-white/70">{f.klantNaam}</td>
                    <td className="px-4 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${laat ? "bg-rose-500/15 text-rose-300 ring-rose-400/30" : fase === "wacht" ? "bg-amber-400/15 text-amber-200 ring-amber-300/30" : fase === "goedgekeurd" ? "bg-lime-400/15 text-lime-200 ring-lime-300/30" : "bg-sky-400/15 text-sky-200 ring-sky-300/30"}`}>{laat ? "Te laat bij Stedin" : FASE_LABEL[fase]}</span></td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{euro(incl(f))}</td>
                    <td className={`px-5 py-2.5 text-right font-semibold tabular-nums ${dagen > 60 ? "text-rose-400" : dagen > 30 ? "text-amber-300" : "text-white/70"}`}>{dagen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Paneel>

      <p className="text-xs text-white/35">Alle cijfers komen live uit de app. Met <span className="font-semibold text-white/60">Exporteren</span> download je de facturen inclusief goedkeuringsgegevens als CSV (Excel / Power BI).</p>
      </div>
    </div>
  );
}

function Paneel({ titel, sub, children, className = "", geenPadding }: { titel: string; sub?: string; children: React.ReactNode; className?: string; geenPadding?: boolean }) {
  return (
    <section className={`rap-paneel ${className}`}>
      <div className="px-5 pb-3 pt-4">
        <h3 className="text-sm font-bold tracking-tight text-white">{titel}</h3>
        {sub && <p className="text-xs text-white/45">{sub}</p>}
      </div>
      <div className={geenPadding ? "pb-2" : "px-3 pb-4 sm:px-5"}>{children}</div>
    </section>
  );
}
