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
import { Card, CardHeader } from "../components/ui";
import type { Factuur, Verlof } from "../lib/types";
import { pvFase, vervaldatum, dagenTussen, vandaagISO } from "../lib/pvStaten";

const KLEUR = { oranje: "#ea580c", groen: "#16a34a", amber: "#f59e0b", blauw: "#0284c7", grijs: "#94a3b8", rood: "#dc2626", paars: "#7c3aed", donker: "#44403c" };
const NL_MAAND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

const euro = (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euroKort = (n: number) => (Math.abs(n) >= 1000 ? `€${(n / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}k` : `€${Math.round(n)}`);
const getal = (n: number) => n.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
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

const FASE_LABEL: Record<string, string> = { wacht: "Wacht op PV-goedkeuring", goedgekeurd: "PV-staat retour", administratie: "Bij administratie", geen: "Verstuurd" };

function Tegel({ icon: Icon, label, waarde, sub, kleur, onClick }: { icon: typeof Euro; label: string; waarde: string; sub?: string; kleur: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="group rounded-2xl border border-ink-200 bg-white p-4 text-left shadow-card transition enabled:hover:border-brand-300 enabled:hover:shadow-cardhover">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: kleur + "1a", color: kleur }}><Icon className="h-4 w-4" /></span>
        <span className="text-xs font-semibold leading-tight text-ink-500">{label}</span>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-ink-900">{waarde}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-500">{sub}</div>}
    </button>
  );
}

const tooltipStijl = { borderRadius: 12, border: "1px solid #e7e5e4", boxShadow: "0 8px 24px -12px rgba(0,0,0,.25)", fontSize: 12 };

