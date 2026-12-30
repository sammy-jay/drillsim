import { Quote } from "lucide-react";
import { TESTIMONIALS } from "@/lib/site/testimonials";

/** Customer quotes. Renders nothing until there are real ones in src/lib/site/testimonials.ts. */
export function Testimonials() {
  if (!TESTIMONIALS.length) return null;
  return (
    <section aria-labelledby="testimonials" className="mx-auto w-full max-w-[1240px] px-4 py-20 sm:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">From the people using it</div>
        <h2 id="testimonials" className="text-[28px] font-semibold tracking-tight text-ink sm:text-[34px]">
          What training teams say
        </h2>
      </div>
      <div className={`mx-auto mt-10 grid gap-4 ${TESTIMONIALS.length === 1 ? "max-w-2xl" : TESTIMONIALS.length === 2 ? "max-w-4xl sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {TESTIMONIALS.map((t) => (
          <figure key={t.name} className="surface-3d flex flex-col rounded-2xl border border-line p-6">
            <Quote size={20} className="text-accent" aria-hidden />
            <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed text-ink">{t.quote}</blockquote>
            <figcaption className="mt-5 text-[13px]">
              <div className="font-semibold text-ink">{t.name}</div>
              <div className="text-ink-3">
                {t.role}, {t.org}
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
