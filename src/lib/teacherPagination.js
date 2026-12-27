/**
 * Parse and validate a user-entered or query-parameter page number against [1, totalPages].
 * Rejects empty strings, negatives, zero, decimals, non-numeric strings, and out-of-range values.
 */
export function parsePageInput(rawValue, totalPages) {
  const safeTotal = Math.max(1, Number.isFinite(Number(totalPages)) ? Math.floor(Number(totalPages)) : 1);
  const trimmed = String(rawValue ?? '').trim();

  if (!trimmed) {
    return {
      valid: false,
      page: 1,
      error: `Enter a page number between 1 and ${safeTotal}.`,
    };
  }

  if (!/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      page: 1,
      error: `Enter a valid whole number between 1 and ${safeTotal}.`,
    };
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > safeTotal) {
    return {
      valid: false,
      page: 1,
      error: `Page must be between 1 and ${safeTotal}.`,
    };
  }

  return {
    valid: true,
    page: parsed,
    error: '',
  };
}

export function resolveInitialPage(rawParam, totalItems, itemsPerPage = 20) {
  const safePerPage = Math.max(1, itemsPerPage);
  const totalPages = Math.max(1, Math.ceil((Number(totalItems) || 0) / safePerPage));
  const parsed = parsePageInput(rawParam, totalPages);
  return parsed.valid ? parsed.page : 1;
}
