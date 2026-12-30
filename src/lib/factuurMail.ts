// Factuurmails (29-12-2026): naar de opdrachtgever (ter goedkeuring) en naar Stedin (goedgekeurde factuur).
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Een gewone mailto-link kan geen bijlage meesturen, en het deelmenu van een telefoon kan geen ontvanger
// invullen. Daarom per mailapp de beste route — en we zeggen eerlijk wat er wel en niet vanzelf gaat:
//   • Outlook (programma op de laptop): we maken een mailbestand (.eml) met ontvanger, onderwerp, tekst
//     én de pdf als bijlage. Outlook opent dat als nieuwe mail die klaarstaat om te versturen.
//   • Outlook in de browser / Gmail: het opstelscherm opent met ontvanger, onderwerp en tekst. Een
//     bijlage kan via een link niet mee: de pdf wordt gedownload en moet je er zelf in slepen.
//   • Telefoon (deelmenu): de pdf gaat als bijlage mee naar Mail/Outlook/Gmail. De ontvanger kan het
//     deelmenu niet invullen; dat adres zetten we op het klembord om te plakken.
//   • Ander mailprogramma: mailto met tekst + de pdf wordt gedownload.
import type { Bedrijf, Factuur, FactuurMailSoort, MailSjabloon } from "./types";
import { factuurTotalen, euro, factuurPdfBlob, factuurBestandsnaam } from "./factuurPdf";
import { opdrachtgeverVan } from "./factuurFase";

export const STANDAARD_MAILS: Record<FactuurMailSoort, MailSjabloon> = {
  opdrachtgever: {
    onderwerp: "Factuur {factuurnummer} ter goedkeuring — WIRE Solutions",
    tekst:
      "Beste {naam},\n\nIn de bijlage vindt u factuur {factuurnummer} voor een bedrag van {bedrag} (incl. btw).\n\n" +
      "Wilt u de factuur binnen Stedin goedkeuren en het SIN-nummer op de factuur zetten? Daarna kunnen wij hem indienen bij de financiële administratie.\n\n" +
      "Met vriendelijke groet,\nWIRE Solutions",
  },
  stedin: {
    onderwerp: "Goedgekeurde factuur {factuurnummer} — WIRE Solutions (crediteur 30771)",
    tekst:
      "Geachte heer/mevrouw,\n\nIn de bijlage vindt u de goedgekeurde factuur {factuurnummer} voor een bedrag van {bedrag} (incl. btw), met SIN-nummer {sin}.\n\n" +
      "Met vriendelijke groet,\nWIRE Solutions",
  },
  goedkeuringHerinnering: {
    onderwerp: "Herinnering: goedkeuring factuur {factuurnummer}",
    tekst:
      "Beste {naam},\n\nWij hebben u factuur {factuurnummer} ({bedrag} incl. btw) ter goedkeuring gestuurd, maar nog geen SIN-nummer ontvangen.\n\n" +
      "Wilt u de goedkeuring binnen Stedin afronden en de factuur met SIN-nummer aan ons terugsturen?\n\nMet vriendelijke groet,\nWIRE Solutions",
  },
  betaalHerinnering: {
    onderwerp: "Betalingsherinnering factuur {factuurnummer} — WIRE Solutions (crediteur 30771)",
    tekst:
      "Geachte heer/mevrouw,\n\nVolgens onze administratie is factuur {factuurnummer} ({bedrag} incl. btw, SIN-nummer {sin}) nog niet betaald.\n\n" +
      "Wilt u de betaling controleren? Bij vragen horen wij het graag.\n\nMet vriendelijke groet,\nWIRE Solutions",
  },
};

export const MAIL_LABELS: Record<FactuurMailSoort, string> = {
  opdrachtgever: "Factuur naar de opdrachtgever (ter goedkeuring)",
  stedin: "Goedgekeurde factuur naar de financiële administratie (Stedin)",
  goedkeuringHerinnering: "Herinnering aan de opdrachtgever (geen SIN-nummer)",
  betaalHerinnering: "Betalingsherinnering aan de financiële administratie",
};

export const sjabloonVan = (bedrijf: Bedrijf, soort: FactuurMailSoort): MailSjabloon => ({ ...STANDAARD_MAILS[soort], ...(bedrijf.factuurMails?.[soort] ?? {}) });

export function vulIn(tekst: string, v: Record<string, string>): string {
  return tekst.replace(/\{(\w+)\}/g, (heel, k: string) => (k in v ? v[k] : heel));
}

export type FactuurMail = { aan: string; onderwerp: string; tekst: string };
export function maakFactuurMail(f: Factuur, bedrijf: Bedrijf, soort: FactuurMailSoort): FactuurMail {
  const og = opdrachtgeverVan(f);
  const s = sjabloonVan(bedrijf, soort);
  const naarStedin = soort === "stedin" || soort === "betaalHerinnering";
  const v = { naam: (naarStedin ? "" : og?.naam) || f.tav || f.klantNaam || "relatie", factuurnummer: f.nummer, bedrag: euro(factuurTotalen(f).totaal), sin: f.pv?.code ?? "" };
  return { aan: (naarStedin ? bedrijf.stedinEmail : og?.email ?? f.email) ?? "", onderwerp: vulIn(s.onderwerp, v), tekst: vulIn(s.tekst, v) };
}

