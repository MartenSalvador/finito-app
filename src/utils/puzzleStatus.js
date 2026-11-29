const STATUS_TRANSLATION_KEYS = new Map([
  ['Completo (100% garantizado)', 'statusComplete'],
  ['Completo (Sin piezas faltantes)', 'statusComplete'],
  ['Falta 1 pieza (avisado)', 'statusMissing'],
  ['Nuevo / Sellado', 'statusSealed'],
]);

export function getTranslatedPuzzleStatus(status, t) {
  const translationKey =
    STATUS_TRANSLATION_KEYS.get(status) ||
    (/^Completo(?:\s*\([^)]*\))?$/i.test(status || '') &&
      'statusComplete');
  return translationKey ? t?.[translationKey] || status : status;
}
