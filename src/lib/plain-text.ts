/**
 * Drops control characters, except line breaks and tabs. Text from a model or
 * the web can hold sequences that a terminal would obey, such as to clear it.
 */
export function toPlainText(text: string): string {
  return text.replace(/(?![\n\t])\p{Cc}/gu, '');
}
