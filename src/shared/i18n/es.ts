/** Every user-facing string lives here so the UI never hardcodes copy. */

function quote(text: string): string {
  return `«${text}»`;
}

function joinWithCommas(values: readonly string[]): string {
  return values.join(', ');
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${String(count)} ${count === 1 ? singular : plural}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "a", "a y b", "a, b y c". */
function joinWithAnd(values: readonly string[]): string {
  return values.length <= 1
    ? values.join('')
    : `${values.slice(0, -1).join(', ')} y ${values.at(-1) ?? ''}`;
}

export const es = {
  appName: 'Wayze',

  common: {
    loading: 'Cargando…',
    retry: 'Reintentar',
    back: 'Volver',
    errorTitle: 'Algo ha fallado',
    errorDescription: 'No se ha podido cargar. Vuelve a intentarlo.',
    offline: (savedAt: string) => `Sin conexión · datos del ${savedAt}`,
    openInGoogleMaps: 'Abrir en Google Maps',
    notFoundTitle: 'No encontrado',
    tripNotFoundTitle: 'No encontramos este viaje',
    tripNotFound: 'Puede que se haya borrado o que esté en otra cuenta o dispositivo.',
    pageNotFoundTitle: 'Esta página no existe',
    pageNotFound: 'Puede que el enlace esté incompleto.',
    goHome: 'Ir a Mis viajes',
    screenFailedTitle: 'Esta pantalla ha fallado',
    screenFailedDescription:
      'Tus viajes siguen guardados. Recarga la app o vuelve a Mis viajes para seguir.',
    reload: 'Recargar',
    changeNotSaved: 'No se ha podido guardar el último cambio. Revísalo y vuelve a intentarlo.',
    understood: 'Entendido',
    minutes: (minutes: number) => `${String(minutes)} min`,
    hoursAndMinutes: (hours: number, minutes: number) =>
      minutes === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(minutes)} min`,
    approximately: (amount: string) => `≈ ${amount}`,
    priceRange: (minimum: string, maximum: string) =>
      minimum === maximum ? minimum : `${minimum} – ${maximum}`,
  },

  appUpdate: {
    available: 'Hay una versión nueva de Wayze.',
    postpone: 'Ahora no',
    apply: 'Actualizar',
  },

  account: {
    label: 'Tu cuenta',
    openMenu: (name: string) => `Tu cuenta: ${name}`,
    tagline: 'Tu IA planifica el viaje. Wayze te guía cada día.',
    benefits: [
      { icon: 'calendar', text: 'Tu itinerario día a día, con horas y mapa.' },
      { icon: 'wifiOff', text: 'Funciona sin conexión durante el viaje.' },
      { icon: 'users', text: 'Compártelo con quien viaja contigo.' },
    ],
    /** A sample day, only as an illustration of what the app shows. */
    preview: {
      day: 'Día 2 · Lisboa',
      stops: [
        { time: '09:30', name: 'Mirador de Santa Luzia' },
        { time: '10:15', name: 'Castillo de San Jorge' },
        { time: '13:00', name: 'Comida en Alfama' },
      ],
      next: 'Siguiente',
    },
    signInWithGoogle: 'Entrar con Google',
    signingIn: 'Entrando…',
    installedIphoneNote:
      'En la app del iPhone, Google te pedirá tu correo y contraseña la primera vez: el iPhone no le deja usar las cuentas de Safari. Después la sesión queda abierta.',
    continueWithoutAccount: 'Continuar sin cuenta',
    withoutAccountNote:
      'Con Google, tus viajes están en todos tus dispositivos. Sin cuenta, solo en este; podrás entrar más tarde.',
    deviceOnlyStatus: 'Tus viajes se guardan solo en este dispositivo.',
    signOut: 'Cerrar sesión',
    signingOut: 'Cerrando…',
    unsentChangesQuestion:
      'Hay cambios que todavía no se han guardado en tu cuenta, quizá por falta de conexión. Si cierras sesión ahora, se perderán. ¿Cerrar sesión de todos modos?',
    failures: {
      blocked:
        'El navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
      network: 'Sin conexión: no se puede entrar ahora. Inténtalo cuando tengas red.',
      unavailable: 'No se ha podido entrar con Google. Vuelve a intentarlo.',
    },
  },

  install: {
    label: 'Instalar la app',
    title: 'Instala Wayze',
    description:
      'Ábrela desde la pantalla de inicio como una app y úsala sin conexión durante el viaje.',
    iosInstructions:
      'En Safari, pulsa el botón Compartir y elige «Añadir a pantalla de inicio». Así se abre como una app y funciona sin conexión.',
    iosOpenInSafari:
      'En iPhone solo se puede instalar desde Safari. Copia el enlace, ábrelo en Safari y pulsa Compartir → «Añadir a pantalla de inicio».',
    copyLink: 'Copiar enlace',
    linkCopied: 'Enlace copiado. Pégalo en Safari.',
    copyLinkFailed: 'No se ha podido copiar. Copia la dirección de la barra del navegador.',
    action: 'Instalar',
    notNow: 'Ahora no',
    understood: 'Entendido',
  },

  sharing: {
    title: 'Compartir viaje',
    openAction: 'Compartir',
    peopleAction: 'Personas',
    deviceOnly:
      'Este viaje solo está en este dispositivo. Entra con tu cuenta de Google y súbelo a ella para compartirlo.',
    offline: 'Sin conexión. Para compartir hace falta internet.',
    roleLegend: 'Qué puede hacer',
    roles: {
      reader: 'Ver el viaje',
      writer: 'Ver y ajustar el viaje',
    },
    roleHints: {
      reader: 'No puede cambiar nada.',
      writer: 'Puede elegir comidas, marcar reservas y ajustar los días.',
    },
    byEmail: {
      title: 'Por correo',
      intro:
        'Escribe su correo de Google. Cuando entre en Wayze con esa cuenta, verá el viaje en «Mis viajes». Wayze no le envía ningún correo: avísale tú.',
      emailLabel: 'Correo de Google de la otra persona',
      emailPlaceholder: 'nombre@gmail.com',
      submit: 'Compartir',
      sharing: 'Compartiendo…',
      shared: (email: string) => `Listo: ${email} ya puede abrir el viaje.`,
    },
    byLink: {
      title: 'Con un enlace',
      intro:
        'Cualquiera que abra el enlace y entre con su cuenta de Google se une al viaje. Sirve para todas las personas que quieras; desactívalo cuando ya no lo necesites.',
      create: 'Crear enlace',
      createLabel: (role: string) => `Crear enlace para ${role.toLowerCase()}`,
      creating: 'Creando…',
      linkLabel: (role: string) => `Enlace para ${role.toLowerCase()}`,
      copy: 'Copiar',
      copied: 'Enlace copiado',
      share: 'Enviar',
      shareText: (destination: string) => `Te comparto mi viaje a ${destination} en Wayze`,
      revoke: 'Desactivar',
      revokeLabel: (role: string) => `Desactivar el enlace para ${role.toLowerCase()}`,
    },
    people: {
      title: 'Con acceso',
      owner: (email: string) => `${email} · propietario`,
      empty: 'Todavía no lo has compartido con nadie.',
      roles: {
        reader: 'Puede ver',
        writer: 'Puede ajustar el viaje',
      },
      remove: 'Quitar',
      roleLabel: (person: string) => `Permiso de ${person}`,
      editEmail: 'Cambiar correo',
      editEmailLabel: (person: string) => `Cambiar el correo de ${person}`,
      newEmailLabel: (person: string) => `Nuevo correo de Google para ${person}`,
      save: 'Guardar',
      cancel: 'Cancelar',
      removeLabel: (person: string) => `Quitar a ${person} del viaje`,
      removeConfirmation: (person: string) => `¿Quitar a ${person}? Dejará de ver el viaje.`,
      disableLinksQuestion: (count: number) =>
        count === 1
          ? 'Hay un enlace activo: si lo tiene, podrá volver a entrar. ¿Desactivar también el enlace?'
          : `Hay ${String(count)} enlaces activos: si tiene alguno, podrá volver a entrar. ¿Desactivar también los enlaces?`,
      onlyOwnerShares: 'Solo quien creó el viaje puede compartirlo con más gente.',
    },
    failures: {
      offline: 'Sin conexión. Para compartir hace falta internet.',
      invalidEmail: 'Ese correo no parece válido. Revísalo.',
      ownEmail: 'Ese es tu correo: el viaje ya es tuyo.',
      forbidden: 'No tienes permiso para hacer eso en este viaje.',
      unknown: 'No se ha podido completar. Vuelve a intentarlo.',
    },
    join: {
      title: 'Te vienes de viaje',
      tagline: 'Alguien ha compartido contigo su itinerario en Wayze.',
      benefitsTitle: 'Lo que podrás ver',
      benefits: [
        { icon: 'calendar', text: 'El plan de cada día, con sus horas' },
        { icon: 'map', text: 'El mapa y cómo llegar a cada parada' },
        { icon: 'utensils', text: 'Dónde coméis y qué hay reservado' },
      ],
      accountNote: 'Usa la cuenta que quieras: el viaje se guardará en ella.',
      retry: 'Volver a intentarlo',
      failures: {
        offline: {
          title: 'Necesitas conexión para abrirlo',
          message: 'Solo la primera vez. Después podrás verlo también sin internet.',
        },
        linkNotFound: {
          title: 'Este enlace ya no lleva a ningún viaje',
          message: 'Pide a quien te lo envió que cree uno nuevo.',
        },
        unknown: {
          title: 'No hemos podido abrir el viaje',
          message: 'Espera un momento y vuelve a intentarlo.',
        },
      },
    },
  },

  nav: {
    label: 'Secciones del viaje',
    day: 'Día',
    map: 'Mapa',
    summary: 'Resumen',
    reservations: 'Reservas',
  },

  home: {
    version: (version: string) => `Wayze ${version}`,
    title: 'Mis viajes',
    emptyTitle: '¿Adónde vamos?',
    emptyDescription: 'Cuéntale a Wayze tu destino y tus fechas. Tu IA prepara el itinerario.',
    planFirst: 'Planificar un viaje',
    upcoming: 'Próximos',
    past: 'Anteriores',
    unreadableTitle: 'No se pueden abrir',
    openDay: 'Ver el día',
    openTrip: 'Ver el viaje',
    openLabel: (action: string, destination: string) => `${action}: ${destination}`,
    optionsLabel: (destination: string) => `Opciones del viaje a ${destination}`,
    importNew: 'Planificar un viaje nuevo',
    pendingReservations: (count: number) =>
      pluralize(count, 'entrada por reservar', 'entradas por reservar'),
    savedOnDevice: 'En este dispositivo',
    sharedWithMe: 'Compartido contigo',
    deleteAccountTripConfirmation: (destination: string) =>
      `¿Borrar el viaje a ${destination}? Se borra de tu cuenta y de todos tus dispositivos.`,
    leaveTrip: (destination: string) => `Dejar el viaje a ${destination}`,
    leaveConfirmation: (destination: string) =>
      `¿Dejar el viaje a ${destination}? Dejarás de verlo, pero quien lo compartió lo conserva.`,
    unreadable: {
      untitled: 'Viaje sin nombre',
      description:
        'Este viaje no se puede abrir con esta versión de la app. Sus datos siguen guardados: puedes copiarlos antes de borrarlo.',
      copy: 'Copiar los datos',
      copied: 'Datos copiados',
      copyFailed: 'No se han podido copiar los datos.',
    },
    deviceTrips: {
      title: (count: number) =>
        count === 1
          ? 'Tienes 1 viaje solo en este dispositivo'
          : `Tienes ${String(count)} viajes solo en este dispositivo`,
      description:
        'Súbelos a tu cuenta para verlos en tus otros dispositivos. Se conservan las comidas elegidas y las paradas visitadas.',
      upload: 'Subir a mi cuenta',
      uploading: 'Subiendo…',
      uploaded: (count: number) =>
        count === 1
          ? 'Se ha subido 1 viaje a tu cuenta.'
          : `Se han subido ${String(count)} viajes a tu cuenta.`,
      failed:
        'No se han podido subir todos los viajes. Siguen en este dispositivo: inténtalo de nuevo con conexión.',
    },
    daysLeft: (days: number) => (days === 1 ? 'Empieza mañana' : `Faltan ${String(days)} días`),
    underWay: (dayNumber: number, dayCount: number) =>
      dayCount === 1 ? 'Es hoy' : `En curso, día ${String(dayNumber)} de ${String(dayCount)}`,
    /** "14–18 ene, faltan 33 días" */
    datesAndState: (dates: string, state: string) =>
      `${dates}, ${state.charAt(0).toLowerCase()}${state.slice(1)}`,
    deleteTrip: (destination: string) => `Borrar el viaje a ${destination}`,
    deleteConfirmation: (destination: string) =>
      `¿Borrar el viaje a ${destination} de este dispositivo?`,
  },

  planner: {
    title: 'Nuevo viaje',
    stepsLabel: 'Pasos',
    stepShortLabels: { form: 'Datos', prompt: 'Prompt', answer: 'Respuesta' },
    startOver: 'Reiniciar',
    startOverQuestion: '¿Descartar este viaje y empezar de nuevo?',
    startOverConfirm: 'Descartar',
    stepLabel: (step: number, stepCount: number) => `Paso ${String(step)} de ${String(stepCount)}`,
    steps: {
      form: 'Datos del viaje',
      prompt: 'Prompt para tu IA',
      answer: 'Respuesta de la IA',
    },
    formIntro:
      'Rellena los datos del viaje. Con ellos, la app prepara un prompt para que tu asistente de IA investigue y planifique el itinerario.',
    sections: {
      trip: 'Destino y fechas',
      travel: 'Llegada y salida',
      stay: 'Alojamiento y viajeros',
      dayTripTravelers: 'Viajeros y ritmo',
      dayTripByCar: 'Punto de llegada y viajeros',
      preferences: 'Preferencias (opcional)',
    },
    preferencesSummary: {
      empty: 'Imprescindibles, intereses, dieta, días de descanso…',
      restDays: (count: number) => pluralize(count, 'día sin actividades', 'días sin actividades'),
      includesDayTrips: 'Excursiones',
      mustSee: 'Imprescindibles',
      avoid: 'Evitar',
      interests: 'Intereses',
      diet: 'Dieta',
      ticketPolicy: 'Entradas',
    },
    fields: {
      destination: 'Destino',
      destinationHint: 'Ciudad y país.',
      destinationPlaceholder: 'Lisboa, Portugal',
      startDate: 'Primer día',
      endDate: 'Último día',
      travelMode: 'Cómo viajas',
      date: 'Fecha',
      time: 'Hora',
      arrival: 'Llegada',
      flightReturn: 'Vuelta',
      carDeparture: 'Salida',
      arrivalDate: 'Fecha de llegada',
      arrivalTime: 'Hora de llegada',
      arrivalAirport: 'Aeropuerto de llegada',
      departureDate: 'Fecha del vuelo de vuelta',
      departureTime: 'Hora del vuelo de vuelta',
      departureAirport: 'Aeropuerto de salida',
      flightArrivalTimeHint: 'En hora local del destino, la que pone tu billete.',
      flightDepartureTimeHint: 'En hora local del destino, la que pone tu billete.',
      carArrivalTimeHint: 'Cuando llegas al alojamiento, en hora local del destino.',
      carDepartureDate: 'Fecha de salida',
      carDepartureTime: 'Hora de salida',
      carDepartureTimeHint: 'Cuando te vas del alojamiento, en hora local del destino.',
      carDayTripArrivalTimeHint: 'Cuando llegas al destino, en su hora local.',
      carDayTripDepartureTimeHint: 'Cuando emprendes la vuelta.',
      accommodationAddress: 'Dirección del alojamiento',
      accommodationAddressHint:
        'Escribe el nombre o la calle y elige una sugerencia: así queda situado en el mapa.',
      startingPoint: 'Punto de llegada (opcional)',
      startingPointHint:
        'Dónde dejas el coche o empiezas la ruta. Si lo dejas vacío, la IA buscará un aparcamiento.',
      airport: 'Aeropuerto',
      passportControl: 'Hay control de pasaportes a la vuelta',
      airportBufferHint: (duration: string) =>
        `El plan contará con estar en el aeropuerto ${duration} antes del vuelo.`,
      airportPlaceholder: 'Ciudad, nombre o código (LIS)',
      travelerCount: 'Viajeros',
      fewerTravelers: 'Un viajero menos',
      moreTravelers: 'Un viajero más',
      luggage: 'Equipaje',
      pace: 'Ritmo',
      restDates: 'Días sin actividades',
      restDatesHint: 'Solo llegada, salida o descanso.',
      restDatesEmpty: 'Elige primero las fechas del viaje.',
      mustSee: 'Imprescindibles',
      avoid: 'Evitar',
      interests: 'Intereses',
      interestsPlaceholder: 'Miradores, barrios con encanto, gastronomía local…',
      includesDayTrips: 'Incluir excursiones fuera de la ciudad',
      diet: 'Dieta o alergias',
      ticketPolicy: 'Cuándo merece la pena pagar una entrada',
    },
    placeSearch: {
      searching: 'Buscando…',
      noResults: 'Sin sugerencias: puedes dejarla tal cual la has escrito.',
      offline: 'Sin conexión no hay sugerencias: escribe la dirección completa.',
      unavailable: 'Ahora no se pueden sugerir direcciones: escribe la dirección completa.',
      noAirports: 'Ningún aeropuerto coincide: puedes dejarlo tal cual lo has escrito.',
      suggestionCount: (count: number) =>
        count === 1 ? '1 sugerencia.' : `${String(count)} sugerencias.`,
      located: 'Situado en el mapa.',
      addressAttribution: 'Sugerencias de Photon · © colaboradores de OpenStreetMap',
    },
    travelModeOptions: { flight: 'En avión', car: 'En coche' },
    luggageOptions: { carryOnOnly: 'Solo de mano', checkedBag: 'Maleta facturada' },
    paceOptions: { relaxed: 'Relajado', normal: 'Normal', active: 'Activo' },
    defaults: {
      ticketPolicy:
        'Pagar solo si el interior compensa claramente; si lo esencial se ve desde fuera o hay alternativas gratis equivalentes, recomendar visita exterior.',
    },
    errors: {
      required: 'Este dato es obligatorio.',
      date: 'Indica una fecha válida.',
      time: 'Indica la hora.',
      endBeforeStart: 'El último día no puede ser anterior al primero.',
      tooManyDays: (maximumDays: number) =>
        `Planifica como mucho ${String(maximumDays)} días de una vez: un viaje más largo no cabe en una respuesta de la IA.`,
      outsideTrip: 'Tiene que estar entre el primer y el último día del viaje.',
      departureBeforeArrival: 'La salida tiene que ser posterior a la llegada.',
      travelerCount: (maximum: number) => `Entre 1 y ${String(maximum)} viajeros.`,
      formHasErrors: 'Revisa los datos marcados.',
    },
    generatePrompt: 'Preparar el prompt',
    promptIntro:
      'El viaje depende mucho de la IA que uses. En nuestras pruebas, Claude de pago es la que mejor lo ha planificado. Gemini también sirve, aunque puede necesitar alguna corrección. ChatGPT gratis ha dejado planes a medias.',
    promptUse: {
      pasteTitle: 'Pégalo en tu asistente de IA',
      answerTitle: 'Trae aquí su respuesta',
      answerHint: 'Cuando termine, copia su respuesta entera y pégala en el siguiente paso.',
    },
    promptTips: [
      'Pégalo tal cual, en una conversación nueva y con la búsqueda web activada, para que los horarios y precios estén al día.',
      'Si la respuesta se corta, escribe «continúa» y pega después todas las partes seguidas.',
      'No cierres la conversación: si hay errores, la app te dará un mensaje para pedir la corrección en ese mismo chat.',
    ],
    copyPrompt: 'Copiar prompt',
    promptCopied: 'Prompt copiado. Pégalo en tu asistente de IA.',
    promptCopyFailed: 'No se ha podido copiar. Selecciona el texto del prompt y cópialo a mano.',
    enterAnswer: 'Introducir la respuesta',
    cancel: 'Cancelar',
  },

  guide: {
    title: 'Guía de los lugares',
    cardEmpty: 'Este viaje aún no tiene guía.',
    cardReady: (placeCount: number) =>
      `${pluralize(placeCount, 'lugar tiene guía', 'lugares tienen guía')}.`,
    add: 'Añadir guía',
    regenerate: 'Volver a generar la guía',
    invitation: {
      title: 'Lleva un guía contigo',
      description:
        'Tu IA te cuenta qué estás viendo en cada lugar, para leerlo o escucharlo allí mismo.',
      dismiss: 'Ahora no',
    },
    placeNotice: 'Este viaje aún no tiene guía de los lugares.',
    steps: { prompt: 'Prompt para tu IA', answer: 'Respuesta de la IA' },
    promptIntro: (placeCount: number) =>
      `Escribirá la explicación de ${pluralize(placeCount, 'lugar', 'lugares')} del itinerario.`,
    promptTips: [
      'Pégalo tal cual, en una conversación nueva.',
      'La respuesta es larga: si se corta, escribe «continúa» y pega aquí todas las partes seguidas.',
      'No cierres la conversación: si hay errores, la app te dará un mensaje para pedir la corrección en ese mismo chat.',
    ],
    placeholder: '{\n  "formato": "wayze-guia-v4",\n  "guia": [ … ]\n}',
    save: 'Guardar guía',
    saveFailed: 'No se ha podido guardar la guía.',
    notAllowed: 'Solo quien creó el viaje puede añadir su guía.',
  },

  importScreen: {
    textareaLabel: 'Pega aquí la respuesta',
    validating: 'Comprobando…',
    locating: (count: number) =>
      `Buscando en el mapa ${pluralize(count, 'sitio que la IA no ha situado', 'sitios que la IA no ha situado')}…`,
    located: (count: number) =>
      `La IA no había situado ${pluralize(count, 'sitio', 'sitios')}: la app ha encontrado su posición aproximada por la dirección.`,
    notLocated: (names: readonly string[]) =>
      `No saldrán en el mapa, porque no se ha encontrado su posición: ${joinWithCommas(names)}. Puedes guardar el viaje igualmente.`,
    baseNotLocated: (address: string) =>
      `No se ha encontrado «${address}»: en el mapa y para las distancias se usará el centro de los lugares del viaje.`,
    layersTitle: 'Comprobaciones',
    layerStatus: {
      passed: 'Correcto',
      passedWithWarnings: 'Con avisos',
      failed: 'Con errores',
      skipped: 'Sin comprobar',
    },
    layerCounts: (errorCount: number, warningCount: number) =>
      [
        errorCount > 0 ? pluralize(errorCount, 'error', 'errores') : '',
        warningCount > 0 ? pluralize(warningCount, 'aviso', 'avisos') : '',
      ]
        .filter((part) => part !== '')
        .join(' · '),
    allChecksPassed: 'Todo correcto',
    issuesTitle: 'Incidencias',
    technicalDetail: 'Detalle técnico',
    noIssues: 'Todo correcto: el viaje está listo.',
    readyWithWarnings: 'Se puede guardar',
    warningsNote: (warningCount: number) =>
      `${pluralize(warningCount, 'aviso', 'avisos')} más abajo: no impiden guardar, pero conviene revisarlos.`,
    errorsTitle: (errorCount: number) =>
      `${pluralize(errorCount, 'error', 'errores')} que corregir`,
    errorsHint:
      'Copia el mensaje de corrección, pégalo en el mismo chat de la IA y pega aquí lo que te conteste.',
    reviewNote:
      'La IA puede equivocarse. Antes de viajar, revisa el itinerario y confirma horarios, precios y reservas en las webs oficiales.',
    idleGapsTitle: 'Hay ratos largos sin planes',
    idleGap: (date: string, timeSpan: string) => `${date}: ${timeSpan}`,
    idleGapsHint:
      'Puedes guardar el viaje así, si los quieres libres, o pedirle a la IA que los complete.',
    askForMoreVisits: 'Pedir más visitas a la IA',
    previousAnswerKept: 'El plan anterior, que ya se podía guardar, sigue disponible.',
    restorePreviousAnswer: 'Volver al plan anterior',
    severity: { error: 'Error', warning: 'Aviso' },
    received: 'Recibido',
    expected: 'Esperado',
    emptyValue: '(vacío)',
    copyCorrection: 'Generar prompt para corrección',
    planCorrectionLabel: 'Pega aquí la corrección',
    planCorrectionHint:
      'Ya está copiada: pégala en el chat de la IA y pega aquí lo que te conteste. Se aplicará sobre el viaje.',
    guideCorrectionLabel: 'Pega aquí la guía corregida',
    guideCorrectionHint:
      'Ya está copiada: pégala en el chat de la IA y pega aquí la guía que te devuelva.',
    copyFailed: 'No se ha podido copiar. Selecciona el texto y cópialo a mano:',
    saveTrip: 'Guardar viaje',
    saveTripHint: 'Se guarda solo en este dispositivo.',
    saveToAccountHint:
      'Se guarda en tu cuenta: lo verás en tus otros dispositivos y también sin conexión.',
    saveFailed: 'No se ha podido guardar el viaje.',
    correctionApplied: (sectionNames: readonly string[]) =>
      `Corrección aplicada: ${joinWithCommas(sectionNames)}.`,
    planPlaceholder: '{\n  "formato": "wayze-plan-v4",\n  "viaje": { … },\n  …\n}',
    planCorrectionPlaceholder: '{\n  "formato": "wayze-correccion-v4",\n  "lugares": [ … ]\n}',
    noAnswerForCorrection:
      'No hay una respuesta anterior a la que aplicar la corrección. Pega primero la respuesta completa.',
    invalidRequest:
      'Los datos del viaje guardados no son válidos. Vuelve al formulario y prepara el prompt otra vez.',
    pathLabel: 'Dónde',
    lineLabel: 'Línea',
  },

  timeZone: {
    notice: (params: { destination: string; difference: string; isAhead: boolean }) =>
      `Horas de ${params.destination} · ${params.difference} ${params.isAhead ? 'más' : 'menos'} que aquí`,
  },
  day: {
    tabsLabel: 'Días del viaje',
    tabLabel: (dayNumber: number) => `Día ${String(dayNumber)}`,
    facts: {
      schedule: 'Horario',
      stops: 'Paradas',
      sunset: 'Atardecer',
      tickets: 'Entradas',
    },
    noSchedule: '—',
    timeSpan: (start: string, end: string) => `${start} a ${end}`,
    /** The date is shown only when the next stop is not on the day being viewed. */
    nextLabel: (time: string, date?: string) =>
      ['Siguiente', time, date].filter((part) => part !== undefined).join(' · '),
    timelineLabel: 'Paradas del día',
    markVisited: (title: string) => `Marcar ${title} como visitada`,
    visited: 'Visitada',
    noStops: 'Este día no tiene paradas.',
    transfer: (mode: string, duration: string, distance: string) =>
      [mode, duration, distance].filter((part) => part !== '').join(' · '),
    mealChosen: (restaurantName: string) => `Elegido: ${restaurantName}`,
    passingByMeta: (duration: string) => `Sin pararse · ${duration}`,
    estimatedDuration: (duration: string) => `≈ ${duration}`,
    lateAction: 'Voy tarde',
    directionsAction: 'Cómo llegar',
    directionsLabel: (title: string) => `Cómo llegar a ${title} en Google Maps`,
    /** The last stop of the trip, under way: there is no next one. */
    nowLabel: (time: string) => `Ahora · ${time}`,
    leaveAt: (time: string, duration: string) => `Sal a las ${time} · ${duration} de trayecto`,
    leaveNow: (duration: string) => `Sal ya · ${duration} de trayecto`,
    behindPlan: (duration: string) => `Vais ${duration} por detrás del plan`,
    nowBadge: 'Ahora',
    /** Read out on the stop the travellers are heading to, where the line «ahora» is drawn. */
    upcomingMarker: 'Vais hacia aquí',
    showEarlierStops: (count: number) => `Ver ${String(count)} paradas anteriores`,
    hideEarlierStops: 'Ocultar paradas anteriores',
    nextStopBarLabel: 'Siguiente parada',
  },

  stopKinds: {
    arrival: 'Llegada',
    activity: 'Visita',
    meal: 'Comida',
    accommodation: 'Alojamiento',
    departure: 'Salida',
  },

  tags: {
    free: 'Gratis',
    exteriorOnly: 'Exterior',
    pay: 'De pago',
    meal: 'Comida',
    indoor: 'Cubierto',
    passingBy: 'De paso',
  },

  transferModes: {
    walk: 'A pie',
    metro: 'Metro',
    tram: 'Tranvía',
    bus: 'Autobús',
    train: 'Tren',
    funicular: 'Funicular',
    ferry: 'Ferry',
    taxi: 'Taxi/VTC',
    car: 'En coche',
    none: 'Sin traslado',
  },

  place: {
    openToday: (hours: string) => `Abierto hoy ${hours}`,
    openAllDayToday: 'Abierto hoy, 24 h',
    closedNow: (hours: string) => `Cerrado ahora · hoy ${hours}`,
    closedToday: 'Cerrado hoy',
    hoursOnDate: (date: string, hours: string) => `${date}: ${hours}`,
    plannedVisit: ({ date, span, duration }: { date: string; span: string; duration: string }) =>
      `En el plan: ${date} · ${span} · ${duration}`,
    aboutTitle: 'Sobre el lugar',
    openingHoursLabels: {
      closed: 'cerrado',
      openAllDay: 'abierto 24 h',
      unknown: 'horario sin verificar',
    },
    guideTitle: 'Te lo cuenta el guía',
    readMore: 'Leer la explicación completa',
    readLess: 'Ver menos',
    listen: 'Escuchar',
    pause: 'Pausar',
    resume: 'Continuar',
    stopListening: 'Parar',
    worthPayingTitle: '¿Merece la pena pagar?',
    recommendation: {
      pay: 'Sí, merece la pena pagar',
      exteriorOnly: 'Mejor verlo por fuera',
      free: 'Es gratis',
    },
    adultPrice: (price: string) => `Entrada de adulto: ${price}`,
    detailsTitle: 'Datos',
    bestTime: 'Mejor momento',
    address: 'Dirección',
    otherDays: 'Otros días',
    rainPlan: 'Plan B si llueve',
    temporaryClosure: 'Cierre temporal:',
    tickets: 'Entradas',
    buyTickets: 'Comprar entradas',
    nextLegTitle: 'Siguiente tramo',
    nextLegTo: (title: string) => `Hasta ${title}`,
    howToGetThere: 'Cómo llegar',
    source: 'Fuente',
    verifiedOn: (date: string) => `Verificado el ${date}`,
    unverified: (columns: readonly string[]) => `Sin verificar: ${joinWithCommas(columns)}`,
    notFound: 'Este lugar no está en el viaje.',
  },

  bestTimes: {
    morning: 'Por la mañana',
    midday: 'A mediodía',
    afternoon: 'Por la tarde',
    sunset: 'Al atardecer',
    night: 'De noche',
    anytime: 'Cualquier momento',
  },

  meals: {
    readOnly: 'Solo puedes ver este viaje: quien lo creó elige las comidas.',
    optionsLabel: (mealTitle: string) => `Opciones para ${mealTitle}`,
    notFound: 'Esta comida no está en el viaje.',
    pricePerPerson: (range: string) => `${range} por persona`,
    hoursToday: (hours: string) => `Ese día: ${hours}`,
    priceRanges: { budget: 'Económica', midRange: 'Media', upscale: 'Alta' },
    reservations: {
      required: 'Reserva obligatoria',
      recommended: 'Reserva recomendada',
      notNeeded: 'Sin reserva',
    },
    recommendedDish: (dish: string) => `Pide: ${dish}`,
    call: 'Llamar',
    callLabel: (name: string) => `Llamar a ${name}`,
    map: 'Mapa',
    mapLabel: (name: string) => `Ver ${name} en Google Maps`,
    choose: 'Elegir',
    chooseLabel: (name: string) => `Elegir ${name}`,
    chosen: 'Elegida',
    reserveOnline: 'Reservar',
  },

  map: {
    title: 'Mapa del día',
    stopListLabel: 'Paradas en el mapa',
    routesTitle: 'Abrir en Google Maps',
    routes: {
      morning: 'Por la mañana',
      afternoon: 'Por la tarde',
      fullDay: 'Itinerario completo',
    },
    routeStops: (firstTitle: string, lastTitle: string, stopCount: number) =>
      `${firstTitle} → ${lastTitle} · ${pluralize(stopCount, 'parada', 'paradas')}`,
    routeStopsByCar: (stops: string) => `${stops} · en coche`,
    routeTooLong: (maximumStops: number) =>
      `El día completo no cabe en un solo enlace: Google Maps admite ${String(maximumStops)} paradas.`,
    mobileBrowserNote:
      'Si el enlace se abre en el navegador en lugar de la app de Google Maps, puede que solo muestre algunas paradas intermedias.',
    noLocations: 'Este día no tiene paradas con ubicación.',
    notLocated: (titles: readonly string[]) =>
      `Sin posición conocida, no están en el mapa ni en las rutas: ${joinWithCommas(titles)}.`,
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    legendLabel: 'Colores del mapa',
    legend: { visit: 'Visitas', meal: 'Comidas' },
    markerLabel: (order: number, title: string) => `${String(order)}. ${title}`,
    accommodation: 'Alojamiento',
    parking: 'Aparcamiento',
    startingPoint: 'Punto de llegada',
  },

  reservations: {
    title: 'Reservas',
    pendingTitle: 'Pendientes',
    bookedTitle: 'Hechas',
    pendingCount: (count: number) => pluralize(count, 'reserva pendiente', 'reservas pendientes'),
    nothingPending: 'Todo reservado.',
    nothingBooked: 'Todavía no has marcado ninguna como reservada.',
    noReservations: 'Este viaje no tiene nada que reservar.',
    when: 'Cuándo',
    price: 'Precio',
    pricePerPerson: (price: string) => `${price} por persona`,
    whenAt: (date: string, time: string) => `${date} · ${time}`,
    markBooked: 'Marcar como reservado',
    markBookedLabel: (title: string) => `Marcar ${title} como reservado`,
    book: 'Reservar online',
    openPlace: 'Ver lugar',
    booked: 'Reservado',
    bookedAt: (time: string) => `Reservado · ${time}`,
    today: 'Hoy',
    notBooked: 'Sin reservar',
    timeLabel: 'Hora',
    noteLabel: 'Nota',
    notePlaceholder: 'Código, a nombre de…',
    editorLabel: (title: string) => `Hora y nota de la reserva de ${title} (opcionales)`,
    done: 'Listo',
    undo: 'Deshacer',
    save: 'Guardar',
    cancel: 'Cancelar',
    add: 'Añadir hora o nota',
    addLabel: (title: string) => `Añadir hora o nota a ${title}`,
    edit: 'Cambiar hora o nota',
    editLabel: (title: string) => `Cambiar la hora o la nota de ${title}`,
    unbook: 'Desmarcar',
    unbookLabel: (title: string) => `Desmarcar ${title} como reservado`,
    readOnly: 'Solo puedes ver este viaje: quien lo creó marca las reservas.',
    laterThanPlanned: (duration: string) => `${duration} más tarde de lo planificado.`,
    earlierThanPlanned: (duration: string) => `${duration} antes de lo planificado.`,
    timeChangeDetail: (plannedTime: string) =>
      `Estaba planificada a las ${plannedTime}. La parada quedará fija a la hora de la reserva y el resto del día se recolocará a su alrededor.`,
    missesFixedTime: (anchor: string, duration: string) =>
      `Con esta hora no llegáis a ${anchor}: faltan ${duration}. Al ajustar el itinerario eliges qué ver de paso o saltar.`,
    closedAtTime: (hours: string) =>
      `Con esta hora no cabe en su horario de ese día (${hours}). Comprueba la reserva.`,
    adjustItinerary: 'Ajustar itinerario',
    previewDay: 'Ver cómo queda el día',
    slotSuggestion: (interval: string, time: string) =>
      `Se reserva por franjas de ${interval}: la más cercana a lo planificado es a las ${time}.`,
    useSlot: (time: string) => `Usar las ${time}`,
    tickets: {
      add: 'Añadir entrada (PDF)',
      addLabel: (title: string) => `Añadir entrada en PDF a ${title}`,
      listLabel: (title: string) => `Entradas de ${title}`,
      openLabel: (name: string) => `Abrir ${name}`,
      shareLabel: (name: string) => `Compartir o guardar ${name}`,
      removeLabel: (name: string) => `Borrar ${name}`,
      removeConfirmation: (name: string) =>
        `¿Borrar «${name}»? Se borrará para todos los que ven el viaje.`,
      downloading: 'Descargando…',
      notDownloaded: 'Sin descargar. Toca para volver a intentarlo.',
      loadFailed: 'No se han podido cargar las entradas.',
      notPdf: (name: string) => `«${name}» no es un PDF.`,
      tooLarge: (name: string, maximumMegabytes: number) =>
        `«${name}» pesa demasiado: el máximo son ${String(maximumMegabytes)} MB.`,
      unreadable: (name: string) => `No se ha podido leer «${name}».`,
      sharedNote:
        'Las entradas que añadas las ve todo el que tenga acceso al viaje, también con un enlace.',
    },
    navLabel: (count: number) => `Reservas, ${pluralize(count, 'pendiente', 'pendientes')}`,
  },

  replanning: {
    anchors: {
      departureByPlane: 'la salida al aeropuerto',
      departureByCar: 'la salida',
      arrival: 'la llegada',
      mealClosing: (restaurant: string) => `${restaurant} antes de que cierre`,
    },
    fixedAt: (anchor: string, time: string) =>
      `Tenéis que estar en ${anchor} a las ${time}: es hora fija.`,
    latestAt: (anchor: string, time: string) =>
      `${capitalize(anchor)} tiene que empezar a las ${time} como muy tarde.`,
    mealLatestAt: (restaurant: string, time: string) =>
      `Para que os dé tiempo en ${restaurant} hay que empezar a comer a las ${time} como muy tarde.`,
    changes: {
      title: 'Cambios en este día',
      booking: (title: string, time: string) => `${title} a las ${time}`,
      bookingDetail: 'por la reserva',
      delay: (title: string) => `Retraso en ${title}`,
      delayDetail: (duration: string) => `+${duration}`,
      passingByDetail: 'de paso',
      skippedDetail: 'saltada',
      mealDetail: (duration: string) => `más corta · ${duration}`,
      restore: 'Volver a añadir',
      restoreLabel: (title: string) => `Volver a añadir ${title} al día`,
      resetDay: 'Volver al plan original',
    },
    deficit: {
      title: (anchor: string, duration: string) => `No llegáis a ${anchor}: faltan ${duration}.`,
      alsoMissed: (anchor: string, duration: string) =>
        `Tampoco llegáis a ${anchor}: faltan ${duration}.`,
      detail: 'Elige qué ver de paso, saltar o acortar para llegar a tiempo.',
      action: 'Ajustar itinerario',
    },
    toast: {
      dayAdjusted: 'Día ajustado',
      undo: 'Deshacer',
    },
    delay: {
      title: '¿Cuánto retraso lleváis?',
      currentStop: (title: string, time: string) =>
        `Ahora: ${title} · planificada hasta las ${time}`,
      nextStop: (title: string, time: string) => `Antes de ${title} · a las ${time}`,
      shortcutsLabel: 'Minutos de retraso',
      minutes: (minutes: number) => `${String(minutes)} min`,
      byClock: 'según la hora',
      byClockDetail: (minutes: number) =>
        `Según la hora lleváis unos ${String(minutes)} min de retraso.`,
      other: 'Otro',
      decrease: 'Cinco minutos menos',
      increase: 'Cinco minutos más',
      fitsTitle: 'Todo cabe',
      fitsWithClosuresTitle: 'Cabe, pero ojo',
      closuresHint: 'Al ajustar el día, el aviso queda en el itinerario para cambiarlo.',
      fitsDetail: (movedCount: number) =>
        `Se ${movedCount === 1 ? 'mueve' : 'mueven'} ${pluralize(movedCount, 'parada', 'paradas')}.`,
      fitsMargin: (duration: string, anchor: string) =>
        `Quedan ${duration} de margen antes de ${anchor}.`,
      missesTitle: (anchor: string) => `No llegáis a ${anchor}`,
      lateForBooking: (time: string, duration: string) =>
        `Tenéis la reserva a las ${time} y llegaréis ${duration} tarde. Llamad o cambiadla si podéis.`,
      alsoMisses: (anchor: string) => `Tampoco llegáis a ${anchor}.`,
      missesDetail: (duration: string) =>
        `Faltan ${duration}: en el siguiente paso eliges qué ver de paso, saltar o acortar.`,
      apply: 'Ajustar el día',
      choose: 'Ajustar itinerario',
      close: 'Cerrar',
      chooseMinutes: 'Elige cuántos minutos de retraso lleváis.',
    },
    recover: {
      title: 'Ajustar itinerario',
      delayLabel: (duration: string) => `${duration} de retraso`,
      fixedTimesLabel: 'Por las horas fijas del día',
      headline: (anchor: string) => `No llegáis a ${anchor}`,
      missing: (duration: string) => `Faltan ${duration}: elige qué parada ver de paso o saltar.`,
      missingOnlyMeals: (duration: string) =>
        `Faltan ${duration}: no hay paradas que saltar, pero se puede acortar una comida.`,
      missingOnlyMealsOrRestaurant: (duration: string) =>
        `Faltan ${duration}: no hay paradas que saltar, pero se puede acortar una comida o elegir otro restaurante.`,
      missingOnlyRestaurant: (duration: string) =>
        `Faltan ${duration}: no hay paradas que saltar, pero se puede elegir otro restaurante.`,
      missingNothingLeft: (duration: string) =>
        `Faltan ${duration}, y no queda nada que saltar ni acortar antes: salid cuanto antes o mirad si podéis cambiar la hora de una reserva.`,
      missingOnlyLastResorts: (duration: string) =>
        `Faltan ${duration}, y no basta con saltar visitas ni acortar comidas. Puedes saltar una comida, renunciar a una reserva o cambiarla de hora.`,
      suggestionTitle: 'Sugerencia',
      suggestionPassingBy: (title: string) => `ver ${title} de paso`,
      suggestionSkip: (title: string) => `saltar ${title}`,
      suggestion: (parts: readonly string[]) => `${capitalize(joinWithAnd(parts))}.`,
      useSuggestion: 'Usar',
      useSuggestionLabel: 'Usar la sugerencia',
      noSuggestionWithMustSee:
        'Sin saltar un imprescindible no se recupera todo el tiempo. Decidid vosotros, o mirad las otras opciones.',
      noSuggestion:
        'Ver de paso o saltar visitas no recupera todo el tiempo. Mira las otras opciones.',
      stopsTitle: (anchor: string) => `Paradas hasta ${anchor}`,
      stopsHint: 'Las reservas y las horas fijas se mantienen.',
      choicesLabel: (title: string) => `Qué hacer con ${title}`,
      visit: 'Visitar',
      visitDetail: 'tal cual',
      passingBy: 'De paso',
      skip: 'Saltar',
      saves: (duration: string) => `+${duration}`,
      unavailable: 'no disponible',
      onTheWay: 'Queda de camino: se puede ver de paso.',
      offRoute: (duration: string) =>
        `Fuera de ruta (${duration} de rodeo): no se puede ver de paso.`,
      notOnFoot: 'Se llega en transporte: no se puede ver de paso.',
      unknownPosition: 'No se sabe si queda de camino: no se puede ver de paso.',
      mustSee: 'Es uno de vuestros imprescindibles.',
      counter: (recovered: string, total: string) => `Recuperas ${recovered} de ${total}`,
      late: (duration: string) => `Llegaríais ${duration} tarde.`,
      justInTime: 'Llegáis justos.',
      inTime: 'Llegáis a tiempo.',
      anchorLeftOut: 'Se queda fuera del día.',
      margin: (duration: string) => `Con ${duration} de margen.`,
      apply: 'Ajustar el día',
      applyAnyway: 'Ajustar igualmente',
      otherOptions: 'Otras opciones',
      options: 'Qué podéis hacer',
      shortenMeal: (title: string, duration: string) => `Acortar ${title} a ${duration}`,
      lastResortHint: 'Si no hay otra opción, deja algo fuera. Se puede volver a añadir.',
      skipMeal: (title: string) => `Saltar ${title}`,
      giveUpBooking: (title: string) => `Renunciar a ${title} (reservado)`,
      editBooking: 'Cambiar la hora de una reserva',
      otherRestaurant: 'Elegir otro restaurante',
      nothingToRecover: 'El día cabe tal como está: no hace falta ajustar nada.',
      backToDay: 'Volver al día',
    },
    preview: {
      title: 'Así quedaría el día',
      facts: {
        fixed: 'Horas fijas',
        moved: 'Se mueven',
        warnings: 'Avisos',
      },
      movedValue: (count: number, shift: string | undefined) =>
        shift === undefined ? String(count) : `${String(count)} · ${shift}`,
      shift: (duration: string, isLater: boolean) => `${isLater ? '+' : '−'}${duration}`,
      freeTime: (duration: string) => `${duration} libres`,
      freeTimeDetail: 'Margen antes de la hora fija',
      before: (time: string) => `antes ${time}`,
      unchanged: 'Sin cambios',
      fixedTime: 'Hora fija',
      mealClosed: (restaurant: string) =>
        `${restaurant} cierra antes de que acabéis de comer a la nueva hora.`,
      otherOptions: (count: number) =>
        count === 1
          ? 'Ver la otra opción abierta'
          : `Ver las otras ${String(count)} opciones abiertas`,
      noOtherOption: (title: string) => `${title}: ninguna otra opción está abierta a esa hora.`,
      closedVisit: (title: string) => `${title} estará cerrado a la nueva hora.`,
      afterSunset: (visit: {
        readonly title: string;
        readonly arrival: string;
        readonly planned: string;
      }) =>
        `${visit.title}: llegaréis después del atardecer, a las ${visit.arrival} (el sol se pone a las ${visit.planned}).`,
      afterEvent: (visit: {
        readonly title: string;
        readonly arrival: string;
        readonly planned: string;
      }) => `${visit.title}: llegaréis a las ${visit.arrival} y empieza a las ${visit.planned}.`,
      remove: 'Quitar del itinerario',
      removeLabel: (title: string) => `Quitar ${title} del itinerario`,
      removedLabel: 'Lo que quitáis del día',
      removed: (title: string) => `${title}: se quita del día`,
      restore: 'Deshacer',
      restoreLabel: (title: string) => `No quitar ${title} del día`,
      misses: (anchor: string, duration: string) => `No llegáis a ${anchor}: faltan ${duration}.`,
      save: 'Guardar reserva',
      changeTime: 'Cambiar hora',
      notFound: 'Esta reserva ya no está en el viaje.',
      changesLabel: 'Horas del día con la reserva',
    },
  },

  summary: {
    title: 'Resumen',
    essentialsTitle: 'Lo esencial',
    accommodationTitle: 'Alojamiento',
    startingPointTitle: 'Punto de llegada',
    directionsToAccommodation: 'Cómo llegar',
    budgetTitle: 'Presupuesto por persona',
    meals: 'Comidas',
    transfers: 'Traslados',
    tickets: 'Entradas',
    excludes: 'Sin vuelos ni alojamiento.',
    unknownMealPrices: 'Algún restaurante no tiene precio: el total de comidas puede ser mayor.',
    exchangeRate: {
      title: 'Tipo de cambio',
      current: (rate: string, currency: string) => `1 € ≈ ${rate} ${currency}`,
      missing: (currency: string) => `Precios en ${currency}, sin equivalencia en euros.`,
      change: 'Cambiar',
      add: 'Añadir tipo de cambio',
      label: (currency: string) => `Cuántos ${currency} son 1 €`,
      invalid: 'Escribe un número mayor que cero, por ejemplo 24,85.',
      save: 'Guardar',
      saveFailed: 'No se ha podido guardar el tipo de cambio.',
    },
    noticesTitle: 'Avisos',
    noticeKinds: {
      reserve: 'Reservar',
      contradiction: 'Contradicción',
      unverified: 'Sin verificar',
      tip: 'Consejo',
    },
    daysTitle: 'Días',
    dayStops: (count: number) => pluralize(count, 'parada', 'paradas'),
    dayWithoutStops: 'Sin visitas',
    holiday: 'Festivo',
    practicalTitle: 'Información práctica',
    practicalCategories: {
      safety: 'Seguridad',
      tipping: 'Propinas',
      plugs: 'Enchufes',
      emergencies: 'Emergencias',
      footwear: 'Calzado',
      transport: 'Transporte',
      other: 'Otros',
    },
    eventsTitle: 'Eventos',
    recommended: 'Recomendado',
    transportPassTitle: 'Bono de transporte',
    touristPassTitle: 'Pase turístico',
    passWhereToGet: 'Dónde conseguirlo',
    passMoreInformation: 'Más información',
    closeSheet: 'Cerrar',
  },

  /** Descriptions of what a CSV cell must contain, shown as "expected" in validation issues. */
  formats: {
    text: 'un texto (si no se conoce, vacío y anotado en campos_sin_verificar)',
    isoDate: 'una fecha AAAA-MM-DD, por ejemplo 2026-12-11',
    timeOfDay: 'una hora HH:MM en 24 h, por ejemplo 09:30',
    localDateTime: 'una fecha y hora AAAA-MM-DD HH:MM, por ejemplo 2026-12-11 23:55',
    decimal: 'un número con punto decimal, sin moneda ni separador de miles (12.5)',
    integerInRange: (minimum: number, maximum: number) =>
      maximum >= Number.MAX_SAFE_INTEGER
        ? `un número entero mayor o igual que ${String(minimum)}`
        : `un número entero entre ${String(minimum)} y ${String(maximum)}`,
    latitude: 'una latitud en grados decimales con 6 decimales (38.716677)',
    longitude: 'una longitud en grados decimales con 6 decimales (-9.138248)',
    boolean: 'si o no',
    url: 'una URL completa que empiece por https://',
    phone: 'un teléfono con prefijo internacional y sin espacios (+351213456789)',
    timeZone: 'una zona horaria IANA, por ejemplo Europe/Lisbon',
    currency: 'un código de moneda ISO 4217 de tres letras, por ejemplo EUR',
    oneOf: (values: readonly string[]) => `uno de: ${joinWithCommas(values)}`,
    placeId: 'un id de lugar L01, L02…',
    restaurantId: 'un id de restaurante R01, R02…',
    transportId: 'un id de transporte T01, T02…',
    stopReferenceId: (anchorIds: readonly string[]) =>
      `un id de lugar (L01), de restaurante (R01) o uno de: ${joinWithCommas(anchorIds)}`,
    noticeReferenceId: (anchorIds: readonly string[]) =>
      `un id de lugar (L01), restaurante (R01), transporte (T01) o uno de: ${joinWithCommas(anchorIds)}`,
    restaurantIdList: 'ids de restaurante separados por ";" (R01;R02;R03)',
    columnName: 'un nombre de columna de la tabla',
    columnNameList: 'nombres de columna de la tabla separados por ";"',
    openingHours:
      'una entrada por fecha separadas por "; ": "AAAA-MM-DD HH:MM-HH:MM" (tramos separados por ","), "AAAA-MM-DD cerrado" o "AAAA-MM-DD 24h"',
  },

  /** Notices the app adds to a trip by itself. */
  tripNotices: {
    accommodationApproximate:
      'La IA no pudo situar el alojamiento con la dirección dada: en el mapa y para las distancias se usa el centro de los lugares del viaje.',
    startingPointApproximate:
      'La IA no pudo situar el punto de llegada con la dirección dada: en el mapa y para las distancias se usa el centro de los lugares del viaje.',
    parkingApproximate:
      'La IA no indicó dónde aparcar: en el mapa y para las distancias se usa el centro de los lugares del viaje.',
  },

  /** What each v4 JSON value must look like, where it differs from the v3 CSV cell. */
  jsonFormats: {
    text: 'un texto',
    decimal: 'un número sin moneda, por ejemplo 12.5',
    latitude: 'una latitud en grados decimales con 5 decimales, por ejemplo 38.71668',
    longitude: 'una longitud en grados decimales con 5 decimales, por ejemplo -9.13825',
    boolean: 'true o false',
    restaurantIdList: 'una lista de ids de restaurante, por ejemplo ["R01", "R02", "R03"]',
    columnNameList: 'una lista de nombres de campo, por ejemplo ["telefono", "precio_pp_max"]',
    openingHours:
      'un objeto con una entrada por fecha del viaje: {"2026-12-12": "10:00-14:00,16:00-19:00", "2026-12-13": "cerrado"} ("24h" si no cierra)',
    object: 'un objeto JSON {…}',
    list: 'una lista JSON […]',
  },

  importValidation: {
    layerNames: {
      structure: 'Estructura',
      types: 'Tipos y valores',
      references: 'Referencias',
      businessRules: 'Reglas del viaje',
    },
    messages: {
      missingSection: (sectionName: string) => `Falta la sección ${quote(sectionName)}.`,
      jsonNotFound:
        'No hay ningún objeto JSON en el texto pegado. Pega la respuesta completa de la IA, que empieza por { y termina por }.',
      jsonSyntaxError:
        'El JSON no está bien escrito (falta una coma, una comilla o un cierre). Pide a la IA que lo devuelva completo y válido.',
      jsonTruncated:
        'La respuesta está cortada: le falta el final. En el mismo chat escribe «continúa» y pega aquí la continuación justo después de lo que ya hay.',
      emptyItinerary:
        'La IA no ha planificado el viaje: la respuesta no trae ninguna visita. Pídele de nuevo el plan completo. Si vuelve a pasar, usa un modelo con búsqueda web (suele fallar en las versiones gratuitas).',
      jsonTypeMismatch: (path: string) => `${quote(path)} no tiene la forma esperada.`,
      dayStartTimeMissing: (date: string) =>
        `La primera parada del ${date} necesita hora_inicio: es la que fija el resto de horas del día.`,
      unsupportedFormat: (receivedFormat: string, expectedFormat: string) =>
        `El texto es de tipo ${quote(receivedFormat)}, pero aquí se espera ${quote(expectedFormat)}. Comprueba que has pegado la respuesta al prompt correcto.`,
      invalidField: (column: string) =>
        `El valor de ${quote(column)} no tiene el formato correcto.`,
      placeholderValue: (column: string) =>
        `${quote(column)} contiene un texto de relleno. Un dato desconocido se deja vacío y su columna se anota en campos_sin_verificar.`,
      requiredFieldEmpty: (column: string) => `${quote(column)} no puede estar vacío.`,
      unverifiableFieldEmpty: (column: string) =>
        `${quote(column)} está vacío pero no aparece en campos_sin_verificar.`,
      unknownUnverifiedColumn: (column: string) =>
        `campos_sin_verificar incluye ${quote(column)}, que no es una columna de esta tabla.`,
      coordinatePrecisionLow: (column: string) =>
        `${quote(column)} tiene pocos decimales; la posición en el mapa puede ser imprecisa.`,
      unverifiedFieldsPresent: (columns: readonly string[]) =>
        `Datos sin verificar: ${joinWithCommas(columns)}. Compruébalos antes del viaje.`,
      duplicateId: (id: string) => `El id ${quote(id)} está repetido.`,
      idSequenceGap: (missingId: string) =>
        `Falta el id ${quote(missingId)}: los ids deben ser consecutivos y sin huecos.`,
      referenceNotFound: (id: string, targetSection: string) =>
        `${quote(id)} no existe en la sección ${quote(targetSection)}.`,
      stopReferenceKindMismatch: (stopKind: string, expectedReference: string) =>
        `Una parada de tipo ${quote(stopKind)} debe tener como ref_id ${expectedReference}.`,
      mainOptionNotInOptions: (id: string) =>
        `La opción principal ${quote(id)} no está entre las opciones_ids de la comida.`,
      optionsOnNonMealStop: 'opciones_ids solo se rellena en las paradas de tipo «comida».',
      planBNotCovered: (id: string) =>
        `El plan B ${quote(id)} no es un lugar cubierto (cubierto = si).`,
      dayWithoutMeals: (date: string) =>
        `El plan del ${date} está incompleto: tiene visitas, pero ninguna comida.`,
      dayMissing: (date: string) => `Falta la fila del día ${date} en «dias».`,
      dayUnexpected: (date: string) =>
        `El día ${date} está repetido o fuera de las fechas del viaje.`,
      timeChainingViolation: (overlap: {
        readonly title: string;
        readonly startTime: string;
        readonly previousTitle: string;
        readonly previousEndTime: string;
        readonly transferMinutes: number;
        readonly earliestStartTime: string;
      }) =>
        `${quote(overlap.title)} empieza a las ${overlap.startTime}, pero ${quote(overlap.previousTitle)} termina a las ${overlap.previousEndTime} y el traslado dura ${String(overlap.transferMinutes)} min: no se llega antes de las ${overlap.earliestStartTime}. Acorta o adelanta lo anterior, o retrasa esta parada y las siguientes.`,
      impossibleTransfer: (leg: {
        readonly from: string;
        readonly to: string;
        readonly distance: string;
      }) =>
        `De «${leg.from}» a «${leg.to}» hay ${leg.distance} en línea recta: no da tiempo con ese traslado. Revisa las coordenadas de los dos sitios y el traslado.`,
      openingHoursDatesMismatch: (missingDates: readonly string[], extraDates: readonly string[]) =>
        [
          missingDates.length > 0 ? `Faltan las fechas ${joinWithCommas(missingDates)}.` : '',
          extraDates.length > 0
            ? `Sobran o se repiten las fechas ${joinWithCommas(extraDates)}.`
            : '',
        ]
          .filter((part) => part !== '')
          .join(' '),
      closedOnDate: (name: string, date: string) =>
        `${quote(name)} está cerrado el ${date} según su horario.`,
      outsideOpeningHours: (name: string, date: string, visitTimes: string) =>
        `La visita a ${quote(name)} el ${date} (${visitTimes}) cae fuera de su horario. Adelanta o acorta las paradas anteriores, o elige otro sitio que esté abierto a esa hora.`,
      departureStopMissing: {
        flight: 'Falta la parada de tipo «salida» hacia el aeropuerto.',
        car: 'Falta la parada de tipo «salida» desde el alojamiento.',
      },
      airportArrivalTooLate: (latestArrivalTime: string, bufferMinutes: number) =>
        `Se llega tarde al aeropuerto: con ${String(bufferMinutes)} min de antelación hay que estar como tarde a las ${latestArrivalTime}.`,
      carDepartureTooLate: (departureTime: string) =>
        `La parada «salida» empieza tarde: hay que salir del alojamiento como tarde a las ${departureTime}.`,
      mealOptionsCountInvalid: (optionCount: number) =>
        `Cada comida necesita 3 opciones distintas y esta tiene ${String(optionCount)}.`,
      mealPriceRangeMix:
        'Las opciones deberían mezclar gamas: al menos una económica y no más de una alta.',
      guideSectionsIncomplete: (placeId: string, foundOrders: readonly number[]) =>
        `El lugar ${quote(placeId)} necesita 5 apartados de guía (orden 1 a 5) y tiene: ${foundOrders.length > 0 ? foundOrders.join(', ') : 'ninguno'}.`,
      guideTextLength: (wordCount: number, minimumWords: number, maximumWords: number) =>
        `El texto tiene ${String(wordCount)} palabras; lo recomendado es entre ${String(minimumWords)} y ${String(maximumWords)}.`,
      mealOptionClosed: (name: string, date: string) =>
        `La alternativa «${name}» no está abierta a esa hora el ${date}.`,
      planBMissing: 'La parada es al aire libre y no tiene plan B cubierto para la lluvia.',
    },
    expected: {
      earliestTime: (time: string) => `${time} o más tarde`,
      latestTime: (time: string) => `${time} o antes`,
      tripDates: (startDate: string, endDate: string) => `del ${startDate} al ${endDate}`,
      allDatesOnce: (dates: readonly string[]) => `una entrada por fecha: ${joinWithCommas(dates)}`,
      guideOrders: '5 filas con orden 1, 2, 3, 4 y 5',
      dayMeals: 'las paradas del día completas, con sus comidas y sus restaurantes',
      threeOptions: '3 ids de restaurante distintos',
      indoorPlace: 'un lugar con cubierto = si',
    },
    idleGapsRequest: {
      intro: 'El plan es válido, pero deja estos ratos sin nada planificado:',
      gap: (date: string, start: string, end: string) => `- ${date}, de ${start} a ${end}`,
      closing: (correctionFormat: string) =>
        `Complétalos con visitas que encajen con los datos del viaje y con las reglas del primer mensaje, abiertas a esa hora y cerca de las paradas de antes y después. Conserva las paradas, las comidas y los lugares que ya están, con sus ids, y ajusta los traslados. Responde con un único bloque \`\`\`json que contenga "formato": "${correctionFormat}" y únicamente las claves lugares, dias y avisos, cada una completa: lo que ya había y lo nuevo. En avisos, quita los que ya no sean ciertos. No incluyas nada más.`,
    },
    planCorrectionRequest: {
      intro: (errorCount: number) =>
        `Al importar tu respuesta, la app ha encontrado ${pluralize(errorCount, 'error', 'errores')}:`,
      receivedLabel: 'recibido',
      expectedLabel: 'esperado',
      closingKeys: (correctionFormat: string, keys: readonly string[]) =>
        `Corrige solo estos errores y responde con un único bloque \`\`\`json que contenga "formato": "${correctionFormat}" y únicamente las claves ${joinWithCommas(keys)}, cada una completa. No incluyas nada más.`,
      closingTruncated:
        'Tu respuesta se ha cortado. Continúa exactamente desde el último carácter, sin repetir nada ni volver a empezar.',
      closingWholeGuide: (guideFormat: string) =>
        `Corrige estos errores y vuelve a enviar la guía completa, de todos los lugares: un único bloque \`\`\`json con "formato": "${guideFormat}", que sea JSON válido.`,
      closingWholeAnswer: (planFormat: string) =>
        `Corrige estos errores y vuelve a enviar la respuesta completa: un único bloque \`\`\`json con "formato": "${planFormat}", que sea JSON válido.`,
    },
    luggage: {
      carryOnOnly: 'solo mano',
      checkedBag: 'maleta facturada',
    },
  },
} as const;
