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
      {/* Bovenste deel: 3D-kubus met vraagtekens (25-12-2026). Op desktop links, gesprek rechts. */}
      <div className="flex items-center gap-4 px-4 pb-3 pt-4 sm:px-5 lg:flex-col lg:justify-center lg:gap-5 lg:border-r lg:border-white/10 lg:p-6 lg:text-center">
        <div className="vh-scene relative mx-2 mt-2 shrink-0 lg:m-0" aria-hidden="true">
          <div className="vh-zweef relative">
            <span className="vh-gloed" />
            <div className="vh-kubus">
              {["?", "?", "?", "?", "?", "?"].map((t, i) => <span key={i} className="vh-vlak">{t}</span>)}
            </div>
          </div>
          <div className="vh-schaduw" />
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
