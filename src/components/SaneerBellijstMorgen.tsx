// "Vandaag bellen" en "Vandaag SMS versturen": alle adressen van Saneren waarvan de uitvoering morgen is.
// Iemand op kantoor belt ze vandaag na én stuurt ze vandaag een herinnerings-sms (altijd een dag van
// tevoren). Op vrijdag staan ook de afspraken van zaterdag t/m maandag erbij. De vinkjes "gebeld" en
// "verstuurd" onthoudt dit apparaat.
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Loader2, MessageSquare, Phone, PhoneCall } from "lucide-react";
import { Teller } from "./Teller";
import { HudRing, HudSegmenten } from "./Hud";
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

  // ── Dagtaken (18-12-2026): futuristisch "controlepaneel" in de stijl van het systeem. Twee modules
  // (Bellen / SMS) met een voortgangsring en gesegmenteerde balk; de gekozen module toont de takenlijst
  // als genummerde regels met een statuslabel. Rustig geanimeerd: een scanlijn en draaiende maatstreepjes.
  const belKlaar = lijst.filter((r) => gebeld[r.adres.id]).length;
  const smsKlaar = metNummer.filter((r) => verstuurd[r.adres.id]).length;
  const tegels = [
    { k: "bel" as const, code: "M-01", titel: "Nabellen", Icon: PhoneCall, klaar: belKlaar, totaal: lijst.length, woord: "gebeld" },
    { k: "sms" as const, code: "M-02", titel: "SMS-herinnering", Icon: MessageSquare, klaar: smsKlaar, totaal: metNummer.length, woord: "verstuurd" },
  ];
  const nu = new Date().toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  const alles = lijst.length + metNummer.length;
  const allesKlaar = belKlaar + smsKlaar;
  const rij = (r: Regel, i: number) => {
    const { adres: a, datum, tijd, dossier } = r;
    const klaar = tab === "bel" ? !!gebeld[a.id] : !!verstuurd[a.id];
    return (
      <div key={a.id} style={{ ["--i" as string]: Math.min(i, 10) }}
        className={`op-in group relative flex flex-wrap items-center gap-3 overflow-hidden rounded-xl border px-3 py-2.5 transition-all duration-500 ${klaar ? "border-green-400/25 bg-green-400/[.06]" : "hud-vak hud-vak-hover"}`}>
        <span className={`absolute inset-y-0 left-0 w-[2px] ${klaar ? "bg-green-400" : "bg-orange-400/70"}`} />
        <span className={`hud-mono w-7 shrink-0 text-center text-xs font-bold ${klaar ? "text-green-300/70" : "text-orange-300/80"}`}>{String(i + 1).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-sm font-semibold transition-colors ${klaar ? "text-white/45 line-through decoration-green-400/60" : "text-white"}`}>{adresTekst(a)}</div>
          <div className="hud-mono truncate text-[11px] text-white/45">{[a.bewoner, dossier.gebouw, dagen.length > 1 ? dagLang(datum) : "", tijd ? `${tijd.replace(":", ".")}u` : "", a.telefoon || "geen nummer"].filter(Boolean).join("  ·  ")}</div>
        </div>
        <span className={`hud-mono hidden rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-widest sm:inline ${klaar ? "border-green-400/40 text-green-300" : "border-orange-400/30 text-orange-300"}`}>
          {klaar ? (tab === "bel" ? "GEBELD" : "VERSTUURD") : "OPEN"}
        </span>
        {tab === "bel" ? (
          a.telefoon
            ? <a href={`tel:${telLink(a.telefoon)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-orange-400/50 bg-orange-500/15 px-3 py-2 text-xs font-bold uppercase tracking-wider text-orange-100 transition hover:bg-orange-500 hover:text-white hover:shadow-[0_0_20px_-4px_rgba(249,115,22,.9)] active:scale-95"><Phone className="h-3.5 w-3.5" /> Bel</a>
            : <span className="hud-mono text-[10px] font-bold tracking-widest text-amber-300">GEEN NR</span>
        ) : (
          <a href={`sms:${telLink(a.telefoon)}?&body=${encodeURIComponent(smsTekst(r))}`} onClick={() => zetVerstuurd(a.id, true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/50 bg-amber-400/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-amber-100 transition hover:bg-amber-400 hover:text-[#1a0d03] hover:shadow-[0_0_20px_-4px_rgba(251,191,36,.9)] active:scale-95"><MessageSquare className="h-3.5 w-3.5" /> SMS</a>
        )}
        <button type="button" onClick={() => (tab === "bel" ? zetGebeld : zetVerstuurd)(a.id, !klaar)} aria-pressed={klaar}
          title={klaar ? "Terugzetten" : tab === "bel" ? "Markeer als gebeld" : "Markeer als verstuurd"}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-90 ${klaar ? "border-green-400 bg-green-500/90 text-white shadow-[0_0_16px_-4px_rgba(74,222,128,.9)]" : "border-white/15 text-white/40 hover:border-green-400 hover:text-green-300"}`}>
          {klaar ? <Check className="sb-pop h-4 w-4" /> : <Check className="h-4 w-4" />}
        </button>
      </div>
    );
  };
  const zichtbaar = tab === "bel" ? lijst : metNummer;
  const gesorteerd = [...zichtbaar].sort((a, b) => Number(tab === "bel" ? !!gebeld[a.adres.id] : !!verstuurd[a.adres.id]) - Number(tab === "bel" ? !!gebeld[b.adres.id] : !!verstuurd[b.adres.id]));

  return (
    <section className="hud overflow-hidden rounded-3xl p-4 sm:p-6">
      <span className="hud-hoeken" />
      <span className="hud-scan" />
      <div className="relative">
        {/* Statusregel */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[.07] pb-3">
          <div className="hud-label flex items-center gap-2">
            <span className="hud-puls inline-block h-1.5 w-1.5 rounded-full bg-green-400" />
            Dagtaken saneren · T-1
          </div>
          <div className="hud-mono text-[10px] tracking-widest text-white/40">{nu} · {allesKlaar}/{alles} TAKEN</div>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xl font-bold tracking-tight sm:text-2xl">Nabellen & SMS-herinnering</h3>
            <p className="mt-0.5 text-xs text-white/50">Bewoners van <span className="text-orange-200">{periode}</span> — altijd een dag van tevoren.</p>
          </div>
          {tab === "sms" && metNummer.some((r) => !verstuurd[r.adres.id]) && (
            <button type="button" onClick={kopieerNummers} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[.04] px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-white/80 transition hover:border-orange-400/60 hover:text-white">
              <Copy className="h-3.5 w-3.5" /> {gekopieerd ? "Gekopieerd" : "Nummers kopiëren"}
            </button>
          )}
        </div>

        {/* Twee modules */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tegels.map(({ k, code, titel, Icon, klaar, totaal, woord }) => {
            const pct = totaal ? Math.round((klaar / totaal) * 100) : 0;
            const af = totaal > 0 && klaar >= totaal;
            const actief = tab === k;
            return (
              <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={actief}
                className={`relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all duration-300 sm:p-4 ${actief ? "border-orange-400/60 bg-orange-500/[.07] shadow-[0_0_0_1px_rgba(251,146,60,.25),0_0_32px_-12px_rgba(251,146,60,.7)]" : "border-white/[.08] bg-white/[.02] hover:border-white/20"}`}>
                {actief && <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-orange-400 to-transparent" />}
                <div className="flex items-center gap-4">
                  <HudRing pct={pct} maat={68} kleur={af ? "#4ade80" : k === "bel" ? "#fb923c" : "#fbbf24"}>
                    {af ? <Check className="sb-pop h-6 w-6 text-green-300" /> : <Icon className={`h-5 w-5 ${k === "bel" ? "text-orange-300" : "text-amber-200"} ${totaal && actief ? "sb-tik" : ""}`} />}
                  </HudRing>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="hud-label">{code}</span>
                      <span className="hud-mono text-[11px] text-white/45">{pct}%</span>
                    </div>
                    <div className="mt-0.5 truncate text-sm font-semibold text-white/85">{titel}</div>
                    <div className="hud-mono mt-0.5 text-2xl font-bold leading-tight text-white">
                      {regels === null ? "···" : af ? <span className="text-green-300">GEREED</span> : totaal === 0 ? "—" : <><Teller waarde={totaal - klaar} /><span className="ml-1.5 text-xs font-semibold text-white/45">open</span></>}
                    </div>
                  </div>
                </div>
                <div className="mt-3"><HudSegmenten klaar={klaar} totaal={totaal} blokken={20} groen={af} hoog={5} /></div>
                <div className="hud-mono mt-1.5 flex justify-between text-[10px] tracking-wider text-white/40">
                  <span>{klaar}/{totaal} {woord}</span>
                  <span>{totaal === 0 ? "niets te doen" : af ? "alles afgerond" : `${totaal - klaar} te gaan`}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Takenlijst van de gekozen module */}
        <div className="mt-5 flex items-center gap-3">
          <span className="hud-label">{tab === "bel" ? "Belrij" : "SMS-rij"}</span>
          <span className="h-px flex-1 bg-gradient-to-r from-orange-400/30 to-transparent" />
          <span className="hud-mono text-[10px] text-white/40">{zichtbaar.length} regels</span>
        </div>
        <div className="mt-2.5 space-y-1.5">
          {regels === null ? (
            <div className="hud-vak flex items-center gap-2 rounded-xl px-4 py-4 text-sm text-white/60"><Loader2 className="h-4 w-4 animate-spin text-orange-300" /> <span className="hud-mono text-xs tracking-wider">AFSPRAKEN VAN MORGEN OPHALEN…</span></div>
          ) : zichtbaar.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 px-4 py-5 text-sm text-white/60">
              <span className="sb-zweef flex h-9 w-9 items-center justify-center rounded-full border border-green-400/40 bg-green-400/10 text-green-300"><Check className="h-5 w-5" /></span>
              {lijst.length === 0 ? "Morgen geen afspraken voor saneren — niets te bellen of te sms'en." : "Geen telefoonnummers om te sms'en."}
            </div>
          ) : gesorteerd.map(rij)}
        </div>
      </div>
    </section>
  );
}
