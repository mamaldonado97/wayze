/** Builders for every app URL, so paths are written in one place. */
export const routes = {
  home: () => '/',
  planTrip: () => '/nuevo-viaje',
  trip: (tripId: string) => `/viaje/${encodeURIComponent(tripId)}`,
  day: (tripId: string, date: string) => `/viaje/${encodeURIComponent(tripId)}/dia/${date}`,
  place: (tripId: string, placeId: string) =>
    `/viaje/${encodeURIComponent(tripId)}/lugar/${encodeURIComponent(placeId)}`,
  meal: (tripId: string, stopId: string) =>
    `/viaje/${encodeURIComponent(tripId)}/comida/${encodeURIComponent(stopId)}`,
  map: (tripId: string, date: string) => `/viaje/${encodeURIComponent(tripId)}/mapa/${date}`,
  summary: (tripId: string) => `/viaje/${encodeURIComponent(tripId)}/resumen`,
  reservations: (tripId: string) => `/viaje/${encodeURIComponent(tripId)}/reservas`,
  /** «Así quedaría el día» with a booking at `time` (and its note), before saving it. */
  bookingPreview: (
    tripId: string,
    booking: { readonly reservationId: string; readonly time: string; readonly note?: string },
  ) =>
    `/viaje/${encodeURIComponent(tripId)}/reservas/${encodeURIComponent(booking.reservationId)}/vista-previa?${new URLSearchParams(
      { hora: booking.time, ...(booking.note === undefined ? {} : { nota: booking.note }) },
    ).toString()}`,
  /** «Ajustar itinerario» for a delay of `minutes` after the stop `fromStopId`. */
  adjustItinerary: (
    tripId: string,
    delay: {
      readonly date: string;
      /** The stop under way, when there is one. */
      readonly fromStopId: string | undefined;
      readonly minutes: number;
    },
  ) =>
    `/viaje/${encodeURIComponent(tripId)}/dia/${delay.date}/ajustar?${new URLSearchParams({
      ...(delay.fromStopId === undefined ? {} : { desde: delay.fromStopId }),
      retraso: String(delay.minutes),
    }).toString()}`,
  guide: (tripId: string) => `/viaje/${encodeURIComponent(tripId)}/guia`,
  joinTrip: (code: string) => `/unirse/${encodeURIComponent(code)}`,
  share: (tripId: string) => `/viaje/${encodeURIComponent(tripId)}/compartir`,
} as const;

/** Route patterns for the router, matching {@link routes}. */
export const ROUTE_PATTERNS = {
  home: '/',
  planTrip: '/nuevo-viaje',
  trip: '/viaje/:tripId',
  day: 'dia/:date',
  place: 'lugar/:placeId',
  meal: 'comida/:stopId',
  map: 'mapa/:date',
  summary: 'resumen',
  reservations: 'reservas',
  bookingPreview: 'reservas/:reservationId/vista-previa',
  adjustItinerary: 'dia/:date/ajustar',
  guide: 'guia',
  joinTrip: '/unirse/:code',
  share: 'compartir',
} as const;
