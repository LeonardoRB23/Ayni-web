const intFormatter = new Intl.NumberFormat('es-PE', {
  maximumFractionDigits: 0
});

const decFormatterCache = new Map();

function getDecFormatter(maxDecimals = 2, minDecimals = 0) {
  const key = `${minDecimals}:${maxDecimals}`;
  if (!decFormatterCache.has(key)) {
    decFormatterCache.set(
      key,
      new Intl.NumberFormat('es-PE', {
        minimumFractionDigits: minDecimals,
        maximumFractionDigits: maxDecimals
      })
    );
  }
  return decFormatterCache.get(key);
}

export function formatInteger(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return intFormatter.format(Math.round(n));
}

export function formatNumber(value, maxDecimals = 2, minDecimals = 0) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return getDecFormatter(maxDecimals, minDecimals).format(n);
}

export function formatPercent(value, maxDecimals = 1) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return `${getDecFormatter(maxDecimals, 0).format(n)}%`;
}

export function formatSigned(value, unit = '', maxDecimals = 2) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  const formatted = getDecFormatter(maxDecimals, 0).format(Math.abs(n));
  const prefix = n > 0 ? '+' : n < 0 ? '-' : '';
  return unit ? `${prefix}${formatted} ${unit}` : `${prefix}${formatted}`;
}

export function formatUnit(value, unit = '', maxDecimals = 2) {
  const formatted = formatNumber(value, maxDecimals);
  if (formatted === '—') return '—';
  return unit ? `${formatted} ${unit}` : formatted;
}
