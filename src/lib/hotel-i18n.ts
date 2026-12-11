// ============================================================
// hotel-i18n.ts — Traductions HotelHub (FR/EN/ES)
// ------------------------------------------------------------
// Système de traduction simple pour la PWA client HotelHub.
// Détection automatique de la langue du navigateur + boutons
// de sélection manuelle (FR/EN/ES).
// ============================================================

export type HotelLang = 'fr' | 'en' | 'es'

/** Détecte la langue du navigateur (FR par défaut). */
export function detectHotelLang(): HotelLang {
  if (typeof navigator === 'undefined') return 'fr'
  const browserLang = (navigator.language || 'fr').toLowerCase()
  if (browserLang.startsWith('es')) return 'es'
  if (browserLang.startsWith('en')) return 'en'
  return 'fr'
}

/** Map langue → code BCP-47 pour la synthèse vocale. */
export function ttsLangCode(lang: HotelLang): string {
  if (lang === 'en') return 'en-US'
  if (lang === 'es') return 'es-ES'
  return 'fr-FR'
}

// --- Traductions ---
// Clés → { fr, en, es }

type TranslationKey =
  | 'welcome' | 'room' | 'restaurant' | 'pool' | 'bar' | 'spa'
  | 'roomService' | 'housekeeping' | 'concierge' | 'report' | 'tourism' | 'feedback'
  | 'all' | 'breakfast' | 'starter' | 'main' | 'dessert' | 'drink' | 'cocktail' | 'snack'
  | 'cart' | 'total' | 'order' | 'paymentRoom' | 'paymentOnsite'
  | 'notes' | 'guestName' | 'send' | 'cancel' | 'back'
  | 'emergency' | 'callServer' | 'callBartender'
  | 'orderSent' | 'requestSent' | 'incidentSent' | 'feedbackSent'
  | 'stars' | 'comment' | 'leaveGoogleReview' | 'later'
  | 'returnToHotel' | 'discoverCity' | 'noOrders' | 'noMenu' | 'loading'
  | 'message' | 'conciergeChat' | 'typeMessage'

const TRANSLATIONS: Record<TranslationKey, Record<HotelLang, string>> = {
  welcome: { fr: 'Bienvenue', en: 'Welcome', es: 'Bienvenido' },
  room: { fr: 'Chambre', en: 'Room', es: 'Habitación' },
  restaurant: { fr: 'Restaurant', en: 'Restaurant', es: 'Restaurante' },
  pool: { fr: 'Piscine', en: 'Pool', es: 'Piscina' },
  bar: { fr: 'Bar', en: 'Bar', es: 'Bar' },
  spa: { fr: 'Spa', en: 'Spa', es: 'Spa' },
  roomService: { fr: 'Room Service', en: 'Room Service', es: 'Servicio de habitaciones' },
  housekeeping: { fr: 'Ménage / Spa', en: 'Housekeeping / Spa', es: 'Limpieza / Spa' },
  concierge: { fr: 'Conciergerie', en: 'Concierge', es: 'Conserjería' },
  report: { fr: 'Signaler', en: 'Report', es: 'Reportar' },
  tourism: { fr: 'Tourisme', en: 'Tourism', es: 'Turismo' },
  feedback: { fr: 'Noter mon séjour', en: 'Rate my stay', es: 'Calificar mi estancia' },
  all: { fr: 'Tout', en: 'All', es: 'Todo' },
  breakfast: { fr: 'Petit-déjeuner', en: 'Breakfast', es: 'Desayuno' },
  starter: { fr: 'Entrées', en: 'Starters', es: 'Entrantes' },
  main: { fr: 'Plats', en: 'Mains', es: 'Platos' },
  dessert: { fr: 'Desserts', en: 'Desserts', es: 'Postres' },
  drink: { fr: 'Boissons', en: 'Drinks', es: 'Bebidas' },
  cocktail: { fr: 'Cocktails', en: 'Cocktails', es: 'Cócteles' },
  snack: { fr: 'Snacks', en: 'Snacks', es: 'Aperitivos' },
  cart: { fr: 'Panier', en: 'Cart', es: 'Cesta' },
  total: { fr: 'Total', en: 'Total', es: 'Total' },
  order: { fr: 'Commander', en: 'Order', es: 'Pedir' },
  paymentRoom: { fr: 'Porté sur la chambre', en: 'Charge to room', es: 'Cargar a habitación' },
  paymentOnsite: { fr: 'Sur place', en: 'On-site', es: 'En el lugar' },
  notes: { fr: 'Notes (optionnel)', en: 'Notes (optional)', es: 'Notas (opcional)' },
  guestName: { fr: 'Nom', en: 'Name', es: 'Nombre' },
  send: { fr: 'Envoyer', en: 'Send', es: 'Enviar' },
  cancel: { fr: 'Annuler', en: 'Cancel', es: 'Cancelar' },
  back: { fr: 'Retour', en: 'Back', es: 'Volver' },
  emergency: { fr: 'URGENCE', en: 'EMERGENCY', es: 'EMERGENCIA' },
  callServer: { fr: 'Appeler Serveur', en: 'Call Waiter', es: 'Llamar camarero' },
  callBartender: { fr: 'Appeler Barman', en: 'Call Bartender', es: 'Llamar barman' },
  orderSent: { fr: 'Votre commande a été envoyée en cuisine.', en: 'Your order has been sent to the kitchen.', es: 'Su pedido ha sido enviado a la cocina.' },
  requestSent: { fr: 'Votre demande a été envoyée à la réception.', en: 'Your request has been sent to reception.', es: 'Su solicitud ha sido enviada a recepción.' },
  incidentSent: { fr: 'Votre signalement a été envoyé.', en: 'Your report has been sent.', es: 'Su reporte ha sido enviado.' },
  feedbackSent: { fr: 'Merci pour votre feedback.', en: 'Thank you for your feedback.', es: 'Gracias por su comentario.' },
  stars: { fr: 'Votre note', en: 'Your rating', es: 'Su calificación' },
  comment: { fr: 'Commentaire (optionnel)', en: 'Comment (optional)', es: 'Comentario (opcional)' },
  leaveGoogleReview: { fr: 'Laisser un avis Google', en: 'Leave a Google review', es: 'Dejar reseña en Google' },
  later: { fr: 'Plus tard', en: 'Later', es: 'Más tarde' },
  returnToHotel: { fr: "Retour à l'hôtel", en: 'Return to hotel', es: 'Volver al hotel' },
  discoverCity: { fr: 'Découvrir la ville', en: 'Discover the city', es: 'Descubrir la ciudad' },
  noOrders: { fr: 'Aucune commande en cours', en: 'No active orders', es: 'Sin pedidos activos' },
  noMenu: { fr: 'Aucun plat disponible', en: 'No items available', es: 'Sin platos disponibles' },
  loading: { fr: 'Chargement...', en: 'Loading...', es: 'Cargando...' },
  message: { fr: 'Message', en: 'Message', es: 'Mensaje' },
  conciergeChat: { fr: 'Conciergerie', en: 'Concierge', es: 'Conserjería' },
  typeMessage: { fr: 'Votre message...', en: 'Your message...', es: 'Su mensaje...' },
}

