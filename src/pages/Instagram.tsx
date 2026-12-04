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
  CONTENT, FORMATEN, GROEPEN, THEMAS, autoThema, caption, type ContentGroep, type ContentItem, projectKeuzes, tekenPost, totalen, weekCijfers,
  type Beelden, type Formaat, type PostInhoud, type Sjabloon, type Thema,
} from "../lib/instagram";

// De sjablonen met cijfers (week, project, mijlpaal) komen terug zodra het team het dashboard gebruikt;
// voorlopig gaat de content over het werk zelf (zie CONTENT in lib/instagram).

const fmt = (n: number) => n.toLocaleString("nl-NL");

export function Instagram() {
  const { rondes, gasAdressen, gasProjecten, schouwafspraken, saneringen, users } = useApp();
  const voornamen = useMemo(() => users.map((u) => u.naam.split(" ")[0]).filter(Boolean), [users]);

  const [groep, setGroep] = useState<ContentGroep>(GROEPEN[0]);
  const [itemKey, setItemKey] = useState(CONTENT[0].key);
  const item = CONTENT.find((c) => c.key === itemKey) ?? CONTENT[0];
  const sjabloon = item.sjabloon as Sjabloon;
  const inGroep = CONTENT.filter((c) => c.groep === groep);
  const [iconen, setIconen] = useState<Record<string, HTMLImageElement>>({});
  useEffect(() => { laadIconen().then(setIconen); }, []);
  const [formaat, setFormaat] = useState<Formaat>("feed");
  // Thema: afwisselend per post (standaard) of één vast thema; per post ook los te kiezen.
  const [themaKeuze, setThemaKeuze] = useState<Thema | "auto">("auto");
  const [themaPerPost, setThemaPerPost] = useState<Record<string, Thema>>({});
  const [maandag, setMaandag] = useState(() => weekStartISO(toISO(new Date())));
  const zondag = useMemo(() => { const d = new Date(maandag + "T12:00:00"); d.setDate(d.getDate() + 6); return toISO(d); }, [maandag]);
  const projecten = useMemo(() => projectKeuzes({ gasProjecten, gasAdressen, voornamen }), [gasProjecten, gasAdressen, voornamen]);
  const [projectId, setProjectId] = useState("");
  const project = projecten.find((p) => p.id === projectId) ?? projecten[0];
  const [mijlpaal, setMijlpaal] = useState<"brieven" | "afspraken" | "plaatsen">("brieven");

  const wc = useMemo(() => weekCijfers({ maandag, zondag, rondes, gasAdressen, schouwafspraken, saneringen, voornamen }), [maandag, zondag, rondes, gasAdressen, schouwafspraken, saneringen, voornamen]);
  const tot = useMemo(() => totalen({ rondes, gasAdressen, schouwafspraken, saneringen, voornamen }), [rondes, gasAdressen, schouwafspraken, saneringen, voornamen]);

  // Standaardinhoud per sjabloon; titel, tekst en oproep zijn daarna aan te passen.
  const themaVan = (c: ContentItem): Thema => themaPerPost[c.key] ?? (themaKeuze === "auto" ? autoThema(CONTENT.indexOf(c)) : themaKeuze);
  const thema = themaVan(item);
  const itemInhoud = (c: ContentItem, teller?: string): PostInhoud => ({
    sjabloon: c.sjabloon, kicker: c.kicker, titel: c.titel, tekst: c.tekst, cijfers: [], chips: [], stappen: c.stappen, punten: c.punten, kop: c.kop,
    icoon: iconen[c.icoon + (themaVan(c) === "oranje" ? ":donker" : "")], oproep: teller && teller.startsWith("1/") && c.sjabloon === "cover" ? "Swipe →" : c.oproep, teller,
  });
  const standaard = useMemo<PostInhoud>(() => {
    if (sjabloon === "werk" || sjabloon === "cover" || sjabloon === "vacature") return itemInhoud(item);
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
  }, [sjabloon, wc, project, tot, mijlpaal, item, iconen, themaKeuze, themaPerPost]);

  // Eigen teksten per sjabloon (leeg = standaard)
  const [eigen, setEigen] = useState<Record<string, Partial<PostInhoud> | undefined>>({});
  const sleutel = `item:${item.key}`;
  const inhoud: PostInhoud = { ...standaard, ...(eigen[sleutel] ?? {}) };
  const zet = (veld: "titel" | "tekst" | "oproep" | "kicker", waarde: string) => setEigen((e) => ({ ...e, [sleutel]: { ...(e[sleutel] ?? {}), [veld]: waarde } }));
  const lijstVeld = sjabloon === "vacature" ? "punten" : "stappen";
  const zetPunt = (i: number, waarde: string) => { const p = [...(inhoud[lijstVeld] ?? [])]; p[i] = waarde; setEigen((e) => ({ ...e, [sleutel]: { ...(e[sleutel] ?? {}), [lijstVeld]: p } })); };

  // Woordmerken laden (zelfde map als de app)
  const [beelden, setBeelden] = useState<Beelden>({});
  useEffect(() => {
    const laad = (src: string) => new Promise<HTMLImageElement>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(i); i.src = src; });
    // Op het oranje thema: het woordmerk met een donkere ondertitel (anders valt oranje op oranje weg).
    const opOranje = fetch("/wire-woordmerk.svg").then((r) => r.text())
      .then((t) => laad("data:image/svg+xml;charset=utf-8," + encodeURIComponent(t.replace(/#e08a33/gi, "#1f1205").replace(/#4f2a08/gi, "#1f1205"))))
      .catch(() => undefined);
    Promise.all([laad("/wire-woordmerk-licht.svg"), laad("/wire-woordmerk.svg"), opOranje]).then(([woordmerkLicht, woordmerkDonker, woordmerkOpOranje]) => setBeelden({ woordmerkLicht, woordmerkDonker, woordmerkOpOranje }));
  }, []);

  const doek = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (doek.current) tekenPost(doek.current, inhoud, formaat, thema, beelden); });

  const bewaarPng = (post: PostInhoud, f: Formaat, naam: string, th: Thema = thema) => {
    const c = document.createElement("canvas");
    tekenPost(c, post, f, th, beelden);
    c.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = naam;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  };
  const naamDeel = item.key;
  const download = (f: Formaat = formaat) => bewaarPng(inhoud, f, `WIRE_${naamDeel}_${f}.png`);
  // Carrousel: alle posts van de gekozen groep achter elkaar, met teller (1/7 …) — in het gekozen formaat.
  const carrousel = () => {
    const lijst = inGroep.filter((c) => c.key !== "uitspraak");
    const posts = lijst.map((c, i) => ({ ...itemInhoud(c, `${i + 1}/${lijst.length}`), ...(eigen[`item:${c.key}`] ?? {}) }));
    const groepDeel = groep.toLowerCase().replace(/[^a-z]+/g, "_");
    posts.forEach((p, i) => setTimeout(() => bewaarPng(p, formaat, `WIRE_${groepDeel}_${String(i + 1).padStart(2, "0")}_${formaat}.png`, themaVan(lijst[i])), i * 450));
  };
  const tekstCaption = caption(inhoud, item.tags);

  // Profielweergave: de posts van dit onderwerp als Instagram-raster (3 kolommen), elk in zijn eigen thema.
  const raster = useMemo(() => inGroep.map((c) => {
    const cv = document.createElement("canvas");
    tekenPost(cv, { ...itemInhoud(c), ...(eigen[`item:${c.key}`] ?? {}) }, "feed", themaVan(c), beelden);
    const klein = document.createElement("canvas"); klein.width = 270; klein.height = 338;
    klein.getContext("2d")!.drawImage(cv, 0, 0, 270, 338);
    return { key: c.key, src: klein.toDataURL("image/jpeg", 0.8) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [inGroep, eigen, beelden, iconen, themaKeuze, themaPerPost]);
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
            <span className={label}>Onderwerp</span>
            <div className="flex flex-wrap gap-2">
              {GROEPEN.map((gr) => (
                <button key={gr} type="button" className={knop(groep === gr)} onClick={() => { setGroep(gr); setItemKey(CONTENT.find((c) => c.groep === gr)!.key); }}>
                  {gr} <span className="text-xs font-normal text-ink-400">{CONTENT.filter((c) => c.groep === gr).length}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className={label}>Post</span>
            <div className="grid grid-cols-2 gap-2">
              {inGroep.map((c) => <button key={c.key} type="button" className={`${knop(itemKey === c.key)} text-left`} onClick={() => setItemKey(c.key)}>{c.sjabloon === "cover" && c.key === "cover" ? "Opening: wat wij doen" : c.titel.replace(/[“”]/g, "").slice(0, 40)}</button>)}
            </div>
            {item.controleer && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Controleer: {item.controleer}</p>}
          </div>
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
                <button type="button" className={knop(themaKeuze === "auto")} onClick={() => { setThemaKeuze("auto"); setThemaPerPost({}); }}>Afwisselend</button>
                {THEMAS.map((t) => (
                  <button key={t.key} type="button" className={`${knop(themaKeuze === t.key)} flex items-center gap-2`} onClick={() => { setThemaKeuze(t.key); setThemaPerPost({}); }}>
                    <span className="h-4 w-4 rounded-full border border-ink-300" style={{ background: t.kleur }} /> {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <span className={label}>Teksten</span>
            <input className={veld} value={inhoud.kicker} onChange={(e) => zet("kicker", e.target.value)} placeholder="Bovenregel" />
            <input className={veld} value={inhoud.titel} onChange={(e) => zet("titel", e.target.value)} placeholder="Titel" />
            {sjabloon !== "mijlpaal" && <textarea className={veld} rows={3} value={inhoud.tekst} onChange={(e) => zet("tekst", e.target.value)} placeholder="Korte tekst" />}
            {(inhoud[lijstVeld] ?? []).map((p, i) => <input key={i} className={veld} value={p} onChange={(e) => zetPunt(i, e.target.value)} placeholder={`${sjabloon === "vacature" ? "Punt" : "Stap"} ${i + 1}`} />)}
            {<input className={veld} value={inhoud.oproep ?? ""} onChange={(e) => zet("oproep", e.target.value)} placeholder="Knoptekst onderaan" />}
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
              <Layers className="h-4 w-4" /> Carrousel {groep} ({inGroep.filter((c) => c.key !== "uitspraak").length} slides)
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
            <span className="font-semibold">Thema van deze post:</span>
            {THEMAS.map((t) => (
              <button key={t.key} type="button" title={t.label} onClick={() => setThemaPerPost((m) => ({ ...m, [item.key]: t.key }))}
                className={`h-8 w-8 rounded-full border-2 ${thema === t.key ? "border-brand-600 ring-2 ring-brand-200" : "border-ink-200"}`} style={{ background: t.kleur }} />
            ))}
          </div>
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold text-ink-900">Zo ziet je profiel eruit · {groep}</span>
              <span className="text-xs text-ink-500">Klik op een post om hem te bewerken</span>
            </div>
            <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-xl">
              {raster.map((r) => (
                <button key={r.key} type="button" onClick={() => setItemKey(r.key)} className="relative">
                  <img src={r.src} alt="" className="block aspect-[4/5] w-full object-cover" />
                  {r.key === item.key && <span className="pointer-events-none absolute inset-0 ring-4 ring-inset ring-brand-500" />}
                </button>
              ))}
            </div>
          </Card>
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
