import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";

interface Section { title: string; body: string | string[]; }

interface LegalLayoutProps {
  eyebrow: string;
  title: string;
  intro: string;
  updated: string;
  sections: Section[];
}

// Imagen ya usada en el sitio (servicesData.ts), muy oscurecida como fondo del encabezado.
const HERO_IMAGE = "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1920&q=80";
const BODY_TEXT = { color: "rgba(246,245,242,0.94)" };

export const LegalLayout = ({ eyebrow, title, intro, updated, sections }: LegalLayoutProps) => {
  return (
    <div className="min-h-screen bg-navy-deep">
      <Navbar />
      <main id="main-content">

        {/* ── Encabezado tipo hero compacto ─────────────────────── */}
        <section className="relative flex items-end overflow-hidden" style={{ minHeight: "48vh" }}>
          <div className="absolute inset-0">
            <img
              src={HERO_IMAGE}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover"
              style={{ opacity: 0.18 }}
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-navy-deep via-navy-deep/90 to-[#0A0A0F]/60" />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-deep via-navy-deep/30 to-transparent" />
            <div className="absolute inset-0 grid-bg-light opacity-25" />
          </div>

          <div className="relative container-wide w-full pb-16 pt-40 lg:pt-44">
            <motion.nav
              aria-label="Breadcrumb"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-2 font-condensed text-[0.9rem] uppercase tracking-[0.14em] text-white/75 mb-8 flex-wrap"
            >
              <Link to="/" className="hover:text-[#C4A04A] transition-colors">Inicio</Link>
              <ChevronRight className="h-3 w-3 opacity-40" />
              <span className="text-white/90">{title}</span>
            </motion.nav>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05 }}
              className="flex items-center gap-4 mb-6"
            >
              <div className="h-px w-10 bg-[#C4A04A]/70" />
              <span className="font-condensed text-[1rem] uppercase tracking-[0.35em] text-[#E0BE66]">
                {eyebrow}
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, delay: 0.1 }}
              className="font-serif font-light text-4xl md:text-5xl lg:text-6xl text-white leading-[1.08] tracking-[0.02em] max-w-4xl mb-6 text-balance"
            >
              {title}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              className="font-condensed text-[1.08rem] md:text-[1.15rem] leading-[1.75] max-w-3xl"
              style={BODY_TEXT}
            >
              {intro}
            </motion.p>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="mt-8 font-condensed text-[0.95rem] uppercase tracking-[0.28em] text-[#E0BE66]/85"
            >
              Última actualización: {updated}
            </motion.div>
          </div>
        </section>

        {/* ── Cuerpo del documento ──────────────────────────────── */}
        <section className="bg-[#0D0D18] border-t border-[rgba(196,160,74,0.1)] py-16 md:py-24">
          <div className="container-wide grid lg:grid-cols-12 gap-12">
            <aside className="hidden lg:block lg:col-span-3">
              <div className="sticky top-32 border-l border-[rgba(196,160,74,0.25)] pl-6">
                <div className="font-condensed text-[0.95rem] uppercase tracking-[0.3em] text-[#E0BE66] mb-5">Índice</div>
                <ol className="space-y-3 font-condensed text-[1rem]">
                  {sections.map((s, i) => (
                    <li key={s.title}>
                      <a
                        href={`#sec-${i + 1}`}
                        className="flex gap-3 text-white/85 hover:text-[#E0BE66] transition-colors leading-snug"
                      >
                        <span className="font-serif text-[#E0BE66] shrink-0">{String(i + 1).padStart(2, "0")}</span>
                        <span>{s.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>

            <article className="lg:col-span-9 min-w-0 space-y-12 md:space-y-14">
              {sections.map((s, i) => (
                <motion.div
                  key={s.title} id={`sec-${i + 1}`}
                  initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: 0.5 }}
                  className={`scroll-mt-32 ${i > 0 ? "border-t border-[rgba(196,160,74,0.12)] pt-10 md:pt-12" : ""}`}
                >
                  <div className="flex items-baseline gap-4 mb-5">
                    <span className="font-serif font-light text-3xl md:text-4xl text-[#E0BE66] leading-none shrink-0">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h2 className="font-serif font-light text-2xl md:text-3xl text-white leading-snug break-words">
                      {s.title}
                    </h2>
                  </div>
                  {Array.isArray(s.body) ? (
                    <ul className="space-y-3 font-condensed text-[1.05rem] md:text-[1.12rem] leading-relaxed" style={BODY_TEXT}>
                      {s.body.map((b, j) => (
                        <li key={j} className="flex gap-4">
                          <span className="mt-[0.8em] h-px w-5 bg-[#C4A04A] shrink-0" />
                          <span className="break-words min-w-0">{b}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p
                      className="font-condensed text-[1.08rem] md:text-[1.15rem] leading-[1.8] whitespace-pre-line break-words"
                      style={BODY_TEXT}
                    >
                      {s.body}
                    </p>
                  )}
                </motion.div>
              ))}
            </article>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};
