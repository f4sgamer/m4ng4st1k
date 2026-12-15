/**
 * Telefonlarda barkod tararken lens seçimi (0.5x geniş açı ↔ 1x ana kamera).
 *
 * Bazı telefonlar `facingMode: "environment"` istendiğinde geniş açı (0.5x) lensi açar;
 * bu lens yakına odaklanamadığı için kitap barkodları okunmaz. Burada iki yöntemle
 * 0.5x / 1x seçenekleri çıkarılır:
 *  1) Tek "mantıksal" kamera zoom < 1 destekliyorsa → aynı kamerada zoom ile geçiş.
 *  2) Aksi hâlde arka kameralar ayrı cihaz olarak listeleniyorsa → cihaz değiştirerek geçiş.
 */

export type LensOption = {
  /** "wide" (0.5x), "main" (1x) veya diğer lensler için cihaz kimliği. */
  id: string;
  label: string;
  deviceId?: string;
  zoom?: number;
};

export type DeviceLike = { deviceId: string; label: string; kind: string };
export type ZoomRange = { min: number; max: number };

const FRONT_RE = /front|user|ön|facing front|selfie/i;
const BACK_RE = /back|rear|environment|arka|facing back/i;

/** Video girişlerinden arka kameraları seçer (etiket yoksa ön kamera olmayanları). */
export function backCameras<T extends DeviceLike>(devices: T[]): T[] {
  const vids = devices.filter((d) => d.kind === "videoinput" && d.deviceId);
  const back = vids.filter((d) => BACK_RE.test(d.label));
  if (back.length) return back;
  return vids.filter((d) => d.label && !FRONT_RE.test(d.label));
}

/** "camera2 0, facing back" → 0 ; bulunamazsa sonsuz (sıralamada sona). */
function camIndex(label: string): number {
  const m = label.match(/camera\d?\s*(\d+)/i);
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
}

const isUltraWide = (label: string) => /ultra|0[.,]5x|geniş açı/i.test(label);
const isSpecial = (label: string) => /ultra|tele|dual|triple|macro|depth|0[.,]5x/i.test(label);

/** Ana (1x) arka kamerayı tahmin eder: özel lens olmayan, en küçük indeksli kamera. */
export function pickMainCamera<T extends DeviceLike>(backs: T[]): T | undefined {
  const plain = backs.filter((d) => !isSpecial(d.label));
  const pool = plain.length ? plain : backs;
  return [...pool].sort((a, b) => camIndex(a.label) - camIndex(b.label))[0];
}

const fmtZoom = (z: number) => `${(Math.round(z * 10) / 10).toString().replace(/\.0$/, "")}x`;

/**
 * Mevcut lens seçeneklerini hesaplar. İkiden az seçenek varsa boş liste döner
 * (geçiş düğmesi gösterilmez).
 *
 * @param backs            Etiketli arka kameralar
 * @param currentDeviceId  Şu an açık kameranın kimliği
 * @param zoom             Açık kameranın zoom aralığı (destekleniyorsa)
 * @param defaultDeviceId  Tarayıcının `facingMode: environment` ile kendiliğinden seçtiği kamera
 */
export function planLenses(
  backs: DeviceLike[],
  currentDeviceId: string | undefined,
  zoom: ZoomRange | undefined,
  defaultDeviceId?: string,
): LensOption[] {
  const sorted = [...backs].sort((a, b) => camIndex(a.label) - camIndex(b.label));
  const out: LensOption[] = [];
  const used = new Set<string>();

  // 1) Mantıksal çoklu kamera: zoom 1'in altına inebiliyorsa geniş açı aynı kamerada.
  if (zoom && zoom.min < 0.95 && zoom.max >= 1) {
    out.push(
      { id: "wide", label: fmtZoom(zoom.min), deviceId: currentDeviceId, zoom: zoom.min },
      { id: "main", label: "1x", deviceId: currentDeviceId, zoom: 1 },
    );
    if (currentDeviceId) used.add(currentDeviceId);
  } else {
    // 2) Ayrı arka kameralar.
    const main = pickMainCamera(backs);
    if (main) {
      const ultra =
        backs.find((d) => isUltraWide(d.label) && d.deviceId !== main.deviceId) ??
        backs.find((d) => d.deviceId === defaultDeviceId && d.deviceId !== main.deviceId);
      if (ultra) {
        out.push({ id: "wide", label: "0.5x", deviceId: ultra.deviceId });
        used.add(ultra.deviceId);
      }
      out.push({ id: "main", label: "1x", deviceId: main.deviceId, zoom: zoom ? 1 : undefined });
      used.add(main.deviceId);
    }
  }

  // Tahmin yanlış çıkarsa kullanıcı diğer arka kameraları da doğrudan seçebilsin.
  let n = 2;
  for (const d of sorted) {
    if (used.has(d.deviceId)) continue;
    // iOS'taki sanal (dual/triple) kameralar kafa karıştırır; listeye almıyoruz.
    if (/dual|triple/i.test(d.label)) continue;
    out.push({ id: d.deviceId, label: /tele/i.test(d.label) ? "Tele" : `Lens ${n++}`, deviceId: d.deviceId });
  }
  return out.length >= 2 ? out : [];
}
