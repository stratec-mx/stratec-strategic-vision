import { useState, useRef } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { NetworkBackground } from "@/components/NetworkBackground";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ArrowRight, CalendarCheck, ShieldCheck, Lock, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(2, "Nombre requerido").max(100),
  email: z.string().trim().email("Correo inválido").max(255),
  organization: z.string().trim().min(2, "Organización requerida").max(150),
  role: z.string().trim().max(120).optional().or(z.literal("")),
  message: z.string().trim().min(10, "Describa brevemente el contexto").max(1000),
});

// URL pública del Google Workspace Appointment Schedule de STRATEC.
// IMPORTANTE (backend/email service):
// Todas las notificaciones de citas y contacto deben enviarse al correo institucional:
//   → contacto@stratecsecurity.com
// Configurar en Google Calendar (Appointment Schedule) y en el servicio de correo
// transaccional (Resend / SMTP) como destinatario principal de avisos.
// Vacío mientras no haya agenda activa: la de Google dependía de la cuenta
// Workspace suspendida y respondía "Appointment not found". Al crear una nueva
// (por ejemplo, en el Gmail del negocio), pegar aquí su enlace.
const GOOGLE_BOOKING_URL = "";
const WHATSAPP_AGENDA = `https://wa.me/522206488688?text=${encodeURIComponent("Hola STRATEC, quiero agendar una sesión con un consultor.")}`;

// Imagen ya usada en servicesData.ts (Consultoría).
const HERO_IMAGE = "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1920&q=80";
const BODY_TEXT = { color: "rgba(246,245,242,0.94)" };
const LABEL_CLASS = "font-condensed text-[0.9rem] uppercase tracking-[0.15em] text-smoke/85";
const INPUT_CLASS =
  "rounded-none bg-[#0C0D14] border-[#1A1D30] text-smoke placeholder:text-smoke/50 h-11 text-[1rem] focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-[#C4A04A] transition-colors";

