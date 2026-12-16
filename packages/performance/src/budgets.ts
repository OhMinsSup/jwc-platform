/** Google Core Web Vitals "Good" 기준 (ADR-0016). */
export const GOOD_BUDGETS = { LCP: 2500, INP: 200, CLS: 0.1 } as const;

export const VITALS = ["LCP", "INP", "CLS", "TTFB"] as const;
export type VitalName = (typeof VITALS)[number];
