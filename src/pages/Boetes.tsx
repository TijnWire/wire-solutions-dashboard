import { PaginaIcoon } from "../components/PaginaIcoon";
import { NieuwKnop } from "../components/GroteKnop";
import { useEffect, useState } from "react";
import { Plus, ArrowLeft, Pencil, Trash2, AlertTriangle, Paperclip, Download, X, Wallet, CheckCircle2, BellRing, Briefcase, Mail, User as UserIcon } from "lucide-react";
import { useApp } from "../store/AppContext";
import { DatumKiezer } from "../components/DatumKiezer";
import { Keuze } from "../components/Keuze";
import { Card, Badge, Bevestig } from "../components/ui";
import { boeteRest, type Boete, type BoeteCategorie, type BoeteStatus } from "../lib/types";
import { leesBijlage, downloadBijlage, openBijlage } from "../lib/bijlage";
import { CATEGORIE_LABEL, CATEGORIE_UITLEG, statussenVan, isVerlopen, dagenTotUiterste, volgendeBoeteHerinnering, isAfgehandeld, boeteMailSoort, maakBoeteMail } from "../lib/boetes";
import { MailKiezer } from "../components/FactuurStappen";
import { sbMijnBoetes, sbBoeteBetaald, supabaseAan } from "../lib/supabase";
import { DEMO } from "../lib/demo";
import { datumNL, vandaagISO } from "../lib/pvStaten";

// Wie de boetes van iedereen mag zien en openen (21-12-2026): Tijn, Remon, Willem en Roxanne.
// Alle anderen zien en openen alleen hun eigen boetes.
const ZIET_ALLE_BOETES = ["u-tijn", "u-remon", "u-willem", "u-roxanne", "d-tijn"];

const euro = (n: number) => n.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });
const veld = "w-full rounded-lg border border-ink-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const labelCls = "mb-1 block text-xs font-semibold text-ink-600";
const statusTone: Record<BoeteStatus, string> = { Open: "red", "Via loon": "amber", Ingehouden: "green", Betaald: "green", Kwijtgescholden: "slate" };

