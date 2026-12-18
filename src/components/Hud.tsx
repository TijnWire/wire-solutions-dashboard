// Bouwstenen voor de HUD-stijl (18-12-2026): sectiekop, voortgangsring en gesegmenteerde balk.
import type { ReactNode } from "react";

// Sectiekop: genummerd label met haarlijn, bv. "01 — OPERATIES".
export function HudKop({ nr, titel, rechts, licht = false }: { nr: string; titel: string; rechts?: ReactNode; licht?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-1">
      <span className={`hud-mono text-[11px] font-bold ${licht ? "text-orange-300" : "text-brand-600"}`}>{nr}</span>
      <h2 className={`whitespace-nowrap text-[11px] font-bold uppercase tracking-[.2em] ${licht ? "text-white/80" : "text-ink-600"}`}>{titel}</h2>
      <span className={`h-px flex-1 ${licht ? "bg-gradient-to-r from-orange-400/40 to-transparent" : "bg-gradient-to-r from-brand-300/70 to-transparent"}`} />
      {rechts}
    </div>
  );
}

// Voortgangsring met maatstreepjes; het midden is vrij voor een getal.
export function HudRing({ pct, maat = 64, dikte = 5, kleur = "#fb923c", children }: { pct: number; maat?: number; dikte?: number; kleur?: string; children?: ReactNode }) {
  const r = (maat - dikte) / 2 - 3;
  const omtrek = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative shrink-0" style={{ width: maat, height: maat }}>
      <svg viewBox={`0 0 ${maat} ${maat}`} className="absolute inset-0 -rotate-90">
        <circle cx={maat / 2} cy={maat / 2} r={maat / 2 - 1} fill="none" stroke="rgba(253,186,116,.18)" strokeWidth="1" strokeDasharray="1 5" className="hud-draai" />
        <circle cx={maat / 2} cy={maat / 2} r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={dikte} />
        <circle cx={maat / 2} cy={maat / 2} r={r} fill="none" stroke={kleur} strokeWidth={dikte} strokeLinecap="round"
          strokeDasharray={omtrek} strokeDashoffset={omtrek * (1 - p / 100)} className="hud-ring-boog" style={{ filter: `drop-shadow(0 0 6px ${kleur})` }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

// Gesegmenteerde balk: n blokjes, het deel dat klaar is licht op.
export function HudSegmenten({ klaar, totaal, blokken = 24, groen = false, hoog = 6 }: { klaar: number; totaal: number; blokken?: number; groen?: boolean; hoog?: number }) {
  const aan = totaal ? Math.round((klaar / totaal) * blokken) : 0;
  return (
    <div className="hud-seg flex gap-[3px]" style={{ height: hoog }} role="progressbar" aria-valuenow={klaar} aria-valuemax={totaal}>
      {Array.from({ length: blokken }, (_, i) => <i key={i} className={i < aan ? (groen ? "groen" : "aan") : ""} />)}
    </div>
  );
}
