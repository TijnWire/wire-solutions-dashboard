// Factuurstappen (29-12-2026): tijdlijn, de knop voor de volgende stap en de vensters daarbij.
// Aangemaakt → Verstuurd (ter goedkeuring bij de opdrachtgever) → Goedgekeurd (SIN-nummer) of Afgekeurd
// → Bij financiële administratie → Betaald. Mobiel eerst: grote knoppen, één duidelijke volgende stap.
import { useEffect, useState } from "react";
import { BellRing, CheckCircle2, FileUp, KeyRound, Landmark, Mail, Send, X, XCircle, AlertTriangle, RotateCcw, Paperclip } from "lucide-react";
import type { Bedrijf, Factuur, FactuurMailSoort } from "../lib/types";
import { euro, factuurTotalen } from "../lib/factuurPdf";
import {
  FASE_KLEUR, faseVan, stapDatums, isGeldigSin, schoonSin, herinneringInfo, opdrachtgeverVan,
  naarVerstuurd, naarGoedgekeurd, naarAfgekeurd, naarIngediend, naarBetaald,
} from "../lib/factuurFase";
import { datumNL, vandaagISO, dagenTussen } from "../lib/pvStaten";
import { MAIL_APPS, MAIL_APPS_MOBIEL, isTelefoon, kanDelenMetBestand, laatsteMailApp, maakFactuurMail, openFactuurMail, bijlageVoor, type MailApp, type FactuurMail } from "../lib/factuurMail";
import { leesBijlage } from "../lib/bijlage";

const veld = "w-full rounded-xl border border-ink-200 px-3 py-3 text-base outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100";
const lbl = "mb-1 block text-sm font-semibold text-ink-700";
const grooteKnop = "inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold sm:w-auto";

