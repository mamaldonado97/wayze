import { es } from '../../../shared/i18n';
import { listFormTripDates, type TripFormValues } from './tripForm';

const { preferencesSummary, defaults } = es.planner;

const FREE_TEXT_FIELDS = ['mustSee', 'avoid', 'interests', 'diet'] as const;

/**
 * Names the preferences already filled in, so the folded section shows that
 * something is inside. The ticket policy only counts once it is changed, and
 * rest days only while they belong to the trip.
 */
export function buildPreferencesSummary(values: TripFormValues): string {
  const restDayCount = listFormTripDates(values).filter((date) =>
    values.restDates.includes(date),
  ).length;
  const filled = [
    ...(restDayCount > 0 ? [preferencesSummary.restDays(restDayCount)] : []),
    ...(values.includesDayTrips ? [preferencesSummary.includesDayTrips] : []),
    ...FREE_TEXT_FIELDS.filter((field) => values[field].trim() !== '').map(
      (field) => preferencesSummary[field],
    ),
    ...(values.ticketPolicy.trim() === defaults.ticketPolicy
      ? []
      : [preferencesSummary.ticketPolicy]),
  ];
  return filled.length === 0 ? preferencesSummary.empty : filled.join(' · ');
}
