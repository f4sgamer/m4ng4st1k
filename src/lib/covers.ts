import path from "node:path";

export const COVER_DIR = process.env.COVER_DIR || path.join(process.cwd(), ".data", "covers");
