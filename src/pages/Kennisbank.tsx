import { useState } from "react";
import { NieuwKnop } from "../components/GroteKnop";
import { Search, Plus, Pencil, Trash2, ChevronDown, BookOpen, ArrowLeft } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card, Bevestig } from "../components/ui";
import type { KennisArtikel } from "../lib/types";
import { VraagHet } from "../components/VraagHet";

const veld = "w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const labelCls = "mb-1 block text-xs font-semibold text-ink-600";

function ArtikelForm({ bestaande, categorieën, onKlaar }: { bestaande?: KennisArtikel; categorieën: string[]; onKlaar: () => void }) {
  const { addKennis, updateKennis } = useApp();
  const [titel, setTitel] = useState(bestaande?.titel ?? "");
  const [categorie, setCategorie] = useState(bestaande?.categorie ?? categorieën[0] ?? "Veelgestelde vragen");
  const [inhoud, setInhoud] = useState(bestaande?.inhoud ?? "");

  const opslaan = () => {
    if (!titel.trim() || !inhoud.trim()) return;
    if (bestaande) updateKennis(bestaande.id, { titel: titel.trim(), categorie: categorie.trim(), inhoud: inhoud.trim() });
    else addKennis({ titel: titel.trim(), categorie: categorie.trim() || "Overig", inhoud: inhoud.trim() });
    onKlaar();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <button type="button" onClick={onKlaar} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
        <ArrowLeft className="h-4 w-4" /> Terug
      </button>
      <h2 className="text-xl font-bold text-ink-900">{bestaande ? "Artikel bewerken" : "Nieuw artikel"}</h2>
      <Card className="space-y-4 p-5">
        <div>
          <label className={labelCls}>Titel / vraag</label>
          <input value={titel} onChange={(e) => setTitel(e.target.value)} placeholder="bijv. Moet de klant thuis zijn?" className={veld} />
        </div>
        <div>
          <label className={labelCls}>Categorie</label>
          <input list="kb-cats" value={categorie} onChange={(e) => setCategorie(e.target.value)} placeholder="Kies of typ een categorie" className={veld} />
          <datalist id="kb-cats">{categorieën.map((c) => (<option key={c} value={c} />))}</datalist>
        </div>
        <div>
          <label className={labelCls}>Antwoord / instructie</label>
          <textarea value={inhoud} onChange={(e) => setInhoud(e.target.value)} rows={6} placeholder="Schrijf hier het antwoord of de werkinstructie…" className={veld + " resize-none"} />
        </div>
      </Card>
      <button type="button" onClick={opslaan} disabled={!titel.trim() || !inhoud.trim()} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40">
        <Plus className="h-4 w-4" /> Opslaan
      </button>
    </div>
  );
}

