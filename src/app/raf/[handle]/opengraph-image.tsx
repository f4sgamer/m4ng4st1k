import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { publicUserShelf } from "@/db/queries";
import { hueOf, shortTitle, spineSize, spineStyle } from "@/lib/shelf";
import { SHELF_THEMES } from "@/lib/shelf-prefs";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mangastik kişisel raf kartı";

const tl = (kurus: number) => `${Math.round(kurus / 100).toLocaleString("tr-TR")} TL`;
// Türkçe karakterler (ğ, ş, ı, İ) için Latin Extended içeren Rubik fontu (OFL).
const fonts = Promise.all([
  readFile(join(process.cwd(), "src/assets/fonts/Rubik-ExtraBold.ttf")),
  readFile(join(process.cwd(), "src/assets/fonts/Rubik-Medium.ttf")),
]);

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const [profile, [bold, medium]] = await Promise.all([publicUserShelf((await params).handle), fonts]);
  const theme = profile ? SHELF_THEMES[profile.prefs.theme] : SHELF_THEMES.dergi;
  const { bg, ink, plank, accent } = theme.card;
  const dark = profile?.prefs.theme === "gece" || profile?.prefs.theme === "ceviz";
  const title = profile ? profile.prefs.title || `@${profile.handle} manga rafı` : "Mangastik rafı";
  const readPct = profile && profile.totalOwned > 0 ? Math.round((profile.totalRead / profile.totalOwned) * 100) : 0;

  // Gökkuşağı sırasıyla, kartın genişliğine sığdığı kadar sırt.
  const books = [...(profile?.shelves ?? [])].sort((a, b) => hueOf(a) - hueOf(b));
  const spines: { name: string; w: number; h: number; back: string; ink: string; cap: boolean }[] = [];
  let width = 0;
  for (const b of books) {
    const { w, h } = spineSize(b);
    const sw = Math.round(w * 1.15);
    if (width + sw + 4 > 1200 - 128) break;
    const st = spineStyle(b);
    spines.push({ name: shortTitle(b.title), w: sw, h: Math.round(h * 1.05), back: st.back, ink: st.ink, cap: st.kind === "cap" });
    width += sw + 4;
  }

  const stat = (label: string, value: string, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", padding: "10px 20px", background: dark ? "rgba(255,255,255,.08)" : "#ffffff", border: `4px solid ${ink}` }}>
      <div style={{ display: "flex", fontSize: 44, fontWeight: 800, color }}>{value}</div>
      <div style={{ display: "flex", fontSize: 20, fontWeight: 500, color: ink }}>{label}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: bg, color: ink, padding: "40px 64px 0", fontFamily: "Rubik", border: `12px solid ${ink}` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", background: "#e1002d", color: "#fff", padding: "6px 18px", fontSize: 26, fontWeight: 800 }}>MANGASTİK</div>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 500 }}>mangastik.com/raf/{profile?.handle ?? ""}</div>
        </div>
        <div style={{ display: "flex", fontSize: title.length > 26 ? 50 : 62, fontWeight: 800, marginTop: 18, lineHeight: 1.05 }}>{title}</div>
        <div style={{ display: "flex", gap: 16, marginTop: 18 }}>
          {stat("cilt", String(profile?.totalOwned ?? 0), accent)}
          {stat("seri", String(profile?.seriesCount ?? 0), ink)}
          {stat("okundu", `%${readPct}`, dark ? "#7CF29C" : "#00713d")}
          {stat("raf değeri", tl(profile?.marketValue ?? 0), ink)}
          {stat("takipçi", String(profile?.followerCount ?? 0), ink)}
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "flex-end", gap: 4, marginTop: 16 }}>
          {spines.map((s, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                width: s.w,
                height: s.h,
                background: s.back,
                borderTop: s.cap ? `22px solid ${s.ink}` : "2px solid rgba(21,21,43,.4)",
                borderLeft: "2px solid rgba(21,21,43,.4)",
                borderRight: "2px solid rgba(0,0,0,.35)",
                overflow: "hidden",
              }}
            >
              <div style={{ display: "flex", transform: "rotate(90deg)", whiteSpace: "nowrap", fontSize: Math.min(17, Math.round(s.w * 0.42)), fontWeight: 800, color: s.ink }}>
                {s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name}
              </div>
            </div>
          ))}
          {!spines.length && <div style={{ display: "flex", fontSize: 28, marginBottom: 40 }}>Raf yeni kuruluyor…</div>}
        </div>
        <div style={{ display: "flex", height: 26, marginLeft: -64, marginRight: -64, background: plank, borderTop: `4px solid ${ink}` }} />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Rubik", data: bold, weight: 800, style: "normal" },
        { name: "Rubik", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
