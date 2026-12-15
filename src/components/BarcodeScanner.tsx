"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { formatPrice, volumeName } from "@/lib/text";
import { StoreLogo } from "./StoreLogo";
import { OfflinePackStatus } from "./OfflinePackStatus";
import { loadPack } from "@/lib/offline-pack-client";
import { findInPack } from "@/lib/offline-prices";
import { backCameras, planLenses, type LensOption, type ZoomRange } from "@/lib/camera-lens";

type ScanResult = {
  isbn: string;
  found: boolean;
  volume?: {
    id: number; slug: string; seriesTitle: string; seriesSlug: string;
    number: number; label: string | null; publisher: string; coverUrl: string | null;
    price: number | null; store: string | null; isAllTimeLow: boolean; realDropPct?: number; oop: boolean;
  };
  offers?: { id: number; store: string; price: number; shipping: number | null; inStock: boolean }[];
  status?: { loggedIn: boolean; owned: boolean; read: boolean; wish: boolean };
  /** Sonuç internetsiz, cihazdaki fiyat listesinden geldiyse listenin tarihi. */
  offlineAt?: string;
};

/** İnternet yokken ISBN'i cihaza indirilmiş fiyat listesinde arar. */
async function offlineLookup(isbn: string): Promise<ScanResult | null> {
  const pack = await loadPack();
  if (!pack) return null;
  const hit = findInPack(pack, isbn);
  if (!hit) return { isbn, found: false, offlineAt: pack.at };
  const best = hit.offers[0];
  return {
    isbn,
    found: true,
    offlineAt: pack.at,
    volume: {
      id: -1, slug: hit.slug, seriesTitle: hit.series, seriesSlug: "", number: hit.number, label: hit.label,
      publisher: hit.publisher, coverUrl: null, price: best?.price ?? null, store: best?.store ?? null,
      isAllTimeLow: false, oop: false,
    },
    offers: hit.offers.map((o, i) => ({ id: i, store: o.store, price: o.price, shipping: o.shipping, inStock: true })),
  };
}

const fmtPackDate = (iso: string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

type BarcodeDetectorLike = { detect: (src: HTMLVideoElement) => Promise<{ rawValue?: string }[]> };
type BarcodeDetectorCtor = {
  new (opts?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
};
declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorCtor;
    webkitAudioContext?: typeof AudioContext;
  }
}

/** Kamera özellikleri (TS kütüphanesinde henüz tanımlı olmayan alanlar). */
type CamCaps = { zoom?: ZoomRange & { step?: number }; focusMode?: string[] };
type CamConstraint = MediaTrackConstraintSet & { zoom?: number; focusMode?: string; pointsOfInterest?: { x: number; y: number }[] };

const LENS_PREF_KEY = "mangastik:tara-lens";
const DEFAULT_CAM_KEY = "mangastik:tara-varsayilan-kamera";
const readLs = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLs = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* özel mod */ } };

const trackCaps = (t: MediaStreamTrack): CamCaps =>
  (typeof t.getCapabilities === "function" ? (t.getCapabilities() as CamCaps) : {});

/** Destekleniyorsa sürekli otomatik odaklamayı açar. */
async function enableAutofocus(t: MediaStreamTrack) {
  const modes = trackCaps(t).focusMode ?? [];
  if (!modes.includes("continuous")) return;
  try { await t.applyConstraints({ advanced: [{ focusMode: "continuous" } as CamConstraint] }); } catch { /* opsiyonel */ }
}

