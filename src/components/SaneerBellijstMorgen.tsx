// "Vandaag bellen" en "Vandaag SMS versturen": alle adressen van Saneren waarvan de uitvoering morgen is.
// Iemand op kantoor belt ze vandaag na én stuurt ze vandaag een herinnerings-sms (altijd een dag van
// tevoren). Op vrijdag staan ook de afspraken van zaterdag t/m maandag erbij. De vinkjes "gebeld" en
// "verstuurd" onthoudt dit apparaat.
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Loader2, MessageSquare, Phone, PhoneCall } from "lucide-react";
import { Teller } from "./Teller";
import { haalDossier, type Dossier } from "../lib/saneerflow";
import { haalFlowAdressen, type FlowAdres } from "../lib/saneerflowWerk";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dagLang = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

// De dag(en) die morgen gebeld moeten zijn: morgen, en op vrijdag tot en met maandag.
export function belDagen(vandaag = new Date()): string[] {
  const uit: string[] = [];
  const d = new Date(vandaag);
  do {
    d.setDate(d.getDate() + 1);
    uit.push(iso(d));
  } while (d.getDay() === 6 || d.getDay() === 0);
  return uit;
}

type Regel = { adres: FlowAdres; datum: string; tijd: string; dossier: Dossier };
const GEBELD_KEY = "wire.saneren.gebeld";
const SMS_KEY = "wire.saneren.sms";
const lees = (key: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { return {}; } };
const adresTekst = (a: FlowAdres) => `${a.straat} ${a.huisnummer}${a.toevoeging ? ` ${a.toevoeging}` : ""}`;
const telLink = (t: string) => t.replace(/[^0-9+]/g, "");

