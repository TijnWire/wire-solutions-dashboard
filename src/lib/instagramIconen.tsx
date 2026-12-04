// Iconen voor de Instagram-posts: lucide-lijntekeningen in WIRE-oranje, als <img> voor het canvas.
import { renderToStaticMarkup } from "react-dom/server";
import { Building2, CalendarCheck, ClipboardCheck, Flame, HardHat, Mail, Shovel, type LucideIcon } from "lucide-react";
import { MERK } from "./instagram";

const ICONEN: Record<string, LucideIcon> = {
  brieven: Mail, schouw: CalendarCheck, bodem: Shovel, gas: Flame, saneren: Building2, voorschouw: ClipboardCheck, cover: HardHat,
};

export function laadIconen(): Promise<Record<string, HTMLImageElement>> {
  return Promise.all(Object.entries(ICONEN).map(([k, Icoon]) => new Promise<[string, HTMLImageElement]>((ok) => {
    const svg = renderToStaticMarkup(<Icoon size={512} color={MERK.oranje} strokeWidth={1.6} />).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const img = new Image();
    img.onload = () => ok([k, img]); img.onerror = () => ok([k, img]);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }))).then(Object.fromEntries);
}
