import { SECONDHAND_PLATFORMS, type SecondhandPlatform } from "@/ingest/secondhand";

const STYLES: Record<string, string> = {
  sahibinden: "bg-[#ffe800] text-[#1a1714]",
  letgo: "bg-[#ff3f55] text-white",
  dolap: "bg-[#00c48c] text-[#06291e]",
  gardrops: "bg-[#f03e84] text-white",
  diger: "bg-stone-700 text-white",
};

export function platformLabel(platform: string): string {
  return SECONDHAND_PLATFORMS[platform as SecondhandPlatform] ?? platform;
}

export function PlatformBadge({ platform, className = "" }: { platform: string; className?: string }) {
  const cls = STYLES[platform] ?? STYLES.diger;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-tight ${cls} ${className}`}>
      {platformLabel(platform)}
    </span>
  );
}
