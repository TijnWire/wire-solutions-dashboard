import { pdTekst } from "../lib/pd";
// PV-staten — overzicht + acties voor de boekhouding.
// Fases: wacht op goedkeuring (projectleider) → code binnen → ingediend bij financiële administratie → betaald.
import { useState } from "react";
import { BellRing, CheckCircle2, ClipboardCheck, FileCheck2, Hourglass, Landmark, Send, Undo2, X, KeyRound, AlertTriangle } from "lucide-react";
import { Card } from "./ui";
import type { Factuur, PvStaat, Bedrijf } from "../lib/types";
import { factuurTotalen, euro, downloadFactuurPdf, mailFactuur } from "../lib/factuurPdf";
import {
  pvFase, herinneringNodig, volgendeHerinnering, vervaldatum, dagenTussen, vandaagISO, datumNL,
  bekendeProjectleiders, pvVerzoekMail, pvHerinneringMail, HERINNER_DAGEN,
} from "../lib/pvStaten";

const veld = "w-full rounded-lg border border-ink-200 px-3 py-2.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100";
const label = "mb-1 block text-xs font-semibold text-ink-600";
const kop = (f: Factuur) => [f.pdNummer, f.nummer].filter(Boolean).join(" · ");

// Klein label op de factuurkaart in de gewone lijst.
export function PvLabel({ f }: { f: Factuur }) {
  const fase = pvFase(f);
  if (fase === "geen" || fase === "betaald") return null;
  if (fase === "wacht") {
    const laat = herinneringNodig(f);
    return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${laat ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-700 ring-amber-200"}`}><Hourglass className="h-3 w-3" /> PV-staat open</span>;
  }
  if (fase === "goedgekeurd") return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"><KeyRound className="h-3 w-3" /> Code {f.pv?.code}</span>;
  return <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200"><Landmark className="h-3 w-3" /> Bij administratie</span>;
}

// ── Modal: PV-staat naar de projectleider sturen ──
export function PvStartModal({ f, facturen, bedrijf, onOpslaan, onSluit }: { f: Factuur; facturen: Factuur[]; bedrijf: Bedrijf; onOpslaan: (pv: PvStaat) => void; onSluit: () => void }) {
  const bekend = bekendeProjectleiders(facturen);
  const [naam, setNaam] = useState(f.pv?.projectleider ?? "");
  const [email, setEmail] = useState(f.pv?.email ?? "");
  const [datum, setDatum] = useState(f.pv?.verstuurdOp ?? vandaagISO());
  const geldig = naam.trim() && /\S+@\S+\.\S+/.test(email.trim());
  const kiesNaam = (v: string) => { setNaam(v); const b = bekend.find((x) => x.naam === v); if (b) setEmail(b.email); };
  const opslaan = async (mailen: boolean) => {
    const pv: PvStaat = { ...(f.pv ?? {}), projectleider: naam.trim(), email: email.trim(), verstuurdOp: datum, herinneringen: f.pv?.herinneringen ?? [] };
    onOpslaan(pv);
    if (mailen) {
      await downloadFactuurPdf(f, bedrijf);
      window.location.href = pvVerzoekMail(f, pv);
    }
    onSluit();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onSluit}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-cardhover" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-brand-600" />
          <h3 className="flex-1 text-base font-bold text-ink-900">PV-staat ter goedkeuring</h3>
          <button type="button" onClick={onSluit} className="rounded p-1 text-ink-400 hover:bg-ink-100"><X className="h-4 w-4" /></button>
        </div>
        <p className="text-sm text-ink-500">Factuur {kop(f)} · {euro(factuurTotalen(f).subtotaal)} excl. btw</p>
        <div className="mt-4 space-y-3">
          <div>
            <label className={label}>Projectleider</label>
            <input list="pv-projectleiders" value={naam} onChange={(e) => kiesNaam(e.target.value)} placeholder="Naam projectleider (Stedin)" className={veld} autoFocus />
            <datalist id="pv-projectleiders">{bekend.map((b) => <option key={b.email} value={b.naam}>{b.email}</option>)}</datalist>
          </div>
          <div>
            <label className={label}>E-mailadres projectleider</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@stedin.net" className={veld} />
          </div>
          <div>
            <label className={label}>Verstuurd op</label>
            <input type="date" value={datum} onChange={(e) => setDatum(e.target.value || vandaagISO())} className={veld} />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" disabled={!geldig} onClick={() => void opslaan(true)} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40"><Send className="h-4 w-4" /> Opslaan &amp; mail openen</button>
          <button type="button" disabled={!geldig} onClick={() => void opslaan(false)} className="inline-flex items-center gap-2 rounded-lg border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40">Alleen registreren</button>
        </div>
        <p className="mt-3 text-xs text-ink-400">Zonder goedkeuringscode verschijnt er elke {HERINNER_DAGEN} dagen een herinnering bij de boekhouding om de projectleider opnieuw te mailen.</p>
      </div>
    </div>
  );
}

