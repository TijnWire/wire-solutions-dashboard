// Iconen voor de Instagram-posts: lucide-lijntekeningen in WIRE-oranje, als <img> voor het canvas.
import { renderToStaticMarkup } from "react-dom/server";
import { BadgeCheck, Building2, CalendarCheck, CalendarClock, ClipboardCheck, Flame, HardHat, HeartHandshake, LayoutDashboard, Mail, Quote, Send, Shovel, Smartphone, Zap, type LucideIcon } from "lucide-react";
import { MERK } from "./instagram";

const ICONEN: Record<string, LucideIcon> = {
  brieven: Mail, schouw: CalendarCheck, bodem: Shovel, gas: Flame, saneren: Building2, voorschouw: ClipboardCheck, cover: HardHat,
  verzetten: CalendarClock, herkennen: BadgeCheck, waarom: Zap, bieden: HeartHandshake, solliciteren: Send, dashboard: LayoutDashboard, digitaal: Smartphone, uitspraak: Quote,
};

// Per icoon twee kleuren: oranje (standaard) en donker ("<naam>:donker", voor het oranje thema).
export function laadIconen(): Promise<Record<string, HTMLImageElement>> {
  const varianten = Object.entries(ICONEN).flatMap(([k, I]) => [[k, I, MERK.oranje] as const, [`${k}:donker`, I, MERK.diep] as const]);
  return Promise.all(varianten.map(([k, Icoon, kleur]) => new Promise<[string, HTMLImageElement]>((ok) => {
    const svg = renderToStaticMarkup(<Icoon size={512} color={kleur} strokeWidth={1.6} />).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const img = new Image();
    img.onload = () => ok([k, img]); img.onerror = () => ok([k, img]);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }))).then(Object.fromEntries);
}
