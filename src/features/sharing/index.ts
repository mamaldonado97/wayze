// Public API of the sharing feature. Other modules may only import from this file.
import { lazy } from 'react';

export { TripSharingProvider } from './model/TripSharingContext';
export { buildShareLinkUrl } from './model/shareLinkUrl';

// Screens that are not opened every day are downloaded when they are needed.
export const JoinTripScreen = lazy(async () => ({
  default: (await import('./ui/JoinTripScreen')).JoinTripScreen,
}));
export const ShareTripScreen = lazy(async () => ({
  default: (await import('./ui/ShareTripScreen')).ShareTripScreen,
}));
