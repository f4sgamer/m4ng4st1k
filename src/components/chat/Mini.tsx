"use client";
import { BookOpen } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

/** Küçük kapak; kapak yoksa ya da yüklenemezse verilen simge görünür. */
export function Mini({ cover, fallback = <BookOpen />, w = 48, h = 70 }: { cover: string | null; fallback?: React.ReactNode; w?: number; h?: number }) {
  const [bad, setBad] = useState(false);
  if (!cover || bad) return fallback;
  return <Image src={cover.startsWith("/kapak/") ? cover.replace(".webp", "-k.webp") : cover} alt="" width={w} height={h} onError={() => setBad(true)} />;
}
