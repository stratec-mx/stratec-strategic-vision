import { Fragment, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { NetworkBackground } from "@/components/NetworkBackground";
import { BODY_TEXT } from "./coverageStyle";

/** Imagen de fondo de las páginas de cobertura (ya usada en servicesData). */
const COVERAGE_HERO_IMAGE =
  "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1920&q=80";

export interface Lote1Crumb {
  label: string;
  to?: string;
}

/** Eyebrow dorado con línea, igual al de las páginas de servicio. */
export const Lote1Eyebrow = ({ children, className = "mb-6" }: { children: ReactNode; className?: string }) => (
  <div className={`flex items-center gap-4 ${className}`}>
    <div className="h-px w-10 bg-[#C4A04A]/70 shrink-0" />
    <span className="font-condensed text-[0.95rem] md:text-[1rem] uppercase tracking-[0.3em] md:tracking-[0.35em] text-[#E0BE66]">
      {children}
    </span>
  </div>
);

/** Hero a pantalla con imagen, degradados navy, red animada y rejilla sutil. */
export const Lote1CoverageHero = ({
  crumbs,
  eyebrow,
  title,
  lead,
  imageAlt,
}: {
  crumbs: Lote1Crumb[];
  eyebrow: string;
  title: string;
  lead: ReactNode;
  imageAlt: string;
}) => (
  <section className="relative flex items-end overflow-hidden" style={{ minHeight: "70vh" }}>
    <div className="absolute inset-0">
      <img
        src={COVERAGE_HERO_IMAGE}
        alt={imageAlt}
        className="w-full h-full object-cover"
        style={{ opacity: 0.35 }}
        loading="eager"
        decoding="async"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-navy-deep via-navy-deep/88 to-[#0A0A0F]/50" />
      <div className="absolute inset-0 bg-gradient-to-t from-navy-deep via-navy-deep/20 to-transparent" />
      <NetworkBackground density={0.85} />
      <div className="absolute inset-0 grid-bg-light opacity-25" />
    </div>

    <div className="relative w-full min-w-0 container-wide pb-20 lg:pb-16 pt-40 lg:pt-48">
      <motion.nav
        aria-label="Breadcrumb"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="flex items-center gap-2 font-condensed text-[0.9rem] uppercase tracking-[0.14em] text-white/75 mb-8 flex-wrap"
      >
        {crumbs.map((c, i) => (
          <Fragment key={`${c.label}-${i}`}>
            {i > 0 && <ChevronRight className="h-3 w-3 opacity-40" aria-hidden="true" />}
            {c.to ? (
              <Link to={c.to} className="hover:text-[#C4A04A] transition-colors">
                {c.label}
              </Link>
            ) : (
              <span className="text-white/90" aria-current="page">{c.label}</span>
            )}
          </Fragment>
        ))}
      </motion.nav>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.05 }}
      >
        <Lote1Eyebrow>{eyebrow}</Lote1Eyebrow>
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.85, delay: 0.1 }}
        className="font-serif font-light text-4xl md:text-5xl lg:text-6xl text-white leading-[1.08] tracking-[0.02em] max-w-4xl mb-6 break-words"
      >
        {title}
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.25 }}
        className="font-condensed text-[1.08rem] md:text-[1.15rem] leading-[1.75] max-w-2xl"
        style={BODY_TEXT}
      >
        {lead}
      </motion.p>
    </div>
  </section>
);
