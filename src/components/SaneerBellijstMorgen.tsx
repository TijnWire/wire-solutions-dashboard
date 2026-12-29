// "Vandaag bellen" en "Vandaag SMS versturen": alle adressen van Saneren waarvan de uitvoering morgen is.
// Iemand op kantoor belt ze vandaag na én stuurt ze vandaag een herinnerings-sms (altijd een dag van
// tevoren). Op vrijdag de afspraken van maandag; in het weekend wordt niet gebeld. De vinkjes "gebeld" en
// "verstuurd" onthoudt dit apparaat.
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, Copy, Loader2, MessageSquare, Phone, PhoneCall, X } from "lucide-react";
import { Teller } from "./Teller";
import { HudRing } from "./Hud";
import { haalDossier, type Dossier } from "../lib/saneerflow";
import { haalFlowAdressen, type FlowAdres } from "../lib/saneerflowWerk";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dagLang = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

// De dag waarvoor vandaag gebeld wordt: maandag t/m donderdag de volgende dag, op vrijdag de maandag
// erna. In het weekend wordt er niet gebeld, en afspraken op zaterdag of zondag worden nooit nagebeld.
export function belDagen(vandaag = new Date()): string[] {
  const wd = vandaag.getDay();
  if (wd === 0 || wd === 6) return [];
  const d = new Date(vandaag);
  d.setDate(d.getDate() + (wd === 5 ? 3 : 1));
  return [iso(d)];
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
  // De lijst opent pas als je op een van de twee vakken tikt, in een eigen venster (29-12-2026).
  const [lijstOpen, setLijstOpen] = useState(false);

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

  const periode = dagen.length ? dagLang(dagen[0]) : "";
  const lijst = regels ?? [];
  const metNummer = lijst.filter((r) => r.adres.telefoon);

  const kopieerNummers = async () => {
    const nummers = [...new Set(metNummer.filter((r) => !verstuurd[r.adres.id]).map((r) => telLink(r.adres.telefoon)))].join("\n");
    try { await navigator.clipboard.writeText(nummers); setGekopieerd(true); setTimeout(() => setGekopieerd(false), 2000); } catch { /* */ }
  };

  // ── Dagtaken (18-12-2026, v2): rustig en duidelijk, ook voor wie minder thuis is in computers.
  // Neutrale donkere achtergrond, overal hetzelfde lettertype, grote tekst en grote knoppen, en in gewone
  // woorden wat er nog moet gebeuren ("Nog bellen", "Gebeld").
  const belKlaar = lijst.filter((r) => gebeld[r.adres.id]).length;
  const smsKlaar = metNummer.filter((r) => verstuurd[r.adres.id]).length;
  const tegels = [
    { k: "bel" as const, titel: "Nabellen", Icon: PhoneCall, klaar: belKlaar, totaal: lijst.length, woord: "gebeld", kleur: "#fb923c" },
    { k: "sms" as const, titel: "SMS versturen", Icon: MessageSquare, klaar: smsKlaar, totaal: metNummer.length, woord: "verstuurd", kleur: "#fbbf24" },
  ];
  const rij = (r: Regel, i: number) => {
    const { adres: a, datum, tijd, dossier } = r;
    const klaar = tab === "bel" ? !!gebeld[a.id] : !!verstuurd[a.id];
    return (
      <div key={a.id} style={{ ["--i" as string]: Math.min(i, 10) }}
        className={`op-in flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors duration-500 ${klaar ? "border-green-400/30 bg-green-500/[.08]" : "border-white/10 bg-white/[.04]"}`}>
        <div className="min-w-0 flex-1">
          <div className={`text-sm font-bold ${klaar ? "text-white/55" : "text-white"}`}>{adresTekst(a)}</div>
          <div className="mt-0.5 text-xs text-white/60">{[a.bewoner, dossier.gebouw, dagen.length > 1 ? dagLang(datum) : "", tijd ? `${tijd.replace(":", ".")} uur` : ""].filter(Boolean).join(" · ")}</div>
          <div className="mt-0.5 text-xs tabular-nums text-white/75">{a.telefoon || <span className="font-semibold text-amber-300">Geen telefoonnummer</span>}</div>
        </div>
        <div className="flex items-center gap-2">
          {!klaar && (tab === "bel" ? (
            a.telefoon && <a href={`tel:${telLink(a.telefoon)}`} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-3 py-2 text-sm font-bold text-white hover:bg-orange-400 active:scale-95"><Phone className="h-4 w-4" /> Bellen</a>
          ) : (
            <a href={`sms:${telLink(a.telefoon)}?&body=${encodeURIComponent(smsTekst(r))}`} onClick={() => zetVerstuurd(a.id, true)}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-sm font-bold text-[#1a0d03] hover:bg-amber-300 active:scale-95"><MessageSquare className="h-4 w-4" /> SMS sturen</a>
          ))}
          <button type="button" onClick={() => (tab === "bel" ? zetGebeld : zetVerstuurd)(a.id, !klaar)} aria-pressed={klaar}
            title={klaar ? "Terugzetten" : tab === "bel" ? "Markeer als gebeld" : "Markeer als verstuurd"}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-bold transition active:scale-95 ${klaar ? "border-green-400 bg-green-500 text-white" : "border-white/25 text-white/85 hover:border-green-400 hover:text-green-200"}`}>
            <Check className={`h-4 w-4 ${klaar ? "sb-pop" : ""}`} /> {klaar ? (tab === "bel" ? "Gebeld" : "Verstuurd") : "Klaar"}
          </button>
        </div>
      </div>
    );
  };
  const zichtbaar = tab === "bel" ? lijst : metNummer;
  const gesorteerd = [...zichtbaar].sort((a, b) => Number(tab === "bel" ? !!gebeld[a.adres.id] : !!verstuurd[a.adres.id]) - Number(tab === "bel" ? !!gebeld[b.adres.id] : !!verstuurd[b.adres.id]));
  const weekend = dagen.length === 0;

  return (
    <div className="relative overflow-hidden rounded-3xl p-[2px] shadow-[0_24px_60px_-32px_rgba(234,88,12,.7)]">
    {/* Draaiende rand om het hele vak */}
    <div aria-hidden className="sb-rand pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[180%] -translate-x-1/2 -translate-y-1/2 bg-[conic-gradient(from_0deg,transparent_0deg,#fb923c_60deg,#fbbf24_110deg,transparent_170deg,transparent_180deg,#ea580c_240deg,#fdba74_290deg,transparent_350deg)]" />
    <section className="relative rounded-[22px] bg-[#1c1009] p-3.5 text-white sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold tracking-tight sm:text-2xl">Nabellen & SMS versturen</h3>
          <p className="mt-0.5 text-xs leading-snug text-white/65 sm:text-sm">
            {weekend ? "In het weekend hoeft er niet gebeld te worden." : <>Voor de afspraken van <b className="text-orange-200">{periode}</b>. <span className="hidden sm:inline">Bel of sms iedereen één werkdag van tevoren.</span></>}
          </p>
        </div>
      </div>

      {/* Twee vakken: tik om de lijst te kiezen */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">
        {tegels.map(({ k, titel, Icon, klaar, totaal, woord, kleur }) => {
          const pct = totaal ? Math.round((klaar / totaal) * 100) : 0;
          const af = totaal > 0 && klaar >= totaal;
          const actief = tab === k;
          return (
            <button key={k} type="button" onClick={() => { setTab(k); setLijstOpen(true); }} aria-pressed={actief && lijstOpen} aria-haspopup="dialog"
              className={`relative overflow-hidden rounded-xl border-2 p-2.5 text-left transition-all active:scale-[.98] sm:rounded-2xl sm:p-4 duration-300 ${actief && lijstOpen ? "border-orange-400 bg-orange-500/[.08] shadow-[0_0_28px_-12px_rgba(251,146,60,.8)]" : "border-white/10 bg-white/[.03] hover:border-orange-300/50"}`}>
              <div className="flex items-center gap-2.5 sm:gap-4">
                <HudRing pct={pct} maat={40} dikte={4} kleur={af ? "#4ade80" : kleur}>
                  {af ? <Check className="sb-pop h-4 w-4 text-green-300" /> : <Icon className="h-4 w-4" style={{ color: kleur }} />}
                </HudRing>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white sm:text-lg">{titel}</div>
                  <div className="truncate text-xs text-white/75 sm:text-base">
                    {regels === null ? "Even laden…" : weekend || totaal === 0 ? "Niets te doen" : af ? <span className="font-semibold text-green-300">Alles {woord}</span> : <>Nog <b className="text-white"><Teller waarde={totaal - klaar} /></b> {k === "bel" ? "bellen" : "versturen"}</>}
                  </div>
                </div>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10 sm:mt-3 sm:h-2">
                <div className="h-full rounded-full transition-[width] duration-1000" style={{ width: `${pct}%`, background: af ? "#4ade80" : kleur }} />
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-white/55 sm:text-sm"><span>{klaar} van {totaal} {woord}</span><ChevronRight className="h-3.5 w-3.5 text-white/40 sm:h-4 sm:w-4" /></div>
            </button>
          );
        })}
      </div>

      {/* Lijst van het gekozen vak: opent in een eigen venster als je op een vak tikt. */}
      {lijstOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => setLijstOpen(false)}>
          <div role="dialog" aria-label={tab === "bel" ? "Wie moet ik bellen?" : "Wie krijgt een SMS?"} onClick={(e) => e.stopPropagation()}
            className="vh-bericht-in max-h-[88vh] w-full overflow-y-auto rounded-t-3xl border border-white/10 bg-[#1c1009] p-4 text-white shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-6">
            <div className="mb-3 flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h4 className="text-lg font-bold">{tab === "bel" ? "Wie moet ik bellen?" : "Wie krijgt een SMS?"}</h4>
                <p className="text-xs text-white/60">{tab === "bel" ? "Bel iedereen één werkdag van tevoren." : "Stuur iedereen één werkdag van tevoren een SMS."}</p>
              </div>
              <button type="button" onClick={() => setLijstOpen(false)} className="rounded-lg p-2 text-white/60 hover:bg-white/10" aria-label="Sluiten"><X className="h-5 w-5" /></button>
            </div>
            {tab === "sms" && metNummer.some((r) => !verstuurd[r.adres.id]) && (
              <button type="button" onClick={kopieerNummers} className="mb-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-3 py-2.5 text-sm font-semibold text-white/85 hover:bg-white/10">
                <Copy className="h-4 w-4" /> {gekopieerd ? "Gekopieerd" : "Alle nummers kopiëren"}
              </button>
            )}
            <div className="space-y-1.5">
              {regels === null ? (
                <div className="flex items-center gap-2 rounded-xl bg-white/[.04] px-3 py-3 text-sm text-white/70"><Loader2 className="h-4 w-4 animate-spin" /> Afspraken ophalen…</div>
              ) : zichtbaar.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-white/20 px-3 py-3 text-sm text-white/70">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green-500/15 text-green-300"><Check className="h-4 w-4" /></span>
                  {weekend ? "Weekend — er hoeft niemand gebeld of ge-sms't te worden." : lijst.length === 0 ? "Geen afspraken — er hoeft niemand gebeld of ge-sms't te worden." : "Er zijn geen telefoonnummers om te sms'en."}
                </div>
              ) : gesorteerd.map(rij)}
            </div>
          </div>
        </div>
      )}
    </section>
    </div>
  );
}
