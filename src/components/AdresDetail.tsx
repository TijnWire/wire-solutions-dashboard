import { useEffect } from "react";
import { ArrowRight, CalendarClock, MapPin, Phone, User as UserIcon, X } from "lucide-react";
import type { AdresBron, AdresRegel } from "../lib/zoeken";
import type { Schouwafspraak } from "../lib/types";

// Adresvenster vanuit de zoekbalk (14-12-2026): alles wat de app van één adres weet — bewoner(s),
// telefoon, postcode/plaats, geplande afspraken en in welke onderdelen het adres voorkomt.
const sleutel = (straat: string, nr: string) => `${straat.trim().toLowerCase()}|${String(nr).toLowerCase().replace(/[\s-]+/g, "")}`;
const dagLang = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });

export function AdresDetail({ adres, afspraken, onSluit, onOpen }: {
  adres: AdresRegel;
  afspraken: Schouwafspraak[];
  onSluit: () => void;
  onOpen: (b: AdresBron) => void;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onSluit(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onSluit]);

  const k = sleutel(adres.straat, adres.nr);
  const gepland = afspraken
    .filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && a.datum && sleutel(a.straat, a.huisnummer) === k)
    .sort((a, b) => `${a.datum}${a.tijd}`.localeCompare(`${b.datum}${b.tijd}`));
  const kaart = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${adres.straat} ${adres.nr} ${adres.postcode} ${adres.plaats.replace(/\s*\(\d+\).*$/, "")}`.trim())}`;

  return (
    <div className="fixed inset-x-0 top-0 z-[60] flex h-full items-end justify-center bg-black/50 supports-[height:100lvh]:h-[100lvh] sm:items-center sm:p-6" onClick={onSluit}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Adres ${adres.straat} ${adres.nr}`}
        className="mw-paneel max-h-[92%] w-full overflow-y-auto rounded-t-3xl border border-white/10 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-white shadow-2xl sm:max-w-lg sm:rounded-3xl sm:pb-5">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-orange-300/30 bg-gradient-to-br from-orange-400/25 to-orange-400/5 text-orange-200"><MapPin className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-lg font-bold leading-tight">{adres.straat} {adres.nr}</h2>
            <p className="text-sm text-orange-50/60">{[adres.postcode, adres.plaats].filter(Boolean).join(" · ") || "Plaats onbekend"}</p>
          </div>
          <button type="button" onClick={onSluit} className="rounded-lg p-2 text-orange-50/60 hover:bg-white/10 hover:text-white" aria-label="Sluiten"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
            <UserIcon className="h-4 w-4 shrink-0 text-orange-200/70" />
            <span className="min-w-0 break-words text-sm">{adres.naam.join(" / ") || <span className="text-orange-50/50">Geen naam bekend</span>}</span>
          </div>
          {adres.tel.length ? adres.tel.map((t) => (
            <a key={t} href={`tel:${t.replace(/[^\d+]/g, "")}`} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 hover:border-orange-300/40">
              <Phone className="h-4 w-4 shrink-0 text-orange-300" />
              <span className="text-sm font-semibold text-orange-200">{t}</span>
              <span className="ml-auto text-xs text-orange-50/50">Bellen</span>
            </a>
          )) : (
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3">
              <Phone className="h-4 w-4 shrink-0 text-orange-200/70" /><span className="text-sm text-orange-50/50">Geen nummer</span>
            </div>
          )}
          <a href={kaart} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 hover:border-orange-300/40">
            <MapPin className="h-4 w-4 shrink-0 text-orange-300" /><span className="text-sm font-semibold text-orange-200">Open in Google Maps</span>
          </a>
        </div>

        {gepland.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-orange-200/70">Afspraken</div>
            <div className="space-y-2">
              {gepland.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#1f0f04] px-4 py-3">
                  <CalendarClock className="h-4 w-4 shrink-0 text-orange-300" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold capitalize">{dagLang(a.datum)} · {a.tijd}</div>
                    <div className="truncate text-xs text-orange-50/60">{a.soort === "bodem" ? "Bodemonderzoek" : "Schouwafspraak"} · {a.plaats} · {a.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-widest text-orange-200/70">Komt voor in</div>
          <div className="space-y-2">
            {adres.bronnen.map((b) => (
              <button key={b.label} type="button" onClick={() => onOpen(b)} className="flex w-full items-center gap-3 rounded-2xl border border-orange-300/25 bg-orange-400/10 px-4 py-3 text-left text-sm font-semibold text-orange-100 hover:bg-orange-400/20">
                <span className="flex-1">{b.label}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
