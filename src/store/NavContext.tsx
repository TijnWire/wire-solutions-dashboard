import { createContext, useContext } from "react";

export type NavTarget = { ronde?: string; brievenMap?: string; locatie?: string; klantKey?: string; project?: string; factuur?: string; nieuwFactuurProject?: string; loonWeek?: string; saneringId?: string; saneerPd?: string; gasProject?: string; tauwId?: string; buurtaanpakId?: string; medewerker?: string; voorschouwMap?: string; schouwMap?: string } | null;

export const NavContext = createContext<{
  navigeer: (key: string, target?: NavTarget) => void;
}>({ navigeer: () => {} });

export const useNav = () => useContext(NavContext);
