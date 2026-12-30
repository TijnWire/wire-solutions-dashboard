import { useEffect, useMemo, useRef, useState } from "react";
import { MessageCircleQuestion, Send, Search } from "lucide-react";
import type { KennisArtikel } from "../lib/types";

// "Vraag het": een chatvenster in het donkere thema van Mijn werk. Je typt een vraag (of tikt een
// voorbeeld aan) en het antwoord komt uit de veelgestelde vragen — het artikel dat het best past.
// Alles gebeurt in de app zelf: er gaat niets naar buiten.

type Bericht = { id: number; van: "ik" | "app"; tekst: string; titel?: string };

const STOP = new Set("de het een en of ik je jij u wat wie waar wanneer hoe moet mag kan is zijn bij van voor met op in aan als dan nog geen niet wel er dit dat die om te tot naar ook maar heb hebt heeft doe doet".split(" "));
const woorden = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));

function besteAntwoord(vraag: string, kennis: KennisArtikel[]): KennisArtikel | null {
  const q = woorden(vraag);
  if (!q.length) return null;
  let beste: KennisArtikel | null = null;
  let score = 0;
  for (const k of kennis) {
    const titel = woorden(k.titel);
    const rest = woorden(`${k.inhoud} ${k.categorie}`);
    let s = 0;
    for (const w of q) {
      // Ook halve woorden tellen mee ("meterkas" vindt "meterkast").
      if (titel.some((t) => t === w)) s += 3;
      else if (titel.some((t) => t.startsWith(w) || w.startsWith(t))) s += 2;
      if (rest.some((t) => t === w)) s += 1;
      else if (rest.some((t) => t.length > 3 && (t.startsWith(w) || w.startsWith(t)))) s += 0.5;
    }
    if (s > score) { score = s; beste = k; }
  }
  return score >= 2 ? beste : null;
}

