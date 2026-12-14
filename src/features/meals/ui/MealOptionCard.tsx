import { es } from '../../../shared/i18n';
import { Badge, Button, ButtonLink } from '../../../shared/ui';
import type { MealOptionView } from '../model/mealOptions';
import styles from './meals.module.css';

interface MealOptionCardProps {
  readonly option: MealOptionView;
  /** `undefined` for someone who can only look at the trip. */
  readonly onChoose: ((restaurantId: string) => void) | undefined;
}

export function MealOptionCard({ option, onChoose }: MealOptionCardProps) {
  const { restaurant } = option;
  return (
    <article
      className={`${styles.option ?? ''} ${option.isChosen ? (styles.optionChosen ?? '') : ''}`}
    >
      <header className={styles.optionHeader}>
        <h2 className={styles.optionName}>{restaurant.name}</h2>
        {option.isChosen && <Badge tone="selected">{es.meals.chosen}</Badge>}
      </header>
      <div className={styles.optionBadges}>
        {option.priceRangeLabel !== undefined && (
          <Badge tone="neutral">{option.priceRangeLabel}</Badge>
        )}
        {option.reservationLabel !== undefined && (
          <Badge tone="neutral">{option.reservationLabel}</Badge>
        )}
        {restaurant.cuisine !== undefined && <Badge tone="neutral">{restaurant.cuisine}</Badge>}
      </div>
      {option.price !== undefined && <p className={styles.price}>{option.price}</p>}
      <p className={styles.optionMeta}>{option.hours}</p>
      {restaurant.description !== undefined && <p>{restaurant.description}</p>}
      {restaurant.recommendedDish !== undefined && (
        <p className={styles.dish}>{es.meals.recommendedDish(restaurant.recommendedDish)}</p>
      )}
      <div className={styles.optionActions}>
        {restaurant.phone !== undefined && (
          <a
            className={styles.actionLink}
            href={`tel:${restaurant.phone}`}
            aria-label={es.meals.callLabel(restaurant.name)}
          >
            {es.meals.call}
          </a>
        )}
        <ButtonLink
          href={option.mapsUrl}
          variant="secondary"
          aria-label={es.meals.mapLabel(restaurant.name)}
        >
          {es.meals.map}
        </ButtonLink>
        {restaurant.reservationUrl !== undefined && (
          <ButtonLink href={restaurant.reservationUrl} variant="secondary">
            {es.meals.reserveOnline}
          </ButtonLink>
        )}
        {/* The chosen one needs no button: the card already says so, and it stays chosen until another is. */}
        {onChoose !== undefined && !option.isChosen && (
          <Button
            variant="secondary"
            aria-label={es.meals.chooseLabel(restaurant.name)}
            onClick={() => {
              onChoose(restaurant.id);
            }}
          >
            {es.meals.choose}
          </Button>
        )}
      </div>
    </article>
  );
}
