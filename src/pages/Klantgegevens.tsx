import { useMemo, useState } from "react";
import { Contact, MapPin, Phone, Search, User as UserIcon, X, ChevronRight } from "lucide-react";
import type { AdresRegel, ZoekGroep } from "../lib/zoeken";

// Klantgegevens (15-12-2026): één zoekbalk in het donkere thema. Zoek op straat, postcode, naam of
// telefoonnummer; een treffer opent hetzelfde adresvenster als de zoekbalk bovenin.
export function Klantgegevens({ zoek, onAdres }: { zoek: (q: string) => ZoekGroep[]; onAdres: (a: AdresRegel) => void }) {
  const [q, setQ] = useState("");
  const treffers = useMemo(() => {
    if (q.trim().length < 2) return [];
    const gezien = new Set<string>();
    return zoek(q).flatMap((g) => g.items).filter((it) => it.adres).map((it) => it.adres!).filter((a) => {
      const k = `${a.straat}|${a.nr}|${a.postcode}|${a.plaats}`.toLowerCase();
      if (gezien.has(k)) return false; gezien.add(k); return true;
    });
  }, [q, zoek]);
  const schoon = (p: string) => p.replace(/\s*\(\d+\).*$/, "");
  const voorbeelden = ["Groene Hilledijk", "3072", "06", "Rotterdam"];

  return (
    <div className="space-y-4">
      <section className="mw-paneel op-in relative isolate overflow-hidden rounded-3xl border border-white/10 p-5 text-white sm:p-8">
        <div className="mw-gloed pointer-events-none absolute -right-20 -top-28 -z-10 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.4),transparent)]" />
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-[.05] [background-image:radial-gradient(rgba(255,255,255,1)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(180deg,#000,transparent_85%)]" />
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-300/30 bg-gradient-to-br from-orange-500/30 to-orange-900/30 text-orange-200"><Contact className="h-6 w-6" /></span>
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Klantgegevens</h2>
            <p className="text-sm text-white/60">Zoek een adres, naam of telefoonnummer en zie direct alles wat we weten.</p>
          </div>
        </div>

        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-orange-300" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Straat, postcode, naam of telefoon…" enterKeyHint="search"
            className="h-14 w-full rounded-2xl border border-white/15 bg-black/30 pl-12 pr-12 text-base font-semibold text-white placeholder:font-normal placeholder:text-white/40 outline-none transition focus:border-orange-400/70 focus:bg-black/40 focus:ring-4 focus:ring-orange-500/20" />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Wissen" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>}
        </div>

        {q.trim().length < 2 ? (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-white/45">Probeer:</span>
            {voorbeelden.map((v) => <button key={v} type="button" onClick={() => setQ(v)} className="rounded-full bg-white/10 px-3 py-1 font-semibold text-white/80 hover:bg-white/20">{v}</button>)}
          </div>
        ) : (
          <div className="mt-4 text-xs font-semibold uppercase tracking-widest text-orange-300/80">{treffers.length === 0 ? "Niets gevonden" : `${treffers.length} ${treffers.length === 1 ? "adres" : "adressen"}`}</div>
        )}

        {treffers.length > 0 && (
          <div className="mt-3 space-y-2">
            {treffers.map((a, i) => (
              <button key={`${a.straat}-${a.nr}-${a.postcode}-${i}`} type="button" onClick={() => onAdres(a)} style={{ ["--i" as string]: Math.min(i, 8) }}
                className="op-in group flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 text-left transition hover:border-orange-300/40 hover:bg-black/35">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300"><MapPin className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{a.straat} {a.nr}</span>
                  <span className="block truncate text-xs text-white/55">{[a.postcode, schoon(a.plaats)].filter(Boolean).join(" · ")}</span>
                  <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                    <span className={`inline-flex items-center gap-1 ${a.naam.length ? "text-white/80" : "text-white/40"}`}><UserIcon className="h-3 w-3" />{a.naam[0] ?? "Geen naam bekend"}</span>
                    {a.tel[0] && <span className="inline-flex items-center gap-1 font-semibold text-orange-200"><Phone className="h-3 w-3" />{a.tel[0]}</span>}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/30 transition group-hover:translate-x-0.5 group-hover:text-orange-300" />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
