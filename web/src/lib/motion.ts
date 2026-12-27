/** Movement that only decorates is left out for people who ask their device for less of it. */
export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
