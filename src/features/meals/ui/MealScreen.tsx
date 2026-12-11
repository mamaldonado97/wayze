import { useLocation, useParams } from 'react-router';
import { formatTimeOfDay } from '../../../domain/schedule';
import { canEditTrip, findStopById } from '../../../domain/trip';
import { useCurrentTrip, useSelectMealOption } from '../../trips';
import { es, formatShortDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { EmptyState, ScreenHeader } from '../../../shared/ui';
import { buildMealOptionViews } from '../model/mealOptions';
import { MealOptionCard } from './MealOptionCard';
import styles from './meals.module.css';

/**
 * Detail of a meal stop, opened from the day like a place: its three options
 * to compare, and the one to keep. The day then shows only the chosen one.
 */
export function MealScreen() {
  const { tripId, trip, mealSelections, storage } = useCurrentTrip();
  const backState: unknown = useLocation().state;
  const { stopId = '' } = useParams();
  const selectMealOption = useSelectMealOption();
  const stop = findStopById(trip, stopId);
  if (stop?.kind !== 'meal') {
    return (
      <div className={styles.screen}>
        <ScreenHeader title={es.common.notFoundTitle} backTo={routes.trip(tripId)} />
        <EmptyState iconName="utensils" message={es.meals.notFound} />
      </div>
    );
  }
  const options = buildMealOptionViews({ trip, stop, selections: mealSelections });
  const isChoiceAllowed = canEditTrip(storage);
  return (
    <div className={styles.screen}>
      <ScreenHeader
        titleSize="compact"
        title={stop.title}
        subtitle={`${formatShortDate(stop.date)} · ${formatTimeOfDay(stop.startTime)}`}
        backTo={routes.day(tripId, stop.date)}
        // Opened from «Ajustar itinerario», the day still offers to undo what it saved.
        backState={backState}
      />
      {!isChoiceAllowed && <p className={styles.readOnlyNote}>{es.meals.readOnly}</p>}
      <ul className={styles.options} aria-label={es.meals.optionsLabel(stop.title)}>
        {options.map((option) => (
          <li key={option.restaurant.id}>
            <MealOptionCard
              option={option}
              onChoose={
                isChoiceAllowed
                  ? (restaurantId) => {
                      selectMealOption.mutate({ tripId, stopId, restaurantId });
                    }
                  : undefined
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