async function listBackCams() {
  try { return backCameras(await navigator.mediaDevices.enumerateDevices()); } catch { return []; }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function openCamera(deviceId?: string) {
  // `zoom: true` olmadan Chrome zoom değişikliklerini sessizce yok sayabiliyor.
  const video = { width: { ideal: 1920 }, height: { ideal: 1080 }, zoom: true } as MediaTrackConstraints;
  if (deviceId) video.deviceId = { exact: deviceId };
  else video.facingMode = "environment";
  try {
    return await navigator.mediaDevices.getUserMedia({ video });
  } catch (err) {
    // Eski tarayıcılar `zoom` kısıtını tanımazsa onsuz tekrar dene.
    if ((err as Error)?.name === "NotAllowedError") throw err;
    const plain = { ...video } as MediaTrackConstraints & { zoom?: unknown };
    delete plain.zoom;
    return navigator.mediaDevices.getUserMedia({ video: plain });
  }
}

/**
 * Belirli bir kamerayı açar. Bazı telefonlarda (özellikle geniş açı lensi) yüksek
 * çözünürlük veya zoom isteğiyle açılış `NotReadableError` verdiği için her denemede
 * önce tam ayarlarla, sonra giderek sadeleşen ayarlarla dener; kamera kapatıldıktan
 * hemen sonra serbest kalmamış olabileceği için denemeler arasında bekler.
 */
async function openCameraRetry(deviceId: string) {
  const variants: MediaTrackConstraints[] = [
    { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 }, zoom: true } as MediaTrackConstraints,
    { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
    { deviceId: { exact: deviceId } },
  ];
  let lastErr: unknown;
  for (const delay of [0, 400, 1000]) {
    if (delay) await wait(delay);
    for (const video of variants) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video });
        const got = s.getVideoTracks()[0]?.getSettings().deviceId;
        if (!got || got === deviceId) return s;
        s.getTracks().forEach((t) => t.stop());
        lastErr = new Error("Farklı kamera açıldı");
      } catch (err) {
        if ((err as Error)?.name === "NotAllowedError") throw err;
        lastErr = err;
      }
    }
  }
  throw lastErr;
}

/** Zoom'u uygular ve gerçekten değişip değişmediğini döner. */
async function setZoom(t: MediaStreamTrack, target: number): Promise<boolean> {
  const z = trackCaps(t).zoom;
  if (!z) return false;
  let val = Math.min(z.max, Math.max(z.min, target));
  if (z.step && z.step > 0) val = Math.round((val - z.min) / z.step) * z.step + z.min;
  const ok = () => {
    const now = (t.getSettings() as { zoom?: number }).zoom;
    return now == null || Math.abs(now - val) < 0.05;
  };
  try { await t.applyConstraints({ zoom: val } as CamConstraint); } catch { /* aşağıda advanced dene */ }
  if (ok()) return true;
  try { await t.applyConstraints({ advanced: [{ zoom: val } as CamConstraint] }); } catch { /* destek yok */ }
  return ok();
}

const PREFERRED_FORMATS = ["ean_13", "qr_code", "ean_8", "code_128"];

function extractScannedCode(raw: string): { isbn?: string; mangaSlug?: string } {
  const trimmed = raw.trim();
  const slugMatch = trimmed.match(/mangastik\.com\/manga\/([a-z0-9-]+)/i);
  if (slugMatch) return { mangaSlug: slugMatch[1] };
  const isbnMatch = trimmed.match(/97[89][\d-\s]{10,16}/);
  if (isbnMatch) {
    const digits = isbnMatch[0].replace(/\D/g, "");
    if (digits.length >= 13) return { isbn: digits.slice(0, 13) };
  }
  const digits = trimmed.replace(/\D/g, "");
  return digits ? { isbn: digits } : {};
}

