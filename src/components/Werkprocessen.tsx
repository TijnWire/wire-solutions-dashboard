// Werkprocessen: per project hoe een opdracht van begin tot eind wordt uitgevoerd.
// ─────────────────────────────────────────────────────────────────────────────
// Eigen menu-item onder Hulpmiddelen. Brieven en Saneren zijn uitgewerkt (15-12-2026); de andere
// projecten volgen. Vul voor een project `stappen` in hieronder, met per stap een fase.
import { Fragment, useState } from "react";
import {
  Archive, BellRing, Building2, CalendarCheck, CalendarClock, CheckCircle2, ClipboardCheck, FileInput, Flame, GitBranch,
  Inbox, ListChecks, Mail, Mailbox, MapPin, MessageCircle, Phone, Route, Send, Smartphone, Camera, ClipboardList, FileText, FolderPlus, Shovel, UserPlus, Workflow, type LucideIcon,
} from "lucide-react";

type Fase = "Voorbereiden" | "Uitvoeren" | "Afronden";
type Stap = { titel: string; uitleg: string; icon: LucideIcon; fase: Fase; keuze?: { titel: string; uitleg: string }[] };
type Werkproces = { key: string; titel: string; icon: LucideIcon; omschrijving: string; stappen: Stap[] };

const WERKPROCESSEN: Werkproces[] = [
  // Zelfde volgorde als in de zijbalk (Projecten); Buurtaanpak staat er voorlopig niet bij.
  {
    key: "brieven", titel: "Brieven", icon: Mailbox, omschrijving: "Omgevingsbrieven bezorgen, van binnenkomst tot bevestiging aan de opdrachtgever.",
    stappen: [
      { fase: "Voorbereiden", icon: Inbox, titel: "Brieven binnenkomst", uitleg: "De opdracht en de brieven komen binnen vanuit de opdrachtgever." },
      { fase: "Voorbereiden", icon: MapPin, titel: "Regio bepalen", uitleg: "Vaststellen in welke plaats of wijk de brieven bezorgd worden." },
      { fase: "Voorbereiden", icon: UserPlus, titel: "Medewerker(s) toewijzen", uitleg: "Eén of meer bezorgers worden aan de opdracht gekoppeld." },
      {
        fase: "Voorbereiden", icon: ListChecks, titel: "Looplijst maken", uitleg: "De lijst waarmee de bezorger loopt.",
        keuze: [{ titel: "Adressen", uitleg: "Elke brief hoort bij één adres." }, { titel: "Blanco's", uitleg: "Brieven zonder adres, per straat te verdelen." }],
      },
      { fase: "Uitvoeren", icon: Route, titel: "Route aanmaken", uitleg: "De beste plek om te parkeren en de kortste looproute." },
      { fase: "Uitvoeren", icon: Mail, titel: "Blanco brieven registreren", uitleg: "De medewerker vult in 'Brieven' per straat in hoeveel blanco's hij heeft gegooid." },
      { fase: "Uitvoeren", icon: CheckCircle2, titel: "Afgegooid bevestigen per straat", uitleg: "Per straat in het systeem aangeven dat de brieven bezorgd zijn." },
      { fase: "Afronden", icon: BellRing, titel: "Bevestigen opdracht", uitleg: "De leidinggevende krijgt de gegooide brieven binnen en bevestigt de opdracht met één knop." },
      { fase: "Afronden", icon: Send, titel: "Bevestiging opdrachtgever", uitleg: "De opdrachtgever krijgt bevestigd dat alles bezorgd is." },
    ],
  },
  {
    key: "tauw", titel: "Bodemonderzoeken", icon: Shovel, omschrijving: "Bewoners inplannen voor onderzoek in de tuin.",
    stappen: [
      { fase: "Voorbereiden", icon: FileInput, titel: "Adressenlijst invoeren", uitleg: "De adressen van de opdrachtgever in het systeem zetten." }, { fase: "Voorbereiden", icon: MapPin, titel: "Regio bepalen", uitleg: "In welke plaats of wijk het werk is." }, { fase: "Voorbereiden", icon: UserPlus, titel: "Medewerker toewijzen", uitleg: "Wie het werk voor deze adressen doet." },
      { fase: "Voorbereiden", icon: Route, titel: "Route aanmaken", uitleg: "De adressen in een handige volgorde zetten." },
      { fase: "Uitvoeren", icon: Mail, titel: "Aankondigingsbrief", uitleg: "De bewoners krijgen een brief dat het werk eraan komt." },
      { fase: "Uitvoeren", icon: Phone, titel: "Contact met bewoner", uitleg: "Bellen of langsgaan om het bodemonderzoek in te plannen." },
      { fase: "Uitvoeren", icon: ClipboardList, titel: "Informatie invoeren", uitleg: "De afspraak en wat de bewoner vertelt in het systeem zetten." }, { fase: "Afronden", icon: CheckCircle2, titel: "Controleren & bevestigen", uitleg: "Nakijken of alles klopt en bevestigen in het systeem." }, { fase: "Afronden", icon: CalendarCheck, titel: "Toevoegen aan planning", uitleg: "Bij de planning van de andere adressen in dezelfde plaats zetten." },
      { fase: "Afronden", icon: Archive, titel: "Project naar archief", uitleg: "Als alles is afgesproken gaat het project naar het archief, met de planning als Excel." },
    ],
  },
  {
    key: "gas", titel: "Gasleidingen", icon: Flame, omschrijving: "Brieven, afspraken en planning bij vervanging van gasleidingen.",
    stappen: [
      { fase: "Voorbereiden", icon: FileInput, titel: "Adressenlijst invoeren", uitleg: "De adressen van de opdrachtgever in het systeem zetten." }, { fase: "Voorbereiden", icon: MapPin, titel: "Regio bepalen", uitleg: "In welke plaats of wijk het werk is." }, { fase: "Uitvoeren", icon: Mail, titel: "Aankondigingsbrief", uitleg: "De bewoners krijgen een brief dat het werk eraan komt." },
      { fase: "Uitvoeren", icon: Phone, titel: "Contact met bewoner", uitleg: "Een moment plannen om de gasleiding te vervangen." },
      { fase: "Uitvoeren", icon: ClipboardList, titel: "Informatie invoeren", uitleg: "De afspraak en wat de bewoner vertelt in het systeem zetten." }, { fase: "Afronden", icon: CheckCircle2, titel: "Controleren & bevestigen", uitleg: "Nakijken of alles klopt en bevestigen in het systeem." }, { fase: "Afronden", icon: CalendarCheck, titel: "Toevoegen aan planning", uitleg: "Bij de planning van de andere adressen in dezelfde plaats zetten." },
      { fase: "Afronden", icon: Archive, titel: "Project naar archief", uitleg: "Het afgeronde project gaat naar het archief, met de adreslijst en planning als Excel." },
    ],
  },
  {
    key: "saneren", titel: "Saneren", icon: Building2, omschrijving: "Iedereen in het cluster op de uitvoeringsdag thuis, van formulier tot archief.",
    stappen: [
      { fase: "Voorbereiden", icon: FileInput, titel: "Formulier binnenkomst", uitleg: "Het saneerformulier met alle adressen komt binnen." },
      { fase: "Voorbereiden", icon: MapPin, titel: "Regio bepalen", uitleg: "Den Haag, Rotterdam of Utrecht." },
      { fase: "Voorbereiden", icon: UserPlus, titel: "Medewerker toewijzen", uitleg: "Wie belt en maakt de afspraken voor dit formulier." },
      { fase: "Uitvoeren", icon: Phone, titel: "Contact bewoners & afspraken maken", uitleg: "Alle bewoners benaderen en een afspraak vastleggen." },
      {
        fase: "Uitvoeren", icon: GitBranch, titel: "Uitvoeringsdatum bevestigen met bewoners", uitleg: "Kunnen alle bewoners op de geplande dag?",
        keuze: [
          { titel: "Datum blijft staan", uitleg: "Alle bewoners kunnen op de geplande dag." },
          { titel: "Datum wijzigen", uitleg: "Alle bewoners de nieuwe datum laten weten." },
        ],
      },
      { fase: "Afronden", icon: MessageCircle, titel: "Bevestigen via WhatsApp aan Stedin", uitleg: "Stedin krijgt de bevestiging van de afspraken." },
      { fase: "Afronden", icon: Smartphone, titel: "SMS & nabellen", uitleg: "Een dag van tevoren krijgen de bewoners een SMS en worden ze nagebeld." },
      { fase: "Afronden", icon: Archive, titel: "Formulier naar archief", uitleg: "Na de uitvoeringsdatum gaat het formulier vanzelf naar het archief." },
    ],
  },
  {
    key: "schouwafspraken", titel: "Schouwafspraken", icon: CalendarClock, omschrijving: "Afspraken voor de schouw plannen en aanleveren.",
    stappen: [
      { fase: "Voorbereiden", icon: FileInput, titel: "Adressenlijst invoeren", uitleg: "De adressen van de opdrachtgever in het systeem zetten." }, { fase: "Voorbereiden", icon: MapPin, titel: "Regio bepalen", uitleg: "In welke plaats of wijk het werk is." },
      { fase: "Uitvoeren", icon: Phone, titel: "Contact met bewoner", uitleg: "Een schouwmoment met de bewoner plannen." },
      { fase: "Uitvoeren", icon: ClipboardList, titel: "Informatie invoeren", uitleg: "De afspraak en wat de bewoner vertelt in het systeem zetten." }, { fase: "Afronden", icon: CheckCircle2, titel: "Controleren & bevestigen", uitleg: "Nakijken of alles klopt en bevestigen in het systeem." }, { fase: "Afronden", icon: CalendarCheck, titel: "Toevoegen aan planning", uitleg: "Bij de planning van de andere adressen in dezelfde plaats zetten." },
      { fase: "Afronden", icon: Archive, titel: "Planning naar archief", uitleg: "Na de week staat de planning per map in het archief, als Excel te downloaden." },
    ],
  },
  {
    key: "voorschouwen", titel: "Voorschouwen", icon: ClipboardCheck, omschrijving: "Adressen vooraf vastleggen, met foto's.",
    stappen: [
      { fase: "Voorbereiden", icon: FileInput, titel: "Adressenlijst invoeren", uitleg: "De adressen van de opdrachtgever in het systeem zetten." }, { fase: "Voorbereiden", icon: MapPin, titel: "Regio bepalen", uitleg: "In welke plaats of wijk het werk is." }, { fase: "Voorbereiden", icon: UserPlus, titel: "Medewerker toewijzen", uitleg: "Wie het werk voor deze adressen doet." },
      { fase: "Uitvoeren", icon: Phone, titel: "Contact met bewoner", uitleg: "Informatie over het gebouw opvragen." },
      { fase: "Uitvoeren", icon: Camera, titel: "Informatie & foto's invoeren", uitleg: "Wat je ziet en hoort, met foto's, in het systeem zetten." },
      { fase: "Afronden", icon: CheckCircle2, titel: "Controleren & bevestigen", uitleg: "Nakijken of alles klopt en bevestigen in het systeem." },
      { fase: "Afronden", icon: FileText, titel: "Formulier opmaken", uitleg: "Het voorschouwformulier netjes klaarmaken." },
      { fase: "Afronden", icon: FolderPlus, titel: "Toevoegen aan map", uitleg: "Bij de map met de andere adressen in dezelfde plaats zetten." },
      { fase: "Afronden", icon: Archive, titel: "Map naar archief", uitleg: "De afgeronde map gaat naar het archief, met alle voorschouwen als PDF." },
    ],
  },
];

