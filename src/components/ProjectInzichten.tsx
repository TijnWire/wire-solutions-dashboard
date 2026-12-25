// Projectbeheer: inzichten + logboek van ingediende afspraken (22-12-2026).
// Alleen voor Tijn, Remon, Roxanne en Willem (en de eigenaar in de demo). Het logboek laat zien wie
// wanneer een afspraak in het systeem zette: schouwafspraken, bodemonderzoeken en gasleidingen.
// De cijfers komen uit dezelfde functies als de pagina's zelf, dus ze lopen altijd gelijk.
import { useMemo, useState } from "react";
import { Activity, BarChart3 } from "lucide-react";
import { useApp } from "../store/AppContext";
import { bodemStandTotaal } from "../lib/bodemStand";
import { telling } from "../lib/gas";
import { HudKop } from "./Hud";

export const ZIET_PROJECTLOGBOEK = ["u-tijn", "u-remon", "u-roxanne", "u-willem", "d-tijn"];

type Regel = { op: string; wie?: string; soort: "Schouw" | "Bodem" | "Gas"; wat: string; wanneer: string };
const SOORT: Record<Regel["soort"], string> = {
  Schouw: "border-sky-300/40 text-sky-200",
  Bodem: "border-lime-300/40 text-lime-200",
  Gas: "border-red-400/40 text-red-300",
};
const dagNL = (d?: string) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" }) : "");

