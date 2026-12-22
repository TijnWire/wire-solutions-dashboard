import { PaginaIcoon } from "../components/PaginaIcoon";
import { NieuwKnop } from "../components/GroteKnop";
import { useState, useEffect, useMemo } from "react";
import { ChevronLeft, ChevronRight, Plus, X, Trash2, CalendarDays, Plane, CheckSquare, Square, Cake, Megaphone, PartyPopper, Video, type LucideIcon } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card, Badge } from "../components/ui";
import { DatumKiezer } from "../components/DatumKiezer";
import { TijdKiezer } from "../components/TijdKiezer";
import { Keuze } from "../components/Keuze";
import { VERLOF_TYPES, type VerlofType, type VerlofStatus, type Verlof as VerlofT } from "../lib/types";
import { useVerlofBeslissingen } from "../lib/verlofBeslissingen";
import { TelefoonAgenda } from "../components/TelefoonAgenda";
import { AGENDA_SOORTEN, AGENDA_SOORT_LABEL, gebeurtenissenTussen, valtOp, type AgendaGebeurtenis, type AgendaSoort } from "../lib/agendaFeed";

const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const DAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];

const verlofKleur: Record<VerlofType, string> = { Vakantie: "bg-green-500", Verlof: "bg-indigo-500", Ziek: "bg-red-500" };

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmt(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
}
function dagLang(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
}

const veld = "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const labelCls = "mb-1 block text-xs font-semibold text-ink-600";

// Kleur en icoon per soort gebeurtenis. De agenda toont uitsluitend deze vijf soorten.
const SOORT_STIJL: Record<AgendaSoort, { chip: string; icoon: LucideIcon }> = {
  verlof: { chip: "bg-indigo-50 text-indigo-700", icoon: Plane },
  meeting: { chip: "bg-brand-100 text-brand-800", icoon: Video },
  mededeling: { chip: "bg-amber-50 text-amber-700", icoon: Megaphone },
  verjaardag: { chip: "bg-pink-50 text-pink-700", icoon: Cake },
  feestdag: { chip: "bg-red-50 text-red-700", icoon: PartyPopper },
};

// Stipkleur per soort (week-strook en maandkalender op de telefoon).
const SOORT_STIP: Record<AgendaSoort, string> = {
  verlof: "bg-indigo-400", meeting: "bg-orange-400", mededeling: "bg-amber-400", verjaardag: "bg-pink-400", feestdag: "bg-red-400",
};

