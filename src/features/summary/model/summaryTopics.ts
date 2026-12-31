import type {
  PracticalInfoCategory,
  TransportKind,
  TransportOption,
  Trip,
} from '../../../domain/trip';
import { es, formatMoneyInEuros, formatShortDate, type LocalMoney } from '../../../shared/i18n';
import type { BadgeTone, IconName } from '../../../shared/ui';

export interface TopicItemView {
  readonly label: string | undefined;
  readonly tone: BadgeTone;
  readonly text: string;
}

/** Something to read in its own sheet, opened from an icon of the summary. */
export interface TopicView {
  readonly id: string;
  readonly title: string;
  readonly iconName: IconName;
  readonly items: readonly TopicItemView[];
  readonly url: string | undefined;
}

/** A travel card or pass worth getting for this trip. */
export interface PassTopicView {
  /** Its name (or the description when the plan does not name it) and price. */
  readonly detail: string;
  readonly topic: TopicView;
}

const PASS_TITLES: Readonly<Partial<Record<TransportKind, string>>> = {
  travelCard: es.summary.transportPassTitle,
  touristPass: es.summary.touristPassTitle,
};

/** In the order they are shown. */
const CATEGORY_ICONS: Readonly<Record<PracticalInfoCategory, IconName>> = {
  transport: 'tram',
  safety: 'shield',
  tipping: 'coin',
  plugs: 'plug',
  emergencies: 'phone',
  footwear: 'walk',
  other: 'info',
};

const CATEGORIES = Object.keys(CATEGORY_ICONS) as PracticalInfoCategory[];

function isWorthwhilePass(option: TransportOption): boolean {
  return option.isRecommended && PASS_TITLES[option.kind] !== undefined;
}

function withPrice(text: string, option: TransportOption, money: LocalMoney): string {
  return option.price === undefined ? text : `${text} · ${formatMoneyInEuros(option.price, money)}`;
}

function buildPassItems(option: TransportOption, money: LocalMoney): TopicItemView[] {
  return [
    { label: option.name, tone: 'done', text: withPrice(option.description, option, money) },
    ...(option.whereToGet === undefined
      ? []
      : [
          {
            label: es.summary.passWhereToGet,
            tone: 'neutral' as const,
            text: option.whereToGet,
          },
        ]),
  ];
}

export function buildPassTopics(trip: Trip): PassTopicView[] {
  const money = trip.overview;
  return trip.transportOptions.filter(isWorthwhilePass).map((option) => ({
    detail: withPrice(option.name ?? option.description, option, money),
    topic: {
      id: option.id,
      title: PASS_TITLES[option.kind] ?? es.summary.transportPassTitle,
      iconName: 'ticket',
      items: buildPassItems(option, money),
      url: option.url,
    },
  }));
}

export function buildNoticesTopic(trip: Trip): TopicView | undefined {
  if (trip.notices.length === 0) {
    return undefined;
  }
  return {
    id: 'notices',
    title: es.summary.noticesTitle,
    iconName: 'alert',
    items: trip.notices.map((notice) => ({
      label: es.summary.noticeKinds[notice.kind],
      tone: notice.kind === 'reserve' ? 'paid' : 'neutral',
      text: notice.message,
    })),
    url: undefined,
  };
}

/** The ways to get around, the recommended ones first. The passes have their own topic. */
function buildTransportItems(trip: Trip): TopicItemView[] {
  return trip.transportOptions
    .filter((option) => !isWorthwhilePass(option))
    .sort((first, second) => Number(second.isRecommended) - Number(first.isRecommended))
    .map((option) => ({
      label: option.isRecommended ? es.summary.recommended : undefined,
      tone: 'done',
      text: withPrice(option.description, option, trip.overview),
    }));
}

function buildEventsTopic(trip: Trip): TopicView {
  return {
    id: 'events',
    title: es.summary.eventsTitle,
    iconName: 'calendar',
    items: trip.days.flatMap((day) =>
      day.events === undefined
        ? []
        : [{ label: formatShortDate(day.date), tone: 'neutral' as const, text: day.events }],
    ),
    url: undefined,
  };
}

function buildCategoryTopic(trip: Trip, category: PracticalInfoCategory): TopicView {
  const facts = trip.practicalInfo
    .filter((info) => info.category === category)
    .map((info): TopicItemView => ({ label: undefined, tone: 'neutral', text: info.fact }));
  return {
    id: category,
    title: es.summary.practicalCategories[category],
    iconName: CATEGORY_ICONS[category],
    items: category === 'transport' ? [...facts, ...buildTransportItems(trip)] : facts,
    url: undefined,
  };
}

/** One topic per kind of practical information, plus the events; only those with something to say. */
export function buildPracticalTopics(trip: Trip): TopicView[] {
  return [
    ...CATEGORIES.map((category) => buildCategoryTopic(trip, category)),
    buildEventsTopic(trip),
  ].filter((topic) => topic.items.length > 0);
}
