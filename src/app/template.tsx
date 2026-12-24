import { ViewTransition } from "react";

/** Bölümler arası geçişte içerik kısa bir solma + yükselme ile gelir; üst ve alt bar yerinde durur. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="sayfa" exit="sayfa" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
