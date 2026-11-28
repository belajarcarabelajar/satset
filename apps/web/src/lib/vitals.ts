import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';

/**
 * Register Core Web Vitals observers (CLS, FCP, INP, LCP, TTFB).
 *
 * Metrics are collected in all environments but only logged to the
 * console in development mode to aid performance debugging.
 * In production, the callbacks are still registered so that external
 * analytics (e.g., RUM) can be wired in later.
 */
export function setupWebVitals() {
  const logMetric = (metric: Metric) => {
    if (import.meta.env.DEV) {
      console.log('[Web Vitals]', metric.name, metric.value, metric.rating);
    }
  };

  onCLS(logMetric);
  onFCP(logMetric);
  onINP(logMetric);
  onLCP(logMetric);
  onTTFB(logMetric);
}
