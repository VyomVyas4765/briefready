/** Loads Motion's animation features on demand (see ./motionFeatures.ts). Pass to <LazyMotion features>. */
export const loadMotionFeatures = () => import('./motionFeatures').then((module) => module.default);
