import { ImageResponse } from "next/og";
import { getMarketListingBySlug } from "@/lib/market";
import { CONDITIONS } from "@/lib/market-shared";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mangastik ikinci el ilan kartı";

const tl = (kurus: number) => `${(kurus / 100).toFixed(0)} TL`;

/** Sosyal medyada paylaşılan ilanlar için fiyat + kondisyon kartı. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const item = await getMarketListingBySlug((await params).slug);
  const title = item?.title ?? "Mangastik İkinci El";
  const save = item?.retailPrice && item.retailPrice > item.price ? Math.round(((item.retailPrice - item.price) / item.retailPrice) * 100) : 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#111111", color: "#f3f4f5", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", background: "#FFDC00", color: "#111111", padding: "10px 22px", fontSize: 32, fontWeight: 900 }}>Mangastik · İkinci El</div>
          {item && <div style={{ display: "flex", background: "#23272a", color: "#ffffff", padding: "10px 20px", fontSize: 24, fontWeight: 700 }}>{CONDITIONS[item.condition]?.label ?? ""} · {item.city}</div>}
        </div>
        <div style={{ display: "flex", fontSize: 62, fontWeight: 800, lineHeight: 1.1, color: "#ffffff" }}>
          {title.length > 60 ? `${title.slice(0, 58)}…` : title}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", borderTop: "3px solid #33383c", paddingTop: 28 }}>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 900, color: "#FFDC00", lineHeight: 1 }}>{item ? tl(item.price) : ""}</div>
          <div style={{ display: "flex", fontSize: 28, color: "#d0d5d9" }}>
            {save >= 5 ? `Sıfırından %${save} ucuz · Alıcı güvenceli` : "Alıcı güvenceli · Şeffaf ücret"}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
