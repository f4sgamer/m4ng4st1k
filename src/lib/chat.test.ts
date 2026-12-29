import { describe, expect, it } from "vitest";
import { STICKERS, isEmoji, jumbo, looksSpoiler, mentions, mergeMsgs, parseMedia, rich, snippet, type ChatMsg } from "./chat-shared";
import { parseTarget } from "./chat";
import { cleanText } from "./community-shared";

const msg = (id: number, body = "x") => ({ id, body }) as ChatMsg;

describe("sohbet metni", () => {
  it("biçim, etiket, spoiler ve bağlantıyı ayırır", () => {
    const t = JSON.stringify(rich("**kalın** _eğik_ ~~yok~~ `kod` ||gizli|| @zeynep https://mangastik.com/a."));
    for (const k of ["b", "i", "s", "code", "sp", "at", "a"]) expect(t).toContain(`"t":"${k}"`);
    expect(t).toContain('"href":"https://mangastik.com/a"');
  });
  it("HTML ve javascript: bağlantısı yalnızca düz metin kalır", () => {
    expect(rich("<img src=x onerror=alert(1)>")).toEqual(["<img src=x onerror=alert(1)>"]);
    expect(JSON.stringify(rich("javascript:alert(1)"))).not.toContain('"t":"a"');
  });
  it("e-posta etiket sayılmaz, noktalı/alt çizgili etiketler tanınır, tekrarsız ve sınırlıdır", () => {
    expect(mentions("biri@ornek.com @zeynep @zeynep @demo_raf @eylul.suu. @x_batu_x @mertcan__")).toEqual([
      "zeynep", "demo_raf", "eylul.suu", "x_batu_x", "mertcan__",
    ]);
    expect(mentions("@a..b @.bad")).toEqual([]);
    expect(mentions(Array.from({ length: 50 }, (_, i) => `@kisi${i}`).join(" ")).length).toBeLessThanOrEqual(10);
  });
  it("yalnız emojiden oluşan mesaj büyük görünür", () => {
    expect(jumbo("😍")).toBe(1);
    expect(jumbo("❤️‍🔥")).toBe(1);
    expect(jumbo("123")).toBe(0);
    expect(jumbo("selam 😍")).toBe(0);
  });
  it("tepki olarak yalnızca tek emoji kabul edilir", () => {
    for (const ok of ["❤️", "👍🏽", "🇹🇷", "👩‍🚀"]) expect(isEmoji(ok)).toBe(true);
    for (const bad of ["a", "1", "<b>", "oy:1", "", null, "😍😍😍😍😍😍😍😍😍"]) expect(isEmoji(bad)).toBe(false);
  });
  it("bileşik emoji temizlemede bozulmaz, görünmez karakterler yine atılır", () => {
    expect(cleanText("👩‍🚀 ❤️‍🔥", 100)).toBe("👩‍🚀 ❤️‍🔥");
    expect(cleanText("ma\u200dn\u200bga\uE000", 100)).toBe("manga");
  });
  it("önizleme gizli metni göstermez", () => {
    expect(snippet("bak ||Griffith ölüyor||", null, null)).not.toContain("Griffith");
    expect(snippet("Griffith ölüyor", null, 5)).not.toContain("Griffith");
  });
});

describe("spoiler tahmini", () => {
  it("spoiler gibi duran mesajı yakalar", () => {
    for (const t of ["SPOILER: Ace gidiyor", "[Spoiler] son sahne", "dikkat spoiler! Levi", "Büyük spoiler uyarısı: kaçıyorlar", "Ace ölüyor", "Griffith ihanet etti ya", "meğer babası çıktı adamın", "Finalde herkes barışıyor", "son bölümde tahta geçti"])
      expect(looksSpoiler(t), t).toBe(true);
  });
  it("sıradan sohbeti kapatmaz", () => {
    for (const t of ["selam", "spoiler verme lütfen", "spoiler var mı?", "spoiler", "Ace öldü mü?", "gülmekten öldüm", "telefonum öldü", "finali çok iyiydi", "sonunda kargo geldi", "indirim ne zaman bitiyor", "||Ace ölüyor|| okudunuz mu"])
      expect(looksSpoiler(t), t).toBe(false);
  });
});

describe("sohbet ekleri", () => {
  it("geçerli ekleri kabul eder", () => {
    expect(parseMedia(undefined)).toEqual([]);
    expect(parseMedia([{ t: "stk", id: STICKERS[0].id }])).toHaveLength(1);
    expect(parseMedia([{ t: "anket", q: "Hangisi?", o: ["A", "B"] }])).toHaveLength(1);
  });
  it("bozuk ya da tehlikeli ekleri reddeder", () => {
    for (const bad of [
      "x", [{ t: "gif", id: "../../etc/passwd" }], [{ t: "img", name: "../a.webp" }], [{ t: "stk", id: "yok" }], [{ t: "manga", kind: "seri", slug: "../x" }],
      [{ t: "anket", q: "Hangisi?", o: ["A"] }], [{ t: "anket", q: "Hangisi?", o: ["A", "A"] }], [{ t: "bilinmeyen" }], [null],
    ]) expect(parseMedia(bad)).toBeNull();
  });
});

describe("sohbet listesi", () => {
  it("mesajları sırayla ve tekrarsız birleştirir; yeni sürüm eskisinin yerine geçer", () => {
    const r = mergeMsgs([msg(1), msg(3, "eski")], [msg(3, "yeni"), msg(2), msg(4)]);
    expect(r.map((m) => m.id)).toEqual([1, 2, 3, 4]);
    expect(r[2].body).toBe("yeni");
  });
  it("oda anahtarını doğrular", () => {
    expect(parseTarget("t12")).toMatchObject({ kind: "t", id: 12 });
    expect(parseTarget("n3")).toMatchObject({ kind: "n", id: 3 });
    for (const bad of ["t0", "x1", "t-1", "t99999999999", "t1;", ""]) expect(parseTarget(bad)).toBeNull();
  });
});
