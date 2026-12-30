import {
  Waypoints,
  LayoutDashboard,
  CalendarCheck,
  Mailbox,
  Sun,
  FileText,
  Users,
  Contact,
  BookOpen,
  UserCog,
  Settings,
  ClipboardList,
  ClipboardCheck,
  Receipt,
  Wallet,
  Clock,
  AlertTriangle,
  CalendarDays,
  CalendarClock,
  Plane,
  Building2,
  Shovel,
  Flame,
  // Cable, — hoort bij Buurtaanpak; terug zodra die weer in het menu staat
  Briefcase,
  Megaphone,
  type LucideIcon,
  Workflow,
  FlaskConical,
} from "lucide-react";
import type { Role } from "./types";
import { magMededelingPlaatsen } from "./mededelingen";
import { DEMO } from "./demo";

// Urenstaat staat helemaal uit (30-12-2026): niet in het menu, niet via knoppen of zoeken, en de pagina
// opent niet meer. De code en de opgeslagen uren blijven bewaard. Terugzetten: zet dit op true.
export const URENSTAAT_AAN = false;

export type NavGroup = "Werk" | "Projecten" | "Operatie" | "Boekhouding" | "Bedrijfsdata" | "Systeem";

export type NavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  group: NavGroup;
  roles: Role[];
  // Niet in het menu en de mobiele onderbalk, maar de pagina blijft gewoon bestaan en bereikbaar via
  // links (dashboard-tegels, meldingen, Mijn werk). De rol-controle (roles/magZien) blijft ook gelden.
  verborgen?: boolean;
};

// HR ziet alles (personeelszaken/boekhouding) — daarom in élke rol-groep opgenomen.
const ALLE: Role[] = ["eigenaar", "beheer", "hr", "monteur"];
const LEIDING: Role[] = ["eigenaar", "beheer", "hr"];

// Project-onderdelen waarvan de eigenaar de toegang per werknemer kan aan-/uitzetten (Toegang-pagina).
// Werk (Mijn werk, Projecten, Agenda, Mededelingen), Kennisbank en Communicatie blijven ALTIJD zichtbaar;
// Boekhouding, Klanten & Database en beheer zijn sowieso leiding-only (werknemers zien die niet).
export const WERKNEMER_TOEGANG: { key: string; label: string }[] = [
  { key: "brieven", label: "Brieven" },
  { key: "saneren", label: "Saneren" },
  { key: "voorschouwen", label: "Voorschouwen" },
  { key: "schouwafspraken", label: "Schouwafspraken" },
  { key: "tauw", label: "Bodemonderzoeken" },
  { key: "gas", label: "Gasleidingen" },
];
export const WERKNEMER_TOEGANG_KEYS = WERKNEMER_TOEGANG.map((x) => x.key);

