import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { yearCard } from "@/lib/year-card";
import { cleanYear, yearSummary } from "@/lib/year-summary";

/** Giriş yapan kullanıcının yıllık özet hikâye görseli (raf gizli olsa da indirilebilir). */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
  const year = cleanYear(new URL(req.url).searchParams.get("yil"));
  return yearCard(await yearSummary(user.id, year), user.handle, "story");
}
