import { useEffect, useState } from 'react';

// Hide a floating control while scrolling toward the end of a list; reveal it
// immediately on any upward scroll. Returns `hidden`.
//
// `getScrollEl` resolves the element that actually scrolls; `key` re-runs the
// effect (re-attaching to the new element and revealing) whenever the active
// panel changes.
//
// iOS Safari specifics, all deliberate:
//   - scrollTop is clamped to >= 0. Rubber-banding reports negative values at
//     the top and past-the-end values at the bottom, both of which otherwise
//     produce phantom direction flips.
//   - deltas under 8px are ignored as noise, so a jittery finger doesn't toggle.
//   - the listener is passive and only reads scrollTop inside rAF, never on
//     every scroll event.
//   - it attaches to the panel's scroller, not window — the panels scroll
//     internally, so window never fires.
//
// With `within`, getScrollEl gives a container instead, and whatever scrolls up
// and down inside it counts. For the editor, whose panels swap their scrolling
// element (a PDF, the words, a grid of shapes) without the panel changing.
//
// Under prefers-reduced-motion the hook attaches nothing and always reports
// visible, so the control never moves.
export function useAutoHideOnScroll(getScrollEl, key, { within = false } = {}) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(false); // always reveal when the active panel changes
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const root = getScrollEl?.();
    if (!root) return;
    let el = root;

    let last = Math.max(0, el.scrollTop);
    let ticking = false;

    const onScroll = (e) => {
      if (within && e.target !== el) {
        // Something that only scrolls sideways says nothing about up or down.
        if (e.target.scrollHeight <= e.target.clientHeight + 1) return;
        el = e.target;
        last = Math.max(0, el.scrollTop); // it may have been part-way down already
        return;
      }
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const y = Math.max(0, el.scrollTop);
        if (y <= 24) { setHidden(false); last = y; return; } // always shown near the top
        const dy = y - last;
        if (Math.abs(dy) < 8) return;                        // ignore jitter
        setHidden(dy > 0);                                   // down hides, up reveals
        last = y;
      });
    };

    // Scroll events don't bubble, but a capturing listener on a parent sees them.
    root.addEventListener('scroll', onScroll, { passive: true, capture: within });
    return () => root.removeEventListener('scroll', onScroll, { capture: within });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return hidden;
}
