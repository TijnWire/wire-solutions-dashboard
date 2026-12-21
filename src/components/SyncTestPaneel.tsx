// Synchronisatie testen — voor iedereen (21-12-2026).
// ─────────────────────────────────────────────────────────────────────────────
// Tik op het wolkje rechtsboven: je ziet of dit apparaat met het team synchroniseert, kunt het in drie
// stappen testen (ingelogd bij de centrale database → lezen → schrijven) en, als het niet verbonden is,
// meteen opnieuw verbinden met je eigen wachtwoord. Geen omweg via Instellingen, en geen uitloggen nodig.
import { useEffect, useState } from "react";
import { Cloud, CloudOff, CheckCircle2, XCircle, Loader2, RefreshCw, KeyRound, X, Settings, Circle } from "lucide-react";
import { useApp } from "../store/AppContext";
import { sbSyncTest, type SyncTest, type SyncStap } from "../lib/supabase";

const STAPPEN: { key: SyncStap; label: string }[] = [
  { key: "sessie", label: "Verbonden met de centrale database" },
  { key: "lezen", label: "Gegevens van het team ophalen" },
  { key: "schrijven", label: "Eigen wijzigingen wegschrijven" },
];

// Opnieuw verbinden met het eigen wachtwoord. Vertelt precies wat er mis is als het niet lukt.
export function VerbindOpnieuw({ onGelukt }: { onGelukt?: () => void }) {
  const { verbindOpnieuw, currentUser } = useApp();
  const [ww, setWw] = useState("");
  const [bezig, setBezig] = useState(false);
  const [uitkomst, setUitkomst] = useState<"" | "ok" | "fout" | "onbereikbaar">("");
  const doe = async () => {
    if (!ww) return;
    setBezig(true); setUitkomst("");
    const u = await verbindOpnieuw(ww);
    setBezig(false); setUitkomst(u);
    if (u === "ok") { setWw(""); onGelukt?.(); }
  };
  return (
    <div className="rounded-xl border border-ink-200 bg-white p-3">
      <div className="text-sm font-semibold text-ink-900">Opnieuw verbinden</div>
      <p className="mt-0.5 text-xs text-ink-500">Vul het wachtwoord in waarmee je inlogt ({currentUser?.email}). Je blijft gewoon ingelogd.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input type="password" value={ww} onChange={(e) => { setWw(e.target.value); setUitkomst(""); }} onKeyDown={(e) => { if (e.key === "Enter") void doe(); }}
          autoComplete="current-password" placeholder="Wachtwoord"
          className="min-w-0 flex-1 rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100" />
        <button type="button" onClick={() => void doe()} disabled={bezig || !ww}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Verbinden
        </button>
      </div>
      {uitkomst === "ok" && <p className="mt-2 text-sm font-semibold text-green-700">Verbonden — dit apparaat synchroniseert weer.</p>}
      {uitkomst === "fout" && (
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          De centrale database kent een <b>ander wachtwoord</b> voor dit account dan dit apparaat. Vraag iemand van de leiding
          (Tijn of Roxanne) om bij <b>Gebruikers &amp; toegang</b> → jouw naam → <b>Wachtwoord wijzigen</b> een nieuw wachtwoord in te stellen.
          Log daarna in met dat nieuwe wachtwoord; dan klopt het overal.
        </p>
      )}
      {uitkomst === "onbereikbaar" && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          De centrale database reageert nu niet. Controleer de internetverbinding (of zet een VPN/adblocker even uit) en probeer het zo nog eens.
          Je werk blijft veilig op dit apparaat staan.
        </p>
      )}
    </div>
  );
}

export function SyncTestModal({ open, onSluit, onInstellingen }: { open: boolean; onSluit: () => void; onInstellingen?: () => void }) {
  const { synced, syncProbleem, currentUser } = useApp();
  const [bezig, setBezig] = useState(false);
  const [stappen, setStappen] = useState<Partial<Record<SyncStap, boolean>>>({});
  const [test, setTest] = useState<SyncTest | null>(null);

  const testen = async () => {
    setBezig(true); setStappen({}); setTest(null);
    try { setTest(await sbSyncTest((stap, gelukt) => setStappen((v) => ({ ...v, [stap]: gelukt })))); }
    finally { setBezig(false); }
  };
  // Bij openen meteen testen: dan zie je direct waar het zit.
  useEffect(() => { if (open) void testen(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  if (!open || !currentUser) return null;

  const geenSessie = test ? !test.sessie : !synced;
  const leiding = currentUser.rol === "eigenaar" || currentUser.rol === "beheer" || currentUser.rol === "hr";

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onSluit}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Synchronisatie testen">
        <div className="flex items-start gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${synced ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
            {synced ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-ink-900">{synced ? "Dit apparaat synchroniseert" : "Dit apparaat synchroniseert niet"}</h3>
            <p className="text-sm text-ink-500">
              {synced ? "Wijzigingen worden gedeeld met het hele team." : "Je werk blijft veilig op dit apparaat en gaat mee zodra het weer verbonden is."}
            </p>
          </div>
          <button type="button" onClick={onSluit} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100" aria-label="Sluiten"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-4 space-y-1.5 rounded-2xl bg-ink-50 p-3">
          {STAPPEN.map((s) => {
            const v = stappen[s.key];
            return (
              <div key={s.key} className="flex items-center gap-2.5 text-sm">
                {v === true ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : v === false ? <XCircle className="h-4 w-4 text-red-500" /> : bezig ? <Loader2 className="h-4 w-4 animate-spin text-ink-400" /> : <Circle className="h-4 w-4 text-ink-300" />}
                <span className={v === false ? "font-semibold text-red-700" : "text-ink-700"}>{s.label}</span>
              </div>
            );
          })}
          {test && !bezig && (
            <p className={`mt-2 border-t border-ink-200 pt-2 text-xs ${test.schrijven ? "text-green-700" : "text-ink-600"}`}>
              {test.sessie ? test.melding : syncProbleem === "wachtwoord"
                ? "Niet verbonden: de centrale database heeft dit wachtwoord bij het inloggen geweigerd. Probeer hieronder opnieuw te verbinden."
                : "Niet verbonden met de centrale database. Verbind hieronder opnieuw met je wachtwoord — uitloggen is niet nodig."}
            </p>
          )}
        </div>

        <div className="mt-3 space-y-3">
          {geenSessie && !bezig && <VerbindOpnieuw onGelukt={() => void testen()} />}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void testen()} disabled={bezig}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-50">
              {bezig ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Opnieuw testen
            </button>
            {leiding && onInstellingen && (
              <button type="button" onClick={onInstellingen} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-500 hover:bg-ink-50">
                <Settings className="h-4 w-4" /> Meer in Instellingen
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
