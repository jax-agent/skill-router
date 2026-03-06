/**
 * Shared text utilities used by both indexer and router.
 * Kept in a separate module to avoid circular dependencies.
 */

/**
 * Simple rule-based stemmer. No external dependencies.
 * Applies rules in order; first match wins.
 */
export function stem(word: string): string {
  // Rule 1: ends in "ing" and length > 6 → strip "ing"
  if (word.endsWith('ing') && word.length > 6) {
    return word.slice(0, -3);
  }
  // Rule 2: ends in "tion" and length > 6 → strip "tion", add "t"
  if (word.endsWith('tion') && word.length > 6) {
    return word.slice(0, -4) + 't';
  }
  // Rule 3: ends in "ies" and length > 4 → replace with "y"
  if (word.endsWith('ies') && word.length > 4) {
    return word.slice(0, -3) + 'y';
  }
  // Rule 4: ends in "es" and length > 4 → strip "es"
  if (word.endsWith('es') && word.length > 4) {
    return word.slice(0, -2);
  }
  // Rule 5: ends in "ed" and length > 4 → strip "ed"
  if (word.endsWith('ed') && word.length > 4) {
    return word.slice(0, -2);
  }
  // Rule 6: ends in "er" and length > 4 → strip "er"
  if (word.endsWith('er') && word.length > 4) {
    return word.slice(0, -2);
  }
  // Rule 7: ends in "s" and length > 3 and doesn't end in "ss" → strip "s"
  if (word.endsWith('s') && word.length > 3 && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  return word;
}
