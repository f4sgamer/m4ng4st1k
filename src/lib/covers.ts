import path from "node:path";

export const COVER_DIR = process.env.COVER_DIR || path.join(process.cwd(), ".data", "covers");

/** Bundan dar kapak sitede kullanılmaz: ana sayfa panelinde ve kartlarda bulanık görünür. */
export const MIN_COVER_WIDTH = 300;
