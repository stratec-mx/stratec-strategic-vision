import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ContactForm } from "@/components/ContactForm";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useParams, Link } from "react-router-dom";
import { coverageData, morelosFeatured } from "@/data/coverageData";
import { RemoteServices } from "@/components/services/RemoteServices";
import {
  Lote1CoverageHero,
  Lote1Eyebrow,
  type Lote1Crumb,
} from "@/components/coverage/Lote1CoverageHero";
import { BODY_TEXT } from "@/components/coverage/coverageStyle";

const BG = ["bg-[#0D0D18]", "bg-navy-deep"] as const;
const SECTION_BORDER = "border-t border-[rgba(196,160,74,0.1)]";

const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
};

const num = (i: number) => String(i + 1).padStart(2, "0");

// Página de cobertura por estado o por ciudad
export default function CoverageLocality() {
  const params = useParams<{ state: string; city?: string }>();
  const state = params.state;
  const city = params.city;

  const stateData = coverageData[state || ""];
  let locality = null;
  let contextText = stateData?.defaultContext || "";
  let sectors = stateData?.defaultSectors || [];

  if (city && stateData?.cities && stateData.cities[city]) {
    locality = stateData.cities[city];
    contextText = locality.context;
    sectors = locality.sectors;
  }

  const pageTitle = locality
    ? `Consultoría de Seguridad Institucional en ${locality.name}`
    : `Consultoría de Seguridad Institucional en ${stateData?.state}`;

  const place = locality ? `${locality.name}, ${stateData?.state}` : stateData?.state ?? "";
  const isMorelos = state === "morelos";
  const placeShort = locality?.name ?? stateData?.state ?? "";

  // Página de estado con ciudades: se enlazan para que no quede vacía
  const cityEntries = !locality && stateData?.cities ? Object.entries(stateData.cities) : [];

  const crumbs: Lote1Crumb[] = [
    { label: "Inicio", to: "/" },
    { label: "Cobertura", to: "/cobertura" },
    ...(locality
      ? [
          { label: stateData?.state ?? "", to: `/cobertura/${state}` },
          { label: locality.name },
        ]
      : [{ label: stateData?.state ?? "" }]),
  ];

  // Alterna los fondos de las secciones en el orden en que aparecen
  let sectionIdx = 0;
  const nextBg = () => BG[sectionIdx++ % 2];

  return (
    <div className="min-h-screen bg-navy-deep">
      <Navbar />
      <main id="main-content">
        <Lote1CoverageHero
          crumbs={crumbs}
          eyebrow="Cobertura · STRATEC"
          title={pageTitle}
          imageAlt={pageTitle}
          lead={
            isMorelos
              ? `STRATEC atiende en ${place} a empresas, instituciones y gobierno, de forma presencial y a distancia: programas internos de protección civil, análisis de riesgos, protocolos de seguridad y capacitación.`
              : `STRATEC atiende a distancia a empresas e instituciones de ${place}: programas internos de protección civil, protocolos de seguridad, capacitación y acompañamiento continuo.`
          }
        />

        {/* Perfil de riesgo (los estados sin texto propio no la muestran) */}
        {contextText && (
          <section className={`py-16 md:py-24 ${nextBg()} border-y border-[rgba(196,160,74,0.1)]`}>
            <div className="container-wide max-w-4xl">
              <motion.article
                {...reveal}
                transition={{ duration: 0.5 }}
                className="border-l-4 border-[#C4A04A]/55 pl-6 pr-2 py-4"
              >
                <Lote1Eyebrow>Perfil de riesgo</Lote1Eyebrow>
                <h2 className="font-serif font-light text-2xl md:text-[2rem] text-white leading-snug mb-5">
                  Perfil de riesgo institucional en la región
                </h2>
                <p className="font-condensed text-[1.08rem] md:text-[1.15rem] leading-[1.85]" style={BODY_TEXT}>
                  {contextText}
                </p>
              </motion.article>
            </div>
          </section>
        )}

        {/* Ciudades del estado */}
        {cityEntries.length > 0 && (
          <section className={`py-16 md:py-24 ${nextBg()} ${SECTION_BORDER}`}>
            <div className="container-wide">
              <motion.div {...reveal} transition={{ duration: 0.5 }} className="mb-12 max-w-3xl">
                <Lote1Eyebrow>Ciudades</Lote1Eyebrow>
                <h2 className="font-serif font-light text-3xl md:text-4xl text-white leading-tight">
                  Cobertura en {stateData?.state}
                </h2>
              </motion.div>
              <div className={`grid md:grid-cols-2 gap-6 ${cityEntries.length > 2 ? "lg:grid-cols-3" : "max-w-5xl"}`}>
                {cityEntries.map(([slug, c], i) => (
                  <motion.div key={slug} {...reveal} transition={{ duration: 0.5, delay: i * 0.08 }}>
                    <Link
                      to={`/cobertura/${state}/${slug}`}
                      className="group flex h-full flex-col border border-[rgba(196,160,74,0.2)] bg-[rgba(196,160,74,0.03)] p-7 hover:border-[#C4A04A]/60 hover:bg-[rgba(196,160,74,0.06)] transition-all duration-300"
                    >
                      <div className="flex items-baseline gap-4 mb-5">
                        <span className="font-serif font-light text-2xl text-[#E0BE66] leading-none select-none" aria-hidden="true">
                          {num(i)}
                        </span>
                        <h3 className="font-serif font-light text-2xl md:text-[1.7rem] text-white group-hover:text-[#E0BE66] transition-colors">
                          {c.name}
                        </h3>
                      </div>
                      <ul className="flex flex-wrap gap-2 mb-7 flex-1 content-start">
                        {c.sectors.map((s) => (
                          <li
                            key={s}
                            className="border border-[rgba(196,160,74,0.22)] px-3 py-1 font-condensed text-[0.95rem] text-white/90"
                          >
                            {s}
                          </li>
                        ))}
                      </ul>
                      <span className="inline-flex items-center gap-2 font-condensed text-[0.95rem] uppercase tracking-[0.2em] text-[#E0BE66]">
                        Explorar cobertura
                        <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                      </span>
                    </Link>
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Sectores */}
        {sectors.length > 0 && (
          <section className={`py-16 md:py-24 ${nextBg()} ${SECTION_BORDER}`}>
            <div className="container-wide">
              <motion.div {...reveal} transition={{ duration: 0.5 }} className="mb-12 max-w-3xl">
                <Lote1Eyebrow>Sectores</Lote1Eyebrow>
                <h2 className="font-serif font-light text-3xl md:text-4xl text-white leading-tight">
                  Sectores atendidos
                </h2>
              </motion.div>
              <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectors.map((sector, i) => (
                  <motion.li
                    key={sector}
                    {...reveal}
                    transition={{ duration: 0.45, delay: i * 0.05 }}
                    className="flex items-baseline gap-4 border border-[rgba(196,160,74,0.2)] p-6 hover:border-[#C4A04A]/50 hover:bg-[rgba(196,160,74,0.04)] transition-all duration-300"
                  >
                    <span className="font-serif font-light text-xl text-[#E0BE66] leading-none select-none shrink-0" aria-hidden="true">
                      {num(i)}
                    </span>
                    <span className="font-condensed text-[1.08rem] text-white/95 leading-snug">{sector}</span>
                  </motion.li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Servicios presenciales más solicitados (solo Morelos) */}
        {isMorelos && (
          <section className={`py-16 md:py-24 ${nextBg()} ${SECTION_BORDER}`}>
            <div className="container-wide">
              <motion.div {...reveal} transition={{ duration: 0.5 }} className="mb-12 max-w-3xl">
                <Lote1Eyebrow>Servicios presenciales</Lote1Eyebrow>
                <h2 className="font-serif font-light text-3xl md:text-4xl text-white leading-tight">
                  Servicios más solicitados en {placeShort}
                </h2>
              </motion.div>
              <ul className="grid md:grid-cols-2 gap-4">
                {morelosFeatured(placeShort || "Morelos").map((l, i) => (
                  <motion.li key={l.href} {...reveal} transition={{ duration: 0.45, delay: i * 0.05 }}>
                    <Link
                      to={l.href}
                      className="group flex h-full items-center gap-4 border border-[rgba(196,160,74,0.2)] px-6 py-5 hover:border-[#C4A04A]/60 hover:bg-[rgba(196,160,74,0.05)] transition-all duration-300"
                    >
                      <span className="font-serif font-light text-xl text-[#E0BE66] leading-none select-none shrink-0" aria-hidden="true">
                        {num(i)}
                      </span>
                      <span className="flex-1 font-condensed text-[1.08rem] text-white/95 leading-snug group-hover:text-[#E0BE66] transition-colors">
                        {l.label}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#E0BE66] group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Servicios a distancia */}
        <div className={`${nextBg()} ${SECTION_BORDER}`}>
          <div className="container-wide">
            <RemoteServices
              intro={isMorelos
                ? `En ${place} te atendemos en sitio o por videollamada, como prefieras.`
                : `Te atendemos desde ${place} por videollamada, con entregables digitales y seguimiento puntual.`}
            />
          </div>
        </div>

        {/* CTA */}
        <section className={`py-20 md:py-28 ${nextBg()} ${SECTION_BORDER}`}>
          <div className="container-wide max-w-4xl">
            <motion.div {...reveal} transition={{ duration: 0.6 }}>
              <Lote1Eyebrow>Contacto</Lote1Eyebrow>
              <h2 className="font-serif font-light text-3xl md:text-4xl text-white leading-tight -mb-6">
                Solicitar propuesta para {placeShort}
              </h2>
              <ContactForm />
            </motion.div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