// ── Modal: goedkeuringscode invoeren ──
function CodeModal({ f, onOpslaan, onSluit }: { f: Factuur; onOpslaan: (code: string, datum: string) => void; onSluit: () => void }) {
  const [code, setCode] = useState(f.pv?.code ?? "");
  const [datum, setDatum] = useState(f.pv?.goedgekeurdOp ?? vandaagISO());
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onSluit}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-cardhover" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-emerald-600" />
          <h3 className="flex-1 text-base font-bold text-ink-900">Goedkeuringscode invoeren</h3>
          <button type="button" onClick={onSluit} className="rounded p-1 text-ink-400 hover:bg-ink-100"><X className="h-4 w-4" /></button>
        </div>
        <p className="text-sm text-ink-500">{kop(f)} · {f.pv?.projectleider}</p>
        <div className="mt-4 space-y-3">
          <div><label className={label}>Code van Stedin</label><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="bijv. 4500123456" className={veld + " font-mono"} autoFocus /></div>
          <div><label className={label}>Ontvangen op</label><input type="date" value={datum} onChange={(e) => setDatum(e.target.value || vandaagISO())} className={veld} /></div>
        </div>
        <button type="button" disabled={!code.trim()} onClick={() => { onOpslaan(code.trim(), datum); onSluit(); }} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-40"><CheckCircle2 className="h-4 w-4" /> Code opslaan</button>
        <p className="mt-3 text-xs text-ink-400">De code komt automatisch op de factuur-PDF te staan.</p>
      </div>
    </div>
  );
}

function Tegel({ icon, titel, aantal, bedrag, sub, kleur }: { icon: React.ReactNode; titel: string; aantal: number; bedrag: number; sub?: string; kleur: string }) {
  return (
    <Card className="p-4">
      <div className={`mb-2 inline-flex rounded-lg p-2 ${kleur}`}>{icon}</div>
      <div className="text-xs font-semibold text-ink-500">{titel}</div>
      <div className="mt-0.5 text-2xl font-bold text-ink-900">{aantal}</div>
      <div className="text-sm font-semibold text-ink-700">{euro(bedrag)} <span className="font-normal text-ink-400">incl. btw</span></div>
      {sub && <div className="mt-1 text-xs font-semibold text-red-600">{sub}</div>}
    </Card>
  );
}