function BoeteForm({ bestaande, onKlaar }: { bestaande?: Boete; onKlaar: () => void }) {
  const { users, addBoete, updateBoete } = useApp();
  const [d, setD] = useState<Omit<Boete, "id">>(
    bestaande ?? {
      medewerkerId: users[0]?.id ?? "",
      datum: new Date().toISOString().slice(0, 10),
      omschrijving: "",
      bedrag: 0,
      status: "Open",
      notitie: "",
      categorie: "werk",
    }
  );
  const [fout, setFout] = useState("");
  const set = (patch: Partial<typeof d>) => setD((x) => ({ ...x, ...patch }));

  const kiesBestand = async (file: File | undefined) => {
    if (!file) return;
    setFout("");
    const r = await leesBijlage(file);
    if (!r.ok) { setFout(r.fout); return; }
    set({ bestand: r.dataUrl, bestandsnaam: r.naam });
  };

  const nieuwSysteem = !!d.categorie; // oude boetes (zonder categorie) houden hun oude manier
  const kanOpslaan = !!d.medewerkerId && !!d.omschrijving.trim() && (d.categorie !== "persoonlijk" || !!d.uitersteBetaaldatum);
  const opslaan = () => {
    if (!kanOpslaan) return;
    // Termijnbedrag hoort alleen bij "Via loon"; anders laten we het niet rondslingeren.
    const basis = d.status === "Via loon" ? d : { ...d, termijnBedrag: undefined };
    const vandaag = vandaagISO();
    const schoon = {
      ...basis, bijgewerktOp: new Date().toISOString(),
      // Datum van afvinken bewaren (en weghalen als iemand het terugzet).
      betaaldOp: basis.status === "Betaald" ? (basis.betaaldOp ?? vandaag) : undefined,
      ingehoudenOp: basis.status === "Ingehouden" ? (basis.ingehoudenOp ?? vandaag) : undefined,
    };
    if (bestaande) updateBoete(bestaande.id, schoon);
    else addBoete(schoon);
    onKlaar();
  };

  const alIngehouden = d.ingehouden ?? 0;
  const restBedrag = Math.max(0, d.bedrag - alIngehouden);
  const termijn = d.termijnBedrag && d.termijnBedrag > 0 ? d.termijnBedrag : 0;
  const aantalTermijnen = termijn > 0 ? Math.ceil(restBedrag / termijn) : 0;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <button type="button" onClick={onKlaar} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800">
        <ArrowLeft className="h-4 w-4" /> Terug
      </button>
      <h2 className="text-xl font-bold text-ink-900">{bestaande ? "Boete bewerken" : "Nieuwe boete"}</h2>

      <Card className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Medewerker</label>
            <Keuze value={d.medewerkerId} onChange={(w) => set({ medewerkerId: w })} altijdZoeken opties={users.map((u) => ({ waarde: u.id, label: u.naam }))} title="Medewerker" />
          </div>
          <div>
            <label className={labelCls}>Datum</label>
            <DatumKiezer value={d.datum} onChange={(iso) => set({ datum: iso })} />
          </div>
        </div>
        {(!bestaande || nieuwSysteem) && (
          <div>
            <label className={labelCls}>Categorie</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(["werk", "persoonlijk"] as BoeteCategorie[]).map((c) => (
                <button key={c} type="button" onClick={() => set({ categorie: c, status: statussenVan({ categorie: c }).includes(d.status) ? d.status : "Open" })}
                  className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left ${d.categorie === c ? "border-brand-500 bg-brand-50" : "border-ink-200 bg-white hover:bg-ink-50"}`}>
                  {c === "werk" ? <Briefcase className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> : <UserIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />}
                  <span><span className="block text-sm font-bold text-ink-900">{CATEGORIE_LABEL[c]}</span><span className="block text-xs text-ink-500">{CATEGORIE_UITLEG[c]}</span></span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div>
          <label className={labelCls}>Omschrijving</label>
          <input value={d.omschrijving} onChange={(e) => set({ omschrijving: e.target.value })} placeholder="bijv. Parkeerboete bedrijfsbus" className={veld} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Bedrag (€)</label>
            {/* Leeg als er nog niets is ingevuld — een voorgevulde 0 moet je eerst wegpoetsen. */}
            <input
              type="number"
              step="0.01"
              inputMode="decimal"
              value={d.bedrag || ""}
              onChange={(e) => set({ bedrag: e.target.value === "" ? 0 : Number(e.target.value) })}
              placeholder="0,00"
              className={veld}
            />
          </div>
          <div>
            <label className={labelCls}>Status</label>
            <Keuze value={d.status} onChange={(w) => set({ status: w as BoeteStatus })} opties={statussenVan(d).map((s) => ({ waarde: s, label: s }))} title="Status" />
          </div>
        </div>
        {d.categorie && (
          <div>
            <label className={labelCls}>Uiterste betaaldatum{d.categorie === "persoonlijk" ? " *" : ""}</label>
            <DatumKiezer value={d.uitersteBetaaldatum ?? ""} onChange={(iso) => set({ uitersteBetaaldatum: iso || undefined })} />
            <p className="mt-1 text-xs text-ink-400">{d.categorie === "persoonlijk" ? "Daarna volgt een verhoging van het CJIB. De medewerker krijgt elke 2 weken een herinnering en 3 dagen vooraf een laatste." : "Optioneel."}</p>
          </div>
        )}

        {/* Via loon: in termijnen inhouden op de loonstrook */}
        {d.status === "Via loon" && (
          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
              <Wallet className="h-3.5 w-3.5" /> Inhouden via het loon
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Per loonstrook inhouden (€)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={d.termijnBedrag || ""}
                  onChange={(e) => set({ termijnBedrag: e.target.value === "" ? undefined : Number(e.target.value) })}
                  placeholder="bijv. 25,00"
                  className={veld}
                />
              </div>
              <div>
                <label className={labelCls}>Al ingehouden (€)</label>
                <input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  value={d.ingehouden || ""}
                  onChange={(e) => set({ ingehouden: e.target.value === "" ? undefined : Number(e.target.value) })}
                  placeholder="0,00"
                  className={veld}
                />
              </div>
            </div>
            <p className="text-xs text-amber-700">
              {restBedrag <= 0
                ? "Het hele bedrag is al ingehouden."
                : termijn > 0
                  ? `Nog ${euro(restBedrag)} te gaan — dat zijn ${aantalTermijnen} loonstrook${aantalTermijnen === 1 ? "" : "en"} van ${euro(Math.min(termijn, restBedrag))}. Bij elke nieuwe loonstrook gaat er automatisch een termijn af; zodra alles binnen is, springt de boete op "Betaald".`
                  : `Vul in hoeveel er per loonstrook afgaat. Laat je dit leeg, dan gaat de hele ${euro(restBedrag)} er in één keer af.`}
            </p>
          </div>
        )}

        {/* De binnengekomen boete zelf */}
        <div>
          <label className={labelCls}>Boete als PDF of foto</label>
          {d.bestand ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ink-200 bg-ink-50/60 p-2.5">
              <Paperclip className="h-4 w-4 shrink-0 text-ink-400" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink-700">{d.bestandsnaam}</span>
              <button type="button" onClick={() => downloadBijlage(d.bestand as string, d.bestandsnaam ?? "boete")} className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700 hover:bg-ink-50">
                <Download className="h-3.5 w-3.5" /> Openen
              </button>
              <button type="button" onClick={() => set({ bestand: undefined, bestandsnaam: undefined })} title="Bijlage verwijderen" className="rounded-lg p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-ink-300 bg-white px-3 py-3 text-sm font-semibold text-ink-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
              <Paperclip className="h-4 w-4" /> Kies een bestand
              <input type="file" accept="application/pdf,image/*" onChange={(e) => void kiesBestand(e.target.files?.[0])} className="hidden" />
            </label>
          )}
          {fout && <p className="mt-1.5 text-xs font-semibold text-red-600">{fout}</p>}
        </div>

        <div>
          <label className={labelCls}>Notitie</label>
          <input value={d.notitie} onChange={(e) => set({ notitie: e.target.value })} className={veld} />
        </div>
      </Card>

      {d.categorie === "persoonlijk" && !d.uitersteBetaaldatum && <p className="text-sm font-semibold text-red-600">Vul de uiterste betaaldatum in.</p>}
      <button type="button" onClick={opslaan} disabled={!kanOpslaan} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-40 sm:w-auto">
        <Plus className="h-4 w-4" /> Opslaan
      </button>
    </div>
  );
}

export function Boetes() {
  const { boetes, users, currentUser, updateBoete, deleteBoete } = useApp();
  const [modus, setModus] = useState<"lijst" | "formulier">("lijst");
  const [bewerk, setBewerk] = useState<Boete | undefined>(undefined);
  const [verwijder, setVerwijder] = useState<Boete | null>(null);
  const [medewerker, setMedewerker] = useState("");
  const [cat, setCat] = useState<"" | BoeteCategorie>("");
  const [vraagBetaald, setVraagBetaald] = useState<Boete | null>(null);
  // Mailen naar de medewerker (30-12-2026): voorlopig via je eigen mailapp, later automatisch via Resend.
  const [mailBoete, setMailBoete] = useState<Boete | null>(null);
  const [fout, setFout] = useState("");
  // Eigen boetes van de server (medewerker zonder boekhoudrechten): de boetelijst zelf is voor hem
  // afgeschermd. Kent de server de route nog niet, dan blijft het bij wat er lokaal staat.
  const [vanServer, setVanServer] = useState<Boete[] | null>(null);
  const zietAllesId = !!currentUser && ZIET_ALLE_BOETES.includes(currentUser.id);
  useEffect(() => {
    if (!currentUser || zietAllesId || DEMO || !supabaseAan) return;
    let aan = true;
    void sbMijnBoetes().then((l) => { if (aan && l) setVanServer(l); });
    return () => { aan = false; };
  }, [currentUser?.id, zietAllesId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!currentUser) return null;
  const isLeiding = currentUser.rol === "eigenaar" || currentUser.rol === "beheer" || currentUser.rol === "hr";
  const zietAlles = zietAllesId;
  const vandaag = vandaagISO();
  const ikHebBetaald = async (b: Boete) => {
    setFout("");
    if (vanServer) {
      const r = await sbBoeteBetaald(b.id);
      if (!r.ok) { setFout(r.error || "Afvinken lukte niet. Probeer het zo opnieuw."); return; }
      setVanServer((l) => (l ?? []).map((x) => (x.id === b.id ? (r.boete ?? { ...x, status: "Betaald", betaaldOp: vandaag }) : x)));
    } else updateBoete(b.id, { status: "Betaald", betaaldOp: vandaag, bijgewerktOp: new Date().toISOString() });
  };
  const naamVan = (id: string) => users.find((u) => u.id === id)?.naam ?? "Onbekend";

  if (modus === "formulier") return <BoeteForm bestaande={bewerk} onKlaar={() => setModus("lijst")} />;

  let zichtbaar = zietAlles ? boetes : (vanServer ?? boetes).filter((b) => b.medewerkerId === currentUser.id);
  if (zietAlles && medewerker) zichtbaar = zichtbaar.filter((b) => b.medewerkerId === medewerker);
  if (cat) zichtbaar = zichtbaar.filter((b) => b.categorie === cat);
  const verlopen = zichtbaar.filter((b) => isVerlopen(b, vandaag));
  zichtbaar = [...zichtbaar].sort((a, b) => b.datum.localeCompare(a.datum));
  // Openstaand = wat er nog moet komen: bij "Via loon" telt alleen het deel dat nog niet is ingehouden.
  const openBedrag = zichtbaar.filter((b) => b.status === "Open" || b.status === "Via loon").reduce((s, b) => s + boeteRest(b), 0);
  // Verlopen bovenaan, daarna open, daarna afgehandeld.
  zichtbaar.sort((a, b) => Number(isVerlopen(b, vandaag)) - Number(isVerlopen(a, vandaag)) || Number(isAfgehandeld(a)) - Number(isAfgehandeld(b)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <PaginaIcoon />
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Boetes</h2>
          <p className="text-sm text-ink-500">{zietAlles ? (isLeiding ? "Registreer en beheer boetes van het team." : "De boetes van het team.") : "Jouw boetes. Tik op Boete openen om de bijgevoegde PDF te bekijken."}</p>
        </div>
        </div>
        {isLeiding && (
          <NieuwKnop titel="Nieuwe boete" sub="boete registreren" onClick={() => { setBewerk(undefined); setModus("formulier"); }} className="min-w-[200px]" />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {zietAlles && (<>
          <span className="text-sm font-medium text-ink-600">Medewerker:</span>
          <div className="w-52"><Keuze value={medewerker} onChange={setMedewerker} altijdZoeken opties={[{ waarde: "", label: "Alle medewerkers" }, ...users.map((u) => ({ waarde: u.id, label: u.naam }))]} title="Filter op medewerker" /></div>
        </>)}
        <div className="flex gap-1.5">
          {([["", "Alle"], ["werk", "Werk (via loon)"], ["persoonlijk", "Persoonlijk"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setCat(k)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${cat === k ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-600 ring-ink-200"}`}>{l}</button>
          ))}
        </div>
      </div>
      {verlopen.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <span><b>{verlopen.length} {verlopen.length === 1 ? "boete is" : "boetes zijn"} over de uiterste betaaldatum.</b> Er kan een verhoging komen.</span>
        </div>
      )}
      {fout && <p className="text-sm font-semibold text-red-600">{fout}</p>}

      {zichtbaar.length > 0 && (
        <Card className="flex items-center gap-3 p-4">
          <div className="rounded-xl bg-red-50 p-2.5 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xl font-bold text-ink-900">{euro(openBedrag)}</div>
            <div className="text-xs text-ink-500">
              openstaand{medewerker ? ` · ${naamVan(medewerker)}` : ""} · {zichtbaar.length} boete{zichtbaar.length === 1 ? "" : "s"}
            </div>
          </div>
        </Card>
      )}

      {zichtbaar.length === 0 ? (
        <Card className="p-10 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-ink-300" />
          <p className="mt-3 text-sm text-ink-500">Geen boetes. 🎉</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {zichtbaar.map((b) => { const rood = isVerlopen(b, vandaag); const dgn = dagenTotUiterste(b, vandaag); const volgende = volgendeBoeteHerinnering(b, vandaag); return (
            <Card key={b.id} className={`flex flex-wrap items-center gap-4 p-4 ${rood ? "border-red-300 bg-red-50/60 ring-1 ring-red-200" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-900">{b.omschrijving}</span>
                  <Badge tone={rood ? "red" : statusTone[b.status]}>{rood ? "Verlopen" : b.status}</Badge>
                  {b.categorie && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-600">{CATEGORIE_LABEL[b.categorie]}</span>}
                </div>
                {b.uitersteBetaaldatum && !isAfgehandeld(b) && (
                  <div className={`mt-0.5 text-xs font-semibold ${rood ? "text-red-700" : dgn !== null && dgn <= 7 ? "text-amber-700" : "text-ink-600"}`}>
                    Uiterlijk betalen: {datumNL(b.uitersteBetaaldatum)}{dgn !== null && (rood ? ` · ${-dgn} dagen te laat` : dgn === 0 ? " · vandaag" : ` · nog ${dgn} dagen`)}
                  </div>
                )}
                {b.categorie === "persoonlijk" && !isAfgehandeld(b) && (
                  <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink-500"><BellRing className="h-3 w-3" /> Herinnering: laatste {(b.herinneringen ?? []).length ? datumNL([...(b.herinneringen ?? [])].sort().pop()) : "nog geen"}{volgende ? ` · volgende ${datumNL(volgende)}` : ""}</div>
                )}
                {b.betaaldOp && b.status === "Betaald" && <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">Betaald op {datumNL(b.betaaldOp)}</div>}
                {b.ingehoudenOp && b.status === "Ingehouden" && <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">Ingehouden op {datumNL(b.ingehoudenOp)}</div>}
                <div className="truncate text-xs text-ink-500">
                  {zietAlles && `${naamVan(b.medewerkerId)} · `}
                  {new Date(b.datum + "T00:00:00").toLocaleDateString("nl-NL")}
                  {b.notitie ? ` · ${b.notitie}` : ""}
                </div>
                {/* De binnengekomen boete zelf: iedereen opent die van zichzelf, Tijn/Remon/Willem/Roxanne van iedereen. */}
                {b.bestand ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => openBijlage(b.bestand as string, b.bestandsnaam ?? "boete.pdf")} title={b.bestandsnaam}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700">
                      <Paperclip className="h-3.5 w-3.5" /> Boete openen
                    </button>
                    <button type="button" onClick={() => downloadBijlage(b.bestand as string, b.bestandsnaam ?? "boete.pdf")}
                      className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-xs font-semibold text-ink-600 hover:bg-ink-50">Downloaden</button>
                    {b.bestandsnaam && <span className="truncate text-[11px] text-ink-400">{b.bestandsnaam}</span>}
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-ink-400">Geen PDF bijgevoegd.</div>
                )}
                {/* Loopt de boete via het loon, dan zie je hier hoever de aflossing is. */}
                {b.status === "Via loon" && (
                  <div className="mt-1.5 max-w-xs space-y-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${b.bedrag > 0 ? Math.min(100, Math.round(((b.ingehouden ?? 0) / b.bedrag) * 100)) : 0}%` }} />
                    </div>
                    <div className="text-xs text-amber-700">
                      {euro(b.ingehouden ?? 0)} van {euro(b.bedrag)} ingehouden · nog {euro(boeteRest(b))}
                      {b.termijnBedrag ? ` (${euro(b.termijnBedrag)} per loonstrook)` : ""}
                    </div>
                  </div>
                )}
              </div>
              <div className="text-right">
                <div className="font-bold text-ink-900">{euro(b.bedrag)}</div>
                {b.status === "Via loon" && boeteRest(b) !== b.bedrag && <div className="text-xs text-ink-400">nog {euro(boeteRest(b))}</div>}
              </div>
              {b.categorie === "persoonlijk" && b.status === "Open" && b.medewerkerId === currentUser.id && (
                <button type="button" onClick={() => setVraagBetaald(b)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 sm:w-auto">
                  <CheckCircle2 className="h-4 w-4" /> Ik heb betaald
                </button>
              )}
              {isLeiding && zietAlles && !isAfgehandeld(b) && (b.categorie === "persoonlijk" || !(b.herinneringen ?? []).length) && (
                <button type="button" onClick={() => setMailBoete(b)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-100 sm:w-auto">
                  <Mail className="h-4 w-4" /> {boeteMailSoort(b, vandaag) === "nieuw" ? "Boete mailen" : "Herinnering mailen"}
                </button>
              )}
              {isLeiding && zietAlles && (
                <div className="flex items-center gap-1">
                  <div className="w-36"><Keuze value={b.status} onChange={(w) => { const st = w as BoeteStatus; updateBoete(b.id, { status: st, bijgewerktOp: new Date().toISOString(), betaaldOp: st === "Betaald" ? (b.betaaldOp ?? vandaag) : undefined, ingehoudenOp: st === "Ingehouden" ? (b.ingehoudenOp ?? vandaag) : undefined }); }} opties={statussenVan(b).map((s) => ({ waarde: s, label: s }))} size="sm" title="Status" /></div>
                  <button type="button" onClick={() => { setBewerk(b); setModus("formulier"); }} className="rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-ink-700" title="Bewerken">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setVerwijder(b)} className="rounded-lg p-2 text-red-400 hover:bg-red-50 hover:text-red-600" title="Verwijderen">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </Card>
          ); })}
        </div>
      )}

      {mailBoete && (() => {
        const mw = users.find((u) => u.id === mailBoete.medewerkerId);
        const soort = boeteMailSoort(mailBoete, vandaag);
        const bestand = mailBoete.bestand;
        return (
          <MailKiezer
            titel={soort === "nieuw" ? `Boete mailen naar ${mw?.naam ?? "medewerker"}` : `Herinnering mailen naar ${mw?.naam ?? "medewerker"}`}
            start={maakBoeteMail(mailBoete, mw?.naam ?? "", mw?.email ?? "", soort)}
            maakBijlage={bestand?.startsWith("data:") ? async () => ({ blob: await (await fetch(bestand)).blob(), naam: mailBoete.bestandsnaam || "boete.pdf" }) : undefined}
            wat={soort === "nieuw" ? "de mail" : "de herinnering"}
            adresHint="e-mailadres medewerker"
            adresFout="Nog geen e-mailadres van deze medewerker: vul het hier in (of bij Gebruikers & toegang)."
            onSluit={() => setMailBoete(null)}
            onVerstuurd={() => updateBoete(mailBoete.id, { herinneringen: [...(mailBoete.herinneringen ?? []), vandaag], bijgewerktOp: new Date().toISOString() })}
          />
        );
      })()}

      <Bevestig
        open={!!vraagBetaald}
        titel="Heb je deze boete betaald?"
        tekst={`${vraagBetaald?.omschrijving ?? ""} · ${vraagBetaald ? euro(vraagBetaald.bedrag) : ""}. Na het afvinken stoppen de herinneringen. De datum van vandaag wordt bewaard.`}
        bevestigLabel="Ja, betaald"
        bevestigTone="brand"
        onBevestig={() => { if (vraagBetaald) void ikHebBetaald(vraagBetaald); setVraagBetaald(null); }}
        onAnnuleer={() => setVraagBetaald(null)}
      />

      <Bevestig
        open={!!verwijder}
        titel="Boete verwijderen"
        tekst={`Weet je het zeker dat je deze boete (${verwijder?.omschrijving}) wilt verwijderen?`}
        onBevestig={() => { if (verwijder) deleteBoete(verwijder.id); setVerwijder(null); }}
        onAnnuleer={() => setVerwijder(null)}
      />
    </div>
  );
}