export const NAV: NavItem[] = [
  { key: "mijnwerk", label: "Mijn werk", icon: ClipboardList, group: "Werk", roles: ALLE },
  { key: "agenda", label: "Agenda", icon: CalendarDays, group: "Werk", roles: ALLE },
  // Mededelingen: alleen in het menu bij Tijn, Remon, Willem en Roxanne (zie magZien).
  { key: "mededelingen", label: "Mededelingen", icon: Megaphone, group: "Werk", roles: ALLE },

  { key: "brieven", label: "Brieven", icon: Mailbox, group: "Projecten", roles: ALLE },
  { key: "tauw", label: "Bodemonderzoeken", icon: Shovel, group: "Projecten", roles: ALLE },
  { key: "buurtaanpak", label: "Buurtaanpak", icon: Waypoints, group: "Projecten", roles: ALLE },
  { key: "gas", label: "Gasleidingen", icon: Flame, group: "Projecten", roles: ALLE },
  { key: "saneren", label: "Saneren", icon: Building2, group: "Projecten", roles: ALLE },
  { key: "schouwafspraken", label: "Schouwafspraken", icon: CalendarClock, group: "Projecten", roles: ALLE },
  { key: "voorschouwen", label: "Voorschouwen", icon: ClipboardCheck, group: "Projecten", roles: ALLE },

  // Afspraken staat niet meer in het menu (op verzoek). Pagina en gegevens blijven bestaan;
  // om het terug te zetten hoeft alleen `verborgen: true` weg.
  { key: "afspraken", label: "Afspraken", icon: CalendarCheck, group: "Operatie", roles: LEIDING, verborgen: true },
  { key: "kennisbank", label: "Veelgestelde vragen", icon: BookOpen, group: "Operatie", roles: ALLE },
  // Werkprocessen: eigen menu-item onder Veelgestelde vragen (was een tabblad in Klanten & Documenten).
  { key: "werkprocessen", label: "Werkprocessen", icon: Workflow, group: "Operatie", roles: LEIDING },
  { key: "klanten", label: "Klantgegevens", icon: Contact, group: "Operatie", roles: LEIDING },

  { key: "facturen", label: "Facturen", icon: Receipt, group: "Boekhouding", roles: LEIDING },
  // Urenstaat is niet meer nodig (uit het menu op verzoek); de pagina en gegevens blijven bewaard.
  { key: "urenstaat", label: "Urenstaat", icon: Clock, group: "Boekhouding", roles: LEIDING, verborgen: true },
  // Loonstroken en Boetes staan ook bij de werknemer in het menu. De pagina's laten hem uitsluitend
  // zijn eigen regels zien (filter op medewerkerId) en alle knoppen om iets aan te maken, te wijzigen
  // of te verwijderen zijn leiding-only. Je eigen loonstrook is van jou; die van een ander niet.
  { key: "loonstroken", label: "Loonstroken", icon: Wallet, group: "Boekhouding", roles: ALLE },
  // Documenten: geen eigen kopje meer (15-12-2026) — per project terug te vinden in het archief.
  { key: "documenten", label: "Documenten", icon: FileText, group: "Boekhouding", roles: LEIDING, verborgen: true },
  // Werknemers zien op Vrije dagen en Verlof uitsluitend hun eigen gegevens.
  { key: "vrijedagen", label: "Vrije dagen", icon: Sun, group: "Boekhouding", roles: ALLE },
  { key: "verlof", label: "Verlof", icon: Plane, group: "Boekhouding", roles: ALLE },
  { key: "boetes", label: "Boetes", icon: AlertTriangle, group: "Boekhouding", roles: ALLE },
  { key: "medewerkers", label: "Medewerkers", icon: Users, group: "Boekhouding", roles: LEIDING, verborgen: true },

  // Alleen in de demo-omgeving: klopt wat de collega's indienen met wat het systeem toont?
  ...(DEMO ? [{ key: "demo", label: "Demo-inzichten", icon: FlaskConical, group: "Bedrijfsdata" as NavGroup, roles: LEIDING }] : []),
  { key: "overzicht", label: "Dashboard", icon: LayoutDashboard, group: "Bedrijfsdata", roles: LEIDING },
  // Projectbeheer tussen Dashboard en Team (14-12-2026).
  { key: "projectbeheer", label: "Projectbeheer", icon: Briefcase, group: "Bedrijfsdata", roles: LEIDING },
  { key: "team", label: "Team", icon: Users, group: "Bedrijfsdata", roles: LEIDING },
  { key: "beheer", label: "Gebruikers & toegang", icon: UserCog, group: "Systeem", roles: LEIDING },
  // Bij de werknemer staat hier alleen het tabblad Sync & back-up: kan mijn telefoon bij de gegevens
  // van het team? Dat wil je zelf kunnen nakijken zonder eerst iemand te moeten bellen.
  { key: "instellingen", label: "Instellingen", icon: Settings, group: "Systeem", roles: ALLE },
];

export const GROUPS: NavGroup[] = ["Werk", "Projecten", "Operatie", "Boekhouding", "Bedrijfsdata", "Systeem"];
// Wat er in het menu boven elke groep staat (de interne namen blijven gelijk, zodat toegang e.d. niet verandert).
export const GROEP_LABEL: Record<NavGroup, string> = {
  Werk: "Voor mij",
  Projecten: "Projecten",
  Operatie: "Hulpmiddelen",
  Boekhouding: "Kantoor",
  Bedrijfsdata: "Inzicht",
  Systeem: "Achter de schermen",
};

// Bepaalt of een gebruiker een menu-item mag zien.
// Beheerders zien beheer-onderdelen alleen als de eigenaar dat gebied heeft toegewezen.
export function magZien(user: { id?: string; rol: Role; beheerRechten?: string[]; toegang?: string[]; boekhouder?: boolean }, item: NavItem): boolean {
  if (item.key === "mededelingen") return magMededelingPlaatsen(user);
  // De boekhouder (bijv. Roxanne) ziet Facturen, ook als medewerker.
  if (item.key === "facturen" && user.boekhouder) return true;
  if (!item.roles.includes(user.rol)) return false;
  // Alleen voor beheerders, en alleen beheer-onderdelen (niet de items die ook voor werknemers zijn)
  if (user.rol === "beheer" && !item.roles.includes("monteur")) {
    if (!user.beheerRechten) return true; // geen beperking ingesteld = alles
    return user.beheerRechten.includes(item.key);
  }
  // Werknemer: de eigenaar kan de toegang tot werk-onderdelen per persoon beperken.
  if (user.rol === "monteur" && WERKNEMER_TOEGANG_KEYS.includes(item.key)) {
    if (!user.toegang) return true; // geen beperking ingesteld = alles
    return user.toegang.includes(item.key);
  }
  return true;
}
