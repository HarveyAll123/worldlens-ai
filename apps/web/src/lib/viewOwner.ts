/**
 * Whose view of the globe it is. The app flies the camera (to a marked city, say) and may
 * want to adjust that view a moment later, when something arrives — the city's limits, to
 * frame them. It does so only while the view is still its own: once the user has put a hand on
 * the globe (pressed, touched or scrolled it), or another flight has been asked for, it is not.
 */
import { useAppStore } from '../state/store';

let inputs = 0;

/** The user pressed, touched or scrolled the globe (GlobeController reports it). */
export function noteGlobeInput(): void {
  inputs++;
}

/** The view as the app has just set it (call right after `flyTo`). */
export function ownView(): { stillOurs: () => boolean } {
  const seq = useAppStore.getState().flyRequest?.seq;
  const at = inputs;
  return {
    stillOurs: () => inputs === at && useAppStore.getState().flyRequest?.seq === seq,
  };
}
