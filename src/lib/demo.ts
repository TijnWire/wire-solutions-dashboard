// Demo-omgeving (22-12-2026)
// ─────────────────────────────────────────────────────────────────────────────
// Open de app met ?demo=1 en je zit in een volledig losse proefomgeving met fictieve collega's en
// fictief werk. Niets hiervan komt ooit in de echte database:
//   • de centrale server staat uit (geen ophalen, geen wegschrijven);
//   • de lokale database is een andere (wire-solutions-demo);
//   • alles in browseropslag krijgt het voorvoegsel "demo:" — de echte gegevens op dit toestel
//     blijven onaangeroerd;
//   • Saneren praat met een nagebootste server in het geheugen (zie demoServer.ts).
// Met ?demo=0 (of de knop "Demo verlaten") ga je terug naar de echte omgeving.

const VLAG = "wire.demo";

function bepaal(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(window.location.search).get("demo");
    if (q === "1") window.sessionStorage.setItem(VLAG, "1");
    if (q === "0") window.sessionStorage.removeItem(VLAG);
    if (q !== null) {
      // Het vlaggetje uit de adresbalk halen, zodat verversen gewoon werkt.
      const u = new URL(window.location.href);
      u.searchParams.delete("demo");
      window.history.replaceState(null, "", u.toString());
    }
    return window.sessionStorage.getItem(VLAG) === "1";
  } catch {
    return false;
  }
}

export const DEMO = bepaal();

// Browseropslag met voorvoegsel: de demo ziet en schrijft alleen "demo:…".
function voorvoegselOpslag(echt: Storage): Storage {
  const P = "demo:";
  const sleutels = () => { const r: string[] = []; for (let i = 0; i < echt.length; i++) { const k = echt.key(i); if (k?.startsWith(P)) r.push(k.slice(P.length)); } return r; };
  return {
    get length() { return sleutels().length; },
    key: (i: number) => sleutels()[i] ?? null,
    getItem: (k: string) => echt.getItem(P + k),
    setItem: (k: string, v: string) => echt.setItem(P + k, v),
    removeItem: (k: string) => echt.removeItem(P + k),
    clear: () => { for (const k of sleutels()) echt.removeItem(P + k); },
  };
}

if (DEMO && typeof window !== "undefined") {
  try {
    const opslag = voorvoegselOpslag(window.localStorage);
    Object.defineProperty(window, "localStorage", { configurable: true, get: () => opslag });
  } catch { /* lukt het niet, dan schrijft de demo alleen naar zijn eigen database */ }
}

export function startDemo(): void {
  window.open(`${window.location.origin}/?demo=1`, "_blank", "noopener");
}

export async function verlaatDemo(wissen = false): Promise<void> {
  if (wissen) {
    try { window.localStorage.clear(); } catch { /* */ }
    await new Promise<void>((klaar) => {
      const r = indexedDB.deleteDatabase("wire-solutions-demo");
      r.onsuccess = r.onerror = r.onblocked = () => klaar();
    });
    window.location.href = `${window.location.origin}/?demo=1`;
    return;
  }
  window.location.href = `${window.location.origin}/?demo=0`;
}