export function FaseBadge({ f }: { f: Factuur }) {
  const fs = faseVan(f);
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${FASE_KLEUR[fs].badge}`}><span className={`h-2 w-2 rounded-full ${FASE_KLEUR[fs].dot}`} />{fs}</span>;
}

// Datum van elke statuswijziging.
export function FactuurTijdlijn({ f }: { f: Factuur }) {
  const stappen = stapDatums(f);
  const h = herinneringInfo(f);
  return (
    <div className="space-y-1">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-ink-500">
        {stappen.map((s, i) => (
          <li key={s.fase} className="inline-flex items-center gap-1.5">
            {i > 0 && <span className="text-ink-300">›</span>}
            <span className={`h-1.5 w-1.5 rounded-full ${FASE_KLEUR[s.fase].dot}`} />
            <span className="font-semibold text-ink-700">{s.fase}</span>{s.datum && <span>{datumNL(s.datum)}</span>}
          </li>
        ))}
      </ol>
      {f.pv?.afkeurReden && faseVan(f) === "Afgekeurd" && <div className="text-xs text-red-700">Reden afkeuring: {f.pv.afkeurReden}</div>}
      {h && (
        <div className="inline-flex flex-wrap items-center gap-1 text-[11px] text-ink-500">
          <BellRing className="h-3 w-3" />
          {h.soort === "goedkeuring" ? "Herinnering opdrachtgever" : "Betalingsherinnering fin. administratie"}:
          <span>laatste {h.laatste ? datumNL(h.laatste) : "nog geen"}</span>·<span className={h.volgende <= vandaagISO() ? "font-semibold text-red-600" : ""}>volgende {datumNL(h.volgende)}</span>
        </div>
      )}
    </div>
  );
}

// De knop(pen) voor de volgende stap van één factuur, plus de vensters.
export function FactuurActies({ f, bedrijf, updateFactuur }: { f: Factuur; bedrijf: Bedrijf; updateFactuur: (id: string, p: Partial<Factuur>) => void }) {
  const fase = faseVan(f);
  const [mail, setMail] = useState<FactuurMailSoort | null>(null);
  const [sin, setSin] = useState(false);
  const [afkeur, setAfkeur] = useState(false);
  const [betaald, setBetaald] = useState(false);
  const zet = (p: Partial<Factuur>) => updateFactuur(f.id, p);
  return (
    <>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
        {(fase === "Aangemaakt" || fase === "Afgekeurd") && (
          <button type="button" onClick={() => setMail("opdrachtgever")} className={grooteKnop + " bg-brand-600 text-white hover:bg-brand-700"}>
            {fase === "Afgekeurd" ? <RotateCcw className="h-4 w-4" /> : <Mail className="h-4 w-4" />} {fase === "Afgekeurd" ? "Opnieuw versturen" : "Mailen naar opdrachtgever"}
          </button>
        )}
        {fase === "Verstuurd" && (
          <>
            <button type="button" onClick={() => setSin(true)} className={grooteKnop + " bg-blue-600 text-white hover:bg-blue-700"}><KeyRound className="h-4 w-4" /> Terug met SIN-nummer</button>
            <button type="button" onClick={() => setAfkeur(true)} className={grooteKnop + " border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"}><XCircle className="h-4 w-4" /> Afgekeurd</button>
            <button type="button" onClick={() => setMail("goedkeuringHerinnering")} className={grooteKnop + " border border-ink-200 bg-white text-ink-700 hover:bg-ink-50"}><BellRing className="h-4 w-4" /> Herinnering mailen</button>
          </>
        )}
        {fase === "Goedgekeurd" && (
          <>
            <button type="button" onClick={() => setMail("stedin")} disabled={!isGeldigSin(f.pv?.code)} className={grooteKnop + " bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40"}><Send className="h-4 w-4" /> Naar financiële administratie</button>
            <button type="button" onClick={() => setSin(true)} className={grooteKnop + " border border-ink-200 bg-white text-ink-700 hover:bg-ink-50"}><KeyRound className="h-4 w-4" /> SIN wijzigen</button>
          </>
        )}
        {fase === "Bij financiële administratie" && (
          <>
            <button type="button" onClick={() => setBetaald(true)} className={grooteKnop + " bg-emerald-600 text-white hover:bg-emerald-700"}><CheckCircle2 className="h-4 w-4" /> Betaald</button>
            <button type="button" onClick={() => setMail("betaalHerinnering")} className={grooteKnop + " border border-ink-200 bg-white text-ink-700 hover:bg-ink-50"}><BellRing className="h-4 w-4" /> Betalingsherinnering</button>
          </>
        )}
      </div>
      {mail && (
        <MailVenster f={f} bedrijf={bedrijf} soort={mail} onSluit={() => setMail(null)} onVerstuurd={() => {
          if (mail === "opdrachtgever") zet(naarVerstuurd(f));
          else if (mail === "stedin") zet(naarIngediend(f));
          else if (mail === "goedkeuringHerinnering") zet({ pv: { ...f.pv!, herinneringen: [...(f.pv?.herinneringen ?? []), vandaagISO()] } });
          else zet({ pv: { ...f.pv!, betaalHerinneringen: [...(f.pv?.betaalHerinneringen ?? []), vandaagISO()] } });
        }} />
      )}
      {sin && <SinVenster f={f} onSluit={() => setSin(false)} onOpslaan={(code, datum, bestand) => zet(naarGoedgekeurd(f, code, datum, bestand))} />}
      {afkeur && <AfkeurVenster f={f} onSluit={() => setAfkeur(false)} onOpslaan={(reden) => zet(naarAfgekeurd(f, reden))} />}
      {betaald && (
        <Venster titel="Is de betaling binnen?" onSluit={() => setBetaald(false)}>
          <p className="text-sm text-ink-600">Factuur {f.nummer} · {euro(factuurTotalen(f).totaal)}. De betalingsherinneringen stoppen dan.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => { zet(naarBetaald()); setBetaald(false); }} className={grooteKnop + " bg-emerald-600 text-white"}><CheckCircle2 className="h-4 w-4" /> Ja, betaald</button>
            <button type="button" onClick={() => setBetaald(false)} className={grooteKnop + " border border-ink-200 text-ink-700"}>Nee</button>
          </div>
        </Venster>
      )}
    </>
  );
}

function Venster({ titel, onSluit, children }: { titel: string; onSluit: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onSluit}>
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-cardhover sm:max-w-lg sm:rounded-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-2">
          <h3 className="flex-1 text-lg font-bold text-ink-900">{titel}</h3>
          <button type="button" onClick={onSluit} className="rounded-lg p-2 text-ink-400 hover:bg-ink-100" aria-label="Sluiten"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const TITELS: Record<FactuurMailSoort, string> = {
  opdrachtgever: "Factuur mailen naar de opdrachtgever",
  stedin: "Goedgekeurde factuur naar de financiële administratie",
  goedkeuringHerinnering: "Herinnering aan de opdrachtgever",
  betaalHerinnering: "Betalingsherinnering aan de financiële administratie",
};

// Mailen: kies je mailapp. Na het openen: "Heb je de factuur verstuurd?" — pas bij Ja verandert de status.
function MailVenster({ f, bedrijf, soort, onSluit, onVerstuurd }: { f: Factuur; bedrijf: Bedrijf; soort: FactuurMailSoort; onSluit: () => void; onVerstuurd: () => void }) {
  const naarAdmin = soort === "stedin" || soort === "betaalHerinnering";
  return (
    <MailKiezer titel={TITELS[soort]} start={maakFactuurMail(f, bedrijf, soort)} maakBijlage={() => bijlageVoor(f, soort)}
      wat={soort === "opdrachtgever" || soort === "stedin" ? "de factuur" : "de herinnering"}
      adresHint={naarAdmin ? "adres financiële administratie (zie Instellingen)" : "e-mailadres opdrachtgever"}
      adresFout={naarAdmin ? "Nog geen adres van de financiële administratie: vul het hier in of stel het in bij Instellingen → Factuurmails." : "Vul een geldig e-mailadres in."}
      onSluit={onSluit} onVerstuurd={onVerstuurd} />
  );
}

// Algemeen mailvenster (factuur, herinneringen, boetes): ontvanger/onderwerp/tekst aanpassen, mailapp kiezen,
// en daarna "Heb je … verstuurd?". Pas bij Ja wordt er iets vastgelegd. Zonder bijlage kan ook (30-12-2026).
export function MailKiezer({ titel, start, maakBijlage, wat, adresHint, adresFout, onSluit, onVerstuurd }: {
  titel: string; start: FactuurMail; maakBijlage?: () => Promise<{ blob: Blob; naam: string } | null>;
  wat: string; adresHint: string; adresFout: string; onSluit: () => void; onVerstuurd: () => void;
}) {
  const [m, setM] = useState<FactuurMail>(start);
  const [bijlage, setBijlage] = useState<{ blob: Blob; naam: string } | null>(null);
  const [bijlageKlaar, setBijlageKlaar] = useState(!maakBijlage);
  const [fout, setFout] = useState("");
  const [uitkomst, setUitkomst] = useState<{ bijlageMee: boolean; melding: string } | null>(null);
  const kanDelen = kanDelenMetBestand();
  const apps = isTelefoon() && kanDelen ? MAIL_APPS_MOBIEL : MAIL_APPS;
  const vorige = laatsteMailApp();
  // De bijlage vooraf maken: zo opent de mail direct bij de tik (anders blokkeert de browser het venster).
  useEffect(() => {
    if (!maakBijlage) return;
    let aan = true;
    maakBijlage().then((b) => { if (aan) { setBijlage(b); setBijlageKlaar(true); } })
      .catch(() => { if (aan) { setFout("De bijlage kon niet worden gemaakt. Ververs de app en probeer het opnieuw."); setBijlageKlaar(true); } });
    return () => { aan = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const geldigAdres = /\S+@\S+\.\S+/.test(m.aan.trim());
  const open = async (app: MailApp) => {
    if (!bijlageKlaar || !geldigAdres) return;
    setFout("");
    try { setUitkomst(await openFactuurMail(app, { ...m, aan: m.aan.trim() }, bijlage)); }
    catch (e) {
      const naam = (e as Error)?.name, msg = (e as Error)?.message;
      if (naam === "AbortError") return;
      setFout(msg === "popup" ? "Je browser blokkeerde het nieuwe tabblad. Sta pop-ups toe voor deze site en probeer het opnieuw." : "Openen lukte niet. Kies een andere mailapp.");
    }
  };
  return (
    <Venster titel={titel} onSluit={onSluit}>
      {!uitkomst ? (
        <div className="space-y-3">
          <div>
            <label className={lbl}>Aan</label>
            <input type="email" inputMode="email" value={m.aan} onChange={(e) => setM({ ...m, aan: e.target.value })} placeholder={adresHint} className={veld} />
            {!geldigAdres && <p className="mt-1 text-xs font-semibold text-red-600">{adresFout}</p>}
          </div>
          <div><label className={lbl}>Onderwerp</label><input value={m.onderwerp} onChange={(e) => setM({ ...m, onderwerp: e.target.value })} className={veld} /></div>
          <div><label className={lbl}>Tekst</label><textarea value={m.tekst} onChange={(e) => setM({ ...m, tekst: e.target.value })} rows={6} className={veld + " resize-y text-sm"} /></div>
          {maakBijlage && <div className="flex items-center gap-2 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-600"><Paperclip className="h-4 w-4 shrink-0" />{!bijlageKlaar ? "bijlage wordt gemaakt…" : bijlage ? bijlage.naam : "geen bijlage"}</div>}
          <div className="text-sm font-bold text-ink-900">Open in…</div>
          <div className="grid gap-2">
            {apps.map((a) => (
              <button key={a.id} type="button" disabled={!bijlageKlaar || !geldigAdres} onClick={() => void open(a.id)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left disabled:opacity-40 ${a.id === vorige ? "border-brand-300 bg-brand-50" : "border-ink-200 bg-white hover:bg-ink-50"}`}>
                <Mail className="h-5 w-5 shrink-0 text-brand-600" />
                <span className="min-w-0"><span className="block text-sm font-bold text-ink-900">{a.label}{a.id === vorige ? " · vorige keer" : ""}</span><span className="block text-xs text-ink-500">{bijlage ? a.uitleg : (a.uitleg.replace(/[^.;]*pdf[^.;]*[.;]?\s*/gi, "").replace(/[.;,\s]+$/, "").trim() || "Opent een nieuwe mail met ontvanger en tekst") + "."}</span></span>
              </button>
            ))}
          </div>
          {fout && <p className="text-sm font-semibold text-red-600">{fout}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`flex gap-2 rounded-xl p-3 text-sm ${uitkomst.bijlageMee ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {uitkomst.bijlageMee ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}<span>{uitkomst.melding}</span>
          </div>
          <div className="text-base font-bold text-ink-900">Heb je {wat} verstuurd?</div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => { onVerstuurd(); onSluit(); }} className={grooteKnop + " bg-emerald-600 text-white hover:bg-emerald-700"}><CheckCircle2 className="h-4 w-4" /> Ja, verstuurd</button>
            <button type="button" onClick={() => setUitkomst(null)} className={grooteKnop + " border border-ink-200 text-ink-700"}>Nee, nog niet</button>
          </div>
        </div>
      )}
    </Venster>
  );
}

// SIN-nummer invullen + de goedgekeurde factuur uploaden.
function SinVenster({ f, onSluit, onOpslaan }: { f: Factuur; onSluit: () => void; onOpslaan: (sin: string, datum: string, bestand?: { data: string; naam: string }) => void }) {
  const [code, setCode] = useState(f.pv?.code ?? "");
  const [datum, setDatum] = useState(f.pv?.goedgekeurdOp ?? vandaagISO());
  const [bestand, setBestand] = useState<{ data: string; naam: string } | undefined>(f.pv?.goedgekeurdBestand ? { data: f.pv.goedgekeurdBestand, naam: f.pv.goedgekeurdBestandsnaam ?? "goedgekeurde factuur" } : undefined);
  const [fout, setFout] = useState("");
  const schoon = schoonSin(code);
  const geldig = isGeldigSin(code);
  const melding = !schoon ? "" : /\D/.test(schoon) ? "Alleen cijfers — geen letters of tekens." : schoon.length !== 11 ? `Precies 11 cijfers nodig (nu ${schoon.length}).` : "";
  const kies = async (file?: File) => {
    if (!file) return;
    setFout("");
    const r = await leesBijlage(file);
    if (r.ok) setBestand({ data: r.dataUrl, naam: r.naam }); else setFout(r.fout);
  };
  return (
    <Venster titel="Factuur terug van de opdrachtgever" onSluit={onSluit}>
      <p className="mb-3 text-sm text-ink-500">Factuur {f.nummer} · {opdrachtgeverVan(f)?.naam || "opdrachtgever"}</p>
      <div className="space-y-3">
        <div>
          <label className={lbl}>SIN-nummer (11 cijfers)</label>
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={15} placeholder="00000000000" className={veld + " font-mono tracking-widest" + (melding ? " border-red-300" : "")} autoFocus />
          {melding ? <p className="mt-1 text-xs font-semibold text-red-600">{melding}</p> : geldig && <p className="mt-1 text-xs font-semibold text-emerald-700">Geldig SIN-nummer.</p>}
        </div>
        <div><label className={lbl}>Goedgekeurd terug op</label><input type="date" value={datum} onChange={(e) => setDatum(e.target.value || vandaagISO())} className={veld} /></div>
        <div>
          <label className={lbl}>Goedgekeurde factuur</label>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-ink-200 px-4 py-4 text-sm text-ink-600 hover:border-brand-300 hover:bg-brand-50/40">
            <FileUp className="h-5 w-5 text-brand-600" />
            <span className="min-w-0 flex-1 truncate">{bestand ? bestand.naam : "Kies de pdf of foto uit de mailbox"}</span>
            <input type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => void kies(e.target.files?.[0])} />
          </label>
          <p className="mt-1 text-xs text-ink-400">Deze stuur je daarna door naar de financiële administratie (gaat mee als bijlage).</p>
          {fout && <p className="mt-1 text-xs font-semibold text-red-600">{fout}</p>}
        </div>
      </div>
      <button type="button" disabled={!geldig} onClick={() => { onOpslaan(schoon, datum, bestand); onSluit(); }} className={grooteKnop + " mt-5 bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"}><CheckCircle2 className="h-4 w-4" /> Opslaan als goedgekeurd</button>
    </Venster>
  );
}

function AfkeurVenster({ f, onSluit, onOpslaan }: { f: Factuur; onSluit: () => void; onOpslaan: (reden: string) => void }) {
  const [reden, setReden] = useState("");
  return (
    <Venster titel="Factuur afgekeurd" onSluit={onSluit}>
      <p className="mb-3 text-sm text-ink-500">Factuur {f.nummer} · {opdrachtgeverVan(f)?.naam || "opdrachtgever"}</p>
      <label className={lbl}>Waarom afgekeurd?</label>
      <textarea value={reden} onChange={(e) => setReden(e.target.value)} rows={3} placeholder="bijv. verkeerd aantal brieven" className={veld + " resize-none text-sm"} autoFocus />
      <p className="mt-2 text-xs text-ink-400">Pas de factuur daarna aan en verstuur hem opnieuw.</p>
      <button type="button" onClick={() => { onOpslaan(reden); onSluit(); }} className={grooteKnop + " mt-4 bg-red-600 text-white hover:bg-red-700"}><XCircle className="h-4 w-4" /> Opslaan als afgekeurd</button>
    </Venster>
  );
}

// Overzicht "Opvolgen": wat ligt waar, en de melding "Klaar om naar Stedin te sturen".
export function OpvolgOverzicht({ facturen, bedrijf, updateFactuur }: { facturen: Factuur[]; bedrijf: Bedrijf; updateFactuur: (id: string, p: Partial<Factuur>) => void }) {
  const vandaag = vandaagISO();
  const groep = (fs: ReturnType<typeof faseVan>) => facturen.filter((f) => faseVan(f) === fs);
  const blokken: { fase: ReturnType<typeof faseVan>; titel: string; leeg: string; icon: React.ReactNode }[] = [
    { fase: "Goedgekeurd", titel: "Terug met SIN-nummer — naar de financiële administratie sturen", leeg: "Geen goedgekeurde facturen die nog verstuurd moeten worden.", icon: <Send className="h-4 w-4 text-blue-600" /> },
    { fase: "Afgekeurd", titel: "Afgekeurd — aanpassen en opnieuw versturen", leeg: "Geen afgekeurde facturen.", icon: <XCircle className="h-4 w-4 text-red-600" /> },
    { fase: "Verstuurd", titel: "Ter goedkeuring bij de opdrachtgever", leeg: "Geen facturen die op goedkeuring wachten.", icon: <KeyRound className="h-4 w-4 text-amber-600" /> },
    { fase: "Bij financiële administratie", titel: "Bij de financiële administratie — wacht op betaling", leeg: "Niets openstaand bij de financiële administratie.", icon: <Landmark className="h-4 w-4 text-sky-600" /> },
    { fase: "Aangemaakt", titel: "Aangemaakt — nog versturen", leeg: "Geen facturen die nog verstuurd moeten worden.", icon: <Mail className="h-4 w-4 text-ink-500" /> },
  ];
  const klaar = groep("Goedgekeurd");
  return (
    <div className="space-y-4">
      {klaar.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
          <Send className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
          <div className="text-sm text-blue-900"><b>Klaar om naar de financiële administratie te sturen:</b> {klaar.length} {klaar.length === 1 ? "factuur is" : "facturen zijn"} terug van de opdrachtgever met een SIN-nummer. Open de mail met de knop bij de factuur; de goedgekeurde factuur gaat mee.</div>
        </div>
      )}
      {blokken.map((b) => {
        const lijst = groep(b.fase);
        if (!lijst.length && b.fase !== "Verstuurd" && b.fase !== "Bij financiële administratie") return null;
        return (
          <div key={b.fase} className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-card">
            <div className="flex items-center gap-2 border-b border-ink-100 px-4 py-3">{b.icon}<h3 className="flex-1 text-sm font-bold text-ink-900">{b.titel}</h3><span className="text-xs font-semibold text-ink-500">{lijst.length}</span></div>
            {lijst.length === 0 ? <p className="px-4 py-5 text-sm text-ink-500">{b.leeg}</p> : (
              <div className="divide-y divide-ink-100">
                {lijst.map((f) => {
                  const dgn = f.pv?.verstuurdOp ? dagenTussen(f.pv.verstuurdOp, vandaag) : 0;
                  return (
                    <div key={f.id} className="space-y-2 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink-900">Factuur {f.nummer}</span>
                        <span className="text-sm font-semibold text-ink-700">{euro(factuurTotalen(f).totaal)}</span>
                        {b.fase === "Verstuurd" && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${dgn >= 28 ? "bg-red-100 text-red-700" : dgn >= 14 ? "bg-amber-100 text-amber-800" : "bg-ink-100 text-ink-600"}`}>{dgn} dagen</span>}
                        {f.pv?.code && <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-800">SIN {f.pv.code}</span>}
                      </div>
                      <div className="text-xs text-ink-500">{opdrachtgeverVan(f)?.naam || f.klantNaam}</div>
                      <FactuurTijdlijn f={f} />
                      <FactuurActies f={f} bedrijf={bedrijf} updateFactuur={updateFactuur} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
