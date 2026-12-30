// Instellingen → AI-uitlezen (30-12-2026): eigen uitleg voor de AI die foto's en PDF's uitleest bij Saneren.
// Twee aparte teksten, omdat een checklist ("Checklist Consument Saneren") een andere opzet heeft dan
// een adreslijst. Beide gaan mee bij het uitlezen; de AI kijkt zelf wat voor bestand het is. De uitleg
// voor checklists gaat ook mee bij het inscannen van checklists. Zo "leer" je de AI jullie formulieren
// kennen zonder dat er code hoeft te veranderen.
import { useState } from "react";
import { Save, Sparkles, Lightbulb, ClipboardList, ListOrdered } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "./ui";

const veld = "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

const VOORBEELDEN_CHECKLIST = [
  "Het adres staat bovenaan de checklist bij \"Adres\"; de bewoners staan in de tabel eronder.",
  "Elke regel in de bewonerstabel is één woning: neem huisnummer en toevoeging van die regel.",
  "Een letter achter het nummer (30A, 30B) is een aparte woning.",
  "Bovenwoningen staan als \"30-1\", \"30-2\": de toevoeging is \"-1\", \"-2\".",
  "Het telefoonnummer staat in dezelfde regel als de bewoner.",
  "Doorgestreepte regels niet overnemen.",
];
const VOORBEELDEN_LIJST = [
  "De straatnaam staat bovenaan en daaronder alleen de huisnummers.",
  "\"30 t/m 44 even\" betekent 30, 32, 34, 36, 38, 40, 42 en 44.",
  "Kolommen van links naar rechts: straat, huisnummer, toevoeging, postcode, plaats.",
  "Afgevinkte of doorgestreepte regels niet overnemen.",
];

function UitlegBlok({ titel, uitleg, Icon, waarde, setWaarde, voorbeelden, placeholder }: {
  titel: string; uitleg: string; Icon: typeof Sparkles; waarde: string; setWaarde: (v: string) => void; voorbeelden: string[]; placeholder: string;
}) {
  const voegToe = (v: string) => setWaarde(waarde.trim() ? `${waarde.trim()}\n${v}` : v);
  return (
    <Card className="space-y-3 p-5">
      <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Icon className="h-4 w-4 text-brand-600" /> {titel}</h3>
      <p className="text-sm text-ink-500">{uitleg}</p>
      <textarea value={waarde} onChange={(e) => setWaarde(e.target.value)} rows={6} className={veld + " resize-y"} placeholder={placeholder} />
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-600"><Lightbulb className="h-3.5 w-3.5 text-amber-500" /> Voorbeelden (tik om toe te voegen)</div>
        <div className="flex flex-col gap-1.5">
          {voorbeelden.map((v) => (
            <button key={v} type="button" onClick={() => voegToe(v)} className="rounded-xl border border-ink-200 px-3 py-2 text-left text-sm text-ink-700 hover:border-brand-300 hover:bg-brand-50">+ {v}</button>
          ))}
        </div>
      </div>
    </Card>
  );
}

export function AiInstellingen() {
  const { bedrijf, updateBedrijf } = useApp();
  const [checklist, setChecklist] = useState(bedrijf.aiAdresInstructies ?? "");
  const [lijst, setLijst] = useState(bedrijf.aiAdreslijstInstructies ?? "");
  const [opgeslagen, setOpgeslagen] = useState(false);
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-500">
        Schrijf in gewone taal hoe jullie formulieren eruitzien. Deze uitleg gaat mee als je bij Saneren een foto of PDF laat uitlezen. De AI krijgt ook automatisch het adres en de plaats van het dossier mee.
      </p>
      <UitlegBlok titel="Adressen op checklists" Icon={ClipboardList}
        uitleg="Voor de Checklist Consument Saneren. Gaat mee bij “Laat AI een foto uitlezen” en bij het inscannen van checklists."
        waarde={checklist} setWaarde={(v) => { setChecklist(v); setOpgeslagen(false); }} voorbeelden={VOORBEELDEN_CHECKLIST}
        placeholder="Bijv.: Het adres staat bovenaan bij “Adres”; de bewoners staan in de tabel eronder." />
      <UitlegBlok titel="Adreslijsten" Icon={ListOrdered}
        uitleg="Voor losse lijsten met adressen (andere opzet dan de checklist)."
        waarde={lijst} setWaarde={(v) => { setLijst(v); setOpgeslagen(false); }} voorbeelden={VOORBEELDEN_LIJST}
        placeholder="Bijv.: De straatnaam staat bovenaan en daaronder alleen de huisnummers." />
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => { updateBedrijf({ aiAdresInstructies: checklist.trim(), aiAdreslijstInstructies: lijst.trim() }); setOpgeslagen(true); }}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
          <Save className="h-4 w-4" /> Opslaan
        </button>
        {opgeslagen && <span className="text-sm font-semibold text-emerald-700">Opgeslagen</span>}
      </div>
      <p className="text-xs text-ink-400">Tip: hoe scherper en rechter de foto, hoe beter. Leg het papier plat, zorg voor licht en zet het hele formulier in beeld.</p>
    </div>
  );
}
