import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Search } from "lucide-react";

export type KeuzeOptie = {
  waarde: string;
  label: string;
  kleur?: string;       // klasse voor het bolletje, bv. "bg-green-500"
  // Klasse voor de tekst zelf, bv. "text-green-700". Bij een statuslijst leest een gekleurde regel
  // sneller dan een rij grijze regels met een bolletje ervoor: je ziet de kleur al vóór je het woord
  // hebt gelezen. Alleen zetten waar kleur ook echt betekenis heeft.
  tekstKleur?: string;
  sublabel?: string;    // tweede regel onder het label (grijs, kleiner) — bv. de datumreeks van een week
  badge?: { tekst: string; tone?: "brand" | "green" | "slate" | "amber" }; // klein label rechts, bv. "640 u" of "leeg"
};

const BADGE_TONE: Record<string, string> = {
  brand: "bg-brand-100 text-brand-700",
  green: "bg-green-100 text-green-700",
  slate: "bg-ink-100 text-ink-500",
  amber: "bg-amber-100 text-amber-700",
};

// Afgeronde keuzelijst die de native <select> vervangt. Het menu wordt via een portal getoond
// (position: fixed) zodat het nooit wordt afgeknipt door een overflow-hidden kaart, en het is
// even breed als de knop. Bij veel opties verschijnt bovenaan automatisch een zoekveld.
export function Keuze({ value, onChange, opties, placeholder = "Kies…", disabled = false, className = "", title, size = "md", altijdZoeken = false, knopLabel, menuMin }: {
  value: string;
  onChange: (waarde: string) => void;
  opties: KeuzeOptie[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
  size?: "sm" | "md" | "rij"; // "rij" = exact even hoog als de invoervelden in een tabelrij (34px)
  altijdZoeken?: boolean; // toon het zoekveld ook bij een kortere lijst (handig voor projecten/klanten)
  knopLabel?: string; // korter label voor óp de knop; de lijst blijft de volledige labels tonen
  menuMin?: number; // minimale menubreedte in px — voor een smalle knop met lange regels in de lijst
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [zoek, setZoek] = useState("");
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const zoekRef = useRef<HTMLInputElement | null>(null);
  // Zoekveld verschijnt automatisch zodra de lijst lang wordt (of altijd, als daarom gevraagd wordt).
  const zoekbaar = altijdZoeken ? opties.length > 3 : opties.length > 7;
  const hoogte = zoekbaar ? 332 : 288; // px — voor plaatsing boven/onder

  const openen = () => {
    setZoek("");
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      let top = r.bottom + 4;
      if (top + hoogte > window.innerHeight - 8) top = Math.max(8, r.top - hoogte - 4);
      // Het menu is normaal even breed als de knop. Bij een smalle knop met lange regels zou dat de
      // tekst afknippen; menuMin geeft dan een ondergrens, en we schuiven 'm terug het scherm in.
      const breedte = Math.max(r.width, menuMin ?? 0);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - breedte - 8));
      setPos({ top, left, width: breedte });
    }
    setOpen(true);
  };
  useEffect(() => {
    if (!open) return;
    if (zoekbaar) setTimeout(() => zoekRef.current?.focus(), 0); // direct kunnen typen
    const buiten = (e: MouseEvent) => { if (btnRef.current?.contains(e.target as Node) || popRef.current?.contains(e.target as Node)) return; setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    // Sluiten bij scrollen van de achtergrond (anders staat het menu op de verkeerde plek),
    // maar NIET als je in de lijst zelf naar beneden scrollt.
    // Op de telefoon schuift het toetsenbord omhoog zodra je in het zoekveld tikt: dat geeft een resize en
    // een scroll. Dan het menu NIET sluiten (anders kon je niet zoeken, 16-12-2026), maar boven het toetsenbord houden.
    const typt = () => !!zoekRef.current && document.activeElement === zoekRef.current;
    const bijScroll = (e: Event) => { if (popRef.current?.contains(e.target as Node) || typt()) return; setOpen(false); };
    const bijResize = () => {
      if (!typt()) { setOpen(false); return; }
      const vv = window.visualViewport;
      const r = btnRef.current?.getBoundingClientRect();
      if (!vv || !r) return;
      const zicht = vv.height + vv.offsetTop;
      setPos((p) => p && { ...p, top: Math.max(8 + vv.offsetTop, Math.min(r.bottom + 4, zicht - Math.min(hoogte, vv.height - 16) - 8)) });
    };
    document.addEventListener("mousedown", buiten);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", bijScroll, true);
    window.addEventListener("resize", bijResize);
    window.visualViewport?.addEventListener("resize", bijResize);
    return () => {
      document.removeEventListener("mousedown", buiten);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", bijScroll, true);
      window.removeEventListener("resize", bijResize);
      window.visualViewport?.removeEventListener("resize", bijResize);
    };
  }, [open, zoekbaar, hoogte]);

  const huidig = opties.find((o) => o.waarde === value);
  const kies = (w: string) => { onChange(w); setOpen(false); };
  const gefilterd = zoekbaar && zoek.trim()
    ? opties.filter((o) => o.label.toLowerCase().includes(zoek.trim().toLowerCase()))
    : opties;
  const maat = size === "sm" ? "px-2 py-1 text-xs" : size === "rij" ? "px-2.5 py-1.5 text-sm" : "px-3 py-2 text-sm";
  const basis = `flex w-full items-center justify-between gap-1.5 rounded-lg border border-ink-200 bg-white ${maat} text-ink-800 outline-none transition-colors hover:border-ink-300 focus:border-brand-400 focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400`;

  return (
    <>
      <button ref={btnRef} type="button" disabled={disabled} title={title} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? setOpen(false) : openen())} className={`${basis} ${className}`}>
        <span className={`flex min-w-0 flex-1 items-center gap-2 truncate ${huidig ? "" : "text-ink-400"}`}>
          {huidig?.kleur && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${huidig.kleur}`} />}
          <span className="truncate">{huidig ? (knopLabel ?? huidig.label) : placeholder}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && pos && createPortal(
        <div ref={popRef} style={{ position: "fixed", top: pos.top, left: pos.left, width: pos.width }} className="z-[60] overflow-hidden rounded-xl border border-ink-200 bg-white shadow-cardhover">
          {zoekbaar && (
            <div className="flex items-center gap-1.5 border-b border-ink-100 px-2.5 py-2">
              <Search className="h-4 w-4 shrink-0 text-ink-400" />
              <input
                ref={zoekRef}
                value={zoek}
                onChange={(e) => setZoek(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && gefilterd[0]) { e.preventDefault(); kies(gefilterd[0].waarde); } }}
                placeholder="Zoeken…"
                className="w-full bg-transparent text-sm text-ink-800 outline-none placeholder:text-ink-400"
              />
            </div>
          )}
          <div className="max-h-80 overflow-auto p-1.5">
            {gefilterd.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-ink-400">Niets gevonden</div>
            ) : (
              gefilterd.map((o) => {
                const actief = o.waarde === value;
                const heeftSub = !!o.sublabel;
                return (
                  <button
                    key={o.waarde || "__leeg"}
                    type="button"
                    // Bij een lange lijst begin je bij wat nu gekozen is, in plaats van bovenaan.
                    ref={actief ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                    onClick={() => kies(o.waarde)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 ${heeftSub ? "py-2" : "py-2"} text-left outline-none transition-colors focus-visible:bg-ink-50 ${
                      actief ? "bg-brand-50 ring-1 ring-inset ring-brand-200" : "hover:bg-ink-50"}`}
                  >
                    {o.kleur && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${o.kleur}`} />}
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-semibold ${o.tekstKleur ?? (actief ? "text-brand-700" : "text-ink-800")}`}>{o.label}</span>
                      {heeftSub && <span className={`block truncate text-xs ${actief ? "text-brand-600/80" : "text-ink-400"}`}>{o.sublabel}</span>}
                    </span>
                    {o.badge && (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${BADGE_TONE[o.badge.tone ?? "slate"]}`}>{o.badge.tekst}</span>
                    )}
                    {actief && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
