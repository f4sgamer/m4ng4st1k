import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { MONTHS_TR, yearPersona, type YearSummary } from "./year-summary";

// Türkçe karakterler için Rubik (OFL); raf kartıyla aynı yazı tipi.
const fonts = Promise.all([
  readFile(join(process.cwd(), "src/assets/fonts/Rubik-ExtraBold.ttf")),
  readFile(join(process.cwd(), "src/assets/fonts/Rubik-Medium.ttf")),
]);

const INK = "#15152b";
const RED = "#e1002d";
const YELLOW = "#FFDC00";
const tl = (kurus: number) => `${Math.round(kurus / 100).toLocaleString("tr-TR")} TL`;

/**
 * Yıllık özet kartı. "og": 1200×630 bağlantı önizlemesi; "story": 1080×1920 Instagram/WhatsApp hikâyesi.
 * Kapak görselleri kullanılmaz (dış kaynak beklemesin, her zaman hızlı ve tutarlı çizilsin).
 */
export async function yearCard(s: YearSummary, handle: string | null, format: "og" | "story") {
  const [bold, medium] = await fonts;
  const persona = yearPersona(s);
  const story = format === "story";
  const W = story ? 1080 : 1200;
  const H = story ? 1920 : 630;
  const max = Math.max(1, ...s.monthly);
  const spent = s.paid + s.estimated;

  const stat = (value: string, label: string, color = INK) => (
    <div style={{ display: "flex", flexDirection: "column", background: "#fff", border: `5px solid ${INK}`, padding: story ? "22px 28px" : "10px 18px", flex: 1 }}>
      <div style={{ display: "flex", fontSize: (story ? 88 : 46) * (value.length > 6 ? 0.62 : 1), fontWeight: 800, color, lineHeight: 1, whiteSpace: "nowrap" }}>{value}</div>
      <div style={{ display: "flex", fontSize: story ? 32 : 19, fontWeight: 500, marginTop: 6 }}>{label}</div>
    </div>
  );

  const bars = (
    <div style={{ display: "flex", alignItems: "flex-end", gap: story ? 14 : 8, height: story ? 190 : 110, marginTop: story ? 10 : 0 }}>
      {s.monthly.map((n, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
          <div style={{ display: "flex", width: "100%", height: Math.max(4, Math.round(((story ? 150 : 88) * n) / max)), background: i + 1 === s.busiestMonth?.month ? RED : INK }} />
          <div style={{ display: "flex", fontSize: story ? 24 : 14, fontWeight: 800, marginTop: 4 }}>{MONTHS_TR[i].slice(0, 3)}</div>
        </div>
      ))}
    </div>
  );

  const facts = [
    s.topSeries[0] && `En çok: ${s.topSeries[0].title} (${s.topSeries[0].n} cilt)`,
    s.topPublisher && `Favori yayınevi: ${s.topPublisher.name}`,
    s.topGenre && `En sevdiğin tür: ${s.topGenre.name}`,
    s.busiestMonth && `En yoğun ay: ${MONTHS_TR[s.busiestMonth.month - 1]} (${s.busiestMonth.n} cilt)`,
    s.completedSeries.length > 0 && `Tamamlanan seri: ${s.completedSeries.slice(0, 2).join(", ")}${s.completedSeries.length > 2 ? "…" : ""}`,
    s.percentile >= 50 && `Mangastik okurlarının %${s.percentile}'inden fazla cilt`,
  ].filter(Boolean) as string[];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: YELLOW, color: INK, fontFamily: "Rubik", border: `${story ? 20 : 12}px solid ${INK}`, padding: story ? "64px 64px" : "34px 52px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", background: RED, color: "#fff", padding: story ? "10px 26px" : "6px 18px", fontSize: story ? 40 : 26, fontWeight: 800 }}>MANGASTİK {s.year}</div>
          <div style={{ display: "flex", fontSize: story ? 32 : 22, fontWeight: 500 }}>{handle ? `@${handle}` : "Yıllık Özet"}</div>
        </div>

        <div style={{ display: "flex", fontSize: story ? 64 : 30, fontWeight: 800, marginTop: story ? 56 : 16 }}>{s.year} manga yılım</div>
        <div style={{ display: "flex", fontSize: story ? 120 : 64, fontWeight: 800, color: RED, lineHeight: 1, marginTop: story ? 16 : 4 }}>{persona.title}</div>
        <div style={{ display: "flex", fontSize: story ? 38 : 22, fontWeight: 500, marginTop: story ? 18 : 6 }}>{persona.line}</div>

        <div style={{ display: "flex", gap: story ? 22 : 14, marginTop: story ? 44 : 18 }}>
          {stat(String(s.added), "cilt", RED)}
          {stat(String(s.series), "seri")}
          {stat(String(s.newSeries), "yeni seri")}
          {!story && stat(spent > 0 ? tl(spent) : "—", "raf değeri")}
        </div>
        {story && (
          <div style={{ display: "flex", gap: 22, marginTop: 22 }}>
            {stat(String(s.readOfAdded), "okundu", "#00713d")}
            {stat(spent > 0 ? tl(spent) : "—", "raf değeri")}
          </div>
        )}

        {story ? (
          <div style={{ display: "flex", flexDirection: "column", flex: 1, width: "100%" }}>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 40, gap: 12 }}>
              {facts.slice(0, 6).map((f) => (
                <div key={f} style={{ display: "flex", fontSize: 36, fontWeight: 800, background: "#fff", border: `5px solid ${INK}`, padding: "14px 22px" }}>{f}</div>
              ))}
            </div>
            <div style={{ display: "flex", flex: 1 }} />
            {bars}
            <div style={{ display: "flex", justifyContent: "center", fontSize: 34, fontWeight: 800, marginTop: 28 }}>
              Senin yılın nasıldı? mangastik.com
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 30, marginTop: 18, flex: 1, alignItems: "flex-end" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
              {facts.slice(0, 3).map((f) => (
                <div key={f} style={{ display: "flex", fontSize: 21, fontWeight: 800 }}>{`• ${f}`}</div>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", width: 470 }}>{bars}</div>
          </div>
        )}
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Rubik", data: bold, weight: 800, style: "normal" },
        { name: "Rubik", data: medium, weight: 500, style: "normal" },
      ],
      headers: { "Cache-Control": "private, max-age=300" },
    },
  );
}
