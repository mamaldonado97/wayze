// Public API of the planner feature. Other modules may only import from this file.
import { lazy } from 'react';

export { buildTripPrompt } from './model/prompt/buildTripPrompt';
export { PlaceSearchProvider } from './model/PlaceSearchContext';

// Screens that are not opened every day are downloaded when they are needed.
export const PlannerScreen = lazy(async () => ({
  default: (await import('./ui/PlannerScreen')).PlannerScreen,
}));
