// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

/**
 * The production build minifies CSS with Lightning CSS (Vite 8's default), which merges a property
 * with its -webkit- copy and keeps only the later line. `.glass` once had the standard line first:
 * the build shipped -webkit-backdrop-filter alone, and Chrome, Edge and Brave drew no blur (the
 * dev server does not minify, so it never showed there). This puts styles.css through the same
 * Lightning CSS with the browser targets the build uses, without building.
 */

// Lightning CSS as Vite loads it: Vite's own dependency, so the version the build runs.
const fromVite = createRequire(createRequire(import.meta.url).resolve('vite/package.json'));
const lightningcss = fromVite('lightningcss') as {
  transform(options: {
    filename: string;
    code: Uint8Array;
    minify: boolean;
    targets: Record<string, number>;
  }): { code: Uint8Array };
};

// What Vite 8 makes of build.target 'es2022' when it minifies CSS (a version is
// major << 16 | minor << 8). Chromium reads only backdrop-filter; Safari and iOS before 18 read
// only -webkit-backdrop-filter.
const version = (major: number, minor = 0) => (major << 16) | (minor << 8);
const targets = {
  chrome: version(94),
  edge: version(94),
  firefox: version(93),
  opera: version(80),
  safari: version(16, 4),
  ios_saf: version(16, 4),
};

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const built = new TextDecoder().decode(
  lightningcss.transform({ filename: 'styles.css', code: Buffer.from(css), minify: true, targets })
    .code,
);
/** The declarations of styles.css, without its comments (which name properties too). */
const source = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The properties a rule of the minified CSS declares, in order. */
function propertiesOf(selector: string): string[] {
  for (const [, sel, body] of built.matchAll(/([^{};]+)\{([^{}]*)\}/g))
    if (sel === selector) return body!.split(';').map((d) => d.slice(0, d.indexOf(':')));
  throw new Error(`${selector} is not in the minified CSS`);
}

/** How many times the CSS declares this property without a vendor prefix. */
const declarations = (css: string, property: string) =>
  css.match(new RegExp(`(?<![\\w-])${property}\\s*:`, 'g'))?.length ?? 0;

describe('styles.css through the production CSS minifier', () => {
  it('uses the browser targets of the build (vite.config.ts)', () => {
    // If this fails, the build's target changed: set `targets` above to what Vite makes of it.
    expect(readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8')).toMatch(
      /target: 'es2022'/,
    );
  });

  it.each(['.glass', '.glass-chrome'])(
    '%s blurs in Chrome, Edge and Brave, and in Safari and iOS 16.4–17',
    (selector) => {
      const properties = propertiesOf(selector);
      expect(properties).toContain('backdrop-filter');
      expect(properties).toContain('-webkit-backdrop-filter');
      // Where both are understood (Safari 18+), the standard line comes last and wins.
      expect(properties.lastIndexOf('backdrop-filter')).toBeGreaterThan(
        properties.indexOf('-webkit-backdrop-filter'),
      );
    },
  );

  it('keeps the standard line of every property written with a -webkit- copy', () => {
    const paired = [...new Set([...source.matchAll(/-webkit-([a-z-]+)\s*:/g)].map((m) => m[1]!))]
      // -webkit-font-smoothing and the like have no standard form.
      .filter((property) => declarations(source, property) > 0);
    for (const property of paired)
      expect(declarations(built, property), property).toBe(declarations(source, property));
  });
});