export function Kennisbank() {
  const { kennis, currentUser, deleteKennis } = useApp();
  const [zoek, setZoek] = useState("");
  const [categorie, setCategorie] = useState("Alle");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [modus, setModus] = useState<"lijst" | "formulier">("lijst");
  const [bewerk, setBewerk] = useState<KennisArtikel | undefined>(undefined);
  const [verwijder, setVerwijder] = useState<KennisArtikel | null>(null);

  if (!currentUser) return null;
  // Alleen Tijn en Roxanne voegen artikelen toe, bewerken of verwijderen ze (14-12-2026).
  const isLeiding = currentUser.id === "u-tijn" || currentUser.id === "u-roxanne";
  const categorieën = [...new Set(kennis.flatMap((k) => [k.categorie, ...(k.ookIn ?? [])]))];

  if (modus === "formulier") return <ArtikelForm bestaande={bewerk} categorieën={categorieën} onKlaar={() => setModus("lijst")} />;

  const q = zoek.trim().toLowerCase();
  const gefilterd = kennis.filter((k) => {
    if (categorie !== "Alle" && k.categorie !== categorie && !(k.ookIn ?? []).includes(categorie)) return false;
    if (!q) return true;
    return (k.titel + " " + k.inhoud + " " + k.categorie).toLowerCase().includes(q);
  });

  const toggle = (id: string) => setOpen((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-brand-50 p-2 text-brand-600"><BookOpen className="h-5 w-5" /></div>
          <div>
            <h2 className="text-xl font-bold text-ink-900">Veelgestelde vragen</h2>
            <p className="text-sm text-ink-500">Antwoorden op standaardvragen en werkinstructies voor in het veld.</p>
          </div>
        </div>
        {isLeiding && (
          <NieuwKnop titel="Nieuw artikel" sub="kennisbank" onClick={() => { setBewerk(undefined); setModus("formulier"); }} className="min-w-[200px]" />
        )}
      </div>

      {/* Chat: vraag stellen, antwoord uit de veelgestelde vragen */}
      {kennis.length > 0 && <VraagHet kennis={kennis} />}

      {/* Vragen + antwoorden: zelfde donkere thema als "Vraag het" (14-12-2026). */}
      <div className="mw-paneel space-y-4 rounded-2xl border border-white/10 p-4 text-white sm:p-5">
        {/* Zoeken */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-orange-50/40" />
          <input
            value={zoek}
            onChange={(e) => setZoek(e.target.value)}
            placeholder="Zoek een vraag of onderwerp… (bijv. 'thuis', 'hond', 'meterkast')"
            className="w-full rounded-full border border-white/15 bg-white/[0.06] py-3.5 pl-12 pr-4 text-base text-white outline-none placeholder:text-orange-50/40 focus:border-orange-300/50 focus:ring-2 focus:ring-orange-400/20"
          />
        </div>

        {/* Categorie-filter */}
        <div className="flex flex-wrap gap-2">
          {["Alle", ...categorieën].map((c) => (
            <button key={c} type="button" onClick={() => setCategorie(c)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${categorie === c ? "bg-orange-500 text-white shadow-lg shadow-orange-900/40" : "border border-orange-300/25 bg-orange-400/10 text-orange-100 hover:bg-orange-400/20"}`}>{c}</button>
          ))}
        </div>

        {/* Artikelen */}
        {gefilterd.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-black/25 p-10 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-orange-200/40" />
            <p className="mt-3 text-sm text-orange-50/60">{q ? "Niets gevonden. Probeer een ander woord." : "Nog geen artikelen in deze categorie."}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {gefilterd.map((k) => {
              const uit = open.has(k.id);
              return (
                <div key={k.id} className={`overflow-hidden rounded-2xl border transition ${uit ? "border-orange-300/30 bg-black/30" : "border-white/10 bg-black/20 hover:border-white/20"}`}>
                  <div className="flex items-center gap-3 p-4">
                    <button type="button" onClick={() => toggle(k.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <ChevronDown className={`h-5 w-5 shrink-0 text-orange-200/70 transition-transform ${uit ? "rotate-180" : ""}`} />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{k.titel}</div>
                        <span className="text-xs text-orange-200/60">{[k.categorie, ...(k.ookIn ?? [])].join(" · ")}</span>
                      </div>
                    </button>
                    {isLeiding && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => { setBewerk(k); setModus("formulier"); }} className="rounded-lg p-2 text-orange-50/50 hover:bg-white/10 hover:text-white" title="Bewerken"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => setVerwijder(k)} className="rounded-lg p-2 text-red-300/70 hover:bg-red-500/15 hover:text-red-300" title="Verwijderen"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    )}
                  </div>
                  {uit && (
                    <div className="px-4 pb-4 sm:pl-12">
                      <div className="rounded-2xl rounded-tl-md border border-white/10 bg-[#1f0f04] px-4 py-3 text-sm leading-relaxed text-orange-50/90">
                        {k.inhoud.split("\n").map((r, i) => (<p key={i} className={i > 0 ? "mt-2" : ""}>{r}</p>))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Bevestig
        open={!!verwijder}
        titel="Artikel verwijderen"
        tekst={`Weet je het zeker dat je "${verwijder?.titel}" wilt verwijderen?`}
        onBevestig={() => { if (verwijder) deleteKennis(verwijder.id); setVerwijder(null); }}
        onAnnuleer={() => setVerwijder(null)}
      />
    </div>
  );
}
