import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { coverageData } from "@/data/coverageData";
import { Lote1CoverageHero, Lote1Eyebrow } from "@/components/coverage/Lote1CoverageHero";
import { BODY_TEXT } from "@/components/coverage/coverageStyle";

const regions = [
  {
    state: "Morelos",
    slug: "morelos",
    cities: ["Cuernavaca", "Jiutepec", "Cuautla"],
    description: "Cobertura directa en la región central con operaciones en Cuernavaca y corredor industrial CIVAC.",
    priority: "primary"
  },
  {
    state: "Ciudad de México",
    slug: "cdmx",
    description: "Consultoría de seguridad institucional para gobierno federal, corporativos y organismos de la capital.",
    priority: "primary"
  },
  {
    state: "Estado de México",
    slug: "estado-de-mexico",
    cities: ["Toluca", "Naucalpan", "Ecatepec"],
    description: "Cobertura estratégica en la región metropolitana y zona industrial conurbada.",
    priority: "primary"
  },
  {
    state: "Puebla",
    slug: "puebla",
    cities: ["Puebla", "Cholula"],
    description: "Consultoría especializada en seguridad para sector manufacturero y educativo.",
    priority: "primary"
  },
  {
    state: "Guerrero",
    slug: "guerrero",
    cities: ["Chilpancingo", "Acapulco"],
    description: "Gestión integral de seguridad institucional en contexto de riesgos complejos.",
    priority: "primary"
  },
  {
    state: "Jalisco",
    slug: "jalisco-guadalajara",
    cities: ["Guadalajara"],
    description: "Cobertura con desplazamiento — consultoría de seguridad para corporativos de occidente.",
    priority: "secondary"
  }
];

/** Slug de una ciudad solo si existe su página en coverageData. */
const citySlug = (stateSlug: string, name: string) => {
  const cities = coverageData[stateSlug]?.cities ?? {};
  return Object.keys(cities).find((k) => cities[k].name === name);
};

const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
};

export default function CoverageIndex() {
  return (
    <div className="min-h-screen bg-navy-deep">
      <Navbar />
      <main id="main-content">
        <Lote1CoverageHero
          crumbs={[{ label: "Inicio", to: "/" }, { label: "Cobertura" }]}
          eyebrow="Cobertura · STRATEC"
          title="Cobertura geográfica"
          imageAlt="Cobertura geográfica de STRATEC"
          lead={
            <>
              STRATEC opera en seis estados de México con operaciones directas y cobertura de desplazamiento.
              Consultoría de seguridad institucional adaptada al perfil de riesgo regional.
            </>
          }
        />

        {/* Regiones */}
        <section className="py-16 md:py-24 bg-[#0D0D18] border-y border-[rgba(196,160,74,0.1)]">
          <div className="container-wide">
            <div className="grid lg:grid-cols-2 gap-6 lg:gap-8">
              {regions.map((region, idx) => (
                <motion.div
                  key={region.slug}
                  {...reveal}
                  transition={{ duration: 0.5, delay: (idx % 2) * 0.08 }}
                  className={`group flex flex-col border p-7 md:p-9 transition-all duration-300 hover:border-[#C4A04A]/60 hover:bg-[rgba(196,160,74,0.05)] ${
                    region.priority === "primary"
                      ? "border-[rgba(196,160,74,0.22)] bg-[rgba(196,160,74,0.03)]"
                      : "border-[rgba(196,160,74,0.12)] bg-transparent"
                  }`}
                >
                  <div className="flex items-baseline gap-4 mb-5 flex-wrap">
                    <span className="font-serif font-light text-2xl text-[#E0BE66] leading-none select-none" aria-hidden="true">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <h2 className="font-serif font-light text-2xl md:text-[1.9rem] text-white leading-snug">
                      <Link to={`/cobertura/${region.slug}`} className="hover:text-[#E0BE66] transition-colors">
                        {region.state}
                      </Link>
                    </h2>
                    {region.priority === "secondary" && (
                      <span className="ml-auto border border-[rgba(196,160,74,0.35)] px-3 py-1 font-condensed text-[0.95rem] uppercase tracking-[0.2em] text-[#E0BE66]">
                        Desplazamiento
                      </span>
                    )}
                  </div>

                  <p className="font-condensed text-[1.08rem] md:text-[1.12rem] mb-6 leading-[1.75]" style={BODY_TEXT}>
                    {region.description}
                  </p>

                  {region.cities && (
                    <div className="mb-7">
                      <div className="font-condensed text-[0.95rem] uppercase tracking-[0.3em] text-[#E0BE66] mb-3">
                        Ciudades
                      </div>
                      <ul className="flex flex-wrap gap-2">
                        {region.cities.map((city) => {
                          const slug = citySlug(region.slug, city);
                          const chip = "border border-[rgba(196,160,74,0.25)] px-3 py-1.5 font-condensed text-[0.98rem] text-white/90";
                          return (
                            <li key={city}>
                              {slug ? (
                                <Link
                                  to={`/cobertura/${region.slug}/${slug}`}
                                  className={`${chip} inline-block hover:border-[#C4A04A] hover:text-[#E0BE66] transition-colors`}
                                >
                                  {city}
                                </Link>
                              ) : (
                                <span className={`${chip} inline-block`}>{city}</span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  <Link
                    to={`/cobertura/${region.slug}`}
                    className="mt-auto inline-flex items-center gap-2 font-condensed text-[0.95rem] uppercase tracking-[0.2em] text-[#E0BE66] hover:text-white transition-colors"
                  >
                    Explorar cobertura
                    <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 md:py-28 bg-navy-deep">
          <motion.div {...reveal} transition={{ duration: 0.6 }} className="container-wide max-w-3xl text-center">
            <Lote1Eyebrow className="mb-6 justify-center">Otras regiones</Lote1Eyebrow>
            <h2 className="font-serif font-light text-3xl md:text-4xl text-white leading-tight mb-5">
              ¿Consultoría en otra región?
            </h2>
            <p className="font-condensed text-[1.08rem] md:text-[1.15rem] mb-10 leading-[1.75]" style={BODY_TEXT}>
              Evaluamos cobertura estratégica en otras regiones. Contacta con nuestro equipo para analizar alcance y desplazamiento.
            </p>
            <a
              href="/#contact"
              className="inline-flex items-center gap-3 font-condensed font-medium text-[1rem] uppercase tracking-[0.22em] text-[#E0BE66] border border-[rgba(196,160,74,0.4)] px-8 sm:px-10 py-4 hover:bg-[rgba(196,160,74,0.08)] hover:border-[#C4A04A] hover:text-white transition-all duration-300"
            >
              Solicitar propuesta
              <ArrowRight className="h-4 w-4" />
            </a>
          </motion.div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
