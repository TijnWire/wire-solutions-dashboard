import { netPd } from "../lib/saneerflow";

// Optioneel PD-nummer-veld met vaste "PD"-prefix (zoals bij Saneren). Je vult alleen de cijfers in;
// plak je een heel nummer ("PD123456") dan halen we de letters er zelf af. Leeg laten mag altijd —
// het PD-nummer is niet verplicht. Bij het opslaan gebruik je `pdWaarde(cijfers)` voor de nette vorm.
export function PdVeld({
  cijfers,
  onChange,
  label = "PD-nummer",
  hint = "Optioneel — koppelt dit project meteen aan de boekhouding.",
  soort,
  onSoort,
}: {
  cijfers: string;
  onChange: (cijfersAlleen: string) => void;
  label?: string;
  hint?: string;
  // Met deze twee kun je kiezen tussen PD-nummer en ordernummer (8 cijfers, zonder "PD") — 22-12-2026.
  soort?: "pd" | "order";
  onSoort?: (s: "pd" | "order") => void;
}) {
  const order = soort === "order";
  return (
    <label className="block">
      <span className="mb-1.5 flex flex-wrap items-center gap-2 text-sm font-medium text-ink-700">
        <span>{onSoort ? "PD-nummer of ordernummer" : label} <span className="font-normal text-ink-400">(niet verplicht)</span></span>
        {onSoort && (
          <span className="ml-auto inline-flex overflow-hidden rounded-lg border border-ink-200 text-xs font-bold">
            {(["pd", "order"] as const).map((k) => (
              <button key={k} type="button" onClick={(e) => { e.preventDefault(); onSoort(k); onChange(cijfers.slice(0, k === "order" ? 8 : 12)); }}
                className={`px-2.5 py-1 ${soort === k ? "bg-brand-600 text-white" : "bg-white text-ink-500 hover:bg-ink-50"}`}>{k === "pd" ? "PD-nummer" : "Ordernummer"}</button>
            ))}
          </span>
        )}
      </span>
      <div className="flex items-stretch overflow-hidden rounded-lg border border-ink-200 focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-100">
        {!order && <span className="flex select-none items-center bg-ink-50 px-4 font-mono text-base font-bold tracking-wide text-ink-500">PD</span>}
        <input
          value={cijfers}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, order ? 8 : 12))}
          placeholder={order ? "12345678" : "123456"}
          inputMode="numeric"
          autoComplete="off"
          className="w-full px-4 py-2.5 font-mono text-base tracking-wide outline-none"
        />
      </div>
      <span className="mt-1 block text-xs text-ink-400">
        {cijfers
          ? order
            ? (cijfers.length === 8 ? <>Wordt opgeslagen als ordernummer <span className="font-mono font-semibold text-ink-500">{cijfers}</span></> : <span className="font-semibold text-amber-700">Een ordernummer heeft 8 cijfers</span>)
            : <>Wordt opgeslagen als <span className="font-mono font-semibold text-ink-500">{netPd("PD" + cijfers)}</span></>
          : hint}
      </span>
    </label>
  );
}

// Nette opslagwaarde: leeg → undefined (niets bewaren), anders "PD" + cijfers.
export function pdWaarde(cijfers: string, soort: "pd" | "order" = "pd"): string | undefined {
  const c = cijfers.replace(/\D/g, "");
  if (soort === "order") return c || undefined; // ordernummer: alleen de 8 cijfers
  return c ? netPd("PD" + c) : undefined;
}
