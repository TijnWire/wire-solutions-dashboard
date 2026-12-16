import { lopendWerk, type WerkItem, type WerkSoort } from "../lib/werkOverzicht";
import type { Dossier } from "../lib/saneerflow";
import { PaginaKop } from "../components/PaginaIcoon";
import { useEffect, useState } from "react";
import { CalendarCheck, CalendarClock, ClipboardCheck, Flame, Shovel, Mailbox, Receipt, HardHat, MapPin, Building2, ArrowRight, Bell } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { ComponentType } from "react";
import { Card, CardHeader } from "../components/ui";
import { Teller } from "../components/Teller";
import { useApp } from "../store/AppContext";
import { useNav } from "../store/NavContext";
import { afsprakenInWerkweek, brievenPerMaand, laatsteMaanden, werkweek } from "../lib/dashboardCijfers";
import { haalDossiers } from "../lib/saneerflow";
import { supabaseAan } from "../lib/supabase";
import type { Factuur } from "../lib/types";
import { bodemAdressen, bodemCijfers, type BodemCijfers } from "../lib/bodemStand";
import { normPlaats } from "../lib/schouw";
import { Rapportage } from "./Rapportage";
import { BarChart3, LayoutGrid } from "lucide-react";

const euro = (n: number) =>
  n.toLocaleString("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isISO = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
const factuurTotaal = (f: Factuur) => f.regels.reduce((s, r) => s + r.aantal * r.prijs, 0) * (1 + (f.btwPercentage ?? 21) / 100);


// Eén klikbare kaart per operatie/module.
type VoortgangRij = BodemCijfers & { sleutel: string; naam: string; id?: string };
const somCijfers = (rijen: BodemCijfers[]) => rijen.reduce((t, p) => ({ adressen: t.adressen + p.adressen, brieven: t.brieven + p.brieven, afgesproken: t.afgesproken + p.afgesproken, weigert: t.weigert + p.weigert, alleenBrief: t.alleenBrief + p.alleenBrief }), { adressen: 0, brieven: 0, afgesproken: 0, weigert: 0, alleenBrief: 0 });
const proc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

// Voortgang van een adreslijst (bodemonderzoeken, gasleidingen): vier kerncijfers en per plaats/project een balk.
function AdresVoortgang({ titel, subtitel, eenheid, rijen, openen }: { titel: string; subtitel: string; eenheid: [string, string]; rijen: VoortgangRij[]; openen: (id?: string) => void }) {
  if (!rijen.length) return null;
  const t = somCijfers(rijen);
  return (
    <Card>
      <CardHeader title={titel} subtitle={subtitel}
        action={<button type="button" onClick={() => openen()} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700">Openen <ArrowRight className="h-4 w-4" /></button>} />
      <div className="p-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Adressen", waarde: t.adressen.toLocaleString("nl-NL"), sub: `${rijen.length} ${rijen.length === 1 ? eenheid[0] : eenheid[1]}`, kleur: "bg-ink-300" },
            { label: "Brieven bezorgd", waarde: `${proc(t.brieven, t.adressen)}%`, sub: `${t.brieven} van ${t.adressen}`, kleur: "bg-sky-400" },
            { label: "Afgesproken", waarde: `${proc(t.afgesproken, t.adressen - t.weigert)}%`, sub: `${t.afgesproken} van ${t.adressen - t.weigert}`, kleur: "bg-green-500" },
            { label: "Weigeraars", waarde: String(t.weigert), sub: `${proc(t.weigert, t.adressen)}% van de adressen`, kleur: "bg-red-500" },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-ink-100 bg-ink-50/60 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-500"><span className={`h-2.5 w-2.5 rounded-[3px] ${k.kleur}`} /> {k.label}</div>
              <div className="mt-1 text-2xl font-bold text-ink-900">{k.waarde.endsWith("%") ? <Teller waarde={Number(k.waarde.slice(0, -1))} opmaak={(n) => `${Math.round(n)}%`} /> : /^[\d.]+$/.test(k.waarde) ? <Teller waarde={Number(k.waarde.replace(/\./g, ""))} /> : k.waarde}</div>
              <div className="text-xs text-ink-500">{k.sub}</div>
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-3.5">
          {rijen.map((p) => {
            const rest = Math.max(0, p.adressen - p.afgesproken - p.weigert - p.alleenBrief);
            const seg = (n: number) => `${p.adressen ? (n / p.adressen) * 100 : 0}%`;
            return (
              <button key={p.sleutel} type="button" onClick={() => openen(p.id)} className="block w-full text-left">
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-semibold text-ink-900">{p.naam}</span>
                  <span className="text-xs text-ink-500">{p.adressen} adressen · {p.brieven} brieven bezorgd · <b className="text-green-700">{p.afgesproken} afgesproken</b>{p.weigert ? ` · ${p.weigert} weigert` : ""}</span>
                </div>
                <div className="op-balk flex h-3 overflow-hidden rounded-full bg-ink-100" title={`${p.afgesproken} afgesproken, ${p.alleenBrief} alleen brief, ${rest} nog geen brief, ${p.weigert} weigert`}>
                  <div className="h-full bg-green-500" style={{ width: seg(p.afgesproken) }} />
                  <div className="h-full bg-sky-400" style={{ width: seg(p.alleenBrief) }} />
                  <div className="h-full bg-ink-200" style={{ width: seg(rest) }} />
                  <div className="h-full bg-red-500" style={{ width: seg(p.weigert) }} />
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-500">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-green-500" /> Afgesproken</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-sky-400" /> Brief bezorgd</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-ink-200" /> Nog geen brief</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-red-500" /> Weigert</span>
        </div>
      </div>
    </Card>
  );
}

function OperatieKaart({ icon: Icon, label, waarde, sub, onClick, i = 0 }: { icon: ComponentType<{ className?: string }>; label: string; waarde: number | string; sub: string; onClick: () => void; i?: number }) {
  return (
    <button type="button" onClick={onClick} style={{ ["--i" as string]: i }} className="op-in group relative flex items-center gap-2.5 overflow-hidden rounded-2xl border border-ink-200 bg-white p-3 text-left sm:gap-3 sm:p-4 shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-cardhover">
      <span className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,.28),transparent)] opacity-0 transition group-hover:opacity-100" />
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 sm:h-11 sm:w-11"><Icon className="h-5 w-5" /></div>
      <div className="min-w-0 flex-1">
        <div className="text-2xl font-bold leading-none text-ink-900">{typeof waarde === "number" ? <Teller waarde={waarde} /> : waarde}</div>
        <div className="mt-1 truncate text-[13px] font-semibold text-ink-700 sm:text-sm">{label}</div>
        <div className="truncate text-xs text-ink-400">{sub}</div>
      </div>
      <ArrowRight className="hidden h-4 w-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500 sm:block" />
    </button>
  );
}

function Operaties() {
  const { rondes, voorschouwMappen, voorschouwen, facturen, users, saneringen, tauwOpdrachten, verlof, projects, buurtaanpak, schouwafspraken, schouwMappen, gasAdressen, gasProjecten } = useApp();
  // Saneerdossiers staan op de server; die halen we op voor het tellen van de lopende projecten.
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  useEffect(() => {
    if (!supabaseAan) return;
    let actief = true;
    void haalDossiers().then((d) => { if (actief) setDossiers(d); });
    return () => { actief = false; };
  }, []);
  const { navigeer } = useNav();

  const vandaag = iso(new Date());
  const werknemers = users.filter((u) => u.rol === "monteur");

  // ── KPI's ──
  const { ma: werkMa, vr: werkVr } = werkweek();
  const afsprakenWeek = afsprakenInWerkweek({ afspraken: [], schouwafspraken, saneringen, buurtaanpak, tauwOpdrachten }, werkMa, werkVr);
  // Lopende projecten (16-12-2026): Saneren is in totaal 1 project, Schouwafspraken ook. Bodemonderzoeken,
  // Buurtaanpak en Gasleidingen tellen per map / project. Brieven zijn geen projecten en tellen niet mee.
  const werk = lopendWerk({ rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten });
  // Schouwafspraken lopen altijd door (elke week nieuwe afspraken); de rest is af als alles gedaan is.
  const isAf = (w: WerkItem) => w.bijBoekhouding || (w.soort !== "Schouwafspraken" && ((w.totaal > 0 && w.klaar >= w.totaal) || w.status === "Klaar" || w.status === "Afgerond"));
  const lopendWerkItems = werk.filter((w) => !isAf(w) && w.soort !== "Saneren" && w.soort !== "TAUW");
  const perSoort = (s: WerkSoort) => lopendWerkItems.filter((w) => w.soort === s);
  const somKlaar = (l: WerkItem[]) => l.reduce((t, w) => t + w.klaar, 0);
  const somTotaal = (l: WerkItem[]) => l.reduce((t, w) => t + w.totaal, 0);
  const dossiersOpen = dossiers.filter((d) => { const eind = d.uitvoering_tot || d.uitvoering_van; return d.status !== "afgeboekt" && !(eind && eind < vandaag); });
  const lopend = { length:
    lopendWerkItems.filter((w) => w.soort === "Bodemonderzoek" || w.soort === "Buurtaanpak" || w.soort === "Gasleidingen").length
    + (lopendWerkItems.some((w) => w.soort === "Schouwafspraken") ? 1 : 0)
    + (dossiersOpen.length > 0 ? 1 : 0) };
  const maanden6 = laatsteMaanden(6);
  const brievenMaand = brievenPerMaand(rondes, maanden6);
  const gegooidMaand = brievenMaand[brievenMaand.length - 1]?.gegooid ?? 0;
  const openFacturen = facturen.filter((f) => f.status === "Verstuurd");
  const openBedrag = openFacturen.reduce((s, f) => s + factuurTotaal(f), 0);
  const opVerlof = new Set(verlof.filter((v) => v.status === "Goedgekeurd" && v.van <= vandaag && vandaag <= v.tot).map((v) => v.medewerkerId));
  const actief = werknemers.filter((w) => !opVerlof.has(w.id)).length;

  // ── Operaties in één oogopslag: zelfde volgorde als de zijbalk, cijfers uit dezelfde bron als Projectbeheer ──
  const brieven = perSoort("Brieven"), bodem = perSoort("Bodemonderzoek"), buurt = perSoort("Buurtaanpak"), gas = perSoort("Gasleidingen"), schouw = perSoort("Schouwafspraken");
  const schouwKomend = schouwafspraken.filter((a) => a.soort !== "bodem" && !a.gearchiveerd && a.status !== "Geannuleerd" && a.datum && a.datum >= vandaag).length;
  const schouwVandaag = schouwafspraken.filter((a) => a.soort !== "bodem" && !a.gearchiveerd && a.status !== "Geannuleerd" && a.datum === vandaag).length;
  const vsMappen = voorschouwMappen.filter((m) => !m.gearchiveerd);
  const vsOpen = voorschouwen.filter((v) => vsMappen.some((m) => m.id === v.mapId)).length;
  const saneerAdr = dossiersOpen.reduce((t, d) => t + (d.adressen ?? 0), 0);
  const conceptFacturen = facturen.filter((f) => f.status === "Concept").length;
  const operaties = [
    { key: "brieven", icon: Mailbox, label: "Brieven", waarde: brieven.length, sub: `${somKlaar(brieven)}/${somTotaal(brieven)} gegooid` },
    { key: "tauw", icon: Shovel, label: "Bodemonderzoeken", waarde: bodem.length, sub: `${somKlaar(bodem)}/${somTotaal(bodem)} afgesproken` },
    { key: "buurtaanpak", icon: MapPin, label: "Buurtaanpak", waarde: buurt.length, sub: `${somKlaar(buurt)}/${somTotaal(buurt)} klaar` },
    { key: "gas", icon: Flame, label: "Gasleidingen", waarde: gas.length, sub: `${somKlaar(gas)}/${somTotaal(gas)} afgesproken` },
    { key: "saneren", icon: Building2, label: "Saneren", waarde: dossiersOpen.length, sub: `${saneerAdr} adres${saneerAdr === 1 ? "" : "sen"}` },
    { key: "schouwafspraken", icon: CalendarClock, label: "Schouwafspraken", waarde: schouw.length, sub: `${schouwVandaag} vandaag · ${schouwKomend} gepland` },
    { key: "voorschouwen", icon: ClipboardCheck, label: "Voorschouwen", waarde: vsMappen.length, sub: `${vsOpen} adres${vsOpen === 1 ? "" : "sen"}` },
    { key: "facturen", icon: Receipt, label: "Facturen", waarde: openFacturen.length, sub: `${euro(openBedrag)} open${conceptFacturen ? ` · ${conceptFacturen} concept` : ""}` },
  ];

  // ── Omzet per project — gekoppeld via PD-nummer of via de gekoppelde brievenronde → factuur ──
  const factuurById = new Map(facturen.map((f) => [f.id, f]));
  const omzetVanProject = (p: (typeof projects)[number]): number => {
    let som = 0; const gezien = new Set<string>();
    if (p.pdNummer) for (const f of facturen) if (f.pdNummer && f.pdNummer === p.pdNummer && !gezien.has(f.id)) { som += factuurTotaal(f); gezien.add(f.id); }
    const rid = p.koppelingen?.brievenronde;
    if (rid) { const r = rondes.find((x) => x.id === rid); const fid = r?.factuurId; if (fid) { const f = factuurById.get(fid); if (f && !gezien.has(f.id)) { som += factuurTotaal(f); gezien.add(f.id); } } }
    return som;
  };
  const omzetPerProject = projects.map((p) => ({ naam: p.naam || "Project", omzet: Math.round(omzetVanProject(p)) })).filter((x) => x.omzet > 0).sort((a, b) => b.omzet - a.omzet).slice(0, 8);

  // ── Omzet per maand (laatste 6) ──
  const maandMap = new Map<string, number>();
  for (const f of facturen) { if (!isISO(f.datum)) continue; const k = f.datum.slice(0, 7); maandMap.set(k, (maandMap.get(k) ?? 0) + factuurTotaal(f)); }
  // Altijd de laatste 6 kalendermaanden, ook maanden zonder facturen (die staan op € 0).
  const omzetPerMaand = maanden6.map((m) => ({ maand: m.label, omzet: Math.round(maandMap.get(m.sleutel) ?? 0) }));

  // ── Factuurbedragen per status ──
  const bedragBetaald = facturen.filter((f) => f.status === "Betaald").reduce((s, f) => s + factuurTotaal(f), 0);
  const bedragConcept = facturen.filter((f) => f.status === "Concept").reduce((s, f) => s + factuurTotaal(f), 0);
  const totaalOmzet = bedragBetaald + openBedrag + bedragConcept;

  // ── Bodemonderzoeken: per plaats hoe ver de adreslijst is (brieven, afgesproken, weigert) ──
  const bodemPlaatsen = [...new Set(gasAdressen.filter((a) => a.projectId.startsWith("bodem:")).map((a) => a.projectId.slice(6)))]
    .map((sleutel) => {
      const lijst = bodemAdressen(sleutel, gasAdressen, schouwafspraken.filter((a) => a.soort === "bodem" && !a.gearchiveerd && normPlaats(a.plaats) === sleutel));
      return { sleutel, id: sleutel, naam: lijst[0]?.plaats ?? sleutel, ...bodemCijfers(lijst) };
    })
    .sort((a, b) => b.adressen - a.adressen);
  // ── Gasleidingen: per project hetzelfde ──
  const gasRijen = gasProjecten.filter((g) => !g.gearchiveerd)
    .map((g) => ({ sleutel: g.id, id: g.id, naam: g.naam, ...bodemCijfers(gasAdressen.filter((a) => a.projectId === g.id)) }))
    .sort((a, b) => b.adressen - a.adressen);

  return (
    <div className="space-y-6">
      {/* Kop: de kerncijfers tellen bij het openen op */}
      <section className="mw-paneel op-in relative isolate overflow-hidden rounded-3xl border border-white/10 p-5 text-white sm:p-7">
        <div className="mw-gloed pointer-events-none absolute -right-20 -top-24 -z-10 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.4),transparent)]" />
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-[.06] [background-image:linear-gradient(rgba(255,255,255,1)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,1)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:linear-gradient(180deg,#000,transparent_80%)]" />
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-orange-300">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-70" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-400" /></span>
          Live · {new Date().toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })}
        </div>
        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-end">
          <div>
            <div className="text-6xl font-extrabold leading-none tracking-tight sm:text-7xl"><Teller waarde={lopend.length} /></div>
            <div className="mt-2 text-sm font-semibold text-white/80">Lopende projecten</div>
            <div className="text-xs text-white/50">saneren en schouwafspraken tellen elk als 1</div>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-4">
            {([
              { icon: CalendarCheck, label: "Afspraken deze week", n: afsprakenWeek, sub: "ma t/m vr" },
              { icon: Mailbox, label: "Brieven gegooid", n: gegooidMaand, sub: maanden6[maanden6.length - 1].label.replace(" '", " 20") },
              { icon: Receipt, label: "Open facturen", n: openFacturen.length, sub: euro(openBedrag) },
              { icon: HardHat, label: "Medewerkers actief", n: actief, sub: `van ${werknemers.length} · niet met verlof` },
            ]).map((k, i) => (
              <div key={k.label} style={{ ["--i" as string]: i + 1 }} className="op-in bg-[#1f0f04]/70 p-3.5 sm:p-4">
                <k.icon className="h-4 w-4 text-orange-300" />
                <div className="mt-2 text-2xl font-bold sm:text-3xl"><Teller waarde={k.n} /></div>
                <div className="mt-0.5 text-xs font-semibold text-white/80">{k.label}</div>
                <div className="truncate text-[11px] text-white/45">{k.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Operaties — klikbaar overzicht van alle modules */}
      <div>
        <div className="mb-3 flex items-center gap-2 px-1">
          <Bell className="h-4 w-4 text-ink-400" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">Operaties in één oogopslag</h2>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {operaties.map((o, i) => (
            <OperatieKaart key={o.key} i={i + 5} icon={o.icon} label={o.label} waarde={o.waarde} sub={o.sub} onClick={() => navigeer(o.key)} />
          ))}
        </div>
      </div>

      {/* Bodemonderzoeken en Gasleidingen: voortgang van de adreslijsten */}
      <AdresVoortgang titel="Bodemonderzoeken" subtitel="Voortgang van de adreslijsten per plaats" eenheid={["plaats", "plaatsen"]} rijen={bodemPlaatsen} openen={(id) => navigeer("tauw", id ? { schouwMap: id } : null)} />
      <AdresVoortgang titel="Gasleidingen" subtitel="Voortgang per project: brieven bezorgd en afspraken gemaakt" eenheid={["project", "projecten"]} rijen={gasRijen} openen={(id) => navigeer("gas", id ? { gasProject: id } : null)} />

      {/* Brieven gegooid per maand */}
      <Card>
        <CardHeader title="Brieven gegooid per maand" subtitle="Laatste 6 maanden" />
        <div className="h-72 px-3 py-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={brievenMaand} barSize={38}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="maand" tickLine={false} axisLine={false} fontSize={12} stroke="#94a3b8" />
              <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="#94a3b8" width={40} allowDecimals={false} />
              <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 10px 30px -12px rgb(15 23 42 / 0.18)" }} />
              <Bar dataKey="gegooid" name="Brieven gegooid" fill="#ea580c" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Omzet & projecten */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Omzet per project" subtitle="Op basis van gekoppelde facturen (PD-nummer / brievenronde)" />
          <div className="h-72 px-3 py-4">
            {omzetPerProject.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-sm text-ink-400">Nog geen omzet gekoppeld aan projecten. Koppel een factuur via het PD-nummer of een brievenronde.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={omzetPerProject} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" tickLine={false} axisLine={false} fontSize={12} stroke="#94a3b8" tickFormatter={(v) => euro(Number(v))} />
                  <YAxis type="category" dataKey="naam" tickLine={false} axisLine={false} fontSize={12} stroke="#94a3b8" width={110} />
                  <Tooltip cursor={{ fill: "#f1f5f9" }} formatter={(v) => euro(Number(v))} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 10px 30px -12px rgb(15 23 42 / 0.18)" }} />
                  <Bar dataKey="omzet" name="Omzet" fill="#ea580c" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Omzet totaal" subtitle="Alle facturen" />
          <div className="space-y-3 p-5">
            <div>
              <div className="text-3xl font-bold tracking-tight text-ink-900">{euro(totaalOmzet)}</div>
              <div className="text-sm text-ink-500">gefactureerd (incl. btw)</div>
            </div>
            <div className="space-y-2 border-t border-ink-100 pt-3">
              {([["Betaald", bedragBetaald, "#22c55e"], ["Openstaand", openBedrag, "#6366f1"], ["Concept", bedragConcept, "#fdba74"]] as const).map(([label, bedrag, kleur]) => (
                <div key={label} className="flex items-center gap-2 text-sm">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: kleur }} />
                  <span className="flex-1 text-ink-600">{label}</span>
                  <span className="font-semibold text-ink-900">{euro(bedrag)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Omzet per maand */}
      {(
        <Card>
          <CardHeader title="Omzet per maand" subtitle="Laatste 6 maanden" />
          <div className="h-64 px-3 py-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={omzetPerMaand} barSize={38}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="maand" tickLine={false} axisLine={false} fontSize={12} stroke="#94a3b8" />
                <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="#94a3b8" width={48} tickFormatter={(v) => euro(Number(v))} />
                <Tooltip cursor={{ fill: "#f1f5f9" }} formatter={(v) => euro(Number(v))} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 10px 30px -12px rgb(15 23 42 / 0.18)" }} />
                <Bar dataKey="omzet" name="Omzet" fill="#22c55e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

    </div>
  );
}

// Dashboard: twee tabbladen — de operaties van vandaag en de rapportage (BI) met trends en geldstromen.
export function Overzicht() {
  const [tab, setTab] = useState<"operaties" | "rapportage">(() => {
    try { return localStorage.getItem("wire.dashboardTab") === "rapportage" ? "rapportage" : "operaties"; } catch { return "operaties"; }
  });
  const kies = (t: "operaties" | "rapportage") => { setTab(t); try { localStorage.setItem("wire.dashboardTab", t); } catch { /* */ } };
  const knop = (t: "operaties" | "rapportage", label: string, Icon: typeof BarChart3) => (
    <button type="button" onClick={() => kies(t)} className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === t ? "border-brand-600 text-brand-700" : "border-transparent text-ink-500 hover:text-ink-800"}`}>
      <Icon className="h-4 w-4" /> {label}
    </button>
  );
  return (
    <div className="space-y-5">
      <PaginaKop titel="Dashboard" sub="Operaties van vandaag en de rapportage met trends en geldstromen." />
      <div className="flex gap-2 border-b border-ink-200">
        {knop("operaties", "Operaties", LayoutGrid)}
        {knop("rapportage", "Rapportage", BarChart3)}
      </div>
      {tab === "operaties" ? <Operaties /> : <Rapportage />}
    </div>
  );
}
