// Adreslijsten bodemonderzoeken (Afsprakenlijst Stedin | TAUW, 25-11-2026; Lexmond 30-11-2026), per plaats.
// [straat, huisnummer, toevoeging, postcode, opmerking]
export const BODEM_ADRESSEN_SEED: Record<string, [string, string, string, string, string][]> = {
  // Loenersloot (15-12-2026, lijst Stedin).
  "Loenersloot": [
    ["Binnenweg", "9", "", "3634AD", ""],
    ["Binnenweg", "59", "", "3634AE", ""],
    ["Binnenweg", "51", "", "3634AE", ""],
    ["Binnenweg", "93", "", "3634AG", ""],
    ["Binnenweg", "77", "", "3634AG", ""],
    ["Binnenweg", "22", "", "3634AH", ""],
    ["Binnenweg", "24", "A", "3634AH", ""],
    ["Binnenweg", "28", "", "3634AH", ""],
    ["Angstelpad", "2", "", "3634AM", ""],
    ["Angstelpad", "12", "", "3634AM", ""],
    ["Angstelpad", "14", "", "3634AM", ""],
    ["Angstelpad", "18", "", "3634AM", ""],
    ["Angstelpad", "20", "", "3634AM", ""],
    ["Rijksstraatweg", "204", "", "3634AN", ""],
    ["Rijksstraatweg", "202", "", "3634AN", ""],
    ["Rijksstraatweg", "206", "", "3634AN", ""],
    ["Rijksstraatweg", "244", "B", "3634AN", ""],
    ["Rijksstraatweg", "242", "", "3634AN", ""],
    ["Rijksstraatweg", "238", "", "3634AN", ""],
    ["Slotlaan", "13", "", "3634AP", ""],
    ["Rijksstraatweg", "248", "", "3634AN", ""],
  ],
  // Berkel en Rodenrijs & Bleiswijk (14-12-2026, lijst Stedin). Industrieweg 34 is er weer af.
  "Berkel en Rodenrijs & Bleiswijk": [
    ["Kleihoogt", "3", "", "2651KV", "2 uur nodig"],
    ["Kleihoogt", "4", "", "2651KV", "1 uur"],
    ["Kleihoogt", "5", "", "2651KV", "1 uur"],
    ["Kleihoogt", "15", "", "2651KV", "1 uur"],
    ["Kleihoogt", "17", "", "2651KV", "2 uur nodig"],
    ["Kleihoogt", "30", "", "2651KV", "1 uur"],
    ["Kleihoogt", "32", "", "2651KV", "3 uur"],
    ["Strikkade", "32", "", "2651KX", "Let op: hier dient de be… (opmerking loopt door op de Stedin-lijst, even nakijken)"],
    ["Kleihoogt", "53", "", "2651KV", "1 uur"],
    ["Kleihoogt", "55", "", "2651KV", "1 uur"],
    ["Industrieweg", "34", "", "", ""],
    ["Rottedijk", "5", "", "2665KS", "Bleiswijk · 1 uur"],
    ["Kooilaan", "6", "", "2665KR", "Bleiswijk · 3 uur werk"],
    ["Hoekeindseweg", "63", "", "2665KB", "Bleiswijk · 1 uur"],
  ],
  "Loenen aan de Vecht": [
    ["Brederstraat", "3", "", "3632AD", ""],
    ["Brugstraat", "18", "", "3632EH", ""],
    ["Driehovenlaan", "1", "", "3632BH", ""],
    ["Hoefijzer", "19", "", "3632EM", ""],
    ["Kerklaan", "7", "", "3632AK", ""],
    ["Koningin Wilhelminaweg", "3", "", "3632EV", ""],
    ["Molendijk", "9", "", "3632EM", ""],
    ["Molendijk", "19", "", "3632EM", ""],
    ["Moleneind", "4", "", "3632DA", ""],
    ["Oud Over", "45", "", "", ""],
    ["Oud Over", "47", "", "3632VA", ""],
    ["Oud Over", "55", "", "", ""],
    ["Oud Over", "69", "", "3632VB", ""],
    ["Oud Over", "72", "", "3632VE", ""],
    ["Oud Over", "72", "a", "3632VE", ""],
    ["Oud Over", "102", "", "3632VG", ""],
    ["Oud Over", "102", "t 1", "3632VG", ""],
    ["Oud Over", "127", "ws", "", ""],
    ["Oud Over", "128", "", "3632VG", ""],
    ["Oud Over", "146", "", "3632VG", ""],
    ["Rijksstraatweg", "81", "", "3632AA", ""],
    ["Rijksstraatweg", "83", "", "3632AA", ""],
    ["Slootdijk", "4", "", "3632AM", ""],
    ["Vreelandseweg", "26", "", "3632ER", ""],
    ["Vreelandseweg", "27", "a", "3632ER", ""],
  ],
  "Nieuwersluis": [
    ["Mijndensedijk", "37", "", "3631NN", ""],
    ["Mijndensedijk", "41", "", "3631NN", ""],
    ["Mijndensedijk", "60", "", "3631NP", ""],
    ["Mijndensedijk", "62", "", "3631NP", ""],
    ["Rijksstraatweg", "11", "", "3631AA", ""],
    ["Rijksstraatweg", "13", "", "3631AA", ""],
    ["Rijksstraatweg", "23", "", "3631AA", ""],
    ["Zandpad", "3", "", "3631NK", ""],
    ["Zandpad", "14", "", "3631NK", ""],
  ],
  "Vreeland": [
    ["Breedstraat", "9", "", "3633AX", "Deze boringen vallen binnen de kadastrale grens (in de stoep)"],
    ["Breedstraat", "13", "", "3633AX", "Deze boringen vallen binnen de kadastrale grens (in de stoep)"],
    ["Duinkerken", "7", "", "3633EM", ""],
    ["Kerkplein", "1", "", "3633BG", ""],
    ["Kerkplein", "5", "", "3633BG", ""],
    ["Kleizuwe", "107", "", "3633AG", ""],
    ["Kleizuwe", "119", "", "3633AG", ""],
    ["Kleizuwe", "121", "", "3633AG", ""],
    ["Kleizuwe", "123", "", "3633AG", ""],
    ["Kleizuwe", "125", "", "3633AG", ""],
    ["Kleizuwe", "127", "", "3633AG", ""],
    ["Lindengracht", "21", "", "3633AS", ""],
    ["Loenenseweg", "1", "", "3633DA", ""],
    ["Nigtevechtseweg", "1", "", "3633XR", ""],
    ["Raadhuislaan", "1", "", "3633AP", ""],
    ["Raadhuislaan", "3", "", "3633AP", ""],
    ["Raadhuislaan", "9", "", "3633AP", ""],
  ],
  "Lexmond": [
    ["Rozemarijnsteeg", "6", "", "4128BL", ""],
    ["Nieuwe Rijksweg", "33", "", "4128BM", ""],
    ["Nieuwe Rijksweg", "29", "", "4128BM", ""],
    ["Nieuwe Rijksweg", "56", "A", "4128BN", ""],
    ["Nieuwe Rijksweg", "56", "", "4128BN", ""],
    ["Nieuwe Rijksweg", "54", "", "4128BN", ""],
    ["Nieuwe Rijksweg", "48", "", "4128BN", ""],
    ["Nieuwe Rijksweg", "46", "", "4128BN", ""],
    ["Nieuwe Rijksweg", "40", "", "4128BN", ""],
    ["Nieuwe Rijksweg", "130", "", "4128BP", ""],
    ["Nieuwe Rijksweg", "126", "", "4128BP", ""],
    ["Kom Lekdijk", "45", "", "4128BT", ""],
    ["Kom Lekdijk", "41", "", "4128BT", ""],
    ["Kom Lekdijk", "27", "", "4128BT", ""],
    ["Kom Lekdijk", "90", "", "4128BV", ""],
    ["Kom Lekdijk", "52", "", "4128BV", ""],
    ["Kom Lekdijk", "50", "", "4128BV", ""],
    ["Kom Lekdijk", "38", "", "4128BV", ""],
    ["Kom Lekdijk", "26", "", "4128BV", ""],
    ["De Laak", "61", "A", "4128BW", ""],
    ["De Laak", "61", "", "4128BW", ""],
    ["Dorpsstraat", "109", "", "4128BX", ""],
    ["Dorpsstraat", "99", "A", "4128BX", ""],
    ["De Laak", "36", "", "4128CB", ""],
    ["Kortenhoevendijk", "59", "", "4128CN", "Woonhuis"],
    ["Kortenhoevenseweg", "61", "", "4128CN", ""],
    ["Kortenhoevenseweg", "38", "A", "4128CR", ""],
    ["Kortenhoevensedijk", "9", "A", "4128CV", ""],
    ["Kortenhoevensedijk", "9", "", "4128CV", ""],
    ["Lijsterbeslaan", "63", "", "4128SM", ""],
  ],
};

