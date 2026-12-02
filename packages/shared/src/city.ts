/**
 * A city of the world and its limits, as the API answers GET /api/geo/city (from OpenStreetMap,
 * apps/api/src/providers/city-boundaries.ts) and the globe draws them round a marked city: its
 * boundary when the view is close enough to see one, a pin from further out — and a pin alone
 * where OpenStreetMap has no boundary for it.
 */
import { z } from 'zod';
import { LatSchema, LonSchema } from './schemas';

/** What OpenStreetMap calls a place people live in, largest first. */
export const CITY_KINDS = ['city', 'town', 'village', 'municipality', 'hamlet'] as const;
export type CityKind = (typeof CITY_KINDS)[number];

/** Shown wherever a city's limits are drawn (OpenStreetMap's licence, ODbL, asks for it). */
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/** As many points as a city's limits may have, over all their rings. */
export const MAX_CITY_BOUNDARY_POINTS = 3000;

export const CityBoundarySchema = z.object({
  /** The OpenStreetMap object the limits are: "relation/120965". */
  osm: z.string().max(40),
  /**
   * Its outer limits as lines of [lon, lat]: a closed ring per part of the city (the last point
   * is the first) — or open lines, where limits far out at sea were left out of a ring.
   */
  lines: z
    .array(
      z
        .array(z.tuple([LonSchema, LatSchema]))
        .min(3)
        .max(MAX_CITY_BOUNDARY_POINTS),
    )
    .min(1)
    .max(MAX_CITY_BOUNDARY_POINTS / 3),
});
export type CityBoundary = z.infer<typeof CityBoundarySchema>;

export const CitySchema = z.object({
  /** Its name as it was asked for, written as OpenStreetMap writes it. */
  name: z.string().min(1).max(200),
  kind: z.enum(CITY_KINDS),
  lat: LatSchema,
  lon: LonSchema,
  /** The state, province or region it is in, where OpenStreetMap says: "Illinois". */
  region: z.string().max(120).nullable(),
  country: z.string().max(120).nullable(),
  /** ISO 3166-1 alpha-2, lower case. */
  countryCode: z.string().max(2).nullable(),
  /** The OpenStreetMap object that is the city: "node/89381749", "relation/120965". */
  osm: z.string().max(40),
  wikidata: z.string().max(20).nullable(),
  /** Its verified limits; null when OpenStreetMap has the city as a point only. */
  boundary: CityBoundarySchema.nullable(),
});
export type City = z.infer<typeof CitySchema>;

export const CityLookupSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('found'), city: CitySchema }),
  /** Looked, and there is no such city (there). */
  z.object({ status: z.literal('none') }),
  /** Could not look: switched off, busy, or the service did not answer. */
  z.object({ status: z.literal('unavailable') }),
]);
export type CityLookup = z.infer<typeof CityLookupSchema>;
