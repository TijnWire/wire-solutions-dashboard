import { useEffect, useRef, useState } from "react";

// Getal dat bij het openen van 0 naar de eindwaarde optelt (ease-out). Respecteert "minder beweging".
export function Teller({ waarde, duur = 1200, opmaak = (n: number) => Math.round(n).toLocaleString("nl-NL") }: { waarde: number; duur?: number; opmaak?: (n: number) => string }) {
  const [n, setN] = useState(0);
  const van = useRef(0);
  useEffect(() => {
    const stil = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (stil) { setN(waarde); van.current = waarde; return; }
    const start = performance.now(); const begin = van.current;
    let raf = 0;
    const stap = (t: number) => {
      const p = Math.min(1, (t - start) / duur);
      const e = 1 - Math.pow(1 - p, 3);
      const v = begin + (waarde - begin) * e;
      setN(v); van.current = v;
      if (p < 1) raf = requestAnimationFrame(stap);
    };
    raf = requestAnimationFrame(stap);
    return () => cancelAnimationFrame(raf);
  }, [waarde, duur]);
  return <span className="tabular-nums">{opmaak(n)}</span>;
}
