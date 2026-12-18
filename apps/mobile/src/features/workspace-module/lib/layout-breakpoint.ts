/**
 * Phone vs tablet shell layout (#623 slice 1). No breakpoint exists
 * in mobile today; `app.json` already sets `supportsTablet: true`
 * and the app is portrait-only, so the rail must work in portrait.
 * 768dp is the conventional tablet floor. RTL: the rail sits at
 * the start edge (start/end utilities), never left/right.
 */
export const TABLET_MIN_WIDTH_DP = 768;

export type MobileShellLayout = 'phone' | 'tablet';

export function layoutForWidth(widthDp: number): MobileShellLayout {
  return widthDp >= TABLET_MIN_WIDTH_DP ? 'tablet' : 'phone';
}
