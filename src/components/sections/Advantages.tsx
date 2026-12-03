import { motion } from "framer-motion";
import { Lock, Crosshair, Zap, Network, Layers, Globe2 } from "lucide-react";

const items = [
  { icon: Lock, title: "Confidencialidad", desc: "Protocolos estrictos de manejo de información sensible y cumplimiento institucional." },
  { icon: Crosshair, title: "Precisión analítica", desc: "Metodologías validadas, métricas claras y entregables ejecutivos accionables." },
  { icon: Zap, title: "Respuesta estratégica", desc: "Capacidad operativa para escalar y desplegar soluciones en tiempo crítico." },
  { icon: Network, title: "Integración tecnológica", desc: "Compatibilidad con ecosistemas existentes y plataformas de control unificadas." },
  { icon: Layers, title: "Escalabilidad", desc: "Arquitecturas modulares diseñadas para crecer con la organización." },
  { icon: Globe2, title: "Cobertura institucional", desc: "Presencia y coordinación sobre múltiples sectores y geografías." },
];

export const Advantages = () => {
  return (
    <section className="py-32 bg-gradient-fade">
      <div className="container-wide">
        <div className="max-w-2xl mb-20">
          <div className="eyebrow mb-6">— Ventajas competitivas</div>
          <h2 className="font-display text-4xl md:text-5xl font-light text-navy leading-tight text-balance">
            Lo que nos diferencia: profundidad analítica, confiabilidad operativa y visión estratégica.
          </h2>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((it, i) => (
            <motion.div
              key={it.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: (i % 3) * 0.08 }}
              className="group bg-smoke border border-border p-8 hover:bg-navy hover:border-olive hover:shadow-lg hover:shadow-navy/20 transition-all duration-500 cursor-pointer"
              whileHover={{ scale: 1.05, y: -8 }}
            >
              <div className="flex items-center justify-between mb-8">
                <motion.div
                  whileHover={{ rotate: 12, scale: 1.2 }}
                  transition={{ duration: 0.3 }}
                >
                  <it.icon className="h-6 w-6 text-olive group-hover:text-smoke transition-colors duration-500" strokeWidth={1.25} />
                </motion.div>
                <motion.span
                  className="font-mono-ibm text-[0.95rem] text-steel group-hover:text-[#E0BE66] transition-colors duration-500"
                  whileHover={{ scale: 1.1 }}
                >
                  0{i + 1}
                </motion.span>
              </div>
              <h3 className="text-lg font-medium text-navy group-hover:text-smoke transition-colors duration-500">{it.title}</h3>
              <p className="mt-3 text-[1rem] text-steel group-hover:text-smoke/90 leading-relaxed transition-colors duration-500">{it.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
