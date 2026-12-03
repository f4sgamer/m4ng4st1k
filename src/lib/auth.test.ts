import { describe, expect, it, vi } from "vitest";
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
import { allow, checkPassword, cleanEmail, hashPassword, passwordProblem, safeBack } from "./auth";
import { parseOp } from "./mine";
import { parseTl } from "@/components/BookActions";

describe("hesap", () => {
  it("parola özetini doğrular", async () => {
    const h = await hashPassword("uzun bir parola");
    expect(h).not.toContain("parola");
    expect(await checkPassword("uzun bir parola", h)).toBe(true);
    expect(await checkPassword("baska bir parola", h)).toBe(false);
    expect(await checkPassword("x", null)).toBe(false);
  });
  it("e-posta ve parola kuralları", () => {
    expect(cleanEmail(" A@Ornek.com ")).toBe("a@ornek.com");
    for (const x of ["a", "a@b", "a@b.com\nBcc: x@y.z", "a@b.com,c@d.com", null]) expect(cleanEmail(x)).toBeNull();
    expect(passwordProblem("kisa")).toBeTruthy();
    expect(passwordProblem("aaaaaaaaaaaa")).toBeTruthy();
    expect(passwordProblem("mavi raf 42")).toBeNull();
  });
  it("yalnızca site içine döner", () => {
    expect(safeBack("/manga/berserk-cilt-1")).toBe("/manga/berserk-cilt-1");
    for (const x of ["//kotu.com", "https://kotu.com", "/\\kotu.com", "javascript:1", undefined]) expect(safeBack(x)).toBe("/kitapligim");
  });
  it("hız sınırı", () => { expect([1, 2, 3].map(() => allow("t", 2, 1))).toEqual([true, true, false]); });
  it("istekleri doğrular", () => {
    expect(parseOp({ op: "alert", volumeId: 3, target: 14990 })).toEqual({ op: "alert", volumeId: 3, target: 14990 });
    for (const x of [null, {}, { op: "alert", volumeId: "3", target: 1 }, { op: "alert", volumeId: 3, target: -1 }, { op: "own", volumeId: 3 }]) expect(parseOp(x)).toBeNull();
  });
  it("TL tutarı okur", () => {
    expect(parseTl("149,90")).toBe(14990); expect(parseTl("1.250 TL")).toBe(125000); expect(parseTl("149.9")).toBe(14990);
    for (const x of ["", "abc", "-5", "0"]) expect(parseTl(x)).toBeNull();
  });
});