export type MailApp = "outlook" | "outlookWeb" | "gmail" | "deel" | "ander";
type AppInfo = { id: MailApp; label: string; uitleg: string };
// Op de computer: Outlook-programma (.eml mét bijlage), Outlook web / Gmail in de browser (pdf apart).
export const MAIL_APPS: AppInfo[] = [
  { id: "outlook", label: "Outlook (programma)", uitleg: "Opent een nieuwe mail mét de pdf als bijlage." },
  { id: "outlookWeb", label: "Outlook in de browser", uitleg: "Ontvanger en tekst staan erin; de pdf wordt gedownload — sleep hem in de mail." },
  { id: "gmail", label: "Gmail", uitleg: "Ontvanger, onderwerp en tekst staan erin; de pdf wordt gedownload — sleep hem in de mail." },
  { id: "ander", label: "Ander mailprogramma", uitleg: "Ontvanger en tekst staan erin; de pdf wordt gedownload — voeg hem toe als bijlage." },
];
// Op de telefoon gaat alles via het deelmenu: alleen zo komt de pdf als echte bijlage in de Gmail- of Outlook-app.
// (De Gmail-website kan op een telefoon geen nieuwe mail openen — daardoor kwam die leeg of verkeerd binnen.)
export const MAIL_APPS_MOBIEL: AppInfo[] = [
  { id: "gmail", label: "Gmail-app", uitleg: "Pdf en tekst gaan mee. Kies Gmail in het menu; het adres staat op je klembord." },
  { id: "outlook", label: "Outlook-app", uitleg: "Pdf en tekst gaan mee. Kies Outlook in het menu; het adres staat op je klembord." },
  { id: "deel", label: "Andere app (deelmenu)", uitleg: "Pdf en tekst gaan mee naar de app die je kiest." },
  { id: "ander", label: "Standaard mail-app zonder bijlage", uitleg: "Ontvanger en tekst staan erin; voeg de pdf zelf toe." },
];
export const isTelefoon = () => {
  try { return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)); } catch { return false; }
};
const APP_SLEUTEL = "wire.mailApp";
export const laatsteMailApp = (): MailApp | null => { try { return (localStorage.getItem(APP_SLEUTEL) as MailApp) || null; } catch { return null; } };
const onthoudMailApp = (a: MailApp) => { try { localStorage.setItem(APP_SLEUTEL, a); } catch { /* */ } };
export const kanDelenMetBestand = () => {
  try { return typeof navigator !== "undefined" && !!navigator.canShare && navigator.canShare({ files: [new File([new Blob(["x"])], "x.pdf", { type: "application/pdf" })] }); } catch { return false; }
};