// ── Compacte dag-pop-up: wat staat er op deze dag, snel een meeting toevoegen + to-do-lijst ──
function DagPopup({ iso, gebeurtenissen, onClose }: { iso: string; gebeurtenissen: AgendaGebeurtenis[]; onClose: () => void }) {
  const { todos, users, currentUser, addAgendaItem, deleteAgendaItem, addTodo, updateTodo, deleteTodo } = useApp();
  const [titel, setTitel] = useState("");
  const [tijd, setTijd] = useState("");
  const [wie, setWie] = useState(currentUser?.id ?? "");
  const [todoTekst, setTodoTekst] = useState("");

  if (!currentUser) return null;
  const isLeiding = currentUser.rol === "eigenaar" || currentUser.rol === "beheer" || currentUser.rol === "hr";

  const opDag = gebeurtenissen.filter((g) => valtOp(g, iso));
  const dagTodos = todos.filter((t) => t.userId === currentUser.id && (t.datum === iso || !t.datum)).sort((a, b) => Number(a.klaar) - Number(b.klaar) || b.aangemaakt.localeCompare(a.aangemaakt));

  const voegItem = () => { if (!titel.trim()) return; addAgendaItem({ titel: titel.trim(), datum: iso, tijd, toegewezenAan: (isLeiding ? wie : currentUser.id) || undefined }); setTitel(""); setTijd(""); };
  const voegTodo = () => { if (!todoTekst.trim()) return; addTodo({ tekst: todoTekst.trim(), klaar: false, userId: currentUser.id, datum: iso }); setTodoTekst(""); };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-cardhover sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold capitalize text-ink-900">{dagLang(iso)}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700" title="Sluiten"><X className="h-5 w-5" /></button>
        </div>

        {/* Snel een meeting toevoegen */}
        <div className="space-y-2 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
          <div className="flex flex-wrap gap-2">
            <input value={titel} onChange={(e) => setTitel(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") voegItem(); }} placeholder="Meeting of afspraak in de agenda…" className={veld + " min-w-0 flex-1"} />
            <div className="w-28 shrink-0"><TijdKiezer value={tijd} onChange={setTijd} size="sm" placeholder="Tijd" /></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isLeiding && (
              <div className="min-w-40 flex-1"><Keuze value={wie} onChange={setWie} altijdZoeken opties={[{ waarde: "", label: "Iedereen" }, ...users.map((u) => ({ waarde: u.id, label: u.naam }))]} title="Voor wie" /></div>
            )}
            <button type="button" onClick={voegItem} disabled={!titel.trim()} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40"><Plus className="h-4 w-4" /> Toevoegen</button>
          </div>
        </div>

        {/* Overzicht van de dag */}
        <div className="mt-4 space-y-1.5">
          {opDag.length === 0 ? (
            <p className="text-sm text-ink-400">Niets in de agenda op deze dag.</p>
          ) : (
            opDag.map((g) => {
              const st = SOORT_STIJL[g.soort];
              const Icoon = st.icoon;
              return (
                <div key={g.id} className="flex items-start gap-2 rounded-lg border border-ink-200 p-2 text-sm">
                  <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${st.chip}`}><Icoon className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-ink-800">{g.tijd ? <span className="mr-1.5 font-semibold">{g.tijd}</span> : null}{g.titel}</div>
                    <div className="text-xs text-ink-400">{AGENDA_SOORT_LABEL[g.soort]}{g.totDatum && g.totDatum !== g.datum ? ` · ${fmt(g.datum)} t/m ${fmt(g.totDatum)}` : ""}</div>
                  </div>
                  {g.soort === "meeting" && g.bronId && (isLeiding || !g.wie || g.wie === currentUser.id) && (
                    <button type="button" onClick={() => deleteAgendaItem(g.bronId!)} className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Verwijderen"><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* To-do-lijst */}
        <div className="mt-4 border-t border-ink-100 pt-3">
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-500"><CheckSquare className="h-3.5 w-3.5" /> To-do</h4>
          <div className="mb-2 flex gap-2">
            <input value={todoTekst} onChange={(e) => setTodoTekst(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") voegTodo(); }} placeholder="Nieuwe to-do…" className={veld + " min-w-0 flex-1"} />
            <button type="button" onClick={voegTodo} disabled={!todoTekst.trim()} title="To-do toevoegen" aria-label="To-do toevoegen" className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40"><Plus className="h-4 w-4" /></button>
          </div>
          {dagTodos.length === 0 ? (
            <p className="text-sm text-ink-400">Geen to-do's.</p>
          ) : (
            <div className="space-y-1">
              {dagTodos.map((t) => (
                <div key={t.id} className="flex items-center gap-2 rounded-lg px-1 py-1 text-sm">
                  <button type="button" onClick={() => updateTodo(t.id, { klaar: !t.klaar })} className="shrink-0 text-brand-600" title={t.klaar ? "Markeer als open" : "Markeer als klaar"}>
                    {t.klaar ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-ink-400" />}
                  </button>
                  <span className={`min-w-0 flex-1 truncate ${t.klaar ? "text-ink-400 line-through" : "text-ink-800"}`}>{t.tekst}</span>
                  <button type="button" onClick={() => deleteTodo(t.id)} className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Verwijderen"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Agenda() {
  const { verlof, agendaItems, mededelingen, users, currentUser, addVerlof, deleteVerlof } = useApp();
  const { map: beslissingen } = useVerlofBeslissingen();
  const vandaag = new Date();
  const [jaar, setJaar] = useState(vandaag.getFullYear());
  const [maand, setMaand] = useState(vandaag.getMonth());
  const [popupDag, setPopupDag] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  // Filter op soort (geldt voor maand én week) en op medewerker (alleen leiding)
  const [zichtbareSoorten, setZichtbareSoorten] = useState<Set<AgendaSoort>>(new Set(AGENDA_SOORTEN));
  const [ftWie, setFtWie] = useState("");

  // Kalendergrid (6 weken, maandag-start)
  const eerste = new Date(jaar, maand, 1);
  const start = (eerste.getDay() + 6) % 7;
  const cellen: Date[] = [];
  for (let i = 0; i < 42; i++) cellen.push(new Date(jaar, maand, 1 - start + i));
  const vanISO = toISO(cellen[0]);
  const totISO = toISO(cellen[41]);
  const isLeiding = !!currentUser && (currentUser.rol === "eigenaar" || currentUser.rol === "beheer" || currentUser.rol === "hr");

  const verlofStatus = useMemo(() => Object.fromEntries(Object.entries(beslissingen).map(([id, b]) => [id, b.status as string])), [beslissingen]);
  const alle = useMemo(
    () => (currentUser ? gebeurtenissenTussen({ users, verlof, agendaItems, mededelingen, verlofStatus }, vanISO, totISO, { id: currentUser.id, leiding: isLeiding }) : []),
    [users, verlof, agendaItems, mededelingen, verlofStatus, vanISO, totISO, currentUser, isLeiding],
  );
  // Komende 30 dagen, los van de maand die je bekijkt: voor de kop "Vandaag" en de week-strook.
  const vandaagStr = toISO(vandaag);
  const over30 = toISO(new Date(vandaag.getFullYear(), vandaag.getMonth(), vandaag.getDate() + 30));
  const komend = useMemo(
    () => (currentUser ? gebeurtenissenTussen({ users, verlof, agendaItems, mededelingen, verlofStatus }, vandaagStr, over30, { id: currentUser.id, leiding: isLeiding }) : []),
    [users, verlof, agendaItems, mededelingen, verlofStatus, vandaagStr, over30, currentUser, isLeiding],
  );
  // Verlof en meetings kun je op medewerker filteren; feestdagen, verjaardagen en mededelingen blijven staan.
  const gebeurtenissen = useMemo(
    () => alle.filter((g) => zichtbareSoorten.has(g.soort) && (!ftWie || !(g.soort === "verlof" || g.soort === "meeting") || g.wie === ftWie || (g.soort === "meeting" && !g.wie))),
    [alle, zichtbareSoorten, ftWie],
  );

  // Verlofformulier
  const [vMedewerker, setVMedewerker] = useState(currentUser?.id ?? "");
  const [vType, setVType] = useState<VerlofType>("Vakantie");
  const [vVan, setVVan] = useState(toISO(vandaag));
  const [vTot, setVTot] = useState(toISO(vandaag));
  const [vNotitie, setVNotitie] = useState("");
  const [netGeopend, setNetGeopend] = useState(false);
  useEffect(() => {
    if (!formOpen) return;
    document.getElementById("verlof-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
    setNetGeopend(true);
    const t = setTimeout(() => setNetGeopend(false), 1200);
    return () => clearTimeout(t);
  }, [formOpen]);

  if (!currentUser) return null;
  const naamVan = (id: string) => users.find((u) => u.id === id)?.naam ?? "Onbekend";
  const initVan = (id: string) => users.find((u) => u.id === id)?.initialen ?? "?";
  const effStatus = (v: VerlofT): VerlofStatus => beslissingen[v.id]?.status ?? v.status;

  const opslaanVerlof = () => {
    if (!vVan || !vTot) return;
    addVerlof({
      medewerkerId: isLeiding ? vMedewerker : currentUser.id,
      type: vType,
      van: vVan <= vTot ? vVan : vTot,
      tot: vTot >= vVan ? vTot : vVan,
      status: "Aangevraagd", // altijd een aanvraag/melding → komt binnen bij Tijn en Roxanne
      notitie: vNotitie.trim(),
    });
    setFormOpen(false);
    setVNotitie("");
  };

  const opDag = (iso: string) => gebeurtenissen.filter((g) => valtOp(g, iso));
  // Korte tekst in het dagvakje: bij een verjaardag volstaat de voornaam (het taartje zegt de rest).
  const chipTekst = (g: AgendaGebeurtenis) => (g.soort === "verjaardag" && g.wie ? (users.find((u) => u.id === g.wie)?.naam.split(" ")[0] ?? g.titel) : g.titel);
  const verlofType = (g: AgendaGebeurtenis): VerlofType => verlof.find((v) => v.id === g.bronId)?.type ?? "Verlof";

  const vorige = () => { if (maand === 0) { setMaand(11); setJaar((j) => j - 1); } else setMaand((m) => m - 1); };
  const volgende = () => { if (maand === 11) { setMaand(0); setJaar((j) => j + 1); } else setMaand((m) => m + 1); };
  const naarVandaag = () => { setJaar(vandaag.getFullYear()); setMaand(vandaag.getMonth()); };

  const vandaagISO = toISO(vandaag);
  const mijnVerlof = isLeiding ? verlof : verlof.filter((v) => v.medewerkerId === currentUser.id);
  const sortedVerlof = [...mijnVerlof].sort((a, b) => a.van.localeCompare(b.van));

  const wisselSoort = (s: AgendaSoort) => setZichtbareSoorten((prev) => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n; });

  // Filterbalk: welke soorten tonen (en voor leiding: van wie)
  const filterBalk = (
    <div className="flex flex-wrap items-center gap-1.5">
      {AGENDA_SOORTEN.map((s) => {
        const aan = zichtbareSoorten.has(s);
        const Icoon = SOORT_STIJL[s].icoon;
        return (
          <button key={s} type="button" onClick={() => wisselSoort(s)} aria-pressed={aan ? "true" : "false"} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${aan ? SOORT_STIJL[s].chip + " ring-1 ring-inset ring-black/5" : "bg-white text-ink-400 ring-1 ring-ink-200 hover:bg-ink-50"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${aan ? SOORT_STIP[s] : "bg-ink-300"}`} /><Icoon className="h-3.5 w-3.5" /> {AGENDA_SOORT_LABEL[s]}
          </button>
        );
      })}
      {isLeiding && (
        <div className="ml-auto w-full sm:w-44"><Keuze value={ftWie} onChange={setFtWie} altijdZoeken opties={[{ waarde: "", label: "Iedereen" }, ...users.map((u) => ({ waarde: u.id, label: u.naam }))]} title="Medewerker" /></div>
      )}
    </div>
  );

  // Kop: vandaag groot, wat er vandaag is, en een strook met de komende 7 dagen.
  const zichtbaarKomend = komend.filter((g) => zichtbareSoorten.has(g.soort));
  const vandaagLijst = zichtbaarKomend.filter((g) => valtOp(g, vandaagStr)).sort((a, b) => (a.tijd ?? "").localeCompare(b.tijd ?? ""));
  // Alleen werkdagen (21-12-2026): maandag t/m vrijdag van deze week; in het weekend de week erna.
  const week7 = (() => {
    const wd = (vandaag.getDay() + 6) % 7; // ma = 0
    const maandag = new Date(vandaag.getFullYear(), vandaag.getMonth(), vandaag.getDate() - wd + (wd >= 5 ? 7 : 0));
    return Array.from({ length: 5 }, (_, i) => toISO(new Date(maandag.getFullYear(), maandag.getMonth(), maandag.getDate() + i)));
  })();
  const eerstvolgende = zichtbaarKomend.filter((g) => g.datum > vandaagStr && (g.soort === "verjaardag" || g.soort === "feestdag" || g.soort === "meeting")).sort((a, b) => a.datum.localeCompare(b.datum))[0];
  const dagenTot = (iso: string) => Math.round((new Date(iso + "T12:00:00").getTime() - new Date(vandaagStr + "T12:00:00").getTime()) / 86400000);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Agenda</h2>
          <p className="text-sm text-ink-500">Verlof, meetings, mededelingen, verjaardagen en feestdagen.</p>
        </div>
      </div>

      {/* ── Kop: vandaag ── */}
      <section className="mw-paneel op-in relative isolate overflow-hidden rounded-3xl border border-white/10 p-5 text-white sm:p-7">
        <div className="mw-gloed pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.4),transparent)]" />
        <div className="grid gap-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-3xl bg-gradient-to-b from-orange-500 to-orange-700 shadow-[inset_0_1px_0_rgba(255,255,255,.25)]">
              <span className="text-[11px] font-bold uppercase tracking-widest text-white/80">{vandaag.toLocaleDateString("nl-NL", { weekday: "short" })}</span>
              <span className="text-5xl font-extrabold leading-none">{vandaag.getDate()}</span>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-[.2em] text-orange-300">Vandaag</div>
              <div className="text-2xl font-extrabold capitalize tracking-tight">{vandaag.toLocaleDateString("nl-NL", { weekday: "long" })}</div>
              <div className="text-sm text-white/60">{vandaag.getDate()} {MAANDEN[vandaag.getMonth()]} {vandaag.getFullYear()}</div>
            </div>
          </div>
          <div className="space-y-2">
            {vandaagLijst.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3 text-sm text-white/60">Niets bijzonders vandaag.</div>
            ) : vandaagLijst.slice(0, 4).map((g) => {
              const Icoon = SOORT_STIJL[g.soort].icoon;
              return (
                <button key={g.id} type="button" onClick={() => setPopupDag(vandaagStr)} className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-left hover:bg-black/35">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-orange-200"><Icoon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{g.tijd ? `${g.tijd} · ` : ""}{g.titel}</span>
                  <span className="shrink-0 text-[11px] text-white/45">{AGENDA_SOORT_LABEL[g.soort]}</span>
                </button>
              );
            })}
            {eerstvolgende && (
              <div className="flex items-center gap-2 text-xs text-white/60">
                <span className="rounded-full bg-orange-500/20 px-2 py-0.5 font-bold text-orange-200">nog {dagenTot(eerstvolgende.datum)} {dagenTot(eerstvolgende.datum) === 1 ? "dag" : "dagen"}</span>
                <span className="truncate">{eerstvolgende.titel}</span>
              </div>
            )}
          </div>
        </div>
        {/* Strook met de werkdagen (ma t/m vr): per soort een stipje */}
        <div className="mt-5 grid grid-cols-5 gap-1.5">
          {week7.map((iso, i) => {
            const d = new Date(iso + "T12:00:00");
            const items = zichtbaarKomend.filter((g) => valtOp(g, iso));
            const soorten = [...new Set(items.map((g) => g.soort))];
            return (
              <button key={iso} type="button" onClick={() => setPopupDag(iso)} style={{ ["--i" as string]: i }}
                className={`op-in flex flex-col items-center gap-1 rounded-2xl px-1 py-2 transition ${iso === vandaagStr ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white" : iso < vandaagStr ? "bg-white/[.03] text-white/45 hover:bg-white/[.08]" : "bg-white/[.06] hover:bg-white/[.12]"}`}>
                <span className={`text-[10px] font-bold uppercase ${iso === vandaagStr ? "text-white/85" : "text-white/50"}`}>{DAGEN[(d.getDay() + 6) % 7]}</span>
                <span className="text-lg font-extrabold leading-none">{d.getDate()}</span>
                <span className="flex h-1.5 gap-0.5">{soorten.slice(0, 4).map((s) => <span key={s} className={`h-1.5 w-1.5 rounded-full ${SOORT_STIP[s]}`} />)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Verlof aanvragen */}
      {formOpen && (
        <Card id="verlof-form" className={`space-y-3 p-4 transition-all duration-500 ${netGeopend ? "ring-4 ring-brand-400" : "ring-2 ring-brand-200"}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink-900">{vType === "Ziek" ? "Ziekmelding invullen" : "Verlof aanvragen"}</h3>
            <button type="button" onClick={() => setFormOpen(false)} className="text-ink-400 hover:text-ink-600" title="Sluiten"><X className="h-5 w-5" /></button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Medewerker</label>
              <Keuze value={isLeiding ? vMedewerker : currentUser.id} onChange={isLeiding ? setVMedewerker : () => {}} altijdZoeken opties={isLeiding ? users.map((u) => ({ waarde: u.id, label: u.naam })) : [{ waarde: currentUser.id, label: currentUser.naam }]} disabled={!isLeiding} title="Medewerker" />
            </div>
            <div>
              <label className={labelCls}>Soort</label>
              <Keuze value={vType} onChange={(w) => setVType(w as VerlofType)} opties={VERLOF_TYPES.map((t) => ({ waarde: t, label: t }))} title="Soort verlof" />
            </div>
            <div><label className={labelCls}>Van</label><DatumKiezer value={vVan} onChange={setVVan} /></div>
            <div><label className={labelCls}>Tot en met</label><DatumKiezer value={vTot} onChange={setVTot} /></div>
          </div>
          <div><label className={labelCls}>Notitie (optioneel)</label><input value={vNotitie} onChange={(e) => setVNotitie(e.target.value)} placeholder="Bijv. reden of bijzonderheid" className={veld} /></div>
          <NieuwKnop titel={vType === "Ziek" ? "Ziekmelding invullen" : "Aanvragen"} sub={vType === "Ziek" ? "komt binnen bij Roxanne" : "verlof aanvragen"} onClick={opslaanVerlof} className="w-full sm:w-auto sm:min-w-[220px]" />
          <p className="text-xs text-ink-400">{vType === "Ziek" ? "Je ziekmelding komt binnen bij Roxanne." : "Je aanvraag komt binnen bij Roxanne om goed te keuren."}</p>
        </Card>
      )}

        {/* ── Maandkalender ── */}
        <Card className="p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[.2em] text-brand-600">{jaar}</div>
              <h3 className="text-2xl font-extrabold capitalize tracking-tight text-ink-900">{MAANDEN[maand]}</h3>
            </div>
            <div className="flex items-center gap-1 rounded-2xl border border-ink-200 bg-white p-1">
              <button type="button" onClick={vorige} className="rounded-xl p-2 text-ink-600 hover:bg-ink-50" title="Vorige maand"><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" onClick={naarVandaag} className="rounded-xl px-3 py-1.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">Vandaag</button>
              <button type="button" onClick={volgende} className="rounded-xl p-2 text-ink-600 hover:bg-ink-50" title="Volgende maand"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>
          <div className="mb-4">{filterBalk}</div>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {DAGEN.map((d, i) => (<div key={d} className={`pb-1.5 text-center text-[11px] font-bold uppercase tracking-widest sm:text-xs ${i >= 5 ? "text-brand-500/70" : "text-ink-400"}`}>{d}</div>))}
            {cellen.map((d, ci) => {
              const iso = toISO(d);
              const inMaand = d.getMonth() === maand;
              const isVandaag = iso === vandaagISO;
              const weekend = ci % 7 >= 5;
              const dag = opDag(iso);
              const vrl = dag.filter((g) => g.soort === "verlof");
              const rest = dag.filter((g) => g.soort !== "verlof");
              const getoond = rest.slice(0, 3);
              const meer = rest.length - getoond.length;
              const feest = dag.some((g) => g.soort === "feestdag");
              return (
                <button key={iso} type="button" onClick={() => setPopupDag(iso)}
                  className={`group relative flex min-h-[64px] min-w-0 flex-col items-stretch rounded-2xl border p-1 text-left transition sm:min-h-[112px] sm:p-2 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card ${!inMaand ? "border-transparent bg-transparent opacity-40" : isVandaag ? "border-orange-400/80 bg-orange-500/15 ring-2 ring-orange-400/30" : feest ? "border-red-400/40 bg-red-500/10" : weekend ? "border-ink-100 bg-ink-50/60" : "border-ink-100 bg-white"}`}>
                  <div className={`flex items-center justify-between`}>
                    <span className={`text-sm font-bold ${isVandaag ? "flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-b from-orange-500 to-orange-600 text-white" : inMaand ? "text-ink-800" : "text-ink-300"}`}>{d.getDate()}</span>
                    {dag.length > 0 && <span className="hidden text-[10px] font-bold text-ink-300 sm:inline">{dag.length}</span>}
                  </div>
                  {/* Telefoon: gekleurde stipjes; vanaf tablet de items zelf */}
                  {rest.length > 0 && (
                    <div className="mt-auto flex flex-wrap justify-center gap-0.5 pb-0.5 sm:hidden">
                      {[...new Set(rest.map((g) => g.soort))].slice(0, 4).map((s) => <span key={s} className={`h-1.5 w-1.5 rounded-full ${SOORT_STIP[s]}`} />)}
                    </div>
                  )}
                  {getoond.map((g) => {
                    const Icoon = SOORT_STIJL[g.soort].icoon;
                    return (
                      <div key={g.id} title={g.titel} className={`mt-1 hidden w-full min-w-0 items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold leading-none sm:flex ${SOORT_STIJL[g.soort].chip}`}>
                        <Icoon className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 truncate">{g.tijd ? `${g.tijd} ` : ""}{chipTekst(g)}</span>
                      </div>
                    );
                  })}
                  {meer > 0 && <div className="mt-1 hidden px-1 text-[11px] font-semibold text-ink-400 sm:block">+{meer} meer</div>}
                  {vrl.length > 0 && (
                    <div className="mt-1 flex -space-x-1.5">
                      {vrl.slice(0, 4).map((g) => (
                        <span key={g.id} className={`flex h-5 w-5 items-center justify-center rounded-full text-[8px] font-bold text-white ring-2 ring-white sm:h-6 sm:w-6 sm:text-[9px] ${verlofKleur[verlofType(g)]}`} title={g.titel}>{g.wie ? initVan(g.wie) : "?"}</span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {/* Op de telefoon: alles van deze maand onder elkaar, per dag met een datumblok. */}
          {(() => {
            const maandStart = `${jaar}-${String(maand + 1).padStart(2, "0")}-01`;
            const maandEind = `${jaar}-${String(maand + 1).padStart(2, "0")}-31`;
            const lijst = gebeurtenissen
              .filter((g) => g.soort !== "verlof" && g.datum >= maandStart && g.datum <= maandEind)
              .sort((a, b) => a.datum.localeCompare(b.datum) || (a.tijd ?? "").localeCompare(b.tijd ?? ""));
            if (!lijst.length) return null;
            const perDag = new Map<string, AgendaGebeurtenis[]>();
            for (const g of lijst) perDag.set(g.datum, [...(perDag.get(g.datum) ?? []), g]);
            return (
              <div className="mt-5 space-y-3 sm:hidden">
                {[...perDag.entries()].map(([iso, items]) => {
                  const d = new Date(iso + "T12:00:00");
                  return (
                    <button key={iso} type="button" onClick={() => setPopupDag(iso)} className="flex w-full gap-3 text-left">
                      <span className={`flex w-12 shrink-0 flex-col items-center rounded-2xl py-1.5 ${iso === vandaagISO ? "bg-gradient-to-b from-orange-500 to-orange-600 text-white" : "bg-ink-100 text-ink-700"}`}>
                        <span className="text-[10px] font-bold uppercase opacity-70">{DAGEN[(d.getDay() + 6) % 7]}</span>
                        <span className="text-lg font-extrabold leading-none">{d.getDate()}</span>
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        {items.map((g) => {
                          const st = SOORT_STIJL[g.soort]; const Icoon = st.icoon;
                          return (
                            <span key={g.id} className="flex items-center gap-2 rounded-xl border border-ink-100 bg-white px-2.5 py-2">
                              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${st.chip}`}><Icoon className="h-3.5 w-3.5" /></span>
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-800">{g.tijd ? `${g.tijd} ` : ""}{g.titel}</span>
                            </span>
                          );
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
          <div className="mt-4 flex flex-wrap gap-4 border-t border-ink-100 pt-4 text-xs text-ink-500">
            {VERLOF_TYPES.map((t) => (<span key={t} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${verlofKleur[t]}`} /> {t}</span>))}
          </div>
        </Card>

      <TelefoonAgenda />

      {/* Verlofoverzicht (HR) — goedkeuren gebeurt op de Verlof-pagina */}
      <Card className="p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink-900"><CalendarDays className="h-4 w-4 text-ink-500" /> {isLeiding ? "Verlofoverzicht (HR)" : "Mijn verlof"}</h3>
        {sortedVerlof.length === 0 ? (
          <p className="text-sm text-ink-400">Geen verlof ingepland.</p>
        ) : (
          <div className="space-y-2">
            {sortedVerlof.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-ink-200 p-3">
                <span className={`h-3 w-3 shrink-0 rounded-full ${verlofKleur[v.type]}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink-900">{naamVan(v.medewerkerId)} · {v.type}</div>
                  <div className="text-xs text-ink-500">{fmt(v.van)} t/m {fmt(v.tot)}{v.notitie ? ` · ${v.notitie}` : ""}</div>
                </div>
                <Badge tone={effStatus(v) === "Goedgekeurd" ? "green" : effStatus(v) === "Afgewezen" ? "red" : "amber"}>{effStatus(v)}</Badge>
                {(isLeiding || (v.medewerkerId === currentUser.id && effStatus(v) === "Aangevraagd")) && (
                  <button type="button" onClick={() => deleteVerlof(v.id)} className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Verwijderen"><Trash2 className="h-4 w-4" /></button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {popupDag && <DagPopup iso={popupDag} gebeurtenissen={alle} onClose={() => setPopupDag(null)} />}
    </div>
  );
}
