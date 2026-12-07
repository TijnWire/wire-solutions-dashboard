import { Users2 } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "../components/ui";
import { useMemo } from "react";
import { lopendWerk } from "../lib/werkOverzicht";

export function Team() {
  const { users, boetes, rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten } = useApp();
  // Projecten = het lopende werk uit alle onderdelen (zelfde telling als Projectbeheer).
  const werk = useMemo(() => lopendWerk({ rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten }), [rondes, schouwMappen, schouwafspraken, buurtaanpak, gasProjecten, gasAdressen, saneringen, tauwOpdrachten]);

  return (
    <div className="space-y-6">
      {/* Teamoverzicht */}
      <Card>
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users2 className="h-5 w-5 text-ink-500" />
            <h3 className="text-sm font-semibold text-ink-900">Team</h3>
          </div>
          <span className="text-xs text-ink-400">{users.length} medewerkers</span>
        </div>
        <div className="grid grid-cols-1 divide-y divide-ink-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          {users.map((u) => {
            const projectenVan = werk.filter((w) => w.mensen.includes(u.id)).length;
            const boetesVan = boetes.filter((b) => b.medewerkerId === u.id).length;
            return (
              <div key={u.id} className="flex items-center gap-3 px-5 py-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-800 text-sm font-semibold text-white">
                  {u.initialen}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink-900">{u.naam}</div>
                  <div className="truncate text-xs text-ink-500">
                    Werknemer · Medewerker
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-right">
                  <div>
                    <div className="text-sm font-semibold text-ink-900">{projectenVan}</div>
                    <div className="text-[11px] text-ink-400">project{projectenVan === 1 ? "" : "en"}</div>
                  </div>
                  <div>
                    <div className={`text-sm font-semibold ${boetesVan ? "text-red-600" : "text-ink-900"}`}>{boetesVan}</div>
                    <div className="text-[11px] text-ink-400">boete{boetesVan === 1 ? "" : "s"}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