const FASES: { fase: Fase; kleur: string; tekst: string; icon: LucideIcon }[] = [
  { fase: "Voorbereiden", kleur: "from-amber-300 to-amber-500", tekst: "text-amber-300", icon: ClipboardCheck },
  { fase: "Uitvoeren", kleur: "from-orange-400 to-orange-600", tekst: "text-orange-300", icon: Workflow },
  { fase: "Afronden", kleur: "from-green-400 to-emerald-500", tekst: "text-green-300", icon: CalendarCheck },
];

export function Werkprocessen() {
  const [keuze, setKeuze] = useState<string>(() => {
    try { return localStorage.getItem("wire.werkproces") || "brieven"; } catch { return "brieven"; }
  });
  const kies = (k: string) => { setKeuze(k); try { localStorage.setItem("wire.werkproces", k); } catch { /* */ } };
  const wp = WERKPROCESSEN.find((w) => w.key === keuze) ?? WERKPROCESSEN[0];
  const Icon = wp.icon;
  let nr = 0;

  return (
    <div className="space-y-4">
      {/* Kiezer: alle projecten in één rij; uitgewerkte processen tonen hun aantal stappen */}
      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {WERKPROCESSEN.map((w) => {
          const actief = w.key === wp.key; const WIcon = w.icon;
          return (
            <button key={w.key} type="button" onClick={() => kies(w.key)}
              className={`flex shrink-0 snap-start items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${actief ? "border-transparent bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)]" : "border-ink-200 bg-white text-ink-700 hover:border-brand-300"}`}>
              <WIcon className="h-4 w-4 shrink-0" />
              <span>
                <span className="block text-sm font-bold leading-tight">{w.titel}</span>
                <span className={`block text-[11px] leading-tight ${actief ? "text-white/80" : "text-ink-400"}`}>{w.stappen.length ? `${w.stappen.length} stappen` : "volgt"}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Kop van het gekozen werkproces met de verdeling over de fases */}
      <section key={wp.key + "-kop"} className="mw-paneel op-in relative isolate overflow-hidden rounded-3xl border border-white/10 p-5 text-white sm:p-7">
        <div className="mw-gloed pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(240,138,36,0.4),transparent)]" />
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-300/30 bg-gradient-to-br from-orange-500/30 to-orange-900/30 text-orange-200"><Icon className="h-6 w-6" /></span>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[.2em] text-orange-300">Werkproces</div>
            <h3 className="text-2xl font-extrabold tracking-tight">{wp.titel}</h3>
            <p className="mt-0.5 text-sm text-white/65">{wp.omschrijving}</p>
          </div>
        </div>
        {wp.stappen.length > 0 && (
          <div className="mt-5 flex gap-1.5">
            {FASES.map(({ fase, kleur, tekst }) => {
              const n = wp.stappen.filter((s) => s.fase === fase).length;
              return (
                <div key={fase} style={{ flexGrow: n }} className="min-w-0 basis-0">
                  <div className={`op-balk h-2 rounded-full bg-gradient-to-r ${kleur}`} />
                  <div className={`mt-1.5 truncate text-[11px] font-bold uppercase tracking-wide ${tekst}`}>{fase}</div>
                  <div className="text-[11px] text-white/45">{n} {n === 1 ? "stap" : "stappen"}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {wp.stappen.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-ink-300 bg-white/60 p-8 text-center">
          <Workflow className="mx-auto h-8 w-8 text-ink-300" />
          <p className="mt-2 text-sm font-semibold text-ink-700">Dit werkproces wordt nog uitgewerkt</p>
          <p className="text-xs text-ink-400">De stappen van begin tot eind volgen binnenkort.</p>
        </div>
      ) : (
        /* Tijdlijn per fase: genummerde stappen langs één lijn, keuzes als twee paden naast elkaar */
        <div key={wp.key} className="mw-paneel relative overflow-hidden rounded-3xl border border-white/10 p-4 text-white sm:p-6">
          {FASES.map(({ fase, kleur, tekst, icon: FIcon }) => {
            const lijst = wp.stappen.filter((s) => s.fase === fase);
            if (!lijst.length) return null;
            return (
              <div key={fase} className="relative">
                <div className={`mb-3 mt-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] ${tekst}`}>
                  <FIcon className="h-3.5 w-3.5" /> {fase}
                  <span className="h-px flex-1 bg-white/10" />
                </div>
                <ol className="relative mb-5 space-y-3 pl-12">
                  <span className={`pointer-events-none absolute bottom-3 left-[19px] top-3 w-0.5 rounded-full bg-gradient-to-b ${kleur} opacity-60`} />
                  {lijst.map((s) => {
                    nr += 1; const SIcon = s.icon; const i = nr;
                    return (
                      <li key={s.titel} style={{ ["--i" as string]: i }} className="op-in relative">
                        <span className={`absolute -left-12 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${kleur} text-sm font-extrabold text-[#1f0f04] ring-4 ring-[#22110a]`}>{i}</span>
                        <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5 sm:p-4">
                          <div className="flex items-start gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-orange-200"><SIcon className="h-[18px] w-[18px]" /></span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] font-bold leading-snug">{s.titel}</div>
                              <div className="text-sm text-white/60">{s.uitleg}</div>
                            </div>
                          </div>
                          {s.keuze && (
                            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
                              {s.keuze.map((k, ki) => (
                                <Fragment key={k.titel}>
                                  {ki === 1 && <span className="flex items-center text-[11px] font-bold uppercase text-white/40">of</span>}
                                  <div className="rounded-xl border border-orange-300/25 bg-orange-500/10 p-2.5">
                                    <div className="flex items-center gap-1.5 text-sm font-bold text-orange-100"><GitBranch className="h-3.5 w-3.5 text-orange-300" />{k.titel}</div>
                                    <div className="mt-0.5 text-xs text-white/60">{k.uitleg}</div>
                                  </div>
                                </Fragment>
                              ))}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
          <div className="flex items-center gap-2 rounded-2xl border border-green-400/30 bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-green-300" /> Opdracht afgerond
          </div>
        </div>
      )}
    </div>
  );
}

// Losse pagina in het menu (onder Hulpmiddelen).
export function WerkprocessenPagina() {
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Workflow className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink-900">Werkprocessen</h2>
          <p className="text-sm text-ink-500">Per project hoe een opdracht van begin tot eind wordt uitgevoerd.</p>
        </div>
      </div>
      <Werkprocessen />
    </div>
  );
}
