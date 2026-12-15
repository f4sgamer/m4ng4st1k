import { describe, expect, it } from "vitest";
import { backCameras, pickMainCamera, planLenses } from "./camera-lens";

const cam = (deviceId: string, label: string, kind = "videoinput") => ({ deviceId, label, kind });

describe("camera-lens", () => {
  const android = [
    cam("f", "camera2 1, facing front"),
    cam("a", "camera2 0, facing back"),
    cam("b", "camera2 2, facing back"),
    cam("c", "camera2 3, facing back"),
    cam("m", "Mic", "audioinput"),
  ];

  it("arka kameraları ayıklar", () => {
    expect(backCameras(android).map((d) => d.deviceId)).toEqual(["a", "b", "c"]);
  });

  it("ana kamera en küçük indeksli olandır", () => {
    expect(pickMainCamera(backCameras(android))?.deviceId).toBe("a");
  });

  it("zoom 1'in altına inebiliyorsa zoom ile 0.5x / 1x sunar", () => {
    const l = planLenses([], "a", { min: 0.5, max: 10 });
    expect(l.map((x) => [x.id, x.label, x.zoom])).toEqual([
      ["wide", "0.5x", 0.5],
      ["main", "1x", 1],
    ]);
  });

  it("zoom modunda diğer arka kameraları da seçenek olarak ekler", () => {
    const l = planLenses(backCameras(android), "a", { min: 0.6, max: 10 });
    expect(l.map((x) => [x.id, x.label])).toEqual([
      ["wide", "0.6x"],
      ["main", "1x"],
      ["b", "Lens 2"],
      ["c", "Lens 3"],
    ]);
  });

  it("tarayıcının kendiliğinden açtığı ana olmayan kamerayı 0.5x sayar", () => {
    const l = planLenses(backCameras(android), "b", undefined, "b");
    expect(l.map((x) => [x.id, x.label, x.deviceId])).toEqual([
      ["wide", "0.5x", "b"],
      ["main", "1x", "a"],
      ["c", "Lens 2", "c"],
    ]);
  });

  it("iOS etiketlerinden ultra geniş açıyı tanır", () => {
    const ios = [
      cam("t", "Back Triple Camera"),
      cam("u", "Back Ultra Wide Camera"),
      cam("w", "Back Camera"),
    ];
    const l = planLenses(ios, "t", undefined, "t");
    expect(l.map((x) => [x.id, x.deviceId])).toEqual([
      ["wide", "u"],
      ["main", "w"],
    ]);
  });

  it("tek arka kamerada geçiş düğmesi göstermez", () => {
    expect(planLenses([cam("a", "camera2 0, facing back")], "a", { min: 1, max: 8 })).toEqual([]);
  });
});
