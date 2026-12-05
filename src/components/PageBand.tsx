import Link from "next/link";

export type BandTone = "pk" | "yl" | "bu" | "gn" | "wh" | "bot" | "cov";

const TONE_CLASS: Record<BandTone, string> = {
  pk: "mag-pk",
  yl: "mag-yl",
  bu: "mag-bu",
  gn: "mag-gn",
  wh: "mag-wh",
  bot: "mag-bot",
  cov: "mag-cov",
};

export type Crumb = { label: string; href?: string };

/** Tam genişlikte renkli dergi kâğıdı alt sayfa başlık bandı. */
export function PageHero({
  tone = "yl",
  crumbs,
  eyebrow,
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  tone?: BandTone;
  crumbs?: Crumb[];
  eyebrow?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`mag-subhero ${TONE_CLASS[tone]} ${className}`}>
      <div className="mag-in space-y-3.5">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Konum" className="mag-crumb">
            {crumbs.map((c, i) => (
              <span key={`${c.label}-${i}`} className="inline-flex items-center gap-1.5">
                {i > 0 && <span aria-hidden>/</span>}
                {c.href ? (
                  <Link href={c.href}>{c.label}</Link>
                ) : (
                  <span className="font-extrabold">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}

        {(title || actions || eyebrow || subtitle) && (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              {eyebrow && <div className="mb-2 flex flex-wrap items-center gap-2">{eyebrow}</div>}
              {title && <h1 className="mag-page-h1">{title}</h1>}
              {subtitle && <p className="mt-1.5 text-sm leading-relaxed font-medium opacity-90 sm:text-[15px]">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}

        {children}
      </div>
    </section>
  );
}

/** Tam genişlikte dergi içerik şeridi (.mag-band + .mag-in). */
export function PageBand({
  tone = "wh",
  children,
  className = "",
  innerClassName = "",
  ariaLabel,
  ariaLabelledBy,
}: {
  tone?: BandTone;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}) {
  return (
    <section
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`mag-band ${TONE_CLASS[tone]} ${className}`}
    >
      <div className={`mag-in ${innerClassName}`}>{children}</div>
    </section>
  );
}
