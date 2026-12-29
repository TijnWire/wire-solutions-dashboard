// Instellingen → Factuurmails (29-12-2026): standaardteksten voor de factuurmails, het adres van
// Stedin en of de server automatisch herinneringen mag sturen.
import { useState } from "react";
import { Mail, RotateCcw, Save, BellRing } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "./ui";
import type { FactuurMailSoort, MailSjabloon } from "../lib/types";
import { MAIL_LABELS, STANDAARD_MAILS, sjabloonVan } from "../lib/factuurMail";

const veld = "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const lbl = "mb-1 block text-xs font-semibold text-ink-600";
const SOORTEN: FactuurMailSoort[] = ["opdrachtgever", "stedin", "goedkeuringHerinnering", "betaalHerinnering"];

export function FactuurMailInstellingen() {
  const { bedrijf, updateBedrijf } = useApp();
  const [mails, setMails] = useState<Record<FactuurMailSoort, MailSjabloon>>(() => Object.fromEntries(SOORTEN.map((s) => [s, sjabloonVan(bedrijf, s)])) as Record<FactuurMailSoort, MailSjabloon>);
  const [stedin, setStedin] = useState(bedrijf.stedinEmail ?? "");
  const [opgeslagen, setOpgeslagen] = useState(false);
  const zet = (s: FactuurMailSoort, p: Partial<MailSjabloon>) => { setMails((m) => ({ ...m, [s]: { ...m[s], ...p } })); setOpgeslagen(false); };
  const opslaan = () => { updateBedrijf({ factuurMails: mails, stedinEmail: stedin.trim() }); setOpgeslagen(true); };
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Mail className="h-4 w-4 text-brand-600" /> Adres financiële administratie (Stedin)</h3>
        <div>
          <label className={lbl}>E-mailadres financiële administratie Stedin</label>
          <input type="email" inputMode="email" value={stedin} onChange={(e) => { setStedin(e.target.value); setOpgeslagen(false); }} placeholder="nog in te vullen" className={veld} />
          <p className="mt-1 text-xs text-ink-400">Hier gaan de goedgekeurde facturen en de betalingsherinneringen naartoe.</p>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div>
          <h3 className="text-sm font-bold text-ink-900">Standaardteksten</h3>
          <p className="text-xs text-ink-500">Gebruik <code className="rounded bg-ink-100 px-1">{"{naam}"}</code>, <code className="rounded bg-ink-100 px-1">{"{factuurnummer}"}</code>, <code className="rounded bg-ink-100 px-1">{"{bedrag}"}</code> en <code className="rounded bg-ink-100 px-1">{"{sin}"}</code> — die worden per factuur ingevuld. Dit zijn voorbeeldteksten; vervang ze door de definitieve tekst.</p>
        </div>
        {SOORTEN.map((s) => (
          <div key={s} className="space-y-2 rounded-xl border border-ink-100 p-3">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-sm font-semibold text-ink-800">{MAIL_LABELS[s]}</span>
              <button type="button" onClick={() => zet(s, STANDAARD_MAILS[s])} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-500 hover:bg-ink-50" title="Terug naar de voorbeeldtekst"><RotateCcw className="h-3.5 w-3.5" /> Voorbeeld</button>
            </div>
            <div><label className={lbl}>Onderwerp</label><input value={mails[s].onderwerp} onChange={(e) => zet(s, { onderwerp: e.target.value })} className={veld} /></div>
            <div><label className={lbl}>Tekst</label><textarea value={mails[s].tekst} onChange={(e) => zet(s, { tekst: e.target.value })} rows={6} className={veld + " resize-y"} /></div>
          </div>
        ))}
      </Card>

      <Card className="space-y-2 p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><BellRing className="h-4 w-4 text-brand-600" /> Automatische herinneringen</h3>
        <label className="flex items-start gap-3 text-sm text-ink-700">
          <input type="checkbox" checked={!!bedrijf.herinneringenAan} onChange={(e) => updateBedrijf({ herinneringenAan: e.target.checked })} className="mt-0.5 h-5 w-5 rounded border-ink-300 text-brand-600" />
          <span>De server stuurt elke 2 weken een goedkeuringsherinnering aan de opdrachtgever (geen SIN-nummer) en een betalingsherinnering aan Stedin (ingediend, niet betaald).</span>
        </label>
        <p className="text-xs text-ink-400">Werkt pas als de mailserver is ingesteld. Zolang de server in testmodus staat, gaan alle mails naar het testadres en niet naar opdrachtgevers, Stedin of medewerkers.</p>
      </Card>

      <div className="flex items-center gap-3">
        <button type="button" onClick={opslaan} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700"><Save className="h-4 w-4" /> Opslaan</button>
        {opgeslagen && <span className="text-sm font-semibold text-emerald-700">Opgeslagen</span>}
      </div>
    </div>
  );
}
