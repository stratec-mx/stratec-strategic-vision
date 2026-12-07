// Textos de ayuda de los campos de Inspecciones, Riesgos y Tratamiento.
// Se muestran en letra chica debajo de la etiqueta del campo. Cada texto
// explica qué se captura y da un ejemplo. Para cambiar una ayuda, edítala aquí.
// Reglas: español sencillo, unas 200 letras como máximo, sin nombres de personas.

export const AYUDAS = {
  // ── Inspecciones · Ficha ──────────────────────────────────────────────────
  ficha: {
    responsable: "Puesto o función de quien elabora el documento, sin nombre propio. Ej.: consultor líder de seguridad.",
    version_doc: "Número para distinguir las entregas del mismo documento. Ej.: 1.0 en la primera entrega y 1.1 si se corrige.",
    circulacion: "Quién puede leer el documento. Restringida: solo la dirección. Interna: personal autorizado del cliente. Amplia: se puede compartir con terceros.",
    periodo: "Primera fecha que cubre la información revisada (incidentes, bitácoras, registros), no la de la visita. La última va en Hasta. Ej.: desde enero hasta junio de 2026.",
    alcance_incluye: "Áreas, procesos o temas que sí se evaluaron. Ej.: accesos, estacionamiento, caja y bodega.",
    alcance_excluye: "Lo que no se revisó y por qué, para que nadie lo dé por evaluado. Ej.: azotea sin acceso; sistemas informáticos fuera del alcance.",
  },
  metodo: {
    tecnicas: "Formas en que se obtuvo la información. Marca todas las que se usaron en el trabajo de campo.",
    areas_revisadas: "Lugares recorridos o revisados. Ej.: acceso principal, recepción, estacionamiento, almacén y cuarto de servidores.",
    fuentes: "De dónde sale la información además de lo observado. Ej.: bitácora de vigilancia, reporte de incidentes del cliente, estadística del municipio.",
    limitaciones: "Lo que impidió revisar algo o reduce la certeza. Ej.: no se tuvo acceso a las grabaciones; la visita fue solo de día.",
  },
  perfil: {
    horarios: "Días y horas en que el inmueble opera o recibe público. Ej.: lunes a sábado de 9 a 21 h; carga y descarga de 6 a 8 h; domingo cerrado.",
    turnos: "Turnos de trabajo del personal y del servicio de vigilancia: horario de cada turno, cuántas personas hay en cada uno y quién queda a cargo. Ej.: matutino 7 a 15 h con 12 empleados y 1 guardia; nocturno solo guardia.",
    aforo: "Cuántas personas caben o suelen estar a la vez, y de dónde sale la cifra. Ej.: 120 personas en hora pico, según el registro de acceso.",
    poblacion: "Quiénes usan el inmueble y en qué cantidad. Ej.: 40 empleados, clientes de paso, proveedores diarios y personal de limpieza externo.",
    accesos: "Entradas de personas y vehículos, cómo se controlan y en qué horario. Ej.: puerta principal con recepción; portón de carga sin registro.",
    areas_criticas: "Lugares cuya afectación detendría la operación o causaría pérdidas importantes. Ej.: caja fuerte, cuarto de telecomunicaciones, almacén de producto.",
    entorno: "Lo que se ve alrededor y puede influir en la seguridad. Ej.: calle con poco alumbrado, lote baldío colindante, parada de transporte en la esquina.",
  },
  resumen: {
    prioridades: "Lo que debe atenderse primero. Ej.: controlar la entrada de proveedores; reparar el alumbrado del estacionamiento.",
    fortalezas: "Lo que ya funciona y conviene mantener. Ej.: bitácora de vigilancia al día; personal que conoce la ruta de evacuación.",
  },
  diagnostico: {
    sede: "Inmueble o sucursal que se evalúa en este diagnóstico. Si el cliente tiene varias, elige la que se visitó.",
    trabajo_campo: "Primer día de visita al inmueble para recorrer, observar y entrevistar. El último día va en Fin. Ej.: inicio 10 y fin 12 de noviembre.",
    tipo: "Inicial: primera evaluación del inmueble. Rediagnóstico: se repite para comparar con uno anterior. Seguimiento: revisión del avance del plan.",
    giro: "Actividad principal del inmueble. Agrega las preguntas y amenazas típicas de ese tipo de negocio. Ej.: restaurante u hotel.",
  },

  // ── Inspecciones · Hallazgos ──────────────────────────────────────────────
  hallazgo: {
    condicion: "Lo que se vio, tal cual, sin opinión ni solución. Ej.: la puerta de carga queda abierta y sin vigilancia de 6 a 8 h.",
    tipo: "Vulnerabilidad observada: debilidad que facilita un daño. Incumplimiento: falta a una norma. Observación: dato útil, sin falla. Oportunidad de mejora: funciona pero puede mejorar. Buena práctica: conviene mantenerla.",
    riesgo: "Qué tanta atención pide el hallazgo. Ej.: Crítico si puede afectar a personas o detener la operación; Bajo si es una mejora menor.",
    area: "Lugar o proceso donde se observó. Ej.: estacionamiento, recepción, apertura de caja.",
    modulo_origen: "Parte del diagnóstico donde surgió. Tronco común: preguntas generales que aplican a todo inmueble; los demás son los módulos elegidos en la Ficha.",
    tipo_dato: "Qué tan sólido es lo que se afirma. Dato verificado: se comprobó. Percepción: opinión o dicho de alguien, sin comprobar. Hipótesis: se supone. Dato faltante: no se pudo obtener.",
    evidencia: "Ej.: foto de la puerta abierta a las 6:30 h; bitácora sin registros del 3 al 9 de noviembre; dicho del encargado de turno.",
    controles: "Medidas que ya existen para este problema, funcionen o no. Ej.: cámara en el acceso, pero sin grabación de noche.",
    brecha: "Diferencia entre lo que hay y lo que debería haber. Ej.: hay cámara, pero nadie revisa las grabaciones.",
    factor_pestel: "Factor del entorno, registrado en la pestaña PESTEL, que explica o agrava el hallazgo. Ej.: aumento del robo a negocio en la colonia.",
    dimension_pestel: "Si no hay un factor registrado, indica el tipo de influencia externa: política, económica, social, tecnológica, ecológica o legal.",
    amenaza: "Qué podría aprovechar esta debilidad, mientras no exista el escenario de riesgo. Ej.: robo hormiga en bodega.",
    vulnerabilidades: "Debilidades concretas que deja ver el hallazgo, clasificadas por tipo. Ej.: física, barda baja; procedimental, no hay protocolo de cierre.",
  },

  // ── Inspecciones · PESTEL ─────────────────────────────────────────────────
  pestel: {
    dimension: "Tipo de influencia del entorno: política, económica, social, tecnológica, ecológica o legal.",
    relevancia: "Cuánto pesa este factor para el inmueble. 1: casi no influye. 5: influye de forma directa y frecuente.",
    factor: "Nombre corto del factor externo. Ej.: aumento del robo a negocio en la colonia; temporada de lluvias con encharcamientos.",
    efecto: "Amenaza: puede causar daño. Oportunidad: puede ayudar a la seguridad (ej.: programa vecinal). Neutral: se registra, pero no cambia el riesgo.",
    horizonte: "Cuándo se espera que el factor influya en el inmueble. Ej.: corto plazo si ya está pasando; largo plazo si es un cambio que tardará años.",
    tendencia: "Hacia dónde va el factor. Ej.: al alza si los robos en la zona aumentaron en el último año; incierta si no hay datos para saberlo.",
    evidencia: "Dato o documento que respalda el factor. Ej.: estadística municipal de denuncias; nota de prensa local; dicho del encargado.",
    incertidumbre: "Qué tan seguro es lo que se afirma. Bajo: hay datos confiables. Alto: se basa en opiniones o en datos incompletos.",
    implicacion: "Cómo afecta este factor a este inmueble en concreto. Ej.: más riesgo de robo al cierre, cuando se traslada el efectivo.",
  },

  // ── Inspecciones · Amenazas y escenarios ──────────────────────────────────
  amenaza: {
    nombre: "Lo que puede causar daño al inmueble, a las personas o a la operación. Ej.: robo con violencia, intrusión nocturna, sismo, incendio.",
    fenomeno: "Origen de la amenaza. Ej.: delictivo para un robo; hidrometeorológico para una inundación; socio-organizativo para una aglomeración.",
    tipo_evidencia: "En qué se basa. Incidente registrado: hay reporte o denuncia. Testimonio: alguien lo vivió. Percepción: es una opinión. Hipótesis: podría pasar.",
    factor_pestel: "Factor del entorno, de la pestaña PESTEL, que origina o aumenta esta amenaza.",
  },
  escenario: {
    titulo: "Frase que une amenaza, lugar y momento. Ej.: intrusión por la barda trasera fuera del horario.",
    causa: "Debilidad o situación que permite que la amenaza ocurra. Ej.: barda baja, sin iluminación y sin rondines de noche.",
    consecuencia: "Daño que se produciría. Ej.: robo de mercancía, lesiones al guardia, paro de la operación por un día.",
    area: "Lugar del inmueble donde ocurriría. Si aplica a todo el inmueble, elige Sin área o Todo el inmueble, según la lista.",
  },

  // ── Inspecciones · Percepción y fuentes ───────────────────────────────────
  percepcion: {
    invitados: "Total de personas a quienes se pidió contestar. Con las respuestas recibidas se calcula la tasa de respuesta.",
    metodo: "Cómo se aplicó el cuestionario. Ej.: en línea con un formulario; en papel en el comedor; entrevista uno a uno; mixto si se combinaron.",
  },
  fuente: {
    periodo: "Tiempo que abarcan los datos de la fuente. Ej.: enero a diciembre de 2025.",
    alcance: "Territorio que cubre el dato. Ej.: municipal para la estadística del municipio; del inmueble para la bitácora del cliente.",
    confiabilidad: "Qué tanto se puede confiar en la fuente. Ej.: Alto para estadística oficial; Medio para prensa local; Bajo para redes sociales o rumores.",
  },

  // ── Riesgos ───────────────────────────────────────────────────────────────
  riesgo: {
    tipo_evaluacion: "Inherente: el riesgo sin tomar en cuenta los controles. Residual: el que queda con los controles actuales, tal como funcionan hoy.",
    probabilidad: "Qué tan posible es que el escenario ocurra, de Rara a Casi segura. Apóyate en incidentes previos y en la zona. Ej.: Probable si ya ocurrió este año.",
    impacto: "Qué tan grave sería el daño, de Insignificante a Catastrófico. Ej.: Mayor si hay lesionados o la operación se detiene varios días.",
  },
  control: {
    descripcion: "Cómo funciona hoy, según lo observado. Ej.: la recepción anota nombre y hora de los visitantes, pero no pide identificación.",
    naturaleza: "Preventivo: evita que pase. Detectivo: avisa que pasó (alarma, cámara). Correctivo: reduce el daño después. Disuasivo: desanima al agresor (letreros, luz).",
    estado: "Existente: ya está en el inmueble. Propuesto: se recomienda instalarlo o adoptarlo.",
    calificacion: "Qué tan bien funciona el control. Ej.: parcial si la cámara graba de día pero no de noche; efectiva si se probó y respondió como se espera.",
    metodo: "Cómo se comprobó. Ej.: prueba si se activó la alarma; entrevista si solo lo dijo el personal; revisión documental si se vio la bitácora.",
  },
  /** Compartida por controles y recomendaciones. */
  linea_solucion: "Tipo de medida. Ej.: física (rejas, chapas), tecnológica (cámaras, alarmas), procedimental (protocolos), organizacional (funciones) o capacitación.",

  // ── Tratamiento ───────────────────────────────────────────────────────────
  tratamiento: {
    estrategia: "Evitar: dejar la actividad que genera el riesgo. Reducir la probabilidad o el impacto: poner controles. Compartir: pasarlo a un seguro o a un tercero. Aceptar: asumirlo si tratarlo cuesta más.",
    nivel_meta: "Nivel de riesgo al que se quiere llegar con el tratamiento. Ej.: bajar de Alto a Medio.",
    a_cargo: "Quién responde de que el tratamiento se cumpla: el cliente, STRATEC o un tercero (proveedor, aseguradora).",
  },
  recomendacion: {
    prioridad: "Qué tan importante es frente a las demás. Ej.: Alto si atiende un riesgo crítico o algo que puede afectar a personas.",
    plazo: "Cuándo debe hacerse. Decide en qué grupo del plan aparecen sus acciones: inmediatas, corto plazo o seguimiento.",
  },
  accion: {
    tratamiento: "Tratamiento del riesgo al que contribuye esta acción, si ya existe. Ej.: reducir la probabilidad de intrusión nocturna.",
    responsable: "Quién ejecuta la acción. Ej.: cliente si la hace su personal; tercero si la instala un proveedor de cámaras.",
    fecha: "Fecha acordada para terminar la acción. Ej.: 30 de enero para cambiar las chapas del almacén.",
    recurso: "Personal, presupuesto, proveedor o equipo que hace falta. Ej.: 2 cámaras, un instalador y un día de trabajo.",
    indicador: "Cómo se sabrá que la acción funcionó. Ej.: todos los visitantes anotados en la bitácora durante un mes.",
    evidencia_cierre: "Qué se entregará para dar la acción por cerrada. Ej.: foto de la chapa nueva, constancia del curso o bitácora del mes.",
  },
  indicador: {
    unidad: "En qué se mide. Ej.: %, número de incidentes, minutos de respuesta.",
    meta: "Valor que se quiere alcanzar. Ej.: 95 si la unidad es %.",
    direccion: "Si conviene que el valor suba o baje. Ej.: más alto es mejor para % de accesos registrados; más bajo es mejor para número de robos.",
    frecuencia: "Cada cuánto se mide. Por evento: se registra cada vez que ocurre algo, como un incidente.",
  },
  seguimiento: {
    tipo: "Seguimiento: avance del plan. Revisión periódica: la acordada por calendario. Después de un incidente: tras un hecho relevante. Cierre: la última revisión.",
  },
} as const;
