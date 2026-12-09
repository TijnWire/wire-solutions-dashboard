// Opmerkingen binnen een project: korte, belangrijke dingen die iedereen in het project moet weten
// ("sleutel ligt bij nr. 12", "hond op Kom Lekdijk 45", "parkeren alleen aan de dijkkant"). Iedereen kan
// iets plaatsen; vastgezette opmerkingen staan bovenaan. Wijzigen en verwijderen kan de schrijver zelf of de leiding.
import { useState } from "react";
import { Check, MessageSquareText, Pencil, Pin, PinOff, Send, Trash2, X } from "lucide-react";
import { useApp } from "../store/AppContext";
import { Card } from "./ui";
import type { ProjectOpmerking } from "../lib/types";

function wanneer(iso: string): string {
  const d = new Date(iso);
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return "zojuist";
  if (min < 60) return `${min} min geleden`;
  const vandaag = new Date().toDateString() === d.toDateString();
  const tijd = d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  if (vandaag) return `vandaag ${tijd}`;
  const gisteren = new Date(Date.now() - 86400000).toDateString() === d.toDateString();
  if (gisteren) return `gisteren ${tijd}`;
  return `${d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" })} ${tijd}`;
}

export function ProjectOpmerkingen({ opmerkingen, opslaan }: { opmerkingen: ProjectOpmerking[]; opslaan: (lijst: ProjectOpmerking[]) => void }) {
  const { currentUser, users } = useApp();
  const [tekst, setTekst] = useState("");
  const [bewerk, setBewerk] = useState<{ id: string; tekst: string } | null>(null);
  if (!currentUser) return null;
  const isLeiding = currentUser.rol === "eigenaar" || currentUser.rol === "beheer" || currentUser.rol === "hr";
  const naam = (id: string) => users.find((u) => u.id === id)?.naam ?? "Onbekend";
  const initialen = (id: string) => naam(id).split(" ").filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const lijst = [...opmerkingen].sort((a, b) => Number(!!b.vast) - Number(!!a.vast) || b.op.localeCompare(a.op));

  const plaats = () => {
    const t = tekst.trim();
    if (!t) return;
    opslaan([...opmerkingen, { id: `opm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, tekst: t, door: currentUser.id, op: new Date().toISOString() }]);
    setTekst("");
  };

  const bewaarBewerking = () => {
    if (!bewerk) return;
    const t = bewerk.tekst.trim();
    if (!t) return;
    const nu = new Date().toISOString();
    opslaan(opmerkingen.map((x) => (x.id === bewerk.id ? { ...x, tekst: t, bewerktOp: nu, bewerktDoor: currentUser.id } : x)));
    setBewerk(null);
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-ink-100 bg-amber-50/70 px-4 py-3">
        <MessageSquareText className="h-5 w-5 text-amber-600" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-ink-900">Opmerkingen</h3>
          <p className="text-xs text-ink-600">Belangrijk om te weten binnen dit project — voor iedereen zichtbaar.</p>
        </div>
        {opmerkingen.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{opmerkingen.length}</span>}
      </div>

      {/* Telefoon: tekstvak over de hele breedte met de knop eronder; breed scherm: naast elkaar */}
      <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-end">
        <textarea value={tekst} onChange={(e) => setTekst(e.target.value)} rows={3}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); plaats(); } }}
          placeholder="Bijv. sleutel ligt bij de buren op nr. 12"
          className="min-h-[4.75rem] w-full flex-1 resize-y rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 sm:min-h-[2.75rem]" />
        <button type="button" onClick={plaats} disabled={!tekst.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40">
          <Send className="h-4 w-4" /> Plaatsen
        </button>
      </div>

      {lijst.length > 0 && (
        <ul className="divide-y divide-ink-100 border-t border-ink-100">
          {lijst.map((o) => {
            const magWeg = isLeiding || o.door === currentUser.id;
            return (
              <li key={o.id} className={`flex gap-3 px-4 py-3 ${o.vast ? "bg-amber-50/50" : ""}`}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-900 text-[11px] font-bold text-white">{initialen(o.door)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                    <span className="font-semibold text-ink-800">{naam(o.door)}</span>
                    <span>{wanneer(o.op)}</span>
                    {o.vast && <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700"><Pin className="h-3 w-3" /> vastgezet</span>}
                    {o.bewerktOp && <span className="italic">bewerkt {wanneer(o.bewerktOp)}</span>}
                  </div>
                  {bewerk?.id === o.id ? (
                    <div className="mt-1.5 space-y-2">
                      <textarea value={bewerk.tekst} onChange={(e) => setBewerk({ id: o.id, tekst: e.target.value })} rows={3} autoFocus
                        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); bewaarBewerking(); } if (e.key === "Escape") setBewerk(null); }}
                        className="w-full resize-y rounded-xl border border-brand-300 px-3 py-2 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-brand-100" />
                      <div className="flex gap-2">
                        <button type="button" onClick={bewaarBewerking} disabled={!bewerk.tekst.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"><Check className="h-3.5 w-3.5" /> Opslaan</button>
                        <button type="button" onClick={() => setBewerk(null)} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50"><X className="h-3.5 w-3.5" /> Annuleren</button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-900">{o.tekst}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-start gap-0.5">
                  <button type="button" title={o.vast ? "Losmaken" : "Bovenaan vastzetten"} onClick={() => opslaan(opmerkingen.map((x) => (x.id === o.id ? { ...x, vast: !x.vast } : x)))}
                    className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-amber-700">
                    {o.vast ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  </button>
                  {magWeg && bewerk?.id !== o.id && (
                    <button type="button" title="Tekst wijzigen" onClick={() => setBewerk({ id: o.id, tekst: o.tekst })}
                      className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-700">
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  {magWeg && (
                    <button type="button" title="Verwijderen" onClick={() => { if (confirm("Deze opmerking verwijderen?")) opslaan(opmerkingen.filter((x) => x.id !== o.id)); }}
                      className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
