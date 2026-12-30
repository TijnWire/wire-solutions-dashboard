// Instellingen → AI-uitlezen (30-12-2026): eigen uitleg voor de AI die foto's en PDF's met adressen
// uitleest bij Saneren. Deze tekst gaat bij elke scan mee, samen met het adres en de plaats van het
// dossier. Zo kun je de AI "leren" hoe jullie lijsten eruitzien, zonder dat er code hoeft te veranderen.
import { useState } from "react";
import { Save, Sparkles, Lightbulb } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "./ui";

const veld = "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

const VOORBEELDEN = [
  "Op onze lijsten staat de straatnaam bovenaan en daaronder alleen de huisnummers.",
  "Een letter achter het nummer (30A, 30B) is een aparte woning: neem elke letter apart op.",
  "\"30 t/m 44 even\" betekent 30, 32, 34, 36, 38, 40, 42 en 44.",
  "Bovenwoningen staan als \"30-1\", \"30-2\": de toevoeging is \"-1\", \"-2\".",
  "Doorgestreepte of afgevinkte regels niet overnemen.",
  "Een telefoonnummer in de laatste kolom hoort bij het adres op dezelfde regel.",
];

export function AiInstellingen() {
  const { bedrijf, updateBedrijf } = useApp();
  const [tekst, setTekst] = useState(bedrijf.aiAdresInstructies ?? "");
  const [opgeslagen, setOpgeslagen] = useState(false);
  const voegToe = (v: string) => { setTekst((t) => (t.trim() ? `${t.trim()}\n${v}` : v)); setOpgeslagen(false); };
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Sparkles className="h-4 w-4 text-brand-600" /> Uitleg voor de AI bij adreslijsten</h3>
        <p className="text-sm text-ink-500">
          Schrijf in gewone taal hoe jullie adreslijsten eruitzien en wat de AI moet doen. Dit gaat mee bij elke foto of PDF die je bij Saneren laat uitlezen.
          De AI krijgt ook automatisch het adres en de plaats van het dossier mee, zodat hij een ontbrekende straat of plaats kan aanvullen.
        </p>
        <textarea value={tekst} onChange={(e) => { setTekst(e.target.value); setOpgeslagen(false); }} rows={7} className={veld + " resize-y"}
          placeholder="Bijv.: Op onze lijsten staat de straatnaam bovenaan en daaronder alleen de huisnummers." />
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => { updateBedrijf({ aiAdresInstructies: tekst.trim() }); setOpgeslagen(true); }}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
            <Save className="h-4 w-4" /> Opslaan
          </button>
          {opgeslagen && <span className="text-sm font-semibold text-emerald-700">Opgeslagen</span>}
        </div>
      </Card>
      <Card className="space-y-2 p-5">
        <h4 className="flex items-center gap-2 text-sm font-bold text-ink-900"><Lightbulb className="h-4 w-4 text-amber-500" /> Voorbeelden (tik om toe te voegen)</h4>
        <div className="flex flex-col gap-2">
          {VOORBEELDEN.map((v) => (
            <button key={v} type="button" onClick={() => voegToe(v)} className="rounded-xl border border-ink-200 px-3 py-2 text-left text-sm text-ink-700 hover:border-brand-300 hover:bg-brand-50">+ {v}</button>
          ))}
        </div>
        <p className="pt-1 text-xs text-ink-400">Tip: hoe scherper en rechter de foto, hoe beter. Leg het papier plat, zorg voor licht en zet de hele lijst in beeld.</p>
      </Card>
    </div>
  );
}
