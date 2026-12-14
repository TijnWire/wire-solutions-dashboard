// Werkprocessen: per project hoe een opdracht van begin tot eind wordt uitgevoerd.
// ─────────────────────────────────────────────────────────────────────────────
// Eigen menu-item onder Veelgestelde vragen (groep WIRE Solutions). Voor nu alleen de kopjes per project;
// de stappen per werkproces worden later ingevuld. Vul dan per project `stappen` in hieronder.
import { Building2, CalendarClock, ClipboardCheck, Flame, Mailbox, Shovel, Waypoints, Workflow, type LucideIcon } from "lucide-react";
import { Card } from "./ui";

type Werkproces = { key: string; titel: string; icon: LucideIcon; omschrijving: string; stappen: string[] };

const WERKPROCESSEN: Werkproces[] = [
  { key: "brieven", titel: "Brieven", icon: Mailbox, omschrijving: "Omgevingsbrieven bezorgen, van opdracht tot boekhouding.", stappen: [] },
  { key: "schouwafspraken", titel: "Schouwafspraken", icon: CalendarClock, omschrijving: "Afspraken voor de schouw plannen en aanleveren.", stappen: [] },
  { key: "voorschouwen", titel: "Voorschouwen", icon: ClipboardCheck, omschrijving: "Adressen vooraf vastleggen, met foto's.", stappen: [] },
  { key: "tauw", titel: "Bodemonderzoeken", icon: Shovel, omschrijving: "Bewoners inplannen voor onderzoek in de tuin.", stappen: [] },
  { key: "gas", titel: "Gasleidingen", icon: Flame, omschrijving: "Brieven, afspraken en planning bij vervanging van gasleidingen.", stappen: [] },
  { key: "buurtaanpak", titel: "Buurtaanpak", icon: Waypoints, omschrijving: "Afspraken per adres voor werk in de hele wijk.", stappen: [] },
  { key: "saneren", titel: "Saneren", icon: Building2, omschrijving: "Iedereen in het cluster op dezelfde dag thuis.", stappen: [] },
];

export function Werkprocessen() {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
        <Workflow className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
        <p className="text-sm text-ink-700">Per project de uitvoering van een opdracht, van begin tot eind. De stappen worden binnenkort per werkproces ingevuld.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WERKPROCESSEN.map(({ key, titel, icon: Icon, omschrijving, stappen }) => (
          <Card key={key} className="p-4">
            <div className="flex items-start gap-3">
              <span className="shrink-0 rounded-xl bg-brand-50 p-2.5 text-brand-600"><Icon className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-ink-900">{titel}</h3>
                  {stappen.length === 0 && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-500">Nog in te richten</span>}
                </div>
                <p className="mt-0.5 text-sm text-ink-500">{omschrijving}</p>
              </div>
            </div>
            {stappen.length > 0 ? (
              <ol className="mt-3 space-y-1.5 border-t border-ink-100 pt-3">
                {stappen.map((s, i) => (
                  <li key={i} className="flex gap-2.5 text-sm text-ink-700">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="mt-3 rounded-lg border border-dashed border-ink-200 px-3 py-2.5 text-xs text-ink-400">Van begin tot eind: stappen volgen.</div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

// Losse pagina in het menu (onder Veelgestelde vragen).
export function WerkprocessenPagina() {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Workflow className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Werkprocessen</h2>
          <p className="text-sm text-ink-500">Per project hoe een opdracht van begin tot eind wordt uitgevoerd.</p>
        </div>
      </div>
      <Werkprocessen />
    </div>
  );
}
