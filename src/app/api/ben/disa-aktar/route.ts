import { currentUser } from "@/lib/auth";
import { exportMyCollection } from "@/lib/mine";

const csvCell = (v: string | number | boolean | null) => {
  const s = v === null ? "" : String(v);
  // CSV formül enjeksiyonunu önlemek için =, +, -, @ ile başlayan hücreleri güvene al.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Giriş gerekli.", { status: 401 });
  const fmt = new URL(req.url).searchParams.get("format") === "json" ? "json" : "csv";
  const items = await exportMyCollection(user.id);

  if (fmt === "json") {
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), count: items.length, items }, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="mangastik-kitapligim.json"',
        "Cache-Control": "no-store",
      },
    });
  }

  const header = ["Seri", "Cilt", "Etiket", "Yayınevi", "ISBN", "Durum", "Okundu", "Güncel En Ucuz (TL)", "Mağaza"];
  const lines = [
    header.join(","),
    ...items.map((x) => [
      x.series, x.volume, x.label, x.publisher, x.isbn,
      x.status === "owned" ? "Bende var" : "İstek listesi",
      x.read ? "Evet" : "Hayır",
      x.currentPrice !== null ? (x.currentPrice / 100).toFixed(2) : "",
      x.store,
    ].map(csvCell).join(",")),
  ];
  return new Response(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mangastik-kitapligim.csv"',
      "Cache-Control": "no-store",
    },
  });
}
