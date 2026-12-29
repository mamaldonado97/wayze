// Public API of the guide feature. Other modules may only import from this file.
import { lazy } from 'react';

export { buildGuidePrompt, listGuidedPlaces, type GuidedPlace } from './model/buildGuidePrompt';

// Screens that are not opened every day are downloaded when they are needed.
export const GuideScreen = lazy(async () => ({
  default: (await import('./ui/GuideScreen')).GuideScreen,
}));
