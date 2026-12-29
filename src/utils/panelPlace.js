// Where a floating panel goes when the screen changes shape under it: a phone
// turned sideways, a window resized.
//
// It used to keep its distance from the left and top, whatever happened, so the
// blue button at the right edge of an upright phone sat in the middle of the
// words once the phone was turned (Howard, 2026-12-29). Now it keeps its
// distance from whichever edges it was nearest.
//
// `home` is where the panel was last put, and the screen it was put on:
// { x, y, w, h, vw, vh }. Every new screen is worked out from home, never from
// the screen before, so turning there and back again returns it exactly, even
// when it had to be squeezed in between.
export function placeFromHome(home, { w, h, vw, vh }, anchorX = 'left') {
  const right = home.x + home.w;
  // Same screen: the corner that stays put when the panel opens or folds.
  if (home.vw === vw && home.vh === vh) return { x: anchorX === 'right' ? right - w : home.x, y: home.y };
  const gapR = home.vw - right, gapB = home.vh - home.y - home.h;
  return {
    x: gapR < home.x ? vw - gapR - w : home.x,
    y: gapB < home.y ? vh - gapB - h : home.y,
  };
}
