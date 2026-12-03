import { ImageResponse } from "next/og";
import { publicUserShelf } from "@/db/queries";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mangastik kişisel raf kartı";

const tl = (kurus: number) => `${(kurus / 100).toFixed(2).replace(".", ",")} TL`;

export default async function Image({ params }: { params: Promise<{ handle: string }> }) {
  const profile = await publicUserShelf((await params).handle);
  const title = profile ? `@${profile.handle} Manga Rafı` : "Mangastik Rafı";
  const readPct = profile && profile.totalOwned > 0 ? Math.round((profile.totalRead / profile.totalOwned) * 100) : 0;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#17191b", color: "#f3f4f5", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", background: "#FFDC00", color: "#111", padding: "10px 22px", fontSize: 32, fontWeight: 900 }}>Mangastik</div>
          <div style={{ display: "flex", fontSize: 24, color: "#a7aeb3" }}>mangastik.com/raf/{profile?.handle ?? ""}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", fontSize: 66, fontWeight: 800, color: "#ffffff" }}>{title}</div>
          {profile?.topPublisher && (
            <div style={{ display: "flex", fontSize: 26, color: "#FFDC00" }}>Favori yayınevi: {profile.topPublisher}</div>
          )}
        </div>

        <div style={{ display: "flex", gap: 48, borderTop: "3px solid #3a4045", paddingTop: 28 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 22, color: "#a7aeb3" }}>Toplam Cilt</div>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 900, color: "#FFDC00" }}>{profile?.totalOwned ?? 0}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 22, color: "#a7aeb3" }}>Seri</div>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 900, color: "#ffffff" }}>{profile?.seriesCount ?? 0}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 22, color: "#a7aeb3" }}>Okuma Oranı</div>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 900, color: "#54c481" }}>%{readPct}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 22, color: "#a7aeb3" }}>Raf Değeri</div>
            <div style={{ display: "flex", fontSize: 48, fontWeight: 900, color: "#ffffff" }}>{tl(profile?.marketValue ?? 0)}</div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
