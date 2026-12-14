/**
 * Side-effect CSS import (`import '../../global.css'` in the root layout).
 * Expo ships the same declaration in `expo/types/global.d.ts`, but tsc
 * never loads it because nothing in this app imports 'expo' itself.
 */
declare module "*.css";
