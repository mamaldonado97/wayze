// Public API of the itinerary feature. Other modules may only import from this file.
import { lazy } from 'react';

export { findBookingClosure } from './model/bookingClosure';
export { findBookingTimeDeficit, type BookingTimeDeficit } from './model/bookingTimeDeficit';
export { isTripDate } from './model/dayView';
export { formatHoursOnDate } from './model/openingHoursText';
export { describeTransfer } from './model/stopPresentation';
export { DayScreen } from './ui/DayScreen';
export { PlaceScreen } from './ui/PlaceScreen';
export { TimeZoneNotice } from './ui/TimeZoneNotice';

// Screens that are not opened every day are downloaded when they are needed.
export const AdjustItineraryScreen = lazy(async () => ({
  default: (await import('./ui/AdjustItineraryScreen')).AdjustItineraryScreen,
}));
export const BookingPreviewScreen = lazy(async () => ({
  default: (await import('./ui/BookingPreviewScreen')).BookingPreviewScreen,
}));
