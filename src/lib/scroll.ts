// De app scrollt niet op de pagina zelf, maar in de <main>-kolom naast het menu (zie App.tsx).
// window.scrollTo doet daar dus niets. Open je vanuit een lijst een detailpagina, dan blijft die kolom
// staan waar je stond — en land je middenin de nieuwe pagina. Vandaar deze helper.
export const HOOFDINHOUD_ID = "hoofdinhoud";

// 22-12-2026: alleen scrollTop = 0 was niet genoeg. Veeg je met je vinger en tik je meteen op een ander
// kopje, dan loopt het "uitrollen" (momentum) van iOS gewoon door en zet de kolom na onze 0 weer ergens
// in het midden. Daarom: het uitrollen stoppen (heel even overflow uit), bovenaan zetten, en dat nog een
// paar keer herhalen terwijl de nieuwe pagina opbouwt (inhoud die later binnenkomt kan ook schuiven).
// Ook de pagina zelf (window) gaat naar boven: in de gewone browser kan die soms mee-schuiven.
export function scrollNaarBoven(): void {
  const naarBoven = () => {
    const el = document.getElementById(HOOFDINHOUD_ID);
    if (el) el.scrollTop = 0;
    if (window.scrollY) window.scrollTo(0, 0);
    if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
  };
  const el = document.getElementById(HOOFDINHOUD_ID);
  if (el) {
    const oud = el.style.overflowY;
    el.style.overflowY = "hidden"; // stopt het doorrollen van een veeg
    naarBoven();
    requestAnimationFrame(() => { el.style.overflowY = oud; naarBoven(); });
  } else naarBoven();
  for (const ms of [50, 150, 300]) setTimeout(naarBoven, ms);
}