const Schedule = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const formLoadTime = useRef(Date.now());


  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      toast({ title: "Revise los campos", description: parsed.error.issues[0].message, variant: "destructive" });
      return;
    }
    // --- PROTECTION 1: Honeypot anti-bot ---
    if (honeypot) {
      toast({
        title: "Solicitud enviada correctamente",
        description: "Su solicitud fue enviada a contacto@stratecsecurity.com. Un consultor de STRATEC se pondrá en contacto en menos de 24 horas hábiles.",
      });
      form.reset();
      return;
    }

    // --- PROTECTION 2: Minimum fill-time (< 4 s = bot) ---
    if (Date.now() - formLoadTime.current < 4000) {
      toast({
        title: "Solicitud enviada correctamente",
        description: "Su solicitud fue enviada a contacto@stratecsecurity.com. Un consultor de STRATEC se pondrá en contacto en menos de 24 horas hábiles.",
      });
      form.reset();
      return;
    }

    // --- PROTECTION 3: Client-side rate limiting via localStorage ---
    const RATE_LIMIT_KEY = "stratec_rl";
    const now = Date.now();
    let timestamps: number[] = [];
    try {
      const stored = localStorage.getItem(RATE_LIMIT_KEY);
      timestamps = stored ? (JSON.parse(stored) as number[]) : [];
    } catch {
      timestamps = [];
    }
    timestamps = timestamps.filter((t) => now - t < 900000);
    if (timestamps.length >= 3) {
      toast({
        title: "Límite de solicitudes alcanzado",
        description: "Ha alcanzado el límite de solicitudes. Por favor espere 15 minutos antes de intentarlo de nuevo.",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    // ── Call the Edge Function (server-side rate limiting + insert) ──────────
    const { data: fnData, error: fnError } = await supabase.functions.invoke("submit-lead", {
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        organization: parsed.data.organization,
        role: parsed.data.role || null,
        message: parsed.data.message,
        honeypot: honeypot, // secondary server-side honeypot check
      },
    });

    setLoading(false);

    if (fnError || (fnData && fnData.error)) {
      const msg = fnData?.error ?? fnError?.message ?? "Error desconocido";
      // 429 = rate limited
      if (fnData?.error?.includes("límite")) {
        toast({
          title: "Límite de solicitudes alcanzado",
          description: fnData.error,
          variant: "destructive",
        });
      } else {
        console.error("[Schedule] Edge Function error:", msg);
        toast({
          title: "No se pudo enviar la solicitud",
          description: "Intente nuevamente en unos minutos o escriba a contacto@stratecsecurity.com.",
          variant: "destructive",
        });
      }
      return;
    }

    // Record successful submission for client-side rate limiting
    try {
      const stored = localStorage.getItem("stratec_rl");
      const ts: number[] = stored ? (JSON.parse(stored) as number[]) : [];
      ts.push(Date.now());
      localStorage.setItem("stratec_rl", JSON.stringify(ts));
    } catch { /* localStorage unavailable */ }
    formLoadTime.current = Date.now();

    toast({
      title: "Solicitud enviada correctamente",
      description:
        "Su solicitud fue enviada a contacto@stratecsecurity.com. Un consultor de STRATEC se pondrá en contacto en menos de 24 horas hábiles.",
    });
    form.reset();
  };

  return (
    <div className="min-h-screen bg-navy-deep">
      <Navbar />
      <main id="main-content">

        {/* ── Hero navy con imagen + degradados + rejilla (mismo patrón que ServiceLanding) ── */}
        <section className="relative flex items-end overflow-hidden" style={{ minHeight: "62vh" }}>
          <div className="absolute inset-0">
            <img
              src={HERO_IMAGE}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover"
              style={{ opacity: 0.3 }}
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-navy-deep via-navy-deep/88 to-[#0A0A0F]/50" />
            <div className="absolute inset-0 bg-gradient-to-t from-navy-deep via-navy-deep/20 to-transparent" />
            <NetworkBackground density={0.7} />
            <div className="absolute inset-0 grid-bg-light opacity-25" />
          </div>

          <div className="relative w-full container-wide pb-20 lg:pb-16 pt-40 lg:pt-48 min-w-0">
            {/* Breadcrumb */}
            <motion.nav
              aria-label="Breadcrumb"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-2 font-condensed text-[0.9rem] uppercase tracking-[0.14em] text-white/75 mb-8 flex-wrap"
            >
              <Link to="/" className="hover:text-[#C4A04A] transition-colors">Inicio</Link>
              <ChevronRight className="h-3 w-3 opacity-40" aria-hidden="true" />
              <span className="text-white/90">Agenda</span>
            </motion.nav>

            <motion.div
              initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}
              className="max-w-3xl"
            >
              {/* Eyebrow */}
              <div className="flex items-center gap-4 mb-6">
                <div className="h-px w-10 bg-[#C4A04A]/70 shrink-0" />
                <span className="font-condensed text-[1rem] uppercase tracking-[0.22em] sm:tracking-[0.35em] text-[#E0BE66]">
                  Conversación ejecutiva
                </span>
              </div>

              <h1 className="font-serif font-light text-4xl md:text-5xl lg:text-6xl text-white leading-[1.08] tracking-[0.02em] text-balance">
                Agende un <span className="text-[#E0BE66]">diagnóstico estratégico</span> confidencial.
              </h1>
              <p
                className="mt-7 font-condensed text-[1.08rem] md:text-[1.15rem] max-w-2xl leading-[1.75]"
                style={BODY_TEXT}
              >
                Una sesión privada de 30 minutos con un consultor de STRATEC. Evaluamos
                el contexto institucional de su organización y proponemos un marco de actuación
                alineado a sus objetivos estratégicos.
              </p>

              <div className="mt-9 flex flex-wrap gap-x-8 gap-y-3 font-condensed text-[1.02rem]" style={BODY_TEXT}>
                <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-[#E0BE66]" /> Acuerdo de confidencialidad, si lo solicitas</div>
                <div className="flex items-center gap-2"><Lock className="h-4 w-4 shrink-0 text-[#E0BE66]" /> Tu información se maneja con reserva</div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── Calendario + formulario ── */}
        <section className="py-16 md:py-24 bg-[#0D0D18] border-y border-[rgba(196,160,74,0.1)]">
          <div className="container-wide grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.7 }}
              className="lg:col-span-7 min-w-0"
            >
              <div className="h-full flex flex-col border border-[rgba(196,160,74,0.2)] bg-navy/40 transition-colors duration-300 hover:border-[rgba(196,160,74,0.4)]">
                <div className="border-b border-[rgba(196,160,74,0.15)] px-6 sm:px-8 py-6">
                  <div className="font-condensed text-[0.95rem] uppercase tracking-[0.18em] sm:tracking-[0.3em] text-[#E0BE66] break-words">01 — Calendario</div>
                  <h2 className="mt-2 font-serif font-light text-2xl md:text-[1.75rem] text-white">Seleccione un horario</h2>
                </div>
                {/* Google Appointment Schedule no permite ser embebido (X-Frame-Options: DENY).
                    Se abre en una nueva pestaña para garantizar la reserva. */}
                <div className="flex-1 p-6 sm:p-10 flex flex-col items-center justify-center text-center gap-6">
                  <div className="h-14 w-14 rounded-full border border-[rgba(196,160,74,0.35)] bg-[rgba(196,160,74,0.08)] flex items-center justify-center">
                    <CalendarCheck className="h-7 w-7 text-[#E0BE66]" strokeWidth={1.5} />
                  </div>
                  <div className="max-w-md">
                    <h3 className="font-serif font-light text-2xl text-white leading-snug">
                      {GOOGLE_BOOKING_URL ? "Reserve directamente en la agenda" : "Elija su horario por WhatsApp"}
                    </h3>
                    <p className="mt-3 font-condensed text-[1.08rem] leading-relaxed" style={BODY_TEXT}>
                      {GOOGLE_BOOKING_URL
                        ? "Recibirá la confirmación y el enlace de la sesión en su correo."
                        : "Escríbanos y le respondemos con los horarios disponibles para su sesión. También puede dejarnos sus datos en el formulario."}
                    </p>
                  </div>
                  <a
                    href={GOOGLE_BOOKING_URL || WHATSAPP_AGENDA}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center justify-center gap-2 font-condensed text-[0.95rem] uppercase tracking-[0.2em]
                               text-[#E0BE66] border border-[rgba(196,160,74,0.5)] h-12 px-8
                               hover:bg-[rgba(196,160,74,0.1)] hover:border-[#C4A04A] transition-all duration-300"
                  >
                    {GOOGLE_BOOKING_URL ? "Abrir agenda y reservar" : "Agendar por WhatsApp"}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </a>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.7, delay: 0.1 }}
              className="lg:col-span-5 min-w-0"
            >
              <div className="border border-[rgba(196,160,74,0.2)] bg-navy/40 p-6 sm:p-8">
                <div className="font-condensed text-[0.95rem] uppercase tracking-[0.18em] sm:tracking-[0.3em] text-[#E0BE66] break-words">02 — Contexto institucional</div>
                <h2 className="mt-2 font-serif font-light text-2xl md:text-[1.75rem] text-white mb-8">Cuéntenos sobre su organización</h2>
                <form onSubmit={onSubmit} className="space-y-5">
                {/* Honeypot field — hidden from humans, visible to bots */}
                <input
                  type="text"
                  name="website"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  aria-hidden="true"
                  autoComplete="off"
                  style={{ position: "absolute", left: "-9999px", opacity: 0, height: 0, width: 0 }}
                />

                  <div className="space-y-2">
                    <Label htmlFor="name" className={LABEL_CLASS}>Nombre completo</Label>
                    <Input id="name" name="name" required maxLength={100} className={INPUT_CLASS} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email" className={LABEL_CLASS}>Correo institucional</Label>
                    <Input id="email" name="email" type="email" required maxLength={255} className={INPUT_CLASS} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
                    <div className="space-y-2 min-w-0">
                      <Label htmlFor="organization" className={LABEL_CLASS}>Organización</Label>
                      <Input id="organization" name="organization" required maxLength={150} className={INPUT_CLASS} />
                    </div>
                    <div className="space-y-2 min-w-0">
                      <Label htmlFor="role" className={LABEL_CLASS}>Cargo</Label>
                      <Input id="role" name="role" maxLength={120} className={INPUT_CLASS} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="message" className={LABEL_CLASS}>Contexto del requerimiento</Label>
                    <Textarea id="message" name="message" required maxLength={1000} rows={5} className={`${INPUT_CLASS} h-auto resize-none`} />
                  </div>
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-none bg-[#C4A04A] hover:bg-[#C4A04A]/90 text-[#060608] tracking-wider text-[0.9rem] uppercase h-12 group font-semibold disabled:opacity-60 whitespace-normal"
                  >
                    {loading ? "Enviando..." : "Enviar solicitud confidencial"}
                    <ArrowRight className="ml-2 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
                  </Button>
                  <p className="font-condensed text-[0.95rem] text-smoke/80 leading-relaxed">
                    Al enviar acepta nuestro <a href="/privacidad" className="text-[#E0BE66] underline underline-offset-2 hover:text-smoke transition-colors">Aviso de Privacidad</a> y los
                    términos de <a href="/confidentiality" className="text-[#E0BE66] underline underline-offset-2 hover:text-smoke transition-colors">Confidencialidad Institucional</a>.
                  </p>
                </form>
              </div>
            </motion.div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default Schedule;
