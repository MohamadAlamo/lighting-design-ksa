/** "18:30" → "6:30 PM" (English) or "6:30 مساءً" (Arabic). */
export const time12 = (hhmm: string, lang: string) => {
  const h = Number(hhmm.slice(0, 2)), m = hhmm.slice(3, 5);
  const am = h < 12;
  return `${h % 12 || 12}:${m} ${lang === 'ar' ? (am ? 'صباحاً' : 'مساءً') : am ? 'AM' : 'PM'}`;
};