// Later van de lijst gehaald (01-12-2026, Lexmond): Nieuwe Rijksweg 56A, Kom Lekdijk 90, De Laak 61A en 61,
// Dorpsstraat 109, Kortenhoevensedijk 9A. De lijst hierboven blijft gelijk, zodat de vaste id's kloppen.
// 09-12-2026: Kom Lekdijk 50 (bodem-lexmond-17) bestaat niet.
export const BODEM_VERWIJDERD = ["bodem-lexmond-4", "bodem-lexmond-15", "bodem-lexmond-17", "bodem-lexmond-20", "bodem-lexmond-21", "bodem-lexmond-22", "bodem-lexmond-28", "bodem-loenen-aan-de-vecht-17", "bodem-loenen-aan-de-vecht-18", "bodem-vreeland-1", "bodem-lexmond-23", "bodem-lexmond-24", "bodem-berkel-en-rodenrijs-11", "bodem-berkel-en-rodenrijs-bleiswijk-11"]; // 14-12: Industrieweg 34 weg // 09-12: Loenen Oud Over 102 T1 en 127, Vreeland Breedstraat 9 weg; 11-12: Lexmond Dorpsstraat 99A en De Laak 36 weg
// Adressen die niet bestaan, ook als ze met een ander id (bijv. handmatig) zijn toegevoegd: [project, straat, huisnummer+toevoeging].
export const BODEM_BESTAAT_NIET: [string, string, string][] = [["bodem:lexmond", "kom lekdijk", "50"]];
// Verbeterde straatnamen (op id).
// Adressen die bij een andere plaats horen: [van-project, straat, huisnummer, naar-plaats]
// Molendijk 9 (09-12-2026): afspraak gemaakt binnen Nieuwersluis, bewoner kon geen andere datum.
export const BODEM_VERPLAATST: [string, string, string, string][] = [["bodem:loenen aan de vecht", "molendijk", "9", "Nieuwersluis"]];
// Toevoeging aanpassen (09-12-2026): Kerklaan 7 → Kerklaan 7B (Loenen aan de Vecht).
export const BODEM_TOEVOEGING_CORRECTIE: Record<string, string> = { "bodem-loenen-aan-de-vecht-5": "B" };
export const BODEM_STRAAT_CORRECTIE: Record<string, string> = { "bodem-lexmond-25": "Kortenhoevenseweg" };
// Later (weer) toegevoegd. Eigen, nieuwe id's: een eerder verwijderd id komt niet terug.
// [id, plaats, straat, huisnummer, toevoeging, postcode, opmerking]
export const BODEM_EXTRA: [string, string, string, string, string, string, string][] = [
  ["bodem-lexmond-31", "Lexmond", "Dorpsstraat", "109", "", "4128BX", ""], // 01-12-2026: weer op de lijst
  ["bodem-lexmond-x56a", "Lexmond", "Nieuwe Rijksweg", "56", "A", "4128BN", ""], // 09-12-2026: weer op de lijst
];
