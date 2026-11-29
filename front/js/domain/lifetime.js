export function parseLifetimeToDays(val) {
  if (typeof val === 'number') return val === 0 ? null : Math.round(val * 365);
  if (!val || typeof val !== 'string') return null;
  const s = val.trim().toLowerCase();
  if (s === 'illimité' || s === 'illimite') return null;
  const nlMatch = s.match(/^(\d+(?:\.\d+)?)\s*(year|month|week|day)s?$/);
  if (nlMatch) {
    const n = parseFloat(nlMatch[1]);
    switch (nlMatch[2]) {
      case 'year': return Math.round(n * 365);
      case 'month': return Math.round(n * 30.4375);
      case 'week': return Math.round(n * 7);
      case 'day': return Math.round(n);
    }
  }
  const isoMatch = s.match(/^p(?:(\d+(?:\.\d+)?)y)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)d)?$/i);
  if (isoMatch && (isoMatch[1] || isoMatch[2] || isoMatch[3])) {
    return Math.round(
      parseFloat(isoMatch[1] || 0) * 365 +
      parseFloat(isoMatch[2] || 0) * 30.4375 +
      parseFloat(isoMatch[3] || 0)
    );
  }
  const num = Number(val);
  if (!isNaN(num) && num > 0) return Math.round(num * 365);
  return null;
}

export function formatLifetime(val) {
  if (typeof val === 'number') {
    if (val === 0) return 'illimité';
    return val + (val <= 1 ? ' année' : ' années');
  }
  return val || '—';
}
