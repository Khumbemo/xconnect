import type { Word } from './words';

// Only words found in a published source are here:
// G. E. Marrison (1967), The Classification of the Naga Languages of North-East India,
// digitised at https://github.com/lexibank/marrisonnaga (CC BY 4.0).
// The app shows English for the rest. Copy a label from words-nagamese.ts to add it.
export const lotha: Partial<Record<Word, string>> = {
  Friends: 'Okamo', // friend
  You: 'Nino', // you
  Language: 'Oyi', // language, word, news
  Name: 'Omyang', // name
  Send: 'Wotok', // to send
  Find: 'Yan', // to look for
  No: 'Mak', // no
  'just now': 'nthanga', // now
};
