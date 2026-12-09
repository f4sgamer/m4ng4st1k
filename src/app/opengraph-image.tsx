import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Kendi paylaşım görseli olmayan bütün sayfaların varsayılan Open Graph / Twitter kartı (1200×630). */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mangastik — En ucuz manga fiyatları ve Türkçe manga serileri";

export default async function Image() {
  const [bold, medium] = await Promise.all([
    readFile(join(process.cwd(), "src/assets/fonts/Rubik-ExtraBold.ttf")),
    readFile(join(process.cwd(), "src/assets/fonts/Rubik-Medium.ttf")),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#e1002d", color: "#ffffff", padding: "64px 72px", fontFamily: "Rubik" }}>
        <div style={{ display: "flex" }}>
          <div style={{ display: "flex", background: "#FFDC00", color: "#111111", padding: "12px 28px", fontSize: 40, fontWeight: 800, letterSpacing: "-0.02em" }}>
            Mangastik
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 82, fontWeight: 800, lineHeight: 1.04, letterSpacing: "-0.02em" }}>En ucuz manga fiyatları</div>
          <div style={{ display: "flex", fontSize: 36, fontWeight: 500, color: "#ffe9ec" }}>
            Türkçe manga serileri · cilt cilt fiyat karşılaştırma
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: "4px solid #ffffff", paddingTop: 26, fontSize: 30, fontWeight: 500 }}>
          <div style={{ display: "flex" }}>Kitapçıların fiyatları tek sayfada</div>
          <div style={{ display: "flex", fontWeight: 800, color: "#FFDC00" }}>mangastik.com</div>
        </div>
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
