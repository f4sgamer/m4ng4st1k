import { dr, kitapyurdu, type StoreAdapter } from "./adapters";
import { EXTRA } from "./stores";

/** Sıra önemli: kataloğu kuran mağazalar önce. */
export const ADAPTERS: StoreAdapter[] = [kitapyurdu, dr, ...EXTRA];
