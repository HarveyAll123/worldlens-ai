import { afterEach, describe, expect, it, vi } from 'vitest';
import { SECTION_GLIDE_PX, scrollToSection, sectionScrollSteps } from './sectionScroll';

// Coverage perspectives below a live story's 200 articles, as the desktop card lays it out.
const PERSPECTIVES = 11_549;

describe('the steps to a section of the event card', () => {
  it('jumps to just short of a far section and glides the rest of the way', () => {
    expect(sectionScrollSteps(0, PERSPECTIVES, false)).toEqual({
      jump: PERSPECTIVES - SECTION_GLIDE_PX,
      glide: PERSPECTIVES,
    });
    // Back up to the summary.
    expect(sectionScrollSteps(PERSPECTIVES, 180, false)).toEqual({
      jump: 180 + SECTION_GLIDE_PX,
      glide: 180,
    });
  });

  it('only glides to a section that near', () => {
    expect(sectionScrollSteps(0, SECTION_GLIDE_PX, false)).toEqual({
      jump: null,
      glide: SECTION_GLIDE_PX,
    });
    expect(sectionScrollSteps(500, 420, false)).toEqual({ jump: null, glide: 420 });
  });

  it('only jumps with reduced motion', () => {
    expect(sectionScrollSteps(0, PERSPECTIVES, true)).toEqual({ jump: PERSPECTIVES, glide: null });
    expect(sectionScrollSteps(0, 40, true)).toEqual({ jump: 40, glide: null });
  });
});

describe('scrollToSection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** The card's scrolling list and a section in it, laid out as a browser would (jsdom does not). */
  function card(o: { scrollTop?: number; sectionAt: number; reduce?: boolean }) {
    const height = 618;
    const content = 13_900;
    const app = document.createElement('div');
    const list = document.createElement('div');
    const section = document.createElement('section');
    app.append(list);
    list.append(section);
    let scrollTop = o.scrollTop ?? 0;
    const moves: Array<{ top: number; smooth: boolean }> = [];
    Object.defineProperties(list, {
      clientHeight: { value: height },
      scrollHeight: { value: content },
      scrollTop: {
        get: () => scrollTop,
        set: (top: number) => {
          scrollTop = top;
          moves.push({ top, smooth: false });
        },
      },
    });
    list.scrollTo = ((options: ScrollToOptions) => {
      moves.push({ top: options.top!, smooth: options.behavior === 'smooth' });
    }) as typeof list.scrollTo;
    // The list starts 156 px down the screen; the section is `sectionAt` px down its content.
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue({ top: 156 } as DOMRect);
    vi.spyOn(section, 'getBoundingClientRect').mockImplementation(
      () => ({ top: 156 + o.sectionAt - scrollTop }) as DOMRect,
    );
    section.scrollIntoView = vi.fn();
    app.scrollTo = vi.fn() as typeof app.scrollTo;
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: !!o.reduce && query === '(prefers-reduced-motion: reduce)',
    }));
    return { app, list, section, moves };
  }

  it('moves only the list: never scrollIntoView, which also slid the app up on a phone', () => {
    const { app, list, section, moves } = card({ sectionAt: PERSPECTIVES });
    scrollToSection(list, section);
    expect(section.scrollIntoView).not.toHaveBeenCalled();
    expect(app.scrollTo).not.toHaveBeenCalled();
    expect(moves).toEqual([
      { top: PERSPECTIVES - SECTION_GLIDE_PX, smooth: false },
      { top: PERSPECTIVES, smooth: true },
    ]);
  });

  it('measures from where the list is scrolled to', () => {
    const { list, section, moves } = card({ scrollTop: 9_000, sectionAt: 900 });
    scrollToSection(list, section);
    expect(moves).toEqual([
      { top: 900 + SECTION_GLIDE_PX, smooth: false },
      { top: 900, smooth: true },
    ]);
  });

  it('stops where the list ends', () => {
    const end = 13_900 - 618;
    const { list, section, moves } = card({ sectionAt: 13_500 });
    scrollToSection(list, section);
    expect(moves).toEqual([
      { top: end - SECTION_GLIDE_PX, smooth: false },
      { top: end, smooth: true },
    ]);
  });

  it('jumps straight there with reduced motion', () => {
    const { list, section, moves } = card({ sectionAt: PERSPECTIVES, reduce: true });
    scrollToSection(list, section);
    expect(moves).toEqual([{ top: PERSPECTIVES, smooth: false }]);
  });
});
