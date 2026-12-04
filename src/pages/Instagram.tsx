// Instagram-studio: posts in de WIRE-huisstijl, gevuld met de cijfers uit het dashboard.
// Kies een sjabloon (week in het veld, project in beeld, mijlpaal, vacature), een formaat en een thema;
// pas eventueel de teksten aan en download de PNG plus de kant-en-klare caption.
// Op de post staan alleen getallen en plaatsnamen — nooit adressen, bewoners of telefoonnummers.

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Layers, ShieldCheck } from "lucide-react";
import { laadIconen } from "../lib/instagramIconen";
import { useApp } from "../store/AppContext";
import { Card } from "../components/ui";
import { toISO, verschuifWeek, weekBereik, weekNummer, weekStartISO } from "../lib/week";
import {
  FORMATEN, WERKZAAMHEDEN, caption, projectKeuzes, tekenPost, totalen, weekCijfers,
  type Beelden, type Formaat, type PostInhoud, type Sjabloon, type Thema,
} from "../lib/instagram";

// De sjablonen met cijfers (week, project, mijlpaal) komen terug zodra het team het dashboard gebruikt;
// voorlopig gaat de content over de werkzaamheden zelf.
const SJABLONEN: { key: Sjabloon; label: string; uitleg: string }[] = [
  { key: "werk", label: "Werkzaamheid", uitleg: "Eén onderdeel van ons werk uitgelegd" },
  { key: "cover", label: "Carrousel-opening", uitleg: "Eerste slide: dit doen wij" },
  { key: "vacature", label: "Vacature", uitleg: "Nieuwe collega's werven" },
];

const fmt = (n: number) => n.toLocaleString("nl-NL");

