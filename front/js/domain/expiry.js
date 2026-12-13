export function computeExpiry(buyingDateStr, lifetimeDays) {
  if (!buyingDateStr || lifetimeDays === null) return null;
  const base = new Date(buyingDateStr + 'T00:00:00Z');
  if (isNaN(base.getTime())) return null;
  return new Date(base.getTime() + lifetimeDays * 86400000);
}

export function expiryStatus(expiryDate, now) {
  if (!expiryDate) return 'na';
  const diff = expiryDate.getTime() - (now ? now.getTime() : Date.now());
  return diff < 0 ? 'expired' : diff <= 30 * 86400000 ? 'soon' : 'ok';
}
