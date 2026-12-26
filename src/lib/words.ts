import { lotha } from './words-lotha';
import { nagamese } from './words-nagamese';

export const languages = { en: 'English', nag: 'Nagamese', njh: 'Lotha' };
export type Language = keyof typeof languages;
/** Every label in the app, written in English. */
export type Word = keyof typeof nagamese;

const books: Record<Language, Partial<Record<string, string>>> = { en: {}, nag: nagamese, njh: lotha };

let current: Language = 'en';
export const setLanguage = (language: Language) => void (current = language);

/** Text in the chosen language, or as it came if there is no translation. */
export function translate(text: string, values: Record<string, string | number> = {}) {
  // The server writes plain apostrophes.
  const found = books[current][text.replaceAll("'", '’')] || text;
  return found.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
}

export const t: (word: Word, values?: Record<string, string | number>) => string = translate;

const plan = ([, occasion, name]: string[]) => ({ occasion: translate(occasion), name });

const aboutPlans = [
  'invited you to {title}',
  'is going to {title}',
  'might come to {title}',
  'can’t come to {title}',
  'changed the time or place of {title}',
  'cancelled the plan {title}',
] as const;

/** Notifications are written by the server, in English. */
export function translateNotice(body: string) {
  const emoji = body.match(/^reacted (.+) to your post$/)?.[1];
  if (emoji) return t('reacted {emoji} to your post', { emoji });
  const group = body.match(/^added you to (.+)$/)?.[1];
  if (group) return t('added you to {group}', { group });
  const added = body.match(/^added (.+) for (.+) to the hidden calendar$/);
  if (added) return t('added {occasion} for {name} to the hidden calendar', plan(added));
  const due = body.match(/^reminds you: (.+) is (today|tomorrow|in \d+ days)(?: at (.+))?$/);
  if (due) {
    const [, what, day, time] = due;
    const n = day.match(/\d+/)?.[0];
    const when = n ? t('in {n} days', { n }) : translate(day);
    const party = !time && what.match(/^(.+) for (.+)$/);
    return t('reminds you: {what} is {when}', {
      what: party ? t('{occasion} for {name}', plan(party)) : what,
      when: time ? t('{day} at {time}', { day: when, time }) : when,
    });
  }
  const about = aboutPlans.find((words) => body.replaceAll("'", '’').startsWith(words.replace('{title}', '')));
  if (about) return t(about, { title: body.slice(about.length - '{title}'.length) });
  return translate(body);
}

export const translated = (language: Language) => Object.values(books[language]).filter(Boolean).length;
export const wordCount = Object.keys(nagamese).length;