export function Instagram() {
  const { rondes, gasAdressen, gasProjecten, schouwafspraken, saneringen, users } = useApp();
  const voornamen = useMemo(() => users.map((u) => u.naam.split(" ")[0]).filter(Boolean), [users]);

  const [sjabloon, setSjabloon] = useState<Sjabloon>("werk");
  const [werkKey, setWerkKey] = useState(WERKZAAMHEDEN[0].key);
  const werk = WERKZAAMHEDEN.find((w) => w.key === werkKey) ?? WERKZAAMHEDEN[0];
  const [iconen, setIconen] = useState<Record<string, HTMLImageElement>>({});
  useEffect(() => { laadIconen().then(setIconen); }, []);
  const [formaat, setFormaat] = useState<Formaat>("feed");
  const [thema, setThema] = useState<Thema>("donker");
  const [maandag, setMaandag] = useState(() => weekStartISO(toISO(new Date())));
  const zondag = useMemo(() => { const d = new Date(maandag + "T12:00:00"); d.setDate(d.getDate() + 6); return toISO(d); }, [maandag]);
  const projecten = useMemo(() => projectKeuzes({ gasProjecten, gasAdressen, voornamen }), [gasProjecten, gasAdressen, voornamen]);
  const [projectId, setProjectId] = useState("");
  const project = projecten.find((p) => p.id === projectId) ?? projecten[0];
  const [mijlpaal, setMijlpaal] = useState<"brieven" | "afspraken" | "plaatsen">("brieven");

  const wc = useMemo(() => weekCijfers({ maandag, zondag, rondes, gasAdressen, schouwafspraken, saneringen, voornamen }), [maandag, zondag, rondes, gasAdressen, schouwafspraken, saneringen, voornamen]);
  const tot = useMemo(() => totalen({ rondes, gasAdressen, schouwafspraken, saneringen, voornamen }), [rondes, gasAdressen, schouwafspraken, saneringen, voornamen]);

  // Standaardinhoud per sjabloon; titel, tekst en oproep zijn daarna aan te passen.
  const werkInhoud = (w: typeof werk, teller?: string): PostInhoud => ({
    sjabloon: "werk", kicker: `Wat wij doen · ${String(WERKZAAMHEDEN.indexOf(w) + 1).padStart(2, "0")}`, titel: w.titel, tekst: w.tekst,
    cijfers: [], chips: [], stappen: w.stappen, icoon: iconen[w.icoon], oproep: "Meer weten? Stuur een DM", teller,
  });
  const coverInhoud = (teller?: string): PostInhoud => ({
    sjabloon: "cover", kicker: "Wat wij doen", titel: "Elke dag in de wijk voor de energietransitie",
    tekst: "Van de eerste brief tot de afspraak aan de deur: dit is ons werk in het veld.",
    cijfers: [], chips: [], stappen: ["Bewoners informeren", "Afspraken plannen", "De wijk voorbereiden op het werk"], icoon: iconen.cover,
    oproep: teller ? "Swipe →" : "Meer weten? Stuur een DM", teller,
  });
  const standaard = useMemo<PostInhoud>(() => {
    if (sjabloon === "werk") return werkInhoud(werk);
    if (sjabloon === "cover") return coverInhoud();
    if (sjabloon === "week") return {
      sjabloon, kicker: `Week ${wc.week} · In het veld`, titel: "Zo zag onze week eruit",
      tekst: "Brieven in de bus, afspraken met bewoners en schouwen in de wijk — samen werken we aan een betrouwbaar energienet.",
      cijfers: [
        { waarde: fmt(wc.brieven), label: "brieven bezorgd" },
        { waarde: fmt(wc.afspraken + wc.schouw), label: "afspraken met bewoners" },
        { waarde: fmt(wc.plaatsen.length), label: wc.plaatsen.length === 1 ? "plaats" : "plaatsen" },
      ], chips: wc.plaatsen,
    };
    if (sjabloon === "project") return {
      sjabloon, kicker: `Project in beeld · ${project?.soort ?? ""}`, titel: project?.plaats ?? "Project",
      tekst: project ? `${project.soort} in ${project.plaats}: van brief in de bus tot afspraak aan de deur.` : "",
      cijfers: project ? [{ waarde: fmt(project.adressen), label: "adressen" }, { waarde: fmt(project.brieven), label: "brieven bezorgd" }, { waarde: fmt(project.afspraken), label: "afspraken gemaakt" }] : [],
      chips: [], voortgang: project && project.adressen ? project.brieven / project.adressen : 0, voortgangLabel: "brieven bezorgd",
    };
    if (sjabloon === "mijlpaal") {
      const m = { brieven: [tot.brieven, "brieven bezorgd door ons team"], afspraken: [tot.afspraken, "afspraken gemaakt met bewoners"], plaatsen: [tot.plaatsen, "plaatsen waar we aan de slag zijn"] }[mijlpaal] as [number, string];
      return { sjabloon, kicker: "Mijlpaal", titel: "Trots op ons team", tekst: "", cijfers: [{ waarde: fmt(m[0]), label: m[1] }], chips: [], oproep: "Bedankt allemaal!" };
    }
    return {
      sjabloon, kicker: "Wij zoeken jou", titel: "Afspraakmakers & bezorgers",
      tekst: "Help mee aan de energietransitie, gewoon in je eigen regio.",
      cijfers: [], chips: wc.plaatsen.slice(0, 4),
      punten: ["Werken in je eigen regio", "Flexibele uren, ook naast je studie", "Direct aan de slag, wij leren je het vak"],
      oproep: "Stuur ons een DM",
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sjabloon, wc, project, tot, mijlpaal, werk, iconen]);

  // Eigen teksten per sjabloon (leeg = standaard)
  const [eigen, setEigen] = useState<Record<string, Partial<PostInhoud> | undefined>>({});
  const sleutel = sjabloon === "werk" ? `werk:${werk.key}` : sjabloon;
  const inhoud: PostInhoud = { ...standaard, ...(eigen[sleutel] ?? {}) };
  const zet = (veld: "titel" | "tekst" | "oproep" | "kicker", waarde: string) => setEigen((e) => ({ ...e, [sleutel]: { ...(e[sleutel] ?? {}), [veld]: waarde } }));
  const lijstVeld = sjabloon === "vacature" ? "punten" : "stappen";
  const zetPunt = (i: number, waarde: string) => { const p = [...(inhoud[lijstVeld] ?? [])]; p[i] = waarde; setEigen((e) => ({ ...e, [sleutel]: { ...(e[sleutel] ?? {}), [lijstVeld]: p } })); };

  // Woordmerken laden (zelfde map als de app)
  const [beelden, setBeelden] = useState<Beelden>({});
  useEffect(() => {
    const laad = (src: string) => new Promise<HTMLImageElement>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(i); i.src = src; });
    Promise.all([laad("/wire-woordmerk-licht.svg"), laad("/wire-woordmerk.svg")]).then(([woordmerkLicht, woordmerkDonker]) => setBeelden({ woordmerkLicht, woordmerkDonker }));
  }, []);

  const doek = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (doek.current) tekenPost(doek.current, inhoud, formaat, thema, beelden); });

  const bewaarPng = (post: PostInhoud, f: Formaat, naam: string) => {
    const c = document.createElement("canvas");
    tekenPost(c, post, f, thema, beelden);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = naam;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  };
  const naamDeel = sjabloon === "werk" ? `werk_${werk.key}` : sjabloon === "week" ? `week${wc.week}` : sjabloon;
  const download = (f: Formaat = formaat) => bewaarPng(inhoud, f, `WIRE_${naamDeel}_${f}.png`);
  // Carrousel: opening + alle werkzaamheden, met teller (1/7 …) — in het gekozen formaat.
  const carrousel = () => {
    const totaal = WERKZAAMHEDEN.length + 1;
    const posts = [coverInhoud(`1/${totaal}`), ...WERKZAAMHEDEN.map((w, i) => ({ ...werkInhoud(w, `${i + 2}/${totaal}`), ...(eigen[`werk:${w.key}`] ?? {}) }))];
    posts.forEach((p, i) => setTimeout(() => bewaarPng(p, formaat, `WIRE_carrousel_${String(i + 1).padStart(2, "0")}_${formaat}.png`), i * 450));
  };
  const tekstCaption = caption(inhoud, sjabloon === "werk" ? werk.tags : "");
  const [gekopieerd, setGekopieerd] = useState(false);
  const kopieer = async () => { try { await navigator.clipboard.writeText(tekstCaption); setGekopieerd(true); setTimeout(() => setGekopieerd(false), 1800); } catch { /* */ } };

  const knop = (aan: boolean) => `rounded-xl border px-3 py-2 text-sm font-semibold transition ${aan ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 bg-white text-ink-600 hover:bg-ink-50"}`;
  const veld = "w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";
  const label = "mb-1 block text-xs font-semibold uppercase tracking-wide text-ink-500";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-ink-900">Instagram-studio</h2>
        <p className="text-sm text-ink-500">Laat ons werk zien: posts in de WIRE-huisstijl over wat we elke dag in de wijk doen. Pas de teksten aan en download de PNG met caption.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card className="space-y-5 p-5">
          <div>
            <span className={label}>Sjabloon</span>
            <div className="grid grid-cols-2 gap-2">
              {SJABLONEN.map((s) => (
                <button key={s.key} type="button" onClick={() => setSjabloon(s.key)} className={`${knop(sjabloon === s.key)} text-left`}>
                  <div>{s.label}</div><div className="text-xs font-normal text-ink-500">{s.uitleg}</div>
                </button>
              ))}
            </div>
          </div>

          {sjabloon === "werk" && (
            <div>
              <span className={label}>Werkzaamheid</span>
              <div className="grid grid-cols-2 gap-2">
                {WERKZAAMHEDEN.map((w) => <button key={w.key} type="button" className={knop(werkKey === w.key)} onClick={() => setWerkKey(w.key)}>{w.titel}</button>)}
              </div>
            </div>
          )}
          {sjabloon === "week" && (
            <div>
              <span className={label}>Week</span>
              <div className="flex items-center gap-2">
                <button type="button" className={knop(false)} onClick={() => setMaandag((m) => verschuifWeek(m, -1))}>‹</button>
                <div className="flex-1 rounded-xl border border-ink-200 px-3 py-2 text-center text-sm font-semibold text-ink-800">Week {weekNummer(maandag)} · {weekBereik(maandag)}</div>
                <button type="button" className={knop(false)} onClick={() => setMaandag((m) => verschuifWeek(m, 1))}>›</button>
              </div>
            </div>
          )}
          {sjabloon === "project" && (
            <div>
              <span className={label}>Project</span>
              {projecten.length ? (
                <select className={veld} value={project?.id ?? ""} onChange={(e) => setProjectId(e.target.value)}>
                  {projecten.map((p) => <option key={p.id} value={p.id}>{p.plaats} — {p.soort} ({p.adressen} adressen)</option>)}
                </select>
              ) : <p className="text-sm text-ink-500">Nog geen projecten met adressen.</p>}
            </div>
          )}
          {sjabloon === "mijlpaal" && (
            <div>
              <span className={label}>Getal</span>
              <div className="flex flex-wrap gap-2">
                {([["brieven", `Brieven (${fmt(tot.brieven)})`], ["afspraken", `Afspraken (${fmt(tot.afspraken)})`], ["plaatsen", `Plaatsen (${fmt(tot.plaatsen)})`]] as const).map(([k, l]) => (
                  <button key={k} type="button" className={knop(mijlpaal === k)} onClick={() => setMijlpaal(k)}>{l}</button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className={label}>Formaat</span>
              <div className="flex flex-col gap-2">
                {(Object.keys(FORMATEN) as Formaat[]).map((f) => <button key={f} type="button" className={knop(formaat === f)} onClick={() => setFormaat(f)}>{FORMATEN[f].label}</button>)}
              </div>
            </div>
            <div>
              <span className={label}>Thema</span>
              <div className="flex flex-col gap-2">
                <button type="button" className={knop(thema === "donker")} onClick={() => setThema("donker")}>Donker</button>
                <button type="button" className={knop(thema === "licht")} onClick={() => setThema("licht")}>Licht</button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <span className={label}>Teksten</span>
            <input className={veld} value={inhoud.kicker} onChange={(e) => zet("kicker", e.target.value)} placeholder="Bovenregel" />
            <input className={veld} value={inhoud.titel} onChange={(e) => zet("titel", e.target.value)} placeholder="Titel" />
            {sjabloon !== "mijlpaal" && <textarea className={veld} rows={3} value={inhoud.tekst} onChange={(e) => zet("tekst", e.target.value)} placeholder="Korte tekst" />}
            {(inhoud[lijstVeld] ?? []).map((p, i) => <input key={i} className={veld} value={p} onChange={(e) => zetPunt(i, e.target.value)} placeholder={`${sjabloon === "vacature" ? "Punt" : "Stap"} ${i + 1}`} />)}
            {(sjabloon === "vacature" || sjabloon === "mijlpaal" || sjabloon === "werk" || sjabloon === "cover") && <input className={veld} value={inhoud.oproep ?? ""} onChange={(e) => zet("oproep", e.target.value)} placeholder="Knoptekst onderaan" />}
            {eigen[sleutel] && <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setEigen((e) => ({ ...e, [sleutel]: undefined }))}>Standaardteksten terugzetten</button>}
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Er komen geen adressen, bewoners, telefoonnummers of namen van collega's op de posts.</span>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="flex justify-center bg-ink-100/60 p-5">
            <canvas ref={doek} className="h-auto max-h-[70vh] w-auto max-w-full rounded-2xl shadow-xl" style={{ aspectRatio: `${FORMATEN[formaat].w} / ${FORMATEN[formaat].h}` }} />
          </Card>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => download()} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
              <Download className="h-4 w-4" /> Download {FORMATEN[formaat].label} (PNG)
            </button>
            <button type="button" onClick={() => (Object.keys(FORMATEN) as Formaat[]).forEach((f, i) => setTimeout(() => download(f), i * 400))} className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
              <Download className="h-4 w-4" /> Alle drie de formaten
            </button>
            <button type="button" onClick={carrousel} className="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
              <Layers className="h-4 w-4" /> Hele carrousel ({WERKZAAMHEDEN.length + 1} slides)
            </button>
          </div>
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold text-ink-900">Caption</span>
              <button type="button" onClick={kopieer} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-2.5 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50">
                {gekopieerd ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {gekopieerd ? "Gekopieerd" : "Kopieer"}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-700">{tekstCaption}</pre>
          </Card>
        </div>
      </div>
    </div>
  );
}
