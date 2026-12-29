import type { RouteObject } from 'react-router';
import { GuideScreen } from '../features/guide';
import {
  AdjustItineraryScreen,
  BookingPreviewScreen,
  DayScreen,
  PlaceScreen,
} from '../features/itinerary';
import { DayMapScreen } from '../features/map';
import { MealScreen } from '../features/meals';
import { PlannerScreen } from '../features/planner';
import { JoinTripScreen, ShareTripScreen } from '../features/sharing';
import { ReservationsScreen } from '../features/reservations';
import { SummaryScreen } from '../features/summary';
import { TripLayout, TripsScreen } from '../features/trips';
import { es } from '../shared/i18n';
import { ROUTE_PATTERNS, routes } from '../shared/lib';
import { ButtonLink, WayziStatus } from '../shared/ui';
import { RootLayout } from './RootLayout';
import { ScreenError } from './ScreenError';

function NotFoundScreen() {
  return (
    <main>
      <WayziStatus title={es.common.pageNotFoundTitle} message={es.common.pageNotFound}>
        <ButtonLink to={routes.home()} variant="secondary">
          {es.common.goHome}
        </ButtonLink>
      </WayziStatus>
    </main>
  );
}

export const appRoutes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <ScreenError />,
    children: [
      { path: ROUTE_PATTERNS.home, element: <TripsScreen /> },
      { path: ROUTE_PATTERNS.planTrip, element: <PlannerScreen /> },
      { path: ROUTE_PATTERNS.joinTrip, element: <JoinTripScreen /> },
      {
        path: ROUTE_PATTERNS.trip,
        element: <TripLayout />,
        children: [
          {
            // Inside the layout, so a broken screen keeps the trip's navigation.
            errorElement: <ScreenError />,
            children: [
              // The layout redirects the bare trip URL to the day that makes sense right now.
              { index: true, element: null },
              { path: ROUTE_PATTERNS.day, element: <DayScreen /> },
              { path: ROUTE_PATTERNS.adjustItinerary, element: <AdjustItineraryScreen /> },
              { path: ROUTE_PATTERNS.place, element: <PlaceScreen /> },
              { path: ROUTE_PATTERNS.meal, element: <MealScreen /> },
              { path: ROUTE_PATTERNS.map, element: <DayMapScreen /> },
              { path: ROUTE_PATTERNS.summary, element: <SummaryScreen /> },
              { path: ROUTE_PATTERNS.reservations, element: <ReservationsScreen /> },
              { path: ROUTE_PATTERNS.bookingPreview, element: <BookingPreviewScreen /> },
              { path: ROUTE_PATTERNS.guide, element: <GuideScreen /> },
              { path: ROUTE_PATTERNS.share, element: <ShareTripScreen /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];
