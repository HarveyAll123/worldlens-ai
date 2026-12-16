/**
 * How a knowledge-graph link reads on each of its two events' cards (THEN ↔ NOW). A link is
 * `from TYPE to` (data/relations.ts) and shows on both cards: 'out' on its `from` event's card,
 * 'in' on its `to` event's. The type alone reads the wrong way round on the 'in' side:
 * `German reunification PRECEDED_BY Fall of the Berlin Wall` shows the Wall as earlier context on
 * reunification's card, and reunification as a later development on the Wall's.
 */
import type { EventRelation } from './schemas';

/** 'out': the card's event is the link's `from`; 'in': it is the link's `to`. */
export type RelationDirection = 'out' | 'in';

/**
 * A linked event's label on a card, read from the card's side: "Earlier context" (it happened
 * before), "Part of" (this event is part of it), "Includes" (this event includes it), "Led to
 * this" (it led to this event)…
 */
const LABELS: Record<EventRelation['type'], Record<RelationDirection, string>> = {
  // `to` happened earlier.
  PRECEDED_BY: { out: 'Earlier context', in: 'Later development' },
  // `from` led to `to` (well-established causal links only).
  LED_TO: { out: 'Led to', in: 'Led to this' },
  // `from` is part of `to`.
  PART_OF: { out: 'Part of', in: 'Includes' },
  RELATED_TO: { out: 'Related', in: 'Related' },
  // `from` is a response to `to`.
  RESPONSE_TO: { out: 'Response to', in: 'Drew a response' },
  // `from` is an escalation of `to`.
  ESCALATION_OF: { out: 'Escalation of', in: 'Escalated into' },
  TERRITORIAL_CHANGE: { out: 'Territorial change', in: 'Territorial change' },
  // `from` is the agreement; `to` the war or truce it settled.
  PEACE_AGREEMENT: { out: 'Peace agreement for', in: 'Peace agreement' },
};

/**
 * The label for a linked event on a card. A type this build does not know yet (a newer API)
 * shows as itself.
 */
export function relationLabel(type: EventRelation['type'], direction: RelationDirection): string {
  return LABELS[type]?.[direction] ?? type;
}