// De herinnerings-sms voor één adres.
export function smsTekst(r: { adres: FlowAdres; datum: string; tijd: string }): string {
  const dag = new Date(r.datum + "T00:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
  return `Beste bewoner, herinnering: ${dag}${r.tijd ? ` vanaf ${r.tijd.replace(":", ".")} uur` : ""} komen wij voor de werkzaamheden van Stedin op ${adresTekst(r.adres)}. Wilt u ervoor zorgen dat er iemand thuis is? Met vriendelijke groet, Wire Solutions`;
}

export function SaneerBellijstMorgen({ dossiers }: { dossiers: Dossier[] }) {
  const dagen = useMemo(() => belDagen(), []);
  const [regels, setRegels] = useState<Regel[] | null>(null);
  const [gebeld, setGebeld] = useState<Record<string, string>>(() => lees(GEBELD_KEY));
  const [verstuurd, setVerstuurd] = useState<Record<string, string>>(() => lees(SMS_KEY));
  const [gekopieerd, setGekopieerd] = useState(false);
  const [tab, setTab] = useState<"bel" | "sms">("bel");

  // Alleen dossiers waarvan de uitvoering rond die dagen valt.
  const kandidaten = useMemo(
    () => dossiers.filter((d) => d.status !== "afgerond" && d.status !== "afgeboekt" &&
      dagen.some((dag) => (!d.uitvoering_van || d.uitvoering_van <= dag) && (!d.uitvoering_tot || d.uitvoering_tot >= dag))),
    [dossiers, dagen],
  );
  const sleutel = kandidaten.map((d) => d.pd_nummer).join(",");

  useEffect(() => {
    let weg = false;
    void (async () => {
      const uit: Regel[] = [];
      for (const d of kandidaten) {
        const detail = await haalDossier(d.pd_nummer);
        if (!detail) continue;
        // De dag per groep (definitieve datum), anders de uitvoeringsdag van het hele dossier.
        const datumVan = new Map(detail.clusters.map((k) => [k.id, k.definitieve_datum || d.uitvoering_van]));
        const tijdVan = new Map<string, string>(detail.clusters.map((k) => [k.id, (k as { starttijd?: string }).starttijd || ""]));
        const raak = [...datumVan.values()].some((x) => dagen.includes(x)) || (!detail.clusters.length && dagen.includes(d.uitvoering_van));
        if (!raak) continue;
        const { adressen } = await haalFlowAdressen(d.pd_nummer);
        for (const a of adressen) {
          if (a.verwijderd) continue;
          const datum = datumVan.get(a.cluster_id) || d.uitvoering_van;
          if (dagen.includes(datum)) uit.push({ adres: a, datum, tijd: tijdVan.get(a.cluster_id) ?? "", dossier: d });
        }
      }
      uit.sort((a, b) => a.datum.localeCompare(b.datum) || adresTekst(a.adres).localeCompare(adresTekst(b.adres), "nl", { numeric: true }));
      if (!weg) setRegels(uit);
    })();
    return () => { weg = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);

  const zet = (key: string, set: typeof setGebeld) => (id: string, aan: boolean) => {
    set((g) => {
      const n = { ...g };
      if (aan) n[id] = new Date().toISOString(); else delete n[id];
      try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* */ }
      return n;
    });
  };
  const zetGebeld = zet(GEBELD_KEY, setGebeld);
  const zetVerstuurd = zet(SMS_KEY, setVerstuurd);

  const periode = dagen.length > 1 ? `${dagLang(dagen[0])} t/m ${dagLang(dagen[dagen.length - 1])}` : dagLang(dagen[0]);
  const lijst = regels ?? [];
  const metNummer = lijst.filter((r) => r.adres.telefoon);

  const kopieerNummers = async () => {
    const nummers = [...new Set(metNummer.filter((r) => !verstuurd[r.adres.id]).map((r) => telLink(r.adres.telefoon)))].join("\n");
    try { await navigator.clipboard.writeText(nummers); setGekopieerd(true); setTimeout(() => setGekopieerd(false), 2000); } catch { /* */ }
  };

  // ── Dagtaken (16-12-2026): één paneel met twee "missie"-tegels (Bellen / SMS) die zich vullen als een
  // vloeistof naarmate er gebeld en verstuurd is; de gekozen tegel toont de lijst eronder. Een draaiende
  // gloed-rand maakt het paneel opvallend zonder druk te zijn.
  const belKlaar = lijst.filter((r) => gebeld[r.adres.id]).length;
  const smsKlaar = metNummer.filter((r) => verstuurd[r.adres.id]).length;
  const tegels = [
    { k: "bel" as const, titel: "Bellen", Icon: PhoneCall, klaar: belKlaar, totaal: lijst.length, kleur: "from-orange-400 to-orange-600", vloeistof: "rgba(249,115,22,.55)", woord: "gebeld" },
    { k: "sms" as const, titel: "SMS", Icon: MessageSquare, klaar: smsKlaar, totaal: metNummer.length, kleur: "from-sky-400 to-blue-600", vloeistof: "rgba(56,189,248,.5)", woord: "verstuurd" },
  ];
  const initialen = (a: FlowAdres) => (a.bewoner || a.straat).split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const rij = (r: Regel, i: number) => {
    const { adres: a, datum, tijd, dossier } = r;
    const klaar = tab === "bel" ? !!gebeld[a.id] : !!verstuurd[a.id];
    return (
      <div key={a.id} style={{ ["--i" as string]: Math.min(i, 10) }}
        className={`op-in flex flex-wrap items-center gap-3 rounded-2xl border px-3 py-2.5 transition-all duration-500 ${klaar ? "border-green-400/30 bg-green-500/10" : "border-white/10 bg-white/[.04] hover:bg-white/[.08]"}`}>
        <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white transition-all duration-500 ${klaar ? "bg-green-500" : tab === "bel" ? "bg-gradient-to-br from-orange-400 to-orange-600" : "bg-gradient-to-br from-sky-400 to-blue-600"}`}>
          {klaar ? <Check className="sb-pop h-5 w-5" /> : initialen(a)}
        </span>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-sm font-bold transition-colors ${klaar ? "text-white/50 line-through decoration-green-400/70" : "text-white"}`}>{adresTekst(a)}</div>
          <div className="truncate text-xs text-white/50">{[a.bewoner, dossier.gebouw, dagen.length > 1 ? dagLang(datum) : "", tijd ? `${tijd.replace(":", ".")} uur` : ""].filter(Boolean).join(" · ")}</div>
        </div>
        {tab === "bel" ? (
          a.telefoon
            ? <a href={`tel:${telLink(a.telefoon)}`} className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3 py-2 text-sm font-bold text-white shadow-[0_8px_20px_-10px_rgba(249,115,22,.9)] hover:bg-orange-400 active:scale-95"><Phone className="h-4 w-4" /> Bel</a>
            : <span className="text-xs font-semibold text-amber-300">geen nummer</span>
        ) : (
          <a href={`sms:${telLink(a.telefoon)}?&body=${encodeURIComponent(smsTekst(r))}`} onClick={() => zetVerstuurd(a.id, true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-sm font-bold text-white shadow-[0_8px_20px_-10px_rgba(14,165,233,.9)] hover:bg-sky-400 active:scale-95"><MessageSquare className="h-4 w-4" /> SMS</a>
        )}
        <button type="button" onClick={() => (tab === "bel" ? zetGebeld : zetVerstuurd)(a.id, !klaar)} aria-pressed={klaar}
          title={klaar ? "Terugzetten" : tab === "bel" ? "Markeer als gebeld" : "Markeer als verstuurd"}
          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-90 ${klaar ? "border-green-400 bg-green-500 text-white" : "border-white/20 text-white/50 hover:border-green-400 hover:text-green-300"}`}>
          <Check className="h-4 w-4" />
        </button>
      </div>
    );
  };
  const zichtbaar = tab === "bel" ? lijst : metNummer;
  const gesorteerd = [...zichtbaar].sort((a, b) => Number(tab === "bel" ? !!gebeld[a.adres.id] : !!verstuurd[a.adres.id]) - Number(tab === "bel" ? !!gebeld[b.adres.id] : !!verstuurd[b.adres.id]));

  return (
    <div className="relative overflow-hidden rounded-3xl p-[2px] shadow-[0_24px_60px_-30px_rgba(234,88,12,.8)]">
      {/* Draaiende gloed-rand */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[160%] -translate-x-1/2 -translate-y-1/2 animate-[spin_7s_linear_infinite] bg-[conic-gradient(from_0deg,#f97316,#fbbf24,#38bdf8,#2563eb,#f97316)] opacity-80" />
      <div className="relative rounded-[22px] bg-gradient-to-b from-[#24120a] to-[#140904] p-4 text-white sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-orange-300">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-orange-400" /></span>
              Dagtaken saneren
            </div>
            <h3 className="mt-0.5 text-lg font-extrabold tracking-tight">Vandaag bellen & SMS versturen</h3>
            <p className="text-xs text-white/55">Voor {periode} — altijd een dag van tevoren.</p>
          </div>
          {tab === "sms" && metNummer.some((r) => !verstuurd[r.adres.id]) && (
            <button type="button" onClick={kopieerNummers} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/15 hover:bg-white/20">
              <Copy className="h-3.5 w-3.5" /> {gekopieerd ? "Gekopieerd" : "Nummers kopiëren"}
            </button>
          )}
        </div>

        {/* Twee missie-tegels: tikken = die lijst tonen; de vloeistof stijgt met de voortgang */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {tegels.map(({ k, titel, Icon, klaar, totaal, kleur, vloeistof, woord }) => {
            const pct = totaal ? Math.round((klaar / totaal) * 100) : 0;
            const af = totaal > 0 && klaar >= totaal;
            const actief = tab === k;
            return (
              <button key={k} type="button" onClick={() => setTab(k)}
                className={`relative isolate overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 sm:p-4 ${actief ? "border-white/40 bg-white/[.08] shadow-[inset_0_1px_0_rgba(255,255,255,.15)]" : "border-white/10 bg-white/[.03] opacity-75 hover:opacity-100"}`}>
                {/* vloeistof met golf */}
                {totaal > 0 && <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 transition-[height] duration-1000 ease-out" style={{ height: `${Math.max(pct, 6)}%` }}>
                  <svg viewBox="0 0 200 20" preserveAspectRatio="none" className="sb-golfje absolute -top-[9px] left-0 h-[10px] w-[200%]"><path d="M0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 V20 H0 Z" fill={af ? "rgba(34,197,94,.45)" : vloeistof} /></svg>
                  <div className="h-full w-full" style={{ background: af ? "rgba(34,197,94,.45)" : vloeistof }} />
                </div>}
                <div className="flex items-center justify-between">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ${af ? "from-green-400 to-green-600" : kleur}`}>
                    {af ? <Check className="sb-pop h-5 w-5" /> : <Icon className={`h-5 w-5 ${totaal ? "sb-tik" : ""}`} />}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-white/70">{klaar}/{totaal}</span>
                </div>
                <div className="mt-3 text-[11px] font-bold uppercase tracking-widest text-white/60">{titel}</div>
                <div className="text-2xl font-extrabold leading-tight tabular-nums">
                  {regels === null ? "…" : af ? "Klaar" : totaal === 0 ? "—" : <>nog <Teller waarde={totaal - klaar} /></>}
                </div>
                <div className="text-[11px] text-white/50">{totaal === 0 ? "niets te doen" : `${pct}% ${woord}`}</div>
              </button>
            );
          })}
        </div>

        {/* Lijst van de gekozen tegel */}
        <div className="mt-4 space-y-2">
          {regels === null ? (
            <div className="flex items-center gap-2 rounded-2xl bg-white/[.04] px-4 py-4 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin" /> Afspraken van morgen ophalen…</div>
          ) : zichtbaar.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/15 px-4 py-5 text-sm text-white/60">
              <span className="sb-zweef flex h-9 w-9 items-center justify-center rounded-full bg-green-500/15 text-green-300"><Check className="h-5 w-5" /></span>
              {lijst.length === 0 ? "Morgen geen afspraken voor saneren — niets te bellen of te sms'en." : "Geen telefoonnummers om te sms'en."}
            </div>
          ) : gesorteerd.map(rij)}
        </div>
      </div>
    </div>
  );
}
