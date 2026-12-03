import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { REMOTE_GROUPS, remoteServices } from "@/data/remoteServices";

/** Servicios a distancia agrupados en Cumplir · Prevenir · Responder. */
export const RemoteServices = ({ intro }: { intro?: string }) => (
  <section className="py-20 md:py-24">
    <div className="mb-12 max-w-3xl">
      <div className="flex items-center gap-4 mb-5">
        <div className="h-px w-10 bg-[#C4A04A]/70 shrink-0" />
        <span className="font-condensed text-[0.95rem] md:text-[1rem] uppercase tracking-[0.3em] text-[#E0BE66]">Servicios a distancia</span>
      </div>
      <h2 className="font-serif font-light text-3xl md:text-4xl text-white leading-tight">
        Anticiparse es la mejor forma de proteger.
      </h2>
      <p className="mt-5 font-condensed text-[1.08rem] md:text-[1.15rem] leading-relaxed" style={{ color: "rgba(246,245,242,0.94)" }}>
        {intro ?? "Atendemos a organizaciones de todo el país por videollamada, con entregables digitales y seguimiento puntual."}
      </p>
    </div>

    <div className="grid lg:grid-cols-3 gap-6">
      {REMOTE_GROUPS.map((g, gi) => (
        <motion.div
          key={g.need}
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: gi * 0.08 }}
          className="border border-[rgba(196,160,74,0.2)] bg-[rgba(196,160,74,0.03)] p-7 flex flex-col hover:border-[#C4A04A]/50 transition-colors duration-300"
        >
          <div className="font-serif text-2xl font-light text-[#E0BE66]">{g.need}</div>
          <p className="text-[1rem] text-smoke/80 mt-1 mb-6">{g.text}</p>
          <ul className="space-y-5 flex-1">
            {remoteServices(g).map((s) => (
              <li key={s.slug}>
                <Link to={s.href} className="group block">
                  <span className="flex items-center gap-2 text-[1.05rem] text-smoke group-hover:text-[#E0BE66] transition-colors">
                    {s.titulo}
                    <ArrowRight className="h-3.5 w-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                  <span className="block text-[0.98rem] text-smoke/85 mt-1 leading-relaxed">{s.descripcionCorta}</span>
                </Link>
              </li>
            ))}
          </ul>
        </motion.div>
      ))}
    </div>
  </section>
);
