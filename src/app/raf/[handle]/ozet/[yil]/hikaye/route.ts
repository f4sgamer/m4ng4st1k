import { NextResponse } from "next/server";
import { yearCard } from "@/lib/year-card";
import { publicYear } from "../data";

/** Herkese açık rafın yıllık özet hikâye görseli (1080×1920). */
export async function GET(_: Request, { params }: { params: Promise<{ handle: string; yil: string }> }) {
  const { handle, yil } = await params;
  const d = await publicYear(handle, yil);
  if (!d) return NextResponse.json({ error: "Bulunamadı" }, { status: 404 });
  return yearCard(d.summary, d.handle, "story");
}
