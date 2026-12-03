import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ContactForm } from "@/components/ContactForm";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useParams, Link } from "react-router-dom";
import { coverageData, morelosFeatured } from "@/data/coverageData";
import { RemoteServices } from "@/components/services/RemoteServices";

// Configuración de localidades por estado
export default function CoverageLocality() {
  const params = useParams<{ state: string; city?: string }>();
  const state = params.state?.replace(/-/g, "-");
  const city = params.city?.replace(/-/g, "-");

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

  const breadcrumb = locality
    ? `${stateData?.state} > ${locality.name}`
    : stateData?.state;

  return (
    <div className="min-h-screen bg-navy-deep">
      <Navbar />
      <main className="pt-32 pb-20">
        <div className="container-wide">
          {/* Breadcrumb */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="mb-8"
          >
            <Link to="/cobertura" className="text-[0.95rem] uppercase tracking-widest text-[#E0BE66] hover:text-[#C4A04A]">
              ← Volver a cobertura
            </Link>
          </motion.div>

          {/* Hero */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mb-16"
          >
            <h1 className="text-5xl md:text-6xl font-light leading-tight text-smoke mb-6">
              {pageTitle}
            </h1>
            <p className="text-[1.08rem] md:text-[1.15rem] text-smoke/90 max-w-2xl leading-relaxed">
              {isMorelos
                ? `STRATEC atiende en ${place} a empresas, instituciones y gobierno, de forma presencial y a distancia: programas internos de protección civil, análisis de riesgos, protocolos de seguridad y capacitación.`
                : `STRATEC atiende a distancia a empresas e instituciones de ${place}: programas internos de protección civil, protocolos de seguridad, capacitación y acompañamiento continuo.`}
            </p>
          </motion.div>

          {/* Context Section (los estados sin texto propio no la muestran) */}
          {contextText && (
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="mb-16 border border-olive/30 bg-navy/40 p-8 lg:p-12"
            >
              <h2 className="text-2xl font-light text-smoke mb-6">
                Perfil de riesgo institucional en la región
              </h2>
              <p className="text-[1.08rem] md:text-[1.15rem] text-smoke/90 leading-relaxed">{contextText}</p>
            </motion.section>
          )}

          {/* Sectors */}
          {sectors.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="mb-16"
            >
              <h3 className="text-xl font-light text-smoke mb-8">Sectores atendidos</h3>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectors.map((sector) => (
                  <div key={sector} className="border border-olive/20 bg-navy/40 p-6">
                    <p className="text-[1.05rem] text-smoke/95">{sector}</p>
                  </div>
                ))}
              </div>
            </motion.section>
          )}

          {/* Servicios presenciales más solicitados (solo Morelos) */}
          {isMorelos && (
            <section className="mb-16">
              <h2 className="text-2xl font-light text-smoke mb-6">
                Servicios más solicitados en {locality?.name ?? stateData?.state}
              </h2>
              <ul className="grid md:grid-cols-2 gap-3">
                {morelosFeatured(locality?.name ?? stateData?.state ?? "Morelos").map((l) => (
                  <li key={l.href}>
                    <Link
                      to={l.href}
                      className="flex items-center justify-between gap-3 border border-olive/30 bg-navy/40 px-5 py-4 text-[1.05rem] text-smoke/90 hover:border-olive hover:text-smoke transition-colors"
                    >
                      {l.label}
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Servicios a distancia */}
          <RemoteServices
            intro={isMorelos
              ? `En ${place} te atendemos en sitio o por videollamada, como prefieras.`
              : `Te atendemos desde ${place} por videollamada, con entregables digitales y seguimiento puntual.`}
          />

          {/* CTA */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="mb-16 border border-olive/30 bg-navy/40 p-8 lg:p-12"
          >
            <h3 className="text-2xl font-light text-smoke mb-8">
              Solicitar propuesta para {locality?.name || stateData?.state}
            </h3>
            <ContactForm />
          </motion.section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
