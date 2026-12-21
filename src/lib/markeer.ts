import { BlendMode, rgb, type PDFPage } from "pdf-lib";

// Gele markeerstift over een afgesproken regel op de checklist (21-12-2026). "Vermenigvuldigen" kleurt
// alleen het papier geel; zwarte letters blijven zwart, dus alles blijft goed leesbaar.
export function markeer(p: PDFPage, x0: number, y: number, x1: number, hoogte: number) {
  p.drawRectangle({ x: x0, y, width: x1 - x0, height: hoogte, color: rgb(1, 0.95, 0.45), opacity: 0.75, blendMode: BlendMode.Multiply });
}