export function ProjectInzichten() {
  const { currentUser, users, schouwafspraken, gasAdressen, gasProjecten, verlof } = useApp();
  const [meer, setMeer] = useState(false);
  const vandaag = new Date().toISOString().slice(0, 10);
  const naam = (id?: string) => (id ? users.find((u) => u.id === id)?.naam ?? "Onbekend" : "Onbekend");

  const logboek = useMemo<Regel[]>(() => {
    const r: Regel[] = [];
    for (const a of schouwafspraken) {
      if (a.gearchiveerd || !a.aangemaakt) continue;
      r.push({ op: a.aangemaakt, wie: a.aangemaaktDoor, soort: a.soort === "bodem" ? "Bodem" : "Schouw", wat: `${a.straat} ${a.huisnummer}${a.plaats ? `, ${a.plaats}` : ""}`, wanneer: a.datum ? `${dagNL(a.datum)}${a.tijd ? ` ${a.tijd}` : ""}` : "nog in te plannen" });
    }
    const actief = new Set(gasProjecten.filter((p) => !p.gearchiveerd).map((p) => p.id));
    for (const a of gasAdressen) {
      if (a.status !== "afgesproken" || !a.afgesprokenOp || !actief.has(a.projectId)) continue;
      r.push({ op: a.afgesprokenOp, wie: a.afgesprokenDoor, soort: "Gas", wat: `${a.straat} ${a.huisnummer}${a.toevoeging}${a.plaats ? `, ${a.plaats}` : ""}`, wanneer: `${dagNL(a.datum)} ${a.blok ?? ""}`.trim() });
    }
    return r.sort((x, y) => y.op.localeCompare(x.op));
  }, [schouwafspraken, gasAdressen, gasProjecten]);

  const inzichten = useMemo(() => {
    const week = new Date(Date.now() - 7 * 86400000).toISOString();
    const dezeWeek = logboek.filter((r) => r.op >= week);
    const perPersoon = new Map<string, number>();
    for (const r of dezeWeek) if (r.wie) perPersoon.set(r.wie, (perPersoon.get(r.wie) ?? 0) + 1);
    const top = [...perPersoon.entries()].sort((a, b) => b[1] - a[1])[0];
    const bodem = bodemStandTotaal(gasAdressen, schouwafspraken, vandaag);
    const actief = new Set(gasProjecten.filter((p) => !p.gearchiveerd).map((p) => p.id));
    const gas = telling(gasAdressen.filter((a) => actief.has(a.projectId)));
    const gasUitvoerbaar = gas.totaal - gas.weigert;
    const vandaagAf = schouwafspraken.filter((a) => !a.gearchiveerd && a.datum === vandaag && a.status !== "Geannuleerd").length
      + gasAdressen.filter((a) => actief.has(a.projectId) && a.status === "afgesproken" && a.datum === vandaag).length;
    // Komende 7 dagen (morgen t/m over een week): schouw, bodem en gas samen (25-12-2026, i.p.v. telefoon : deur).
    const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const overWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const inKomend = (d?: string) => !!d && d >= morgen && d <= overWeek;
    const komend = schouwafspraken.filter((a) => !a.gearchiveerd && a.status !== "Geannuleerd" && inKomend(a.datum)).length
      + gasAdressen.filter((a) => actief.has(a.projectId) && a.status === "afgesproken" && inKomend(a.datum)).length;
    return [
      { kop: String(dezeWeek.length), tekst: "afspraken ingediend in de afgelopen 7 dagen" },
      { kop: top ? naam(top[0]).split(" ")[0] : "—", tekst: top ? `diende de meeste afspraken in (${top[1]})` : "nog geen afspraken deze week" },
      { kop: String(vandaagAf), tekst: "afspraken staan vandaag in de planning" },
      { kop: String(bodem.open), tekst: "bodemadressen nog af te spreken" },
      { kop: gasUitvoerbaar ? `${Math.round((gas.afgesproken / gasUitvoerbaar) * 100)}%` : "—", tekst: `van de gasadressen is afgesproken (${gas.afgesproken} van ${gasUitvoerbaar})` },
      { kop: String(komend), tekst: "afspraken gepland voor de komende 7 dagen" },
      { kop: gas.totaal ? `${Math.round((gas.brief / gas.totaal) * 100)}%` : "—", tekst: "van de gasbrieven is bezorgd" },
      { kop: String(verlof.filter((v) => v.status === "Aangevraagd").length), tekst: "verlofaanvragen wachten op een beslissing" },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logboek, gasAdressen, gasProjecten, schouwafspraken, verlof, vandaag, users]);

  if (!currentUser || !ZIET_PROJECTLOGBOEK.includes(currentUser.id)) return null;
  const zicht = meer ? logboek.slice(0, 150) : logboek.slice(0, 12);

  return (
    <>
      <section className="hud op-in overflow-hidden rounded-3xl p-4 sm:p-6">
        <HudKop licht nr="C" titel="Inzichten" rechts={<BarChart3 className="h-4 w-4 text-orange-300" />} />
        <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {inzichten.map((z) => (
            <div key={z.tekst} className="rounded-2xl border border-white/[.08] bg-white/[.04] p-3.5">
              <div className="hud-mono text-2xl font-bold leading-none text-white">{z.kop}</div>
              <div className="mt-1.5 text-[11px] leading-snug text-white/55">{z.tekst}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="hud op-in overflow-hidden rounded-3xl p-4 sm:p-6">
        <HudKop licht nr="D" titel="Logboek · ingediende afspraken" rechts={<Activity className="h-4 w-4 text-orange-300" />} />
        {logboek.length === 0 ? (
          <p className="mt-3 text-sm text-white/50">Nog geen afspraken ingediend.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/[.06]">
            {zicht.map((r, i) => (
              <li key={`${r.op}-${i}`} className="flex min-w-0 items-center gap-3 py-2.5">
                <span className={`hud-mono shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${SOORT[r.soort]}`}>{r.soort}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-white"><b>{naam(r.wie).split(" ")[0]}</b> <span className="text-white/60">zette</span> {r.wat}</span>
                  <span className="block truncate text-[11px] text-white/45">afspraak: {r.wanneer}</span>
                </span>
                <span className="hud-mono shrink-0 text-[11px] text-white/40">{new Date(r.op).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        )}
        {logboek.length > 12 && (
          <button type="button" onClick={() => setMeer((m) => !m)} className="mt-2 text-xs font-semibold text-orange-300 hover:text-orange-200">
            {meer ? "Minder tonen" : `Alles tonen (${Math.min(logboek.length, 150)})`}
          </button>
        )}
      </section>
    </>
  );
}
