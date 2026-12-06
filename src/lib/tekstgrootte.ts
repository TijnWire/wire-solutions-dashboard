// Tekstgrootte per gebruiker (en per apparaat) — voor wie minder goed ziet.
// Alle Tailwind-maten zijn in rem, dus één schaal op <html> vergroot tekst, knoppen en afstanden samen.
export type Tekstgrootte = "normaal" | "groot" | "extra";
export const TEKSTGROOTTES: { key: Tekstgrootte; label: string; schaal: number; voorbeeld: string }[] = [
  { key: "normaal", label: "Normaal", schaal: 1, voorbeeld: "Aa" },
  { key: "groot", label: "Groot", schaal: 1.15, voorbeeld: "Aa" },
  { key: "extra", label: "Extra groot", schaal: 1.3, voorbeeld: "Aa" },
];
const sleutel = (userId?: string) => `wire.tekstgrootte.${userId ?? "laatst"}`;

export function leesTekstgrootte(userId?: string): Tekstgrootte {
  try {
    const v = localStorage.getItem(sleutel(userId)) ?? localStorage.getItem(sleutel());
    return v === "groot" || v === "extra" ? v : "normaal";
  } catch { return "normaal"; }
}

export function pasTekstgrootteToe(g: Tekstgrootte) {
  const schaal = TEKSTGROOTTES.find((t) => t.key === g)?.schaal ?? 1;
  document.documentElement.style.setProperty("--tekstschaal", String(schaal));
}

export function zetTekstgrootte(userId: string | undefined, g: Tekstgrootte) {
  try {
    localStorage.setItem(sleutel(userId), g);
    localStorage.setItem(sleutel(), g); // ook vóór het inloggen al toepassen
  } catch { /* opslag vol of geblokkeerd */ }
  pasTekstgrootteToe(g);
}