function download(blob: Blob, naam: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const b64 = async (blob: Blob) => {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64Tekst = (t: string) => btoa(unescape(encodeURIComponent(t)));
const regels76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();

// Een .eml met "X-Unsent: 1": Outlook (en de meeste mailprogramma's) openen dit als concept dat je zo kunt versturen.
export async function maakEml(m: FactuurMail, bijlage: Blob, bijlageNaam: string): Promise<Blob> {
  const grens = `wire-${Math.random().toString(36).slice(2)}`;
  const delen = [
    `To: ${m.aan}`,
    `Subject: =?UTF-8?B?${b64Tekst(m.onderwerp)}?=`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${grens}"`,
    "",
    `--${grens}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    regels76(b64Tekst(m.tekst)),
    "",
    `--${grens}`,
    `Content-Type: ${bijlage.type || "application/pdf"}; name="${bijlageNaam}"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="${bijlageNaam}"`,
    "",
    regels76(await b64(bijlage)),
    "",
    `--${grens}--`,
    "",
  ];
  return new Blob([delen.join("\r\n")], { type: "message/rfc822" });
}

// De bijlage: voor Stedin de goedgekeurde factuur die Rox uploadde (als die er is), anders de eigen pdf
// (met SIN-nummer erop zodra dat is ingevuld).
export async function bijlageVoor(f: Factuur, soort: FactuurMailSoort): Promise<{ blob: Blob; naam: string }> {
  if (soort === "stedin" && f.pv?.goedgekeurdBestand?.startsWith("data:")) {
    const r = await fetch(f.pv.goedgekeurdBestand);
    return { blob: await r.blob(), naam: f.pv.goedgekeurdBestandsnaam || `Goedgekeurde_factuur_${f.nummer}.pdf` };
  }
  return { blob: await factuurPdfBlob(f), naam: factuurBestandsnaam(f) };
}

export type MailUitkomst = { bijlageMee: boolean; melding: string };
const q = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v.replace(/\r?\n/g, "\r\n"))}`).join("&");
const plakTip = (aan: string) => `Het adres ${aan} staat op je klembord — plak het bij "Aan" als het nog leeg is.`;

// Opent de mail in de gekozen app. Moet direct vanuit een tik worden aangeroepen: alles wat een venster of
// deelmenu opent gebeurt vóór de eerste await, anders blokkeert de browser het (30-12-2026).
export async function openFactuurMail(app: MailApp, m: FactuurMail, bijlage: { blob: Blob; naam: string } | null): Promise<MailUitkomst> {
  onthoudMailApp(app);
  const telefoon = isTelefoon();
  // Zonder bijlage (bv. een boeteherinnering zonder scan): alleen tekst.
  if (!bijlage) {
    if (telefoon && app !== "ander" && navigator.share) {
      const deel = navigator.share({ title: m.onderwerp, text: m.tekst });
      void navigator.clipboard?.writeText(m.aan).catch(() => {});
      await deel;
      return { bijlageMee: true, melding: `De tekst staat in de mail. Controleer het onderwerp ("${m.onderwerp}"). ${plakTip(m.aan)}` };
    }
    if (telefoon || app === "ander" || app === "outlook" || app === "deel") {
      window.location.href = `mailto:${encodeURIComponent(m.aan)}?${q({ subject: m.onderwerp, body: m.tekst })}`;
      return { bijlageMee: true, melding: "De mail is geopend met ontvanger, onderwerp en tekst. Controleer en verstuur." };
    }
    const url = app === "gmail"
      ? `https://mail.google.com/mail/?view=cm&fs=1&tf=1&${q({ to: m.aan, su: m.onderwerp, body: m.tekst })}`
      : `https://outlook.office.com/mail/deeplink/compose?${q({ to: m.aan, subject: m.onderwerp, body: m.tekst })}`;
    if (!window.open(url, "_blank")) throw new Error("popup");
    return { bijlageMee: true, melding: `${app === "gmail" ? "Gmail" : "Outlook"} is geopend in een nieuw tabblad met ontvanger, onderwerp en tekst.` };
  }
  const bestand = new File([bijlage.blob], bijlage.naam, { type: bijlage.blob.type || "application/pdf" });

  // Telefoon: Gmail/Outlook/andere app via het deelmenu, met de pdf als echte bijlage.
  if (telefoon && app !== "ander" && navigator.canShare?.({ files: [bestand] })) {
    const deel = navigator.share({ files: [bestand], title: m.onderwerp, text: `${m.tekst}` });
    void navigator.clipboard?.writeText(m.aan).catch(() => {});
    await deel;
    const appNaam = app === "gmail" ? "Gmail" : app === "outlook" ? "Outlook" : "de mail-app";
    return { bijlageMee: true, melding: `De pdf zit als bijlage in ${appNaam}. Controleer het onderwerp ("${m.onderwerp}"). ${plakTip(m.aan)}` };
  }
  if (app === "outlook") {
    download(await maakEml(m, bijlage.blob, bijlage.naam), bijlage.naam.replace(/\.[a-z0-9]+$/i, "") + ".eml");
    return { bijlageMee: true, melding: "Open het gedownloade mailbestand (.eml): Outlook opent een nieuwe mail met de factuur als bijlage. Controleer en klik op Verzenden." };
  }
  if (app === "deel") {
    const deel = navigator.share({ files: [bestand], title: m.onderwerp, text: m.tekst });
    void navigator.clipboard?.writeText(m.aan).catch(() => {});
    await deel;
    return { bijlageMee: true, melding: `De pdf zit erbij. ${plakTip(m.aan)}` };
  }
  if (app === "ander" || telefoon) {
    window.location.href = `mailto:${encodeURIComponent(m.aan)}?${q({ subject: m.onderwerp, body: m.tekst })}`;
    return { bijlageMee: false, melding: `Let op: voeg de pdf "${bijlage.naam}" zelf toe als bijlage.` };
  }
  // Computer + Gmail/Outlook in de browser: eerst het venster openen (anders popup-blokkade), dán de pdf downloaden.
  const url = app === "gmail"
    ? `https://mail.google.com/mail/?view=cm&fs=1&tf=1&${q({ to: m.aan, su: m.onderwerp, body: m.tekst })}`
    : `https://outlook.office.com/mail/deeplink/compose?${q({ to: m.aan, subject: m.onderwerp, body: m.tekst })}`;
  const venster = window.open(url, "_blank");
  if (!venster) throw new Error("popup");
  setTimeout(() => download(bijlage.blob, bijlage.naam), 400);
  return { bijlageMee: false, melding: `${app === "gmail" ? "Gmail" : "Outlook"} is geopend in een nieuw tabblad met ontvanger, onderwerp en tekst. De pdf "${bijlage.naam}" staat in je Downloads — sleep hem in de mail (of klik op de paperclip).` };
}
