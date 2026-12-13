export function formatDate(date) {
  if (!date || isNaN(date.getTime())) return null;
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

/** Extract the 4-digit year string from a YYYY-MM-DD string. */
export function yearOf(dateStr) {
  return dateStr ? dateStr.slice(0, 4) : null;
}

/** Today's year as integer (local time). */
export function thisYear() {
  return new Date().getFullYear();
}
