/**
 * The accessible name of a stop's link in the day's timeline, which starts
 * with its time: «Cómo llegar a …», beside it, names the stop too.
 */
export function stopLinkName(title: string): RegExp {
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^\\d{1,2}:\\d{2}\\s*${escapedTitle}`);
}
