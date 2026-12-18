// Drie VOORBEELD-checklists "Checklist Consument Saneren" (18-12-2026), op verzoek van Tijn om een goede
// indruk van de werkwijze te krijgen. Alle adressen, namen, telefoonnummers en datums zijn fictief.
// Ze hangen aan het PD-nummer "VOORBEELD" en staan op de Saneren-pagina onder "Voorbeeldchecklists".
import type { SaneerChecklist } from "./types";

export const VOORBEELD_PD = "VOORBEELD";
const nu = "2026-12-18T14:00:00.000Z";
const basis = { aangemaakt: nu, bijgewerktOp: nu, bron: "handmatig" as const, pdNummer: VOORBEELD_PD };

export const SANEER_CHECKLIST_VOORBEELDEN: SaneerChecklist[] = [
  {
    ...basis, id: "cl-voorbeeld-1",
    velden: {
      postcode: "3021 XA", adres: "Voorbeeldstraat 2 - 16, Rotterdam",
      primair: "Centrale HAK in kelder", secundair: "Meterkasten per woning in portiek",
      aantalAansluitingen: "8", cvz: "Nee", meternrCvz: "",
      datumUitvoering: "12-01-2027",
      werkvoorbereider: "J. de Vries (Stedin)", technischSchouwer: "M. Bakker", datumSchouw: "02-12-2026",
      afsprakenmaker: "Rene", datumAfgegeven: "07-12-2026", datumBevestigd: "16-12-2026",
      typeAanslKabel: "GPLK", typeAanslKabelNotitie: "4x25 Cu", lengteAanslKabel: "14 m", centraleHakVanafGevel: "3 m",
      typeLsKabel: "4x150 Al", aantalCoups: "1", hoofdzekeringPrimair: "160 A", asbest: "Nee",
      typeCentraleHak: "Staal", graafwerk: "Nee", kraan: "Geen kraan", typeSanering: "Jute",
      klusbedrijf: "Nee", liftIntercom: "Ja", liftIntercomNotitie: "Intercom, code via beheerder",
      verkeerplan: "Geen", winkelsGarages: "Nee", winkelsGaragesNotitie: "",
      werkplan: "Nee", trap: "Ja", schakelplan: "Ja", lasdozen: "Ja",
      sleutel: "Ja", sleutelNotitie: "Kelder, sleutel bij nr. 2", secundaireStaal: "Nee",
      beheerderMakelaar: "Nee", beheerderNotitie: "", kruipluik: "Nee", kruipluikToestand: "",
    },
    bewoners: [
      { huisnr: "2", naam: "Fam. Jansen", telefoon: "06-12345601", opmerking: "Heeft keldersleutel, thuis vanaf 8.00" },
      { huisnr: "4", naam: "Dhr. Pietersen", telefoon: "06-12345602", opmerking: "" },
      { huisnr: "6", naam: "Mevr. El Amrani", telefoon: "06-12345603", opmerking: "Graag eerst bellen, werkt 's middags" },
      { huisnr: "8", naam: "Fam. de Groot", telefoon: "06-12345604", opmerking: "" },
      { huisnr: "10", naam: "Dhr. Visser", telefoon: "06-12345605", opmerking: "Hond aanwezig" },
      { huisnr: "12", naam: "Mevr. Smit", telefoon: "06-12345606", opmerking: "Oudere dame, zoon aanwezig (06-12345607)" },
      { huisnr: "14", naam: "Fam. Yilmaz", telefoon: "06-12345608", opmerking: "" },
      { huisnr: "16", naam: "Dhr. Bos", telefoon: "06-12345609", opmerking: "Meterkast vol spullen, is gevraagd vrij te maken" },
    ],
    opmerkingen: "Schouw 02-12: centrale HAK in de kelder, staal, goed bereikbaar via trap. Juteaansluiting, geen graafwerk nodig. Stroomonderbreking ca. 4 uur — alle 8 bewoners moeten dezelfde dag thuis zijn. Poster 2 weken van tevoren in de portiek hangen.",
  },
  {
    ...basis, id: "cl-voorbeeld-2",
    velden: {
      postcode: "2512 VB", adres: "Proefkade 41 - 51, Den Haag",
      primair: "Kabel vanaf straat naar gevel", secundair: "Meterkasten in gang begane grond",
      aantalAansluitingen: "6", cvz: "Ja", meternrCvz: "E0031 4002 1180 56",
      datumUitvoering: "19-01-2027",
      werkvoorbereider: "S. Mulder (Stedin)", technischSchouwer: "K. Hendriks", datumSchouw: "04-12-2026",
      afsprakenmaker: "Anthony", datumAfgegeven: "08-12-2026", datumBevestigd: "",
      typeAanslKabel: "VO", typeAanslKabelNotitie: "", lengteAanslKabel: "22 m", centraleHakVanafGevel: "0,5 m",
      typeLsKabel: "4x95 Al", aantalCoups: "2", hoofdzekeringPrimair: "100 A", asbest: "Ja",
      typeCentraleHak: "Bakeliet", graafwerk: "Ja", kraan: "Geen kraan", typeSanering: "Asbest",
      klusbedrijf: "Ja", liftIntercom: "Nee", liftIntercomNotitie: "",
      verkeerplan: "Stoep", winkelsGarages: "Ja", winkelsGaragesNotitie: "Kapper op nr. 41 (begane grond)",
      werkplan: "Ja", trap: "Nee", schakelplan: "Ja", lasdozen: "Nee",
      sleutel: "Nee", sleutelNotitie: "", secundaireStaal: "Ja",
      beheerderMakelaar: "Nee", beheerderNotitie: "", kruipluik: "Ja", kruipluikToestand: "Nat",
    },
    bewoners: [
      { huisnr: "41", naam: "Kapsalon (voorbeeld)", telefoon: "070-1234561", opmerking: "Bedrijf: liefst op maandag (gesloten)" },
      { huisnr: "43", naam: "Mevr. Koster", telefoon: "06-12345611", opmerking: "" },
      { huisnr: "45", naam: "Dhr. Brouwer", telefoon: "06-12345612", opmerking: "Nog geen akkoord op datum — terugbellen" },
      { huisnr: "47", naam: "Fam. Dekker", telefoon: "06-12345613", opmerking: "" },
      { huisnr: "49", naam: "Dhr. van Dijk", telefoon: "", opmerking: "Geen nummer, briefje achtergelaten" },
      { huisnr: "51", naam: "Mevr. Meijer", telefoon: "06-12345614", opmerking: "Thuiswerker, vraagt om korte onderbreking" },
    ],
    opmerkingen: "Schouw 04-12: bakelieten HAK met asbesthoudend materiaal — asbestsanering met werkplan, klusbedrijf nodig voor afwerking meterkast. Kruipruimte nat, laarzen mee. Graafwerk in de stoep, verkeerplan stoep aanvragen. Datum nog niet bevestigd: nr. 45 en nr. 49 ontbreken.",
  },
  {
    ...basis, id: "cl-voorbeeld-3",
    velden: {
      postcode: "3514 TK", adres: "Testplein 1 - 19 (oneven), Utrecht",
      primair: "Centrale HAK in bergingengang", secundair: "Meterkasten per verdieping",
      aantalAansluitingen: "10", cvz: "Nee", meternrCvz: "",
      datumUitvoering: "26-01-2027",
      werkvoorbereider: "R. Kok (Stedin)", technischSchouwer: "M. Bakker", datumSchouw: "09-12-2026",
      afsprakenmaker: "Patrick", datumAfgegeven: "10-12-2026", datumBevestigd: "17-12-2026",
      typeAanslKabel: "GPLK", typeAanslKabelNotitie: "4x35 Cu", lengteAanslKabel: "9 m", centraleHakVanafGevel: "6 m",
      typeLsKabel: "4x150 Al", aantalCoups: "1", hoofdzekeringPrimair: "200 A", asbest: "Nee",
      typeCentraleHak: "Kunststof", graafwerk: "Nee", kraan: "Geen kraan", typeSanering: "Rubber",
      klusbedrijf: "Nee", liftIntercom: "Ja", liftIntercomNotitie: "Lift buiten gebruik tijdens werk",
      verkeerplan: "Parkeervakken", winkelsGarages: "Nee", winkelsGaragesNotitie: "",
      werkplan: "Nee", trap: "Nee", schakelplan: "Ja", lasdozen: "Ja",
      sleutel: "Ja", sleutelNotitie: "Bergingengang via beheerder", secundaireStaal: "Nee",
      beheerderMakelaar: "Ja", beheerderNotitie: "Woonstichting Voorbeeld, 030-1234560", kruipluik: "Nee", kruipluikToestand: "",
    },
    bewoners: [
      { huisnr: "1", naam: "Dhr. Willems", telefoon: "06-12345621", opmerking: "" },
      { huisnr: "3", naam: "Mevr. Hoekstra", telefoon: "06-12345622", opmerking: "Rolstoel — lift valt uit, buren helpen" },
      { huisnr: "5", naam: "Fam. Bakker", telefoon: "06-12345623", opmerking: "" },
      { huisnr: "7", naam: "Dhr. Kaya", telefoon: "06-12345624", opmerking: "Akkoord via WhatsApp" },
      { huisnr: "9", naam: "Mevr. Peters", telefoon: "06-12345625", opmerking: "" },
      { huisnr: "11", naam: "Fam. van Leeuwen", telefoon: "06-12345626", opmerking: "Baby — graag na 9.00" },
      { huisnr: "13", naam: "Dhr. Vos", telefoon: "06-12345627", opmerking: "" },
      { huisnr: "15", naam: "Mevr. Jacobs", telefoon: "06-12345628", opmerking: "Sleutel bij buren op nr. 13" },
      { huisnr: "17", naam: "Fam. Sanders", telefoon: "06-12345629", opmerking: "" },
      { huisnr: "19", naam: "Dhr. Prins", telefoon: "06-12345630", opmerking: "Medische apparatuur — vooraf melden bij Stedin" },
    ],
    opmerkingen: "Schouw 09-12: kunststof centrale HAK in de bergingengang, sleutel via woonstichting ophalen. Rubberen aansluiting, geen graafwerk. Twee parkeervakken laten afzetten voor de bus. Nr. 19 heeft medische apparatuur: Stedin vooraf informeren. Alle 10 bewoners akkoord op 26-01.",
  },
];