// ── Tab "PV-staten" ──
export function PvOverzicht({ facturen, bedrijf, updateFactuur, onStart }: { facturen: Factuur[]; bedrijf: Bedrijf; updateFactuur: (id: string, patch: Partial<Factuur>) => void; onStart: (f: Factuur) => void }) {
  const [codeVoor, setCodeVoor] = useState<Factuur | null>(null);
  const vandaag = vandaagISO();
  const som = (fs: Factuur[]) => fs.reduce((s, f) => s + factuurTotalen(f).totaal, 0);
  const wacht = facturen.filter((f) => pvFase(f) === "wacht").sort((a, b) => a.pv!.verstuurdOp.localeCompare(b.pv!.verstuurdOp));
  const goedgekeurd = facturen.filter((f) => pvFase(f) === "goedgekeurd");
  const admin = facturen.filter((f) => pvFase(f) === "administratie").sort((a, b) => vervaldatum(a).localeCompare(vervaldatum(b)));
  const herinner = wacht.filter((f) => herinneringNodig(f, vandaag));
  const teLaat = admin.filter((f) => vervaldatum(f) < vandaag);
  // Facturen die nog geen PV-staat hebben en nog niet betaald zijn (kandidaten om te starten).
  const zonderPv = facturen.filter((f) => !f.pv && f.status !== "Betaald" && f.status !== "Concept");

  const zetPv = (f: Factuur, patch: Partial<PvStaat>) => {
    const pv = { ...f.pv!, ...patch };
    // De fase loopt mee met de PV-stand, zodat de factuurlijst dezelfde fase toont.
    const fase = pv.naarAdministratieOp ? "Bij administratie" as const : (pv.code || pv.goedgekeurdOp) ? "PV-staat retour" as const : "PV-staat bij projectleider" as const;
    updateFactuur(f.id, { pv, fase });
  };
  const herinnering = (f: Factuur) => {
    window.location.href = pvHerinneringMail(f);
    zetPv(f, { herinneringen: [...(f.pv!.herinneringen ?? []), vandaag] });
  };
  const naarAdministratie = async (f: Factuur) => {
    if (f.email) await mailFactuur(f); else await downloadFactuurPdf(f, bedrijf);
    updateFactuur(f.id, { status: "Verstuurd", fase: "Bij administratie", pv: { ...f.pv!, naarAdministratieOp: vandaag } });
  };

  const rij = "flex flex-wrap items-center gap-3 px-5 py-3";
  const knop = "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold";

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tegel icon={<Hourglass className="h-4 w-4" />} kleur="bg-amber-100 text-amber-700" titel="PV-staat wacht op goedkeuring" aantal={wacht.length} bedrag={som(wacht)} sub={herinner.length ? `${herinner.length} herinnering${herinner.length > 1 ? "en" : ""} nodig` : undefined} />
        <Tegel icon={<KeyRound className="h-4 w-4" />} kleur="bg-emerald-100 text-emerald-700" titel="PV-staat retour" aantal={goedgekeurd.length} bedrag={som(goedgekeurd)} />
        <Tegel icon={<Landmark className="h-4 w-4" />} kleur="bg-sky-100 text-sky-700" titel="Open bij financiële administratie" aantal={admin.length} bedrag={som(admin)} sub={teLaat.length ? `${teLaat.length} over de betaaltermijn` : undefined} />
        <Tegel icon={<FileCheck2 className="h-4 w-4" />} kleur="bg-ink-100 text-ink-700" titel="Totaal nog te ontvangen" aantal={wacht.length + goedgekeurd.length + admin.length} bedrag={som([...wacht, ...goedgekeurd, ...admin])} />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-100 bg-amber-50/60 px-5 py-3">
          <Hourglass className="h-4 w-4 text-amber-600" />
          <h3 className="text-sm font-bold text-ink-900">Wacht op goedkeuring projectleider</h3>
          <span className="ml-1 hidden text-xs text-ink-400 sm:inline">Elke {HERINNER_DAGEN} dagen zonder code → herinnering</span>
        </div>
        {wacht.length === 0 ? <p className="px-5 py-6 text-sm text-ink-500">Geen PV-staten die op goedkeuring wachten.</p> : (
          <div className="divide-y divide-ink-100">
            {wacht.map((f) => {
              const pv = f.pv!;
              const dgn = dagenTussen(pv.verstuurdOp, vandaag);
              const nodig = herinneringNodig(f, vandaag);
              return (
                <div key={f.id} className={rij + (nodig ? " bg-red-50/40" : "")}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {f.pdNummer && <span className="rounded-md bg-ink-900 px-2 py-0.5 text-xs font-bold tracking-wide text-white">{pdTekst(f.pdNummer)}</span>}
                      <span className="text-sm font-semibold text-ink-900">Factuur {f.nummer}</span>
                      <span className="text-sm font-semibold text-ink-700">{euro(factuurTotalen(f).totaal)}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${dgn >= 28 ? "bg-red-100 text-red-700" : dgn >= HERINNER_DAGEN ? "bg-amber-100 text-amber-800" : "bg-ink-100 text-ink-600"}`}>{dgn} dagen open</span>
                    </div>
                    <div className="mt-0.5 text-xs text-ink-500">
                      {pv.projectleider} · verstuurd {datumNL(pv.verstuurdOp)}
                      {(pv.herinneringen?.length ?? 0) > 0 && ` · ${pv.herinneringen!.length}× herinnerd (laatst ${datumNL(pv.herinneringen![pv.herinneringen!.length - 1])})`}
                      {nodig ? <span className="font-semibold text-red-600"> · herinnering nodig</span> : ` · volgende herinnering ${datumNL(volgendeHerinnering(pv))}`}
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <button type="button" onClick={() => onStart(f)} className={knop + " border border-ink-200 text-ink-700 hover:bg-ink-50"}>Wijzigen</button>
                    <button type="button" onClick={() => herinnering(f)} className={knop + (nodig ? " bg-red-600 text-white hover:bg-red-700" : " border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100")}><BellRing className="h-4 w-4" /> Herinnering mailen</button>
                    <button type="button" onClick={() => setCodeVoor(f)} className={knop + " bg-emerald-600 text-white hover:bg-emerald-700"}><KeyRound className="h-4 w-4" /> Code invoeren</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {goedgekeurd.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-ink-100 bg-emerald-50/60 px-5 py-3">
            <KeyRound className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-ink-900">PV-staat retour — klaar voor de financiële administratie</h3>
          </div>
          <div className="divide-y divide-ink-100">
            {goedgekeurd.map((f) => (
              <div key={f.id} className={rij}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {f.pdNummer && <span className="rounded-md bg-ink-900 px-2 py-0.5 text-xs font-bold tracking-wide text-white">{pdTekst(f.pdNummer)}</span>}
                    <span className="text-sm font-semibold text-ink-900">Factuur {f.nummer}</span>
                    <span className="text-sm font-semibold text-ink-700">{euro(factuurTotalen(f).totaal)}</span>
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800">{f.pv!.code || "zonder code"}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-500">Code ontvangen {datumNL(f.pv!.goedgekeurdOp)} · {dagenTussen(f.pv!.verstuurdOp, f.pv!.goedgekeurdOp ?? vandaag)} dagen doorlooptijd goedkeuring</div>
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <button type="button" onClick={() => zetPv(f, { code: undefined, goedgekeurdOp: undefined })} className={knop + " border border-ink-200 text-ink-600 hover:bg-ink-50"}><Undo2 className="h-4 w-4" /> Code wissen</button>
                  <button type="button" onClick={() => void naarAdministratie(f)} title={f.email ? `PDF downloaden en mailen naar ${f.email}` : "PDF downloaden (geen e-mailadres bij deze factuur)"} className={knop + " bg-brand-600 text-white hover:bg-brand-700"}><Send className="h-4 w-4" /> Naar administratie</button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-ink-100 bg-sky-50/60 px-5 py-3">
          <Landmark className="h-4 w-4 text-sky-600" />
          <h3 className="text-sm font-bold text-ink-900">Open bij financiële administratie</h3>
        </div>
        {admin.length === 0 ? <p className="px-5 py-6 text-sm text-ink-500">Niets openstaand bij de financiële administratie.</p> : (
          <div className="divide-y divide-ink-100">
            {admin.map((f) => {
              const vv = vervaldatum(f);
              const laat = vv < vandaag;
              return (
                <div key={f.id} className={rij + (laat ? " bg-red-50/40" : "")}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {f.pdNummer && <span className="rounded-md bg-ink-900 px-2 py-0.5 text-xs font-bold tracking-wide text-white">{pdTekst(f.pdNummer)}</span>}
                      <span className="text-sm font-semibold text-ink-900">Factuur {f.nummer}</span>
                      <span className="text-sm font-semibold text-ink-700">{euro(factuurTotalen(f).totaal)}</span>
                      {laat && <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700"><AlertTriangle className="h-3 w-3" /> {dagenTussen(vv, vandaag)} dagen te laat</span>}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-500">Ingediend {datumNL(f.pv!.naarAdministratieOp)} · vervalt {datumNL(vv)} · code {f.pv!.code}</div>
                  </div>
                  <button type="button" onClick={() => updateFactuur(f.id, { status: "Betaald", fase: "Betaald" })} className={knop + " bg-emerald-600 text-white hover:bg-emerald-700"}><CheckCircle2 className="h-4 w-4" /> Betaald</button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {zonderPv.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-ink-100 px-5 py-3">
            <ClipboardCheck className="h-4 w-4 text-ink-500" />
            <h3 className="text-sm font-bold text-ink-900">Facturen zonder PV-staat</h3>
            <span className="ml-1 hidden text-xs text-ink-400 sm:inline">Moet deze eerst langs de projectleider? Start de PV-staat.</span>
          </div>
          <div className="divide-y divide-ink-100">
            {zonderPv.map((f) => (
              <div key={f.id} className={rij}>
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-semibold text-ink-900">Factuur {kop(f)}</span>
                  <span className="ml-2 text-sm text-ink-600">{euro(factuurTotalen(f).totaal)}</span>
                  <div className="text-xs text-ink-500">{f.klantNaam} · {datumNL(f.datum)} · {f.status}</div>
                </div>
                <button type="button" onClick={() => onStart(f)} className={knop + " border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100"}><ClipboardCheck className="h-4 w-4" /> PV-staat starten</button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {codeVoor && <CodeModal f={codeVoor} onSluit={() => setCodeVoor(null)} onOpslaan={(code, datum) => zetPv(codeVoor, { code, goedgekeurdOp: datum })} />}
    </div>
  );
}
