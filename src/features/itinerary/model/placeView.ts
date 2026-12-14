import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceSearchUrl,
  buildPlaceQuery,
} from '../../../domain/routing';
import { listIsoDatesBetween } from '../../../domain/schedule';
import {
  findPlace,
  getTodayDuringTrip,
  type GuideSection,
  type ItineraryStop,
  type Place,
  type Trip,
} from '../../../domain/trip';
import { guideSectionTopicEnum } from '../../../schema';
import { es, formatMoney, formatShortDate } from '../../../shared/i18n';
import type { Fact } from '../../../shared/ui';
import { findRouteTravelModeTo } from './nextStopDirections';
import { describeOpeningStatus, formatHoursOnDate } from './openingHoursText';
import { describeTransfer, getStopTag, type StopTag } from './stopPresentation';

export interface GuideSectionView {
  readonly title: string;
  readonly text: string;
}

export interface NextLegView {
  readonly destinationTitle: string;
  readonly description: string;
}

export interface PlaceView {
  readonly place: Place;
  /**
   * «Cómo llegar»: during the trip, Google Maps directions from where the
   * traveller is, by the plan's way of getting there; before or after it,
   * the place itself, found by name and address.
   */
  readonly mapsUrl: string;
  readonly tag: StopTag | undefined;
  readonly openingStatus: string;
  readonly guideSections: readonly GuideSectionView[];
  readonly worthPaying:
    | {
        readonly verdict: string;
        readonly price: string | undefined;
        readonly reason: string | undefined;
      }
    | undefined;
  readonly facts: readonly Fact[];
  readonly rainPlan: Place | undefined;
  readonly nextLeg: NextLegView | undefined;
}

function toGuideSectionViews(sections: readonly GuideSection[], placeId: string) {
  return sections
    .filter((section) => section.placeId === placeId)
    .sort((first, second) => first.order - second.order)
    .map((section) => ({
      title: guideSectionTopicEnum.format.serialize(section.topic),
      text: section.text,
    }));
}

function findNextLeg(trip: Trip, visit: ItineraryStop | undefined): NextLegView | undefined {
  if (visit === undefined) {
    return undefined;
  }
  const visitIndex = trip.itinerary.indexOf(visit);
  const nextStop = trip.itinerary[visitIndex + 1];
  const description = describeTransfer(visit.transferToNext);
  return nextStop === undefined ||
    nextStop.dayNumber !== visit.dayNumber ||
    description === undefined
    ? undefined
    : { destinationTitle: nextStop.title, description };
}

function buildFacts(trip: Trip, place: Place, visit: ItineraryStop | undefined): Fact[] {
  const otherDates = listIsoDatesBetween(trip.overview.startDate, trip.overview.endDate).filter(
    (date) => date !== visit?.date,
  );
  const facts: Fact[] = [];
  if (place.bestTime !== undefined) {
    facts.push({ label: es.place.bestTime, value: es.bestTimes[place.bestTime] });
  }
  if (place.address !== undefined) {
    facts.push({ label: es.place.address, value: place.address });
  }
  if (place.temporaryClosure !== undefined) {
    facts.push({ label: es.place.temporaryClosure, value: place.temporaryClosure });
  }
  if (place.openingHours !== undefined && otherDates.length > 0) {
    facts.push({
      label: es.place.otherDays,
      value: otherDates
        .map((date) =>
          es.place.hoursOnDate(formatShortDate(date), formatHoursOnDate(place.openingHours, date)),
        )
        .join(' · '),
    });
  }
  return facts;
}

function buildWorthPaying(trip: Trip, place: Place): PlaceView['worthPaying'] {
  if (place.recommendation === 'free' && (place.adultPrice ?? 0) === 0) {
    return undefined;
  }
  return {
    verdict: es.place.recommendation[place.recommendation],
    price:
      place.adultPrice === undefined
        ? undefined
        : es.place.adultPrice(formatMoney(place.adultPrice, trip.overview.currency)),
    reason: place.recommendationReason,
  };
}

function buildMapsUrl(params: {
  readonly trip: Trip;
  readonly place: Place;
  readonly visit: ItineraryStop | undefined;
  readonly now: Date;
}): string {
  const { trip, visit } = params;
  const placeQuery = buildPlaceQuery(params.place, trip.overview.destination);
  if (getTodayDuringTrip(trip, params.now) === undefined) {
    return buildGoogleMapsPlaceSearchUrl(placeQuery);
  }
  return buildGoogleMapsDirectionsUrl(
    placeQuery,
    visit === undefined ? undefined : findRouteTravelModeTo(trip, visit),
  );
}

/** Everything the place detail screen shows. `undefined` if the place is not in the trip. */
export function buildPlaceView(params: {
  trip: Trip;
  placeId: string;
  now: Date;
}): PlaceView | undefined {
  const { trip, placeId, now } = params;
  const place = findPlace(trip, placeId);
  if (place === undefined) {
    return undefined;
  }
  const visit = trip.itinerary.find((stop) => stop.kind === 'activity' && stop.refId === placeId);
  return {
    place,
    mapsUrl: buildMapsUrl({ trip, place, visit, now }),
    tag: visit === undefined ? undefined : getStopTag(trip, visit),
    openingStatus: describeOpeningStatus({
      openingHours: place.openingHours,
      visitDate: visit?.date ?? trip.overview.startDate,
      now,
      timeZone: trip.overview.timeZone,
    }),
    guideSections: toGuideSectionViews(trip.guideSections, placeId),
    worthPaying: buildWorthPaying(trip, place),
    facts: buildFacts(trip, place, visit),
    rainPlan:
      visit?.rainPlanPlaceId === undefined ? undefined : findPlace(trip, visit.rainPlanPlaceId),
    nextLeg: findNextLeg(trip, visit),
  };
}
