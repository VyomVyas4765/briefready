import type { Location } from 'react-router';

/**
 * Where to restore the scroll position. In-app navigation uses its history entry (Back returns to where you
 * were). A page loaded fresh has the shared key "default", so it uses its address instead; otherwise one
 * page's saved position would be applied to the next page loaded fresh in the same tab.
 */
export function scrollKey(location: Location): string {
  return location.key === 'default' ? location.pathname + location.search : location.key;
}
