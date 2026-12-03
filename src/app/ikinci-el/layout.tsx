import type { Metadata } from "next";
import { SHOW_SECONDHAND } from "@/lib/config";

export const metadata: Metadata = SHOW_SECONDHAND
  ? {}
  : { robots: { index: false, follow: false } };

export default function SecondhandLayout({ children }: { children: React.ReactNode }) {
  return children;
}
