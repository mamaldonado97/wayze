import { describe, expect, it } from 'vitest';
import type { TransportOption, Trip } from '../src/domain/trip';
import { buildSummaryView } from '../src/features/summary/model/summaryView';
import { loadLisbonTrip } from './fixtures/lisbonTrip';

const lisbonTrip = loadLisbonTrip();

function viewOf(changes: Partial<Trip>) {
  return buildSummaryView({
    trip: { ...lisbonTrip, ...changes },
    tripId: 'lisboa',
    selections: {},
  });
}

function changeCard(changes: Partial<TransportOption>): TransportOption[] {
  return lisbonTrip.transportOptions.map((option) =>
    option.kind === 'travelCard' ? { ...option, ...changes } : option,
  );
}

function listTransportTexts(changes: Partial<Trip>): string[] {
  const topic = viewOf(changes).practicalTopics.find(({ id }) => id === 'transport');
  return topic?.items.map((item) => item.text) ?? [];
}

describe('the transport pass in the summary', () => {
  it('shows the recommended card and where to get it, and leaves it out of the options', () => {
    const [pass] = viewOf({}).passes;
    expect(pass?.detail).toMatch(/^Navegante Ocasional · 0,50/);
    expect(pass?.topic.title).toBe('Bono de transporte');
    expect(pass?.topic.items.at(1)).toMatchObject({
      label: 'Dónde conseguirlo',
      text: 'En las máquinas de cualquier estación de metro, también la del aeropuerto.',
    });
    expect(listTransportTexts({}).join()).not.toContain('Navegante Ocasional');
  });

  it('uses the description in trips planned before the card had a name', () => {
    const [pass] = viewOf({
      transportOptions: changeCard({ name: undefined, whereToGet: undefined }),
    }).passes;
    expect(pass?.detail).toMatch(/^Tarjeta Navegante Ocasional/);
    expect(pass?.topic.items).toHaveLength(1);
  });

  it('shows no pass when none is worthwhile', () => {
    const changes = { transportOptions: changeCard({ isRecommended: false }) };
    expect(viewOf(changes).passes).toEqual([]);
    expect(listTransportTexts(changes).join()).toContain('Navegante Ocasional');
  });
});

describe('the topics of the summary', () => {
  it('lists the recommended ways to get around before the others', () => {
    expect(listTransportTexts({}).map((text) => text.split(' ')[0])).toEqual([
      'Paga',
      'Tranvía',
      'Uber',
      'Metro',
      'Pase',
    ]);
  });

  it('leaves out the topics with nothing to say', () => {
    const view = viewOf({
      notices: [],
      transportOptions: [],
      practicalInfo: [{ category: 'plugs', fact: 'Tipo F', sourceUrl: undefined }],
      days: lisbonTrip.days.map((day) => ({ ...day, events: undefined })),
    });
    expect(view.notices).toBeUndefined();
    expect(view.practicalTopics.map((topic) => topic.title)).toEqual(['Enchufes']);
  });

  it('groups the events by day', () => {
    const events = viewOf({}).practicalTopics.find((topic) => topic.id === 'events');
    expect(events?.items).toHaveLength(3);
    expect(events?.items[1]).toMatchObject({ label: 'sáb, 12 dic' });
  });
});

describe('the budget of the summary', () => {
  it('sizes each part of the bar, meals by the middle of their range', () => {
    const parts = viewOf({}).budget.parts;
    expect(parts.map((part) => part.kind)).toEqual(['meals', 'transfers', 'tickets']);
    expect(parts[0]?.amount).toBe(105.5);
    expect(parts[1]?.amount).toBeCloseTo(28.2);
    expect(parts[2]?.amount).toBe(18);
  });
});
