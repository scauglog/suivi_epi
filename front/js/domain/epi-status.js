import { thisYear } from './dates.js';

export function computeEpiStatus(checks, now) {
  if (!checks || checks.length === 0) return 'none';
  const year = now ? now.getFullYear() : thisYear();
  const hasThisYear = checks.some(function (c) {
    return c.date && new Date(c.date).getFullYear() === year;
  });
  return hasThisYear ? 'done' : 'missing';
}