/** Fonction de traduction. */
export function makeHotelT(lang: HotelLang) {
  return (key: TranslationKey): string => {
    const entry = TRANSLATIONS[key]
    if (!entry) return key
    return entry[lang] ?? entry.fr
  }
}

/** Messages vocaux d'accueil par langue. */
export function buildWelcomeVoice(lang: HotelLang, loc: string, ref: string, hotelName: string, guestName?: string | null): string {
  const name = guestName ? `${guestName}, ` : ''
  if (lang === 'en') {
    if (loc === 'room') return `Welcome to ${hotelName}. You are in room ${ref}. ${name}Scan the services below: room service, housekeeping, spa, or report a problem. I am Aminata, your assistant.`
    if (loc === 'restaurant') return `Welcome to the restaurant of ${hotelName}. You are at table ${ref}. Browse the menu and order directly from your phone. Enjoy your meal!`
    if (loc === 'pool') return `Welcome to the pool of ${hotelName}. Order your cocktails and snacks directly from your lounge. Enjoy!`
    return `Welcome to ${hotelName}.`
  }
  if (lang === 'es') {
    if (loc === 'room') return `Bienvenido a ${hotelName}. Está en la habitación ${ref}. ${name}Escanee los servicios abajo: servicio de habitaciones, limpieza, spa, o reportar un problema. Soy Aminata, su asistente.`
    if (loc === 'restaurant') return `Bienvenido al restaurante de ${hotelName}. Está en la mesa ${ref}. Consulte el menú y pida directamente desde su teléfono. ¡Buen provecho!`
    if (loc === 'pool') return `Bienvenido a la piscina de ${hotelName}. Pida sus cócteles y aperitivos directamente desde su tumbona. ¡Disfrute!`
    return `Bienvenido a ${hotelName}.`
  }
  // FR (default)
  if (loc === 'room') return `Bienvenue à ${hotelName}. Vous êtes dans la chambre ${ref}. ${name}scannez les services ci-dessous : room service, ménage, spa, ou signalez un problème. Je suis Aminata, votre assistante.`
  if (loc === 'restaurant') return `Bienvenue au restaurant de ${hotelName}. Vous êtes à la table ${ref}. Consultez le menu et commandez directement depuis votre téléphone. Bon appétit !`
  if (loc === 'pool') return `Bienvenue à la piscine de ${hotelName}. Commandez vos cocktails et snacks directement depuis votre transat. Profitez bien !`
  return `Bienvenue à ${hotelName}.`
}
