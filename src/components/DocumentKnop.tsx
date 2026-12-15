import { FileSpreadsheet } from "lucide-react";

// Documenten staan sinds 15-12-2026 niet meer op een eigen pagina, maar per project in het archief.
// Deze knop is overal hetzelfde: een Excel-document van het (afgeronde) project downloaden.
export function DocumentKnop({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100">
      <FileSpreadsheet className="h-3.5 w-3.5" /> {label}
    </button>
  );
}
