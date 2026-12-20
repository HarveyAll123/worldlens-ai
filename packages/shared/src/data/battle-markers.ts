/** These curated events share the battle layer's timing, but remain in the History layer. */
const engagements = new Set([
  'hist-french-invasion-of-russia',
  'hist-marco-polo-bridge',
  'hist-invasion-of-poland',
  'hist-operation-barbarossa',
  'hist-pearl-harbor',
  'hist-normandy-landings',
  'hist-dien-bien-phu',
  'hist-fall-of-saigon',
  'hist-johnson-south-reef-skirmish',
  'hist-iraqi-invasion-of-kuwait',
  'hist-russian-invasion-of-ukraine-2022',
]);

export function isBattleMarker(id: string): boolean {
  return id.startsWith('wd-') || id.startsWith('hist-battle-of-') || engagements.has(id);
}
