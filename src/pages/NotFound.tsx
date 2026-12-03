import { useEffect } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { rutaLimpia } from "@/lib/rutaLimpia";
import { track } from "@/lib/analytics";

const WHATSAPP = `https://wa.me/522206488688?text=${encodeURIComponent("Hola STRATEC, no encontré una página del sitio y quiero información.")}`;

const NotFound = () => {
  const { pathname, search, hash } = useLocation();

  // Enlaces que llegan con un signo pegado al final ("/diagnostico)", "/diagnostico.")
  // se corrigen solos: es lo que pasa cuando un chat pega la puntuación al enlace.
  const limpia = rutaLimpia(pathname);
  const noExiste = limpia === pathname;

  // Una dirección que no existe no debe aparecer en Google. Se cambia la etiqueta
  // robots del documento mientras esta página está a la vista y se restaura al salir.
  useEffect(() => {
    if (!noExiste) return;
    const meta = document.querySelector('meta[name="robots"]');
    const previo = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", "noindex, follow");
    return () => { if (meta && previo != null) meta.setAttribute("content", previo); };
  }, [noExiste]);

  if (!noExiste) return <Navigate to={`${limpia}${search}${hash}`} replace />;

  return (
    <div className="min-h-screen bg-navy-deep flex flex-col">
      <Navbar />
      <main id="main-content" className="relative flex-1 overflow-hidden pt-36 pb-24">
        <div className="absolute inset-0 bg-gradient-to-b from-navy-deep via-navy-deep to-[#0D0D18]" aria-hidden />
        <div className="absolute inset-0 grid-bg-light opacity-25" aria-hidden />
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="relative container-wide max-w-2xl mx-auto text-center"
        >
          <div className="flex items-center justify-center gap-4 mb-6">
            <div className="hidden sm:block h-px w-10 bg-[#C4A04A]/70" />
            <span className="font-condensed text-[1rem] uppercase tracking-[0.35em] text-[#E0BE66]">Página no encontrada</span>
            <div className="hidden sm:block h-px w-10 bg-[#C4A04A]/70" />
          </div>
          <div className="font-serif text-8xl md:text-9xl font-light text-[#E0BE66] leading-none mb-6" aria-hidden>404</div>
          <h1 className="font-serif text-3xl md:text-5xl text-white font-light leading-tight tracking-[0.02em] mb-6">No encontramos esta página</h1>
          <p className="font-condensed text-[1.08rem] md:text-[1.15rem] leading-[1.75] mb-10" style={{ color: "rgba(246,245,242,0.94)" }}>
            Puede que el enlace esté incompleto o que la página haya cambiado de lugar. Desde aquí puedes llegar a lo más buscado.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Link to="/diagnostico" className="inline-flex items-center justify-center gap-2 bg-[#C4A04A] hover:bg-[#b3923f] text-navy font-semibold px-6 h-12 uppercase tracking-wider text-[0.9rem] transition-colors">
              Diagnóstico gratuito <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/" className="inline-flex items-center justify-center font-condensed text-[#E0BE66] border border-[rgba(196,160,74,0.4)] hover:border-[#C4A04A] hover:bg-[rgba(196,160,74,0.08)] hover:text-white px-6 h-12 uppercase tracking-wider text-[0.95rem] transition-colors">
              Ir al inicio
            </Link>
            <a
              href={WHATSAPP}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track.whatsappClick("pagina_404")}
              className="inline-flex items-center justify-center font-condensed border border-white/25 text-white/90 hover:border-[#C4A04A] hover:text-[#E0BE66] px-6 h-12 uppercase tracking-wider text-[0.95rem] transition-colors"
            >
              Escribir por WhatsApp
            </a>
          </div>
          <p className="mt-10 font-condensed text-[1rem]" style={{ color: "rgba(246,245,242,0.94)" }}>
            También puedes ver todos los <Link to="/servicios" className="text-[#E0BE66] underline underline-offset-4 hover:text-white">servicios</Link>.
          </p>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
};

export default NotFound;
