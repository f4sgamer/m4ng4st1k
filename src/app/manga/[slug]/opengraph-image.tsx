import { ImageResponse } from "next/og";
import { getVolume } from "@/db/queries";
import { volumeName } from "@/lib/text";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mangastik fiyat kartı";

const tl = (kurus: number) => `${(kurus / 100).toFixed(2).replace(".", ",")} TL`;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const v = await getVolume((await params).slug);
  const title = v ? volumeName(v.seriesTitle, v.number, v.label) : "Mangastik";
  const price = v?.price != null ? tl(v.price) : "Stokta yok";
  const subtitle = v
    ? v.price != null
      ? `${v.store} · ${v.storeCount} mağazada karşılaştır`
      : v.oop ? "Baskısı tükenmiş olabilir" : "Şu an takip edilen mağazalarda stokta yok"
    : "Her cildin en ucuz fiyatı";
  const badge = v?.isAllTimeLow ? "TÜM ZAMANLARIN EN DÜŞÜĞÜ" : v?.restocked ? "STOKA GERİ DÖNDÜ" : v?.publisher ?? "MANGA FİYAT KARŞILAŞTIRMA";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#111111", color: "#f3f4f5", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", background: "#FFDC00", color: "#111111", padding: "10px 22px", fontSize: 32, fontWeight: 900, letterSpacing: "-0.02em" }}>
            Mangastik
          </div>
          <div style={{ display: "flex", background: v?.isAllTimeLow ? "#00702f" : "#23272a", color: "#ffffff", padding: "10px 20px", fontSize: 22, fontWeight: 700 }}>
            {badge}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {v && <div style={{ display: "flex", fontSize: 26, color: "#a7aeb3" }}>{v.publisher}{v.author ? ` · ${v.author}` : ""}</div>}
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, lineHeight: 1.08, color: "#ffffff" }}>
            {title.length > 44 ? `${title.slice(0, 42)}…` : title}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", borderTop: "3px solid #33383c", paddingTop: 28 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", fontSize: 22, color: "#a7aeb3" }}>En ucuz fiyat</div>
            <div style={{ display: "flex", fontSize: 76, fontWeight: 900, color: "#FFDC00", lineHeight: 1 }}>{price}</div>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#d0d5d9" }}>{subtitle}</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