export function VraagHet({ kennis }: { kennis: KennisArtikel[] }) {
  const [tekst, setTekst] = useState("");
  const [berichten, setBerichten] = useState<Bericht[]>([]);
  const [typt, setTypt] = useState(false);
  const volgnr = useRef(0);
  const lijst = useRef<HTMLDivElement>(null);

  // Drie voorbeeldvragen uit de kennisbank zelf, zodat je ziet wat je kunt vragen.
  const voorbeelden = useMemo(() => kennis.slice(0, 3).map((k) => k.titel), [kennis]);

  useEffect(() => { lijst.current?.scrollTo({ top: lijst.current.scrollHeight, behavior: "smooth" }); }, [berichten, typt]);

  const vraag = (v: string) => {
    const t = v.trim();
    if (!t || typt) return;
    setBerichten((b) => [...b, { id: ++volgnr.current, van: "ik", tekst: t }]);
    setTekst("");
    setTypt(true);
    const a = besteAntwoord(t, kennis);
    window.setTimeout(() => {
      setBerichten((b) => [...b, a
        ? { id: ++volgnr.current, van: "app", titel: a.titel, tekst: a.inhoud }
        : { id: ++volgnr.current, van: "app", tekst: "Daar heb ik nog geen antwoord op. Probeer het met andere woorden, of vraag het even aan je leidinggevende." }]);
      setTypt(false);
    }, 1100 + Math.min(900, (a?.inhoud.length ?? 40) * 4));
  };

  return (
    <div className="mw-paneel overflow-hidden rounded-2xl border border-white/10 text-white lg:grid lg:grid-cols-[17rem_1fr] lg:items-stretch">
      {/* Bovenste deel: gloeilamp met vraagtekens die erin worden gezogen (30-12-2026, v2). Op desktop links, gesprek rechts. */}
      <div className="flex items-center gap-3 px-4 pb-3 pt-4 sm:px-5 lg:flex-col lg:justify-center lg:gap-5 lg:border-r lg:border-white/10 lg:p-6 lg:text-center">
        <div key={berichten.filter((x) => x.van === "app").length} className={`vh-lamp shrink-0 ${typt ? "vh-denkt" : berichten.some((x) => x.van === "app") ? "vh-aha" : ""}`} aria-hidden="true">
          <svg viewBox="0 0 120 116">
            <defs>
              <radialGradient id="vh-gloed-g"><stop offset="0" stopColor="#fdba74" stopOpacity=".9" /><stop offset=".45" stopColor="#fb923c" stopOpacity=".35" /><stop offset="1" stopColor="#fb923c" stopOpacity="0" /></radialGradient>
              <linearGradient id="vh-glas-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff7ed" stopOpacity=".55" /><stop offset="1" stopColor="#fed7aa" stopOpacity=".12" /></linearGradient>
            </defs>
            <circle className="gloed" cx="60" cy="46" r="46" fill="url(#vh-gloed-g)" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((h) => (
              <line key={h} className="straal" x1="60" y1="6" x2="60" y2="0" stroke="#fdba74" strokeWidth="3" strokeLinecap="round" transform={`rotate(${h} 60 46)`} />
            ))}
            <g className="glas">
              <path d="M60 14c-17.7 0-32 13.6-32 30.6 0 10.6 5.6 17.4 10.6 22.7 3.6 3.8 5.4 7.6 5.4 11.7h32c0-4.1 1.8-7.9 5.4-11.7 5-5.3 10.6-12.1 10.6-22.7C92 27.6 77.7 14 60 14z" fill="url(#vh-glas-g)" stroke="#fdba74" strokeOpacity=".7" strokeWidth="2" />
              <path className="draad" d="M50 79V60l4-6 4 6 4-6 4 6 4-6v25" fill="none" stroke="#fb923c" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
              <path d="M40 34c2-6 7-10 13-12" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
              <rect x="43" y="82" width="34" height="6" rx="3" fill="#9a3412" />
              <rect x="45" y="89" width="30" height="6" rx="3" fill="#7c2d12" />
              <rect x="49" y="96" width="22" height="7" rx="3.5" fill="#431407" />
            </g>
            <text className="vt vt-l" x="14" y="104" fontSize="16" fontWeight="900" fill="#fdba74">?</text>
            <text className="vt vt-r" x="98" y="100" fontSize="13" fontWeight="900" fill="#fed7aa">?</text>
            <text className="vt vt-l" x="22" y="112" fontSize="11" fontWeight="900" fill="#fb923c">?</text>
            <text className="vt vt-r" x="92" y="112" fontSize="15" fontWeight="900" fill="#fdba74">?</text>
          </svg>
        </div>
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-lg font-bold leading-tight tracking-tight lg:justify-center lg:text-xl">
            <MessageCircleQuestion className="h-5 w-5 text-orange-300" /> Vraag het
          </h3>
          <p className="mt-1 text-xs leading-snug text-orange-50/60 lg:text-sm">Stel je vraag — het antwoord komt uit de veelgestelde vragen</p>
        </div>
      </div>

      <div className="flex flex-col px-4 pb-4 sm:px-5 lg:p-6">
        {/* Gesprek */}
        <div ref={lijst} className="flex max-h-[22rem] min-h-[9rem] flex-1 flex-col space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-black/25 p-3 sm:p-4 lg:min-h-[12rem]">
          {berichten.length === 0 && !typt && (
            <div className="my-auto space-y-2 py-2">
              <p className="text-center text-xs text-orange-50/50">Bijvoorbeeld:</p>
              <div className="flex flex-wrap justify-center gap-2">
                {voorbeelden.map((v) => (
                  <button key={v} type="button" onClick={() => vraag(v)}
                    className="rounded-full border border-orange-300/25 bg-orange-400/10 px-3 py-1.5 text-xs font-semibold text-orange-100 hover:bg-orange-400/20">{v}</button>
                ))}
              </div>
            </div>
          )}
          {berichten.map((b) => (
            <div key={b.id} className={`vh-bericht-in flex ${b.van === "ik" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${b.van === "ik"
                ? "rounded-br-md bg-orange-50 font-semibold text-[#2a1505]"
                : "rounded-bl-md border border-white/10 bg-[#1f0f04] text-orange-50/90"}`}>
                {b.titel && <div className="mb-1 text-xs font-bold text-orange-300">{b.titel}</div>}
                <div className="whitespace-pre-wrap break-words">{b.tekst}</div>
              </div>
            </div>
          ))}
          {typt && (
            // Typwolkje (29-12-2026): drie golvende puntjes in een tekstballon, zoals in een chat-app.
            <div className="vh-bericht-in flex items-end gap-2" aria-live="polite" aria-label="Antwoord wordt getypt">
              <span className="mb-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/90 text-[10px] font-bold text-white">W</span>
              <div>
                <div className="vh-typwolk relative flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-white/10 bg-[#1f0f04] px-4 py-3.5">
                  {[0, 1, 2].map((i) => <span key={i} className="vh-typpunt h-2 w-2 rounded-full bg-orange-200" style={{ animationDelay: `${i * 0.18}s` }} />)}
                </div>
                <div className="mt-1 pl-1 text-[10px] text-orange-50/40">aan het typen…</div>
              </div>
            </div>
          )}
        </div>

        {/* Invoer */}
        <form onSubmit={(e) => { e.preventDefault(); vraag(tekst); }} className="mt-3 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-orange-50/40" />
            <input value={tekst} onChange={(e) => setTekst(e.target.value)} placeholder="Stel een vraag, bijv. hond"
              className="w-full rounded-full border border-white/15 bg-white/[0.06] py-3 pl-11 pr-4 text-base text-white outline-none placeholder:text-orange-50/40 focus:border-orange-300/50 focus:ring-2 focus:ring-orange-400/20" />
          </div>
          <button type="submit" disabled={!tekst.trim() || typt} aria-label="Vraag versturen"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-orange-500 text-white shadow-lg shadow-orange-900/40 hover:bg-orange-400 disabled:opacity-40">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
