/**
 * How far the event card glides into a section picked from its index: Chromium smooth-scrolls
 * this far in about 165 ms (DESIGN.md: motion 120–200 ms, ease-out). A smooth scroll all the way
 * took up to 1.5 s and streaked through every headline on the way: a live story lists up to 200
 * articles, some 11,000 px, above Coverage perspectives.
 */
export const SECTION_GLIDE_PX = 120;

/**
 * How a list scrolled to `from` gets to show `to` at its top: a jump to within SECTION_GLIDE_PX
 * of it, then a smooth scroll the rest of the way. A section that near is only glided to; with
 * reduced motion it is only jumped to.
 */
export function sectionScrollSteps(
  from: number,
  to: number,
  reducedMotion: boolean,
): { jump: number | null; glide: number | null } {
  if (reducedMotion) return { jump: to, glide: null };
  if (Math.abs(to - from) <= SECTION_GLIDE_PX) return { jump: null, glide: to };
  return { jump: to - Math.sign(to - from) * SECTION_GLIDE_PX, glide: to };
}

/**
 * Brings `section` to the top of the scrolling `list` it is in, or as near as the list goes.
 * Only the list moves: scrollIntoView also scrolls every ancestor that can, and on a phone that
 * took in the app's root (overflow hidden), so the whole app slid up off the screen and stayed.
 */
export function scrollToSection(list: HTMLElement, section: HTMLElement) {
  const below =
    section.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientTop;
  const end = list.scrollHeight - list.clientHeight;
  const to = Math.round(Math.min(end, Math.max(0, list.scrollTop + below)));
  const { jump, glide } = sectionScrollSteps(
    list.scrollTop,
    to,
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  if (jump !== null) list.scrollTop = jump;
  if (glide !== null) list.scrollTo({ top: glide, behavior: 'smooth' });
}
