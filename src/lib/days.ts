import { t } from './words';

/** '2027-01-03': a day without a time, so it is the same day everywhere. */
export const dayKey = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** The start of that day on this phone. */
export const dateOf = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const longDay = (key: string) => dateOf(key).toLocaleDateString([], { day: 'numeric', month: 'long' });

/** The next time a birthday comes round. 29 February falls back to the 28th. */
export function nextBirthday(birthday: string) {
  const [, month, day] = birthday.split('-').map(Number);
  const now = new Date();
  const inYear = (year: number) => {
    const date = new Date(year, month - 1, day);
    return dayKey(date.getMonth() === month - 1 ? date : new Date(year, month, 0));
  };
  const next = inYear(now.getFullYear());
  return next < dayKey(now) ? inYear(now.getFullYear() + 1) : next;
}

export function daysLeft(key: string) {
  const days = Math.round((dateOf(key).getTime() - dateOf(dayKey(new Date())).getTime()) / 86400000);
  return days < 1 ? t('today') : days === 1 ? t('tomorrow') : t('in {n} days', { n: days });
}