export function BarcodeScanner({
  sampleIsbns,
  autoCamera = false,
  initialIsbn = "",
}: {
  sampleIsbns: { isbn: string; label: string }[];
  autoCamera?: boolean;
  initialIsbn?: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState(initialIsbn);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [batch, setBatch] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [scanFlash, setScanFlash] = useState(false);
  const [scrollNonce, setScrollNonce] = useState(0);
  const [history, setHistory] = useState<{ isbn: string; name: string; added: boolean }[]>([]);
  const [camOn, setCamOn] = useState(false);
  const [camHint, setCamHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lenses, setLenses] = useState<LensOption[]>([]);
  const [lensId, setLensId] = useState<string | null>(null);
  const [lensBusy, setLensBusy] = useState(false);
  const [diag, setDiag] = useState<string | null>(null);
  const [focusPulse, setFocusPulse] = useState<{ x: number; y: number; n: number } | null>(null);

  const scannerTopRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundOnRef = useRef(soundOn);
  const unmountedRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  /** Kamera oturumu açık mı (lens değişirken akış kısa süre boş kalsa da tarama döngüsü sürer). */
  const camActiveRef = useRef(false);
  const lensBusyRef = useRef(false);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  /** Mobil tarayıcılarda ses engelini aşmak için kullanıcı tıklaması anında AudioContext'i uyandırır. */
  const unlockAudio = useCallback(() => {
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new Ctor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ses desteklenmiyorsa sessiz geç */
    }
  }, []);

  /** Barkod/karekod okunduğunda net çift tonlu onay sesi + hafif titreşim verir. */
  const playScanBeep = useCallback(() => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(70);
      }
    } catch { /* titreşim opsiyonel */ }
    if (!soundOnRef.current) return;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new Ctor();
      }
      const ctx = audioCtxRef.current;
      const playTone = () => {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.setValueAtTime(1680, now + 0.065);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.24, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.165);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.175);
      };
      if (ctx.state === "suspended") {
        void ctx.resume().then(playTone).catch(() => {});
      } else {
        playTone();
      }
    } catch {
      /* ses engellendiyse akışı bozma */
    }
  }, []);

  const stopCamera = useCallback(() => {
    camActiveRef.current = false;
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
    setLenses([]);
    setLensId(null);
  }, []);

  /** Yeni akışı video öğesine bağlar. */
  const attachStream = useCallback((stream: MediaStream) => {
    streamRef.current = stream;
    const v = videoRef.current;
    if (v) { v.srcObject = stream; void v.play().catch(() => {}); }
  }, []);

  /** Açık kameraya göre 0.5x / 1x seçeneklerini yeniden hesaplar. */
  const refreshLenses = useCallback(async (): Promise<LensOption[]> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return [];
    const caps = trackCaps(track);
    const backs = await listBackCams();
    const current = track.getSettings().deviceId;
    const plan = planLenses(backs, current, caps.zoom, readLs(DEFAULT_CAM_KEY) ?? undefined);
    setLenses(plan);
    const zoomNow = (track.getSettings() as { zoom?: number }).zoom;
    const active =
      plan.find((l) => l.deviceId === current && (l.zoom == null || zoomNow == null || Math.abs(l.zoom - zoomNow) < 0.05)) ??
      plan.find((l) => l.deviceId === current);
    setLensId(active?.id ?? null);
    return plan;
  }, []);

  /** Seçilen lense geçer (gerekirse kamerayı değiştirir, gerekirse zoom uygular). */
  const applyLens = useCallback(async (lens: LensOption, opts?: { remember?: boolean }) => {
    if (lensBusyRef.current) return;
    lensBusyRef.current = true;
    setLensBusy(true);
    let problem: string | null = null;
    try {
      let track = streamRef.current?.getVideoTracks()[0];
      if (lens.deviceId && track && track.getSettings().deviceId !== lens.deviceId) {
        const prevId = track.getSettings().deviceId;
        // Bazı telefonlar iki kamerayı aynı anda açamaz: önce eskisini kapat.
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
        let next: MediaStream;
        let opened: MediaStream | null = null;
        let failName = "";
        try {
          opened = await openCameraRetry(lens.deviceId);
        } catch (err) {
          failName = (err as Error)?.name || "hata";
        }
        // 0.5x, tarayıcının kendiliğinden açtığı kameraydı: adıyla açılamıyorsa
        // ilk açılıştaki gibi hiçbir ek ayar vermeden arka kamerayı iste.
        if (!opened && lens.id === "wide") {
          try {
            const s2 = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
            if (s2.getVideoTracks()[0]?.getSettings().deviceId !== prevId) opened = s2;
            else s2.getTracks().forEach((t) => t.stop());
          } catch { /* aşağıda önceki kameraya dön */ }
        }
        if (opened) {
          next = opened;
        } else {
          problem = `Telefon bu lensi tarayıcıya açmadı (${failName}). Önceki kameraya dönüldü.`;
          next = prevId ? await openCameraRetry(prevId).catch(() => openCamera()) : await openCamera();
        }
        if (!camActiveRef.current || unmountedRef.current) { next.getTracks().forEach((t) => t.stop()); return; }
        attachStream(next);
        track = next.getVideoTracks()[0];
      }
      if (track && lens.zoom != null && !problem) {
        const ok = await setZoom(track, lens.zoom);
        if (!ok && trackCaps(track).zoom && lens.id !== "main") {
          problem = "Telefonun tarayıcısı bu lense geçişe izin vermedi. Listede başka lens varsa onu dene.";
        }
      }
      if (track) await enableAutofocus(track);
      if (!problem && opts?.remember !== false) writeLs(LENS_PREF_KEY, lens.id);
      await refreshLenses();
    } catch (err) {
      problem = `Lens değiştirilemedi (${(err as Error)?.name || "hata"}); kamerayı kapatıp yeniden aç.`;
    } finally {
      lensBusyRef.current = false;
      setLensBusy(false);
      setCamHint(problem);
    }
  }, [attachStream, refreshLenses]);

  /** Sorun bildirmek için kamera bilgilerini toplar. */
  const collectDiag = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
    const short = (id?: string) => (id ? id.slice(0, 6) : "-");
    const lines = [
      `Tarayıcı: ${navigator.userAgent}`,
      ...devices.filter((d) => d.kind === "videoinput").map((d) => `Kamera ${short(d.deviceId)}: ${d.label || "(adsız)"}`),
    ];
    if (track) {
      const st = track.getSettings() as MediaTrackSettings & { zoom?: number; focusMode?: string };
      const caps = trackCaps(track);
      lines.push(
        `Açık: ${short(st.deviceId)} ${track.label} ${st.width}x${st.height}`,
        `Zoom: ${st.zoom ?? "-"} (aralık ${caps.zoom ? `${caps.zoom.min}–${caps.zoom.max}` : "yok"})`,
        `Odak: ${st.focusMode ?? "-"} (${(caps.focusMode ?? []).join(", ") || "yok"})`,
      );
    }
    lines.push(`Lensler: ${lenses.map((l) => `${l.label}=${short(l.deviceId)}${l.zoom != null ? `@${l.zoom}` : ""}`).join(" ") || "-"}`);
    setDiag(lines.join("\n"));
  }, [lenses]);

  /** Görüntüye dokununca o noktaya yeniden odaklanmayı dener. */
  const tapToFocus = useCallback(async (e: ReactMouseEvent<HTMLVideoElement>) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setFocusPulse((p) => ({ x, y, n: (p?.n ?? 0) + 1 }));
    const modes = trackCaps(track).focusMode ?? [];
    try {
      await track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x, y }] } as CamConstraint] });
    } catch { /* desteklenmiyor */ }
    if (modes.includes("single-shot")) {
      try {
        await track.applyConstraints({ advanced: [{ focusMode: "single-shot" } as CamConstraint] });
        setTimeout(() => { void enableAutofocus(track); }, 1200);
      } catch { /* desteklenmiyor */ }
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      stopCamera();
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopCamera]);

  /** Sonuç veya hata geldiğinde sayfayı yumuşakça ürün fiyatlarına doğru aşağı kaydırır. */
  useEffect(() => {
    if (scrollNonce === 0) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      });
    });
    return () => cancelAnimationFrame(raf1);
  }, [scrollNonce]);

  const mutate = useCallback(async (op: "own" | "read" | "wish", volumeId: number, on: boolean) => {
    setSaving(true);
    const r = await fetch("/api/ben", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, volumeId, on }),
    }).catch(() => null);
    setSaving(false);
    if (!r?.ok) return false;
    setResult((cur) => {
      if (!cur?.status) return cur;
      const st = { ...cur.status };
      if (op === "own") { st.owned = on; if (!on) st.read = false; if (on) st.wish = false; }
      if (op === "read") { st.read = on; if (on) { st.owned = true; st.wish = false; } }
      if (op === "wish") st.wish = on;
      return { ...cur, status: st };
    });
    return true;
  }, []);

  const lookup = useCallback(async (raw: string, opts?: { fromCamera?: boolean }) => {
    const extracted = extractScannedCode(raw);
    if (extracted.mangaSlug) {
      router.push(`/manga/${extracted.mangaSlug}`);
      return;
    }
    const clean = extracted.isbn ?? "";
    if (!clean) return;
    setLoading(true);
    setError(null);
    // Kamera okuduğu anda hemen sonuç/fiyat alanına kaymaya başla
    if (opts?.fromCamera) {
      setScrollNonce((n) => n + 1);
    }
    const useOffline = async () => {
      const off = await offlineLookup(clean);
      if (!off) {
        setError("İnternet bağlantısı yok ve cihazında çevrimdışı fiyat listesi bulunmuyor. İnternet varken bu sayfayı bir kez açman yeterli.");
        setResult(null);
      } else {
        setResult(off);
        if (off.volume) {
          const name = volumeName(off.volume.seriesTitle, off.volume.number, off.volume.label);
          setHistory((prev) => [{ isbn: clean, name, added: false }, ...prev.filter((x) => x.isbn !== clean)].slice(0, 20));
        }
      }
      setScrollNonce((n) => n + 1);
    };
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      try { await useOffline(); } finally { setLoading(false); }
      return;
    }
    try {
      const r = await fetch(`/api/isbn/${encodeURIComponent(clean)}`);
      const data = (await r.json().catch(() => null)) as (ScanResult & { error?: string }) | null;
      if (!r.ok && r.status !== 404) {
        setError(data?.error ?? "Sorgu yapılamadı.");
        setResult(null);
        setScrollNonce((n) => n + 1);
        return;
      }
      if (!data?.found || !data.volume) {
        setResult({ isbn: clean, found: false });
        setScrollNonce((n) => n + 1);
        return;
      }
      setResult(data);
      setScrollNonce((n) => n + 1);
      const name = volumeName(data.volume.seriesTitle, data.volume.number, data.volume.label);
      let added = false;
      if (batch && data.status?.loggedIn && !data.status.owned) {
        added = await mutate("own", data.volume.id, true);
      }
      setHistory((prev) => [{ isbn: clean, name, added }, ...prev.filter((x) => x.isbn !== clean)].slice(0, 20));
    } catch {
      await useOffline();
    } finally {
      setLoading(false);
    }
  }, [batch, mutate, router]);

  const startCamera = useCallback(async () => {
    if (streamRef.current) return;
    setCamHint(null);
    unlockAudio();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamHint("Bu tarayıcıda kamera erişimi desteklenmiyor; aşağıdaki alana ISBN kodunu yazabilirsin.");
      return;
    }
    if (!window.BarcodeDetector) {
      setCamHint("Tarayıcın yerleşik barkod/karekod tarayıcıyı (BarcodeDetector) desteklemiyor. Chrome/Edge Android'de kamera taraması çalışır; burada ISBN-13 kodunu elle girebilirsin.");
      return;
    }
    try {
      // Kamera izni daha önce verildiyse cihaz adları bellidir: tercih edilen lensi doğrudan aç.
      const pref = readLs(LENS_PREF_KEY) ?? "main";
      const knownBacks = await listBackCams();
      const savedDefault = readLs(DEFAULT_CAM_KEY) ?? undefined;
      const directPlan = savedDefault ? planLenses(knownBacks, savedDefault, undefined, savedDefault) : [];
      const directId = directPlan.find((l) => l.id === pref)?.deviceId;

      let stream: MediaStream;
      let openedByFacing = false;
      try {
        stream = await openCamera(directId);
        openedByFacing = !directId;
      } catch (err) {
        if (!directId) throw err;
        stream = await openCamera();
        openedByFacing = true;
      }
      if (unmountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (openedByFacing) {
        const id = stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (id) writeLs(DEFAULT_CAM_KEY, id);
      }
      camActiveRef.current = true;
      streamRef.current = stream;
      setCamOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      });

      // Varsayılan olarak 1x (ana kamera): 0.5x geniş açı yakına odaklanamıyor.
      void (async () => {
        const plan = await refreshLenses();
        const want = plan.find((l) => l.id === pref) ?? plan.find((l) => l.id === "main");
        const track = streamRef.current?.getVideoTracks()[0];
        if (want && track) {
          const s = track.getSettings() as { deviceId?: string; zoom?: number };
          const needSwitch = want.deviceId && want.deviceId !== s.deviceId;
          const needZoom = want.zoom != null && s.zoom != null && Math.abs(want.zoom - s.zoom) > 0.05;
          if (needSwitch || needZoom) { await applyLens(want, { remember: false }); return; }
        }
        if (track) await enableAutofocus(track);
      })();

      let formats = ["ean_13", "qr_code"];
      try {
        if (window.BarcodeDetector.getSupportedFormats) {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          const matched = PREFERRED_FORMATS.filter((f) => supported.includes(f));
          if (matched.length) formats = matched;
        }
      } catch { /* varsayılan formatlarla devam */ }

      const detector = new window.BarcodeDetector({ formats });
      const tick = async () => {
        if (!camActiveRef.current) return;
        try {
          if (streamRef.current && videoRef.current && videoRef.current.readyState >= 2) {
            const found = await detector.detect(videoRef.current);
            const hit = found[0]?.rawValue?.trim();
            if (hit && (hit !== lastScanRef.current.code || Date.now() - lastScanRef.current.at > 4000)) {
              lastScanRef.current = { code: hit, at: Date.now() };
              playScanBeep();
              setScanFlash(true);
              if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
              flashTimerRef.current = setTimeout(() => setScanFlash(false), 900);
              const parsed = extractScannedCode(hit);
              setCode(parsed.isbn ?? hit);
              void lookup(hit, { fromCamera: true });
            }
          }
        } catch { /* kare atlandı */ }
        if (camActiveRef.current) {
          scanTimerRef.current = setTimeout(tick, 300);
        }
      };
      scanTimerRef.current = setTimeout(tick, 450);
    } catch {
      setCamHint("Kamera izni verilmedi veya kamera başlatılamadı.");
      stopCamera();
    }
  }, [applyLens, lookup, playScanBeep, refreshLenses, stopCamera, unlockAudio]);

  const autoInitKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${autoCamera ? "1" : "0"}:${initialIsbn}`;
    if (autoInitKeyRef.current === key) return;
    autoInitKeyRef.current = key;
    if (initialIsbn) {
      setCode(initialIsbn);
      void lookup(initialIsbn);
      return;
    }
    if (autoCamera) {
      void startCamera();
    }
  }, [autoCamera, initialIsbn, lookup, startCamera]);

  return (
    <div ref={scannerTopRef} className="space-y-6 scroll-mt-20">
      <div className="mag-panel p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={camOn ? stopCamera : startCamera} className="btn-primary text-sm">
            {camOn ? "Kamerayı kapat" : "Kamerayla barkod / karekod tara"}
          </button>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={soundOn} onChange={(e) => { setSoundOn(e.target.checked); if (e.target.checked) unlockAudio(); }} className="size-4 shrink-0 accent-(--c-accent)" />
            <span>Tarama sesi</span>
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} className="size-4 shrink-0 accent-(--c-accent)" />
            <span>Toplu tarama (anında kitaplığıma ekle)</span>
          </label>
        </div>

        {camHint && <p className="mt-3 text-sm text-muted">{camHint}</p>}

        {camOn && (
          <div className={`relative mt-4 w-full max-w-md overflow-hidden border-[3px] bg-black transition-colors ${scanFlash ? "border-[var(--c-drop)]" : "border-[var(--mag-border)]"}`}>
            <video
              ref={videoRef}
              playsInline
              muted
              onClick={(e) => void tapToFocus(e)}
              className="aspect-video w-full cursor-crosshair object-cover"
            />
            {focusPulse && (
              <span
                key={focusPulse.n}
                aria-hidden
                className="pointer-events-none absolute size-14 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full border-2 border-[var(--mag-yellow)] [animation-iteration-count:1]"
                style={{ left: `${focusPulse.x * 100}%`, top: `${focusPulse.y * 100}%` }}
              />
            )}
            {lenses.length > 1 && (
              <div
                role="radiogroup"
                aria-label="Kamera lensi"
                className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-black/60 p-1 backdrop-blur-sm"
              >
                {lenses.map((l) => {
                  const active = l.id === lensId;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={lensBusy}
                      onClick={(e) => { e.stopPropagation(); if (!active) void applyLens(l); }}
                      className={`min-h-9 min-w-11 rounded-full px-2.5 text-sm font-extrabold transition-colors disabled:opacity-60 ${
                        active ? "bg-[var(--mag-yellow)] text-[#15152b]" : "text-white hover:bg-white/15"
                      }`}
                    >
                      {l.label}
                    </button>
                  );
                })}
              </div>
            )}
            <div
              className={`pointer-events-none absolute inset-x-8 top-1/2 h-1 -translate-y-1/2 transition-colors ${
                scanFlash ? "bg-[var(--c-drop)]" : "bg-[var(--mag-yellow)]"
              }`}
            />
            {scanFlash && (
              <span className="mag-badge mag-badge-ok pointer-events-none absolute top-3 left-3">
                ✓ Kod okundu — fiyatlara kaydırılıyor
              </span>
            )}
          </div>
        )}
        {camOn && (
          <p className="mt-2 max-w-md text-xs text-muted">
            Barkod okunmuyorsa <b>1x</b> lense geç ve telefonu kitaptan 10–15 cm uzak tut; netlemek için görüntüye dokun.{" "}
            <button type="button" onClick={() => (diag ? setDiag(null) : void collectDiag())} className="underline">
              {diag ? "Kamera bilgisini gizle" : "Kamera bilgisi"}
            </button>
          </p>
        )}
        {camOn && diag && (
          <pre className="mt-2 max-w-md overflow-x-auto border-2 border-[var(--mag-border)] p-2 text-[11px] leading-snug whitespace-pre-wrap">{diag}</pre>
        )}

        <form onSubmit={(e) => { e.preventDefault(); unlockAudio(); void lookup(code); }} className="mag-sf mt-4 max-w-lg">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            maxLength={20}
            placeholder="ISBN-13 (ör. 978605...)"
            aria-label="ISBN-13 barkodu"
          />
          <button disabled={loading} type="submit">
            {loading ? "Aranıyor…" : "Sorgula"}
          </button>
        </form>

        <OfflinePackStatus />

        {sampleIsbns.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-extrabold tracking-wide text-muted uppercase">Hızlı dene:</p>
            <div className="flex flex-wrap gap-2">
              {sampleIsbns.map((s) => (
                <button
                  key={s.isbn}
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    playScanBeep();
                    setCode(s.isbn);
                    void lookup(s.isbn);
                  }}
                  className="glass-btn min-h-9 px-3 text-xs"
                >
                  <span>{s.label}</span>
                  <span className="font-mono text-[11px] opacity-75">({s.isbn})</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SONUÇ VE FİYATLAR ALANI (okutulduğunda yumuşakça buraya kayar) */}
      <div ref={resultRef} className="scroll-mt-20 space-y-4">
        {loading && !result && (
          <div className="mag-panel p-5 text-sm font-bold text-muted" aria-live="polite">
            Kod okundu, güncel mağaza fiyatları getiriliyor…
          </div>
        )}

        {error && (
          <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-4 py-3 text-sm font-bold text-[var(--mag-pk-ink)]">
            {error}
          </p>
        )}

        {result && !result.found && (
          <div className="mag-panel p-5">
            <p className="font-extrabold">
              ISBN {result.isbn} {result.offlineAt ? "çevrimdışı fiyat listesinde bulunamadı." : "katalogda bulunamadı."}
            </p>
            <p className="mt-1 text-sm text-muted">
              Seri adını <Link href="/ara" className="book-a">arama sayfasında</Link> arayarak kontrol edebilirsin.
            </p>
            {camOn && (
              <button
                type="button"
                onClick={() => scannerTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="glass-btn mt-4 text-xs"
              >
                ↑ Kameraya dön (yeni kod okut)
              </button>
            )}
          </div>
        )}

        {result?.found && result.volume && (
          <section
            aria-live="polite"
            className={`mag-panel-hard p-5 transition-shadow ${scanFlash ? "ring-4 ring-[var(--mag-yellow)]" : ""}`}
          >
            {result.offlineAt && (
              <p className="mb-4 border-2 border-[var(--mag-border)] bg-[var(--mag-yellow)] px-3.5 py-2.5 text-sm font-bold text-[#15152b]">
                İnternet yok: fiyatlar cihazındaki listeden ({fmtPackDate(result.offlineAt)} itibarıyla). Bağlantı gelince güncel fiyatlar gösterilir.
              </p>
            )}
            {result.status?.owned && (
              <p className="mb-4 border-2 border-[#15152b] bg-[var(--mag-yellow)] px-3.5 py-2.5 text-sm font-extrabold text-[#15152b]">
                BU CİLT RAFINDA ZATEN VAR! Çift almanı engelledik.
              </p>
            )}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-bold text-muted">ISBN {result.isbn} · {result.volume.publisher}</p>
                <h2 className="mt-1 font-display text-2xl">
                  <Link href={`/manga/${result.volume.slug}`} className="hover:underline">
                    {volumeName(result.volume.seriesTitle, result.volume.number, result.volume.label)}
                  </Link>
                </h2>
                {result.volume.price !== null ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-muted">İnternette en ucuz:</span>
                    <span className="mag-price text-3xl text-price">{formatPrice(result.volume.price)}</span>
                    {result.volume.store && (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted">
                        <StoreLogo name={result.volume.store} size="xs" />
                        <span>{result.volume.store}</span>
                      </span>
                    )}
                    {(result.volume.realDropPct ?? 0) >= 5 && (
                      <span className="mag-badge mag-badge-drop">
                        Gerçek İndirim -%{result.volume.realDropPct}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 font-bold text-muted">
                    {result.volume.oop ? "Baskısı tükenmiş olabilir — stokta yok" : "İnternette şu an stokta yok"}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                {result.offlineAt ? null : result.status?.loggedIn ? (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void mutate("own", result.volume!.id, !result.status!.owned)}
                      className={`glass-btn ${result.status.owned ? "glass-btn-danger" : ""}`}
                    >
                      {result.status.owned ? "Kitaplığımdan çıkar" : "+ Kitaplığıma ekle"}
                    </button>
                    {!result.status.owned && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void mutate("wish", result.volume!.id, !result.status!.wish)}
                        className={`glass-btn ${result.status.wish ? "glass-btn-active" : ""}`}
                      >
                        {result.status.wish ? "İstek listemde ✓" : "İstek listeme ekle"}
                      </button>
                    )}
                  </>
                ) : (
                  <Link href={`/giris?don=${encodeURIComponent("/tara")}`} className="btn-primary text-xs">
                    Kitaplığına eklemek için giriş yap
                  </Link>
                )}
                <Link href={`/manga/${result.volume.slug}`} className="glass-btn">Cilt sayfası →</Link>
              </div>
            </div>

            {result.offers && result.offers.length > 0 && (
              <ul className="mt-5 border-t-2 border-[var(--mag-border)] text-sm">
                {result.offers.map((o) => (
                  <li
                    key={o.id}
                    className={`flex items-center justify-between gap-3 border-b-2 border-[var(--mag-border)] py-3 ${o.inStock ? "" : "opacity-55"}`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5 font-bold">
                      <StoreLogo name={o.store} size="md" />
                      <span className="truncate">
                        {o.store} {!o.inStock && <span className="font-normal text-muted">(Stokta yok)</span>}
                      </span>
                    </span>
                    {result.offlineAt ? (
                      <span className="mag-price text-base text-price">{formatPrice(o.price)}</span>
                    ) : (
                      <a
                        href={`/git/${o.id}`}
                        target="_blank"
                        rel="sponsored nofollow noopener"
                        className="mag-price text-base text-price hover:underline"
                      >
                        {formatPrice(o.price)} →
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {camOn && (
              <div className="mt-4 pt-1">
                <button
                  type="button"
                  onClick={() => scannerTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="glass-btn w-full text-xs sm:w-auto"
                >
                  ↑ Kameraya dön (yeni kod okut)
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {history.length > 0 && (
        <section>
          <h2 className="mag-section-h2 mb-3">Bu oturumda tarananlar ({history.length})</h2>
          <ul className="border-t-2 border-[var(--mag-border)] text-sm">
            {history.map((h) => (
              <li key={h.isbn} className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--mag-border)] py-2.5">
                <span className="font-bold">
                  {h.name} <span className="font-mono text-xs font-normal text-muted">({h.isbn})</span>
                </span>
                {h.added && <span className="mag-badge mag-badge-ok">Kitaplığa eklendi</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