export function Rapportage() {
  const { facturen, rondes, schouwafspraken, urenstaat, verlof, users } = useApp();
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
    const afspraken = schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && inPeriode(a.datum) && a.datum <= vandaag).length;
    const uren = urenstaat.filter((u) => inPeriode(u.datum)).reduce((s, u) => s + (Number(u.uren) || 0), 0);
    return { gefactureerd, ontvangen, open, openBedrag, pvWacht, pvWachtBedrag, pvGemOpen, doorloop, teLaat, brieven, afspraken, uren, aantalF: periodeF.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fac, rondes, schouwafspraken, urenstaat, van, tot, vandaag]);

  // Omzet per maand, opgesplitst naar waar het geld nu staat.
  const omzetMaand = useMemo(() => maanden.map((m) => {
    const fs = fac.filter((f) => f.status !== "Concept" && f.datum.slice(0, 7) === m.sleutel);
    const som = (pred: (f: Factuur) => boolean) => Math.round(fs.filter(pred).reduce((s, f) => s + excl(f), 0));
    return {
      maand: m.label,
      Betaald: som((f) => f.status === "Betaald"),
      "Bij administratie": som((f) => f.status !== "Betaald" && pvFase(f) !== "wacht" && pvFase(f) !== "goedgekeurd"),
      "PV-staat retour": som((f) => pvFase(f) === "goedgekeurd"),
      "Wacht op PV": som((f) => pvFase(f) === "wacht"),
    };
  }), [fac, maanden]);

  // Waar staat het openstaande geld (incl. btw)?
  const geldStroom = useMemo(() => {
    const open = fac.filter((f) => f.status !== "Concept" && f.status !== "Betaald");
    const som = (fs: Factuur[]) => Math.round(fs.reduce((s, f) => s + incl(f), 0));
    const adm = open.filter((f) => pvFase(f) === "administratie");
    return [
      { naam: "Wacht op PV-goedkeuring", bedrag: som(open.filter((f) => pvFase(f) === "wacht")), kleur: KLEUR.amber },
      { naam: "PV-staat retour", bedrag: som(open.filter((f) => pvFase(f) === "goedgekeurd")), kleur: KLEUR.groen },
      { naam: "Bij administratie — op tijd", bedrag: som(adm.filter((f) => vervaldatum(f) >= vandaag)), kleur: KLEUR.blauw },
      { naam: "Bij administratie — te laat", bedrag: som(adm.filter((f) => vervaldatum(f) < vandaag)), kleur: KLEUR.rood },
      { naam: "Verstuurd zonder PV-staat", bedrag: som(open.filter((f) => pvFase(f) === "geen")), kleur: KLEUR.grijs },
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

  // Productie per maand: brieven bezorgd en afspraken uitgevoerd.
  const productie = useMemo(() => maanden.map((m) => {
    let brieven = 0;
    for (const r of rondes) {
      if ((r as { verwijderd?: boolean }).verwijderd) continue;
      const terug = r.doorgestuurdOp ?? r.gecontroleerdOp ?? r.verstuurdOp ?? r.toegewezenOp ?? r.aangemaakt;
      for (const a of r.adressen) if (!a.ontbreekt && a.status === "Gegooid" && (a.gegooidOp ?? terug ?? "").slice(0, 7) === m.sleutel) brieven++;
    }
    const sch = schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && a.datum.slice(0, 7) === m.sleutel && a.datum <= vandaag);
    return { maand: m.label, Brieven: brieven, Schouwafspraken: sch.filter((a) => a.soort !== "bodem").length, Bodemonderzoek: sch.filter((a) => a.soort === "bodem").length };
  }), [maanden, rondes, schouwafspraken, vandaag]);

  // Uren per medewerker in de periode.
  const urenPerMw = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of urenstaat) if (inPeriode(u.datum)) m.set(u.medewerkerId, (m.get(u.medewerkerId) ?? 0) + (Number(u.uren) || 0));
    return [...m.entries()].map(([id, uren]) => ({ naam: naam(id).split(" ")[0], uren: Math.round(uren * 10) / 10 })).sort((a, b) => b.uren - a.uren).slice(0, 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urenstaat, users, van, tot]);

  // Afwezigheid per maand (werkdagen), goedgekeurd verlof + alle ziekmeldingen.
  const afwezig = useMemo(() => {
    const t = new Map(maanden.map((m) => [m.sleutel, { Vakantie: 0, Verlof: 0, Ziek: 0 }]));
    for (const v of verlof) {
      if (v.status === "Afgewezen" || (v.type !== "Ziek" && v.status !== "Goedgekeurd")) continue;
      for (const [k, n] of werkdagenPerMaand(v)) { const r = t.get(k); if (r) r[v.type] += n; }
    }
    return maanden.map((m) => ({ maand: m.label, ...t.get(m.sleutel)! }));
  }, [verlof, maanden]);

  // Tabel: oudste openstaande facturen.
  const openLijst = useMemo(() => fac.filter((f) => f.status !== "Concept" && f.status !== "Betaald")
    .map((f) => ({ f, dagen: Math.max(0, dagenTussen(f.datum, vandaag)), fase: pvFase(f), laat: pvFase(f) === "administratie" && vervaldatum(f) < vandaag }))
    .sort((a, b) => b.dagen - a.dagen).slice(0, 8), [fac, vandaag]);

  const exporteer = () => {
    const kop = ["Factuurnummer", "Datum", "Opdrachtgever", "PD-nummer", "Status", "Fase", "Excl. btw", "Incl. btw", "Projectleider", "PV verstuurd", "Goedkeuringscode", "Goedgekeurd op", "Naar administratie", "Vervaldatum"];
    const rij = (f: Factuur) => [f.nummer, f.datum, f.klantNaam, f.pdNummer ?? "", f.status, FASE_LABEL[pvFase(f)] ?? pvFase(f), excl(f).toFixed(2).replace(".", ","), incl(f).toFixed(2).replace(".", ","),
      f.pv?.projectleider ?? "", f.pv?.verstuurdOp ?? "", f.pv?.code ?? "", f.pv?.goedgekeurdOp ?? "", f.pv?.naarAdministratieOp ?? "", f.pv?.naarAdministratieOp ? vervaldatum(f) : ""];
    const csv = [kop, ...fac.map(rij)].map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `WIRE_facturen_${vandaag}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const periodeLabel = PERIODES.find((p) => p.key === periode)!.label.toLowerCase();
  const leeg = (t: string) => <div className="flex h-[220px] items-center justify-center text-sm text-ink-400">{t}</div>;
  const heeftOmzet = omzetMaand.some((m) => m.Betaald + m["Bij administratie"] + m["PV-staat retour"] + m["Wacht op PV"] > 0);

  return (
    <div className="space-y-5">
      {/* Filterbalk */}
      <Card className="flex flex-wrap items-center gap-3 p-3">
        <Filter className="ml-1 h-4 w-4 text-ink-400" />
        <div className="flex flex-wrap gap-1 rounded-xl bg-ink-100 p-1">
          {PERIODES.map((p) => (
            <button key={p.key} type="button" onClick={() => setPeriode(p.key)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${periode === p.key ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-800"}`}>{p.label}</button>
          ))}
        </div>
        <select value={klant} onChange={(e) => setKlant(e.target.value)} className="rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 outline-none focus:border-brand-400">
          <option value="">Alle opdrachtgevers</option>
          {klanten.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <button type="button" onClick={exporteer} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-50" title="Alle facturen met PV-gegevens als CSV (opent in Excel of Power BI)">
          <Download className="h-4 w-4" /> Exporteren
        </button>
      </Card>

      {/* KPI-tegels */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tegel icon={Euro} kleur={KLEUR.oranje} label="Gefactureerd (excl. btw)" waarde={euro(c.gefactureerd)} sub={`${c.aantalF} facturen · ${periodeLabel}`} onClick={() => navigeer("facturen")} />
        <Tegel icon={TrendingUp} kleur={KLEUR.groen} label="Daarvan betaald" waarde={euro(c.ontvangen)} sub={c.gefactureerd ? `${Math.round((c.ontvangen / c.gefactureerd) * 100)}% van gefactureerd` : "—"} />
        <Tegel icon={Landmark} kleur={KLEUR.blauw} label="Nog te ontvangen (incl. btw)" waarde={euro(c.openBedrag)} sub={c.teLaat.length ? `${c.teLaat.length} over de betaaltermijn` : `${c.open.length} openstaande facturen`} onClick={() => navigeer("facturen")} />
        <Tegel icon={Hourglass} kleur={KLEUR.amber} label="PV-staten wachten" waarde={String(c.pvWacht.length)} sub={c.pvWacht.length ? `${euro(c.pvWachtBedrag)} · gem. ${c.pvGemOpen} dagen open` : "Niets in afwachting"} onClick={() => navigeer("facturen")} />
        <Tegel icon={Timer} kleur={KLEUR.paars} label="Doorlooptijd PV-goedkeuring" waarde={c.doorloop === null ? "—" : `${c.doorloop} dagen`} sub="gemiddeld, verstuurd → code" />
        <Tegel icon={Mailbox} kleur={KLEUR.oranje} label="Brieven bezorgd" waarde={c.brieven.toLocaleString("nl-NL")} sub={periodeLabel} onClick={() => navigeer("brieven")} />
        <Tegel icon={CalendarCheck} kleur={KLEUR.groen} label="Afspraken uitgevoerd" waarde={c.afspraken.toLocaleString("nl-NL")} sub="schouw + bodemonderzoek" onClick={() => navigeer("schouwafspraken")} />
        <Tegel icon={Clock} kleur={KLEUR.donker} label="Gewerkte uren" waarde={getal(c.uren)} sub={periodeLabel} onClick={() => navigeer("urenstaat")} />
      </div>

      {/* Omzet + waar staat het geld */}
      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader title="Omzet per maand" subtitle="Excl. btw, op factuurdatum — gekleurd naar waar het geld nu staat" />
          <div className="h-[280px] px-2 pb-4">
            {!heeftOmzet ? leeg("Nog geen facturen in deze maanden.") : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={omzetMaand} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                  <XAxis dataKey="maand" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={euroKort} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                  <Tooltip formatter={(v: number) => euro(v)} contentStyle={tooltipStijl} cursor={{ fill: "rgba(234,88,12,.06)" }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  <Bar isAnimationActive={false} maxBarSize={44} dataKey="Betaald" stackId="a" fill={KLEUR.groen} />
                  <Bar isAnimationActive={false} maxBarSize={44} dataKey="Bij administratie" stackId="a" fill={KLEUR.blauw} />
                  <Bar isAnimationActive={false} maxBarSize={44} dataKey="PV-staat retour" stackId="a" fill="#86efac" />
                  <Bar isAnimationActive={false} maxBarSize={44} dataKey="Wacht op PV" stackId="a" fill={KLEUR.amber} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Waar staat het openstaande geld?" subtitle="Incl. btw — van PV-staat tot betaling" />
          <div className="space-y-3 p-5">
            {(() => {
              const max = Math.max(1, ...geldStroom.map((g) => g.bedrag));
              return geldStroom.map((g) => (
                <div key={g.naam}>
                  <div className="mb-1 flex justify-between text-sm"><span className="font-medium text-ink-700">{g.naam}</span><span className="font-bold text-ink-900">{euro(g.bedrag)}</span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full" style={{ width: `${(g.bedrag / max) * 100}%`, background: g.kleur }} /></div>
                </div>
              ));
            })()}
          </div>
        </Card>
      </div>

      {/* Ouderdom + per opdrachtgever */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Ouderdom openstaande facturen" subtitle="Dagen sinds factuurdatum, incl. btw" />
          <div className="h-[240px] px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ouderdom} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                <XAxis dataKey="naam" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={euroKort} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
                <Tooltip formatter={(v: number, _n, p) => [`${euro(v)} (${(p.payload as { aantal: number }).aantal}×)`, "Openstaand"]} contentStyle={tooltipStijl} cursor={{ fill: "rgba(234,88,12,.06)" }} />
                <Bar isAnimationActive={false} maxBarSize={44} dataKey="bedrag" radius={[6, 6, 0, 0]}>
                  {ouderdom.map((_, i) => <Cell key={i} fill={[KLEUR.groen, "#84cc16", KLEUR.amber, KLEUR.oranje, KLEUR.rood][i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Omzet per opdrachtgever" subtitle={`Excl. btw · ${periodeLabel}`} />
          <div className="h-[240px] px-2 pb-4">
            {!perKlant.length ? leeg("Geen facturen in deze periode.") : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perKlant} layout="vertical" margin={{ top: 8, right: 20, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#eee" />
                  <XAxis type="number" tickFormatter={euroKort} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="naam" width={120} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v: number) => euro(v)} contentStyle={tooltipStijl} cursor={{ fill: "rgba(234,88,12,.06)" }} />
                  <Bar isAnimationActive={false} maxBarSize={44} dataKey="bedrag" name="Omzet" fill={KLEUR.oranje} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Productie + uren + afwezigheid */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Productie per maand" subtitle="Brieven bezorgd en afspraken uitgevoerd" />
          <div className="h-[260px] px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={productie} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                <XAxis dataKey="maand" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="b" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
                <YAxis yAxisId="a" orientation="right" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={32} />
                <Tooltip contentStyle={tooltipStijl} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Line isAnimationActive={false} yAxisId="b" type="monotone" dataKey="Brieven" stroke={KLEUR.oranje} strokeWidth={2.5} dot={{ r: 3 }} />
                <Line isAnimationActive={false} yAxisId="a" type="monotone" dataKey="Schouwafspraken" stroke={KLEUR.blauw} strokeWidth={2.5} dot={{ r: 3 }} />
                <Line isAnimationActive={false} yAxisId="a" type="monotone" dataKey="Bodemonderzoek" stroke={KLEUR.groen} strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Uren per medewerker" subtitle={periodeLabel} />
          <div className="h-[260px] px-2 pb-4">
            {!urenPerMw.length ? leeg("Nog geen uren in deze periode.") : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={urenPerMw} layout="vertical" margin={{ top: 8, right: 20, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#eee" />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="naam" width={70} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v: number) => `${getal(v)} uur`} contentStyle={tooltipStijl} cursor={{ fill: "rgba(234,88,12,.06)" }} />
                  <Bar isAnimationActive={false} maxBarSize={44} dataKey="uren" name="Uren" fill={KLEUR.donker} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader title="Afwezigheid per maand" subtitle="Werkdagen · goedgekeurd verlof en ziekmeldingen" />
          <div className="h-[240px] px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={afwezig} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                <XAxis dataKey="maand" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={32} />
                <Tooltip contentStyle={tooltipStijl} cursor={{ fill: "rgba(234,88,12,.06)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar isAnimationActive={false} maxBarSize={44} dataKey="Vakantie" stackId="v" fill={KLEUR.blauw} />
                <Bar isAnimationActive={false} maxBarSize={44} dataKey="Verlof" stackId="v" fill={KLEUR.paars} />
                <Bar isAnimationActive={false} maxBarSize={44} dataKey="Ziek" stackId="v" fill={KLEUR.rood} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="overflow-hidden xl:col-span-3">
          <CardHeader title="Oudste openstaande facturen" subtitle="Waar zit het geld het langst vast?" />
          {!openLijst.length ? <p className="px-5 pb-5 text-sm text-ink-500">Geen openstaande facturen.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="border-y border-ink-100 bg-ink-50 text-left text-xs font-semibold text-ink-500">
                  <th className="px-4 py-2">Factuur</th><th className="px-4 py-2">Opdrachtgever</th><th className="px-4 py-2">Fase</th><th className="px-4 py-2 text-right">Bedrag</th><th className="px-4 py-2 text-right">Dagen</th>
                </tr></thead>
                <tbody className="divide-y divide-ink-100">
                  {openLijst.map(({ f, dagen, fase, laat }) => (
                    <tr key={f.id} onClick={() => navigeer("facturen", { factuur: f.id })} className="cursor-pointer hover:bg-brand-50/40">
                      <td className="px-4 py-2.5"><div className="font-semibold text-ink-900">{f.nummer}</div>{f.pdNummer && <div className="text-xs text-ink-400">{f.pdNummer}</div>}</td>
                      <td className="px-4 py-2.5 text-ink-600">{f.klantNaam}</td>
                      <td className="px-4 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${laat ? "bg-red-50 text-red-700" : fase === "wacht" ? "bg-amber-50 text-amber-700" : fase === "goedgekeurd" ? "bg-emerald-50 text-emerald-700" : "bg-sky-50 text-sky-700"}`}>{laat ? "Te laat bij administratie" : FASE_LABEL[fase]}</span></td>
                      <td className="px-4 py-2.5 text-right font-semibold text-ink-900">{euro(incl(f))}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold ${dagen > 60 ? "text-red-600" : dagen > 30 ? "text-amber-700" : "text-ink-600"}`}>{dagen}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <p className="text-xs text-ink-400">Alle cijfers komen live uit de app. Met <span className="font-semibold text-ink-500">Exporteren</span> download je de facturen inclusief PV-gegevens als CSV, die je ook in Excel of Power BI kunt openen.</p>
    </div>
  );
}
