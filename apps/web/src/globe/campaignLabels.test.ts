import { expect, it } from 'vitest';
import type { PlaceName } from '@worldlens/shared';
import { FRONT_THEATRES } from '@worldlens/shared/fronts-data';
import { campaignLabels } from './campaignLabels';

it('labels the dated garrison without moving the underlying gazetteer or a namesake', () => {
  const narvik: PlaceName = {
    id: 'c3tj',
    name: 'Narvik',
    kind: 'c',
    lat: 68.383,
    lon: 17.29,
    minZoom: 6,
  };
  const names = [narvik, { ...narvik, lon: 21 }, { ...narvik, kind: 'p' as const }];
  const norwegian = FRONT_THEATRES.find((t) => t.id === 'ww2-norway')!;
  const actual = campaignLabels(names, [norwegian]);
  expect(actual[0]).toMatchObject({ lat: 68.44, lon: 17.43 });
  expect(actual[1]).toBe(names[1]);
  expect(actual[2]).toBe(names[2]);
  expect(narvik.lat).toBe(68.383);
  expect(campaignLabels(names, [])).toBe(names);
});
