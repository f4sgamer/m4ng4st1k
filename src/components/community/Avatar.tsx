/** Kullanıcı adının baş harfiyle yuvarlak avatar; renk kullanıcı adından türetilir (her okur hep aynı renkte görünür). */
const TONES = ["pk", "yl", "bu", "gn"] as const;

export function avatarTone(handle: string | null): (typeof TONES)[number] | "brand" {
  if (!handle) return "brand";
  let h = 0;
  for (const ch of handle) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

export function Avatar({ handle, size = "md" }: { handle: string | null; size?: "sm" | "md" | "lg" }) {
  const letter = handle ? handle.charAt(0).toLocaleUpperCase("tr-TR") : "M";
  return (
    <span aria-hidden className={`talk-ava talk-ava-${size} talk-ava-${avatarTone(handle)}`}>
      {letter}
    </span>
  );
}
