import { motion } from "framer-motion";
import { Shield, Users, Network } from "lucide-react";

const supports = [
  {
    icon: Shield,
    label: "Experiencia con instituciones de seguridad pública, prevención y procuración de justicia",
  },
  {
    icon: Users,
    label: "Más de 300 personas capacitadas: seguridad pública, estudiantes, instituciones de salud y empresas privadas",
  },
  {
    icon: Network,
    label: "Colaboradores especializados en seguridad pública, física, corporativa y protección civil",
  },
];

export const InstitutionalSupport = () => {
  return (
    <section className="py-20 bg-navy-deep">
      <div className="container-wide">
        <div className="text-center mb-12">
          <div className="text-[1rem] uppercase tracking-[0.3em] text-[#E0BE66] mb-4">
            Experiencia institucional
          </div>
          <p className="text-[1.05rem] text-smoke/85 max-w-md mx-auto">
            Un equipo con experiencia de trabajo en instituciones públicas y privadas.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {supports.map((item, i) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              className="flex flex-col items-center gap-4 py-8 px-6 border border-smoke/5 hover:border-olive/40 hover:bg-navy/50 transition-all duration-500 group cursor-pointer"
              whileHover={{ scale: 1.05, y: -4 }}
            >
              <motion.div
                whileHover={{ rotate: 12, scale: 1.3 }}
                transition={{ duration: 0.3 }}
              >
                <item.icon
                  className="h-7 w-7 text-smoke/20 group-hover:text-olive transition-colors duration-500"
                  strokeWidth={1}
                />
              </motion.div>
              <motion.p
                className="text-[1rem] text-smoke/90 group-hover:text-smoke text-center tracking-wide leading-relaxed transition-colors duration-500"
                whileHover={{ letterSpacing: "0.02em" }}
              >
                {item.label}
              </motion.p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
