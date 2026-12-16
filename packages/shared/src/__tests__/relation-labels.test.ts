import { describe, expect, it } from 'vitest';
import { HISTORICAL_EVENTS, RELATIONS, buildDemoNews } from '../data';
import { relationLabel } from '../relation-labels';
import { RELATION_TYPES, type EventRelation } from '../schemas';
import { temporalSpan, utcMs } from '../temporal';

const NOW = utcMs(2026, 12, 16, 12);

describe('relation labels read from the side of the card they are on', () => {
  it('a link into an event reads the other way round', () => {
    // On the Fall of the Berlin Wall's card, German reunification (which the Wall preceded)
    // is a later development, and the Wall's construction is earlier context.
    expect(relationLabel('PRECEDED_BY', 'in')).toBe('Later development');
    expect(relationLabel('PRECEDED_BY', 'out')).toBe('Earlier context');
    expect(relationLabel('LED_TO', 'out')).toBe('Led to');
    expect(relationLabel('LED_TO', 'in')).toBe('Led to this');
    expect(relationLabel('PART_OF', 'out')).toBe('Part of');
    expect(relationLabel('PART_OF', 'in')).toBe('Includes');
    expect(relationLabel('RESPONSE_TO', 'out')).toBe('Response to');
    expect(relationLabel('RESPONSE_TO', 'in')).toBe('Drew a response');
    expect(relationLabel('ESCALATION_OF', 'out')).toBe('Escalation of');
    expect(relationLabel('ESCALATION_OF', 'in')).toBe('Escalated into');
    // On the agreement's own card the link names what it settled.
    expect(relationLabel('PEACE_AGREEMENT', 'out')).toBe('Peace agreement for');
    expect(relationLabel('PEACE_AGREEMENT', 'in')).toBe('Peace agreement');
  });

  it('every type has a label each way; only the symmetric ones read the same', () => {
    const symmetric = new Set(['RELATED_TO', 'TERRITORIAL_CHANGE']);
    for (const type of RELATION_TYPES) {
      const out = relationLabel(type, 'out');
      const into = relationLabel(type, 'in');
      expect(out, type).not.toBe(type);
      expect(into, type).not.toBe(type);
      if (symmetric.has(type)) expect(into, type).toBe(out);
      else expect(into, type).not.toBe(out);
    }
  });

  it('a type this build does not know yet shows as itself', () => {
    expect(relationLabel('NEW_TYPE' as EventRelation['type'], 'in')).toBe('NEW_TYPE');
  });
});

describe('curated links agree with what their labels say about time', () => {
  // Which end of `from TYPE to` happened first, for the types whose labels say so ("Earlier
  // context", "Later development", "Escalated into"…).
  const FIRST: Partial<Record<EventRelation['type'], 'from' | 'to'>> = {
    PRECEDED_BY: 'to',
    LED_TO: 'from',
    RESPONSE_TO: 'to',
    ESCALATION_OF: 'to',
    PEACE_AGREEMENT: 'to',
  };
  const byId = new Map([...HISTORICAL_EVENTS, ...buildDemoNews(NOW).events].map((e) => [e.id, e]));

  it('the earlier end starts before the later one ends (at each date’s precision)', () => {
    let checked = 0;
    for (const r of RELATIONS) {
      const first = FIRST[r.type];
      if (!first) continue;
      const [earlier, later] = first === 'to' ? [r.toId, r.fromId] : [r.fromId, r.toId];
      const a = temporalSpan(byId.get(earlier)!.time);
      const b = temporalSpan(byId.get(later)!.time);
      expect(a.startMs, `${r.fromId} ${r.type} ${r.toId}`).toBeLessThan(b.endMs);
      checked++;
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('PART_OF links an event to a whole that spans it', () => {
    for (const r of RELATIONS.filter((x) => x.type === 'PART_OF')) {
      const part = temporalSpan(byId.get(r.fromId)!.time);
      const whole = temporalSpan(byId.get(r.toId)!.time);
      expect(whole.startMs, `${r.fromId} PART_OF ${r.toId}`).toBeLessThanOrEqual(part.startMs);
      expect(whole.endMs, `${r.fromId} PART_OF ${r.toId}`).toBeGreaterThan(part.startMs);
    }
  });
});
