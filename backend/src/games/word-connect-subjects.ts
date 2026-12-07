import { Subject } from 'src/common/enums/enums';

// Word Connect plays on the app's REAL subjects (the `Subject` enum used by
// the CBT engine, library, Scholar game, etc.) — not a private list of
// invented ones. This file only adds the cosmetic bits the game needs per
// subject (emoji + accent colour). Any `Subject` an admin creates a puzzle
// for works even without an entry here; it just falls back to a book emoji.

export interface WordConnectSubjectMeta {
  name: string;
  icon: string;
  color: string;
}

const META: Partial<Record<Subject, WordConnectSubjectMeta>> = {
  [Subject.MATHEMATICS]: { name: 'Mathematics', icon: '➕', color: '#7eb8e8' },
  [Subject.FURTHER_MATHEMATICS]: { name: 'Further Mathematics', icon: '📐', color: '#8fb4f0' },
  [Subject.ENGLISH]: { name: 'English', icon: '📖', color: '#f7c59f' },
  [Subject.GENERAL_SCIENCE]: { name: 'General Science', icon: '🔬', color: '#7ecba1' },
  [Subject.BASIC_SCIENCE]: { name: 'Basic Science', icon: '🔭', color: '#86d4b0' },
  [Subject.HISTORY]: { name: 'History', icon: '🏛', color: '#ef8c8c' },
  [Subject.GEOGRAPHY]: { name: 'Geography', icon: '🌍', color: '#c49fee' },
  [Subject.COMPUTER_STUDIES]: { name: 'Computer Studies', icon: '💻', color: '#ffd166' },
  [Subject.PHYSICS]: { name: 'Physics', icon: '⚡', color: '#6ec6ff' },
  [Subject.CHEMISTRY]: { name: 'Chemistry', icon: '🧪', color: '#9be37a' },
  [Subject.BIOLOGY]: { name: 'Biology', icon: '🧬', color: '#5fdcae' },
  [Subject.ECONOMICS]: { name: 'Economics', icon: '📈', color: '#f2b36b' },
  [Subject.GOVERNMENT]: { name: 'Government', icon: '🗳', color: '#e57fa0' },
  [Subject.COMMERCE]: { name: 'Commerce', icon: '🛒', color: '#ffb454' },
  [Subject.ACCOUNTING]: { name: 'Accounting', icon: '🧾', color: '#8fd3c8' },
  [Subject.LITERATURE_IN_ENGLISH]: { name: 'Literature in English', icon: '🎭', color: '#d9a3e8' },
  [Subject.AGRICULTURAL_SCIENCE]: { name: 'Agricultural Science', icon: '🌾', color: '#b5d96a' },
  [Subject.CIVIC_EDUCATION]: { name: 'Civic Education', icon: '🤝', color: '#7fb2f0' },
  [Subject.SOCIAL_STUDIES]: { name: 'Social Studies', icon: '🏘', color: '#f5a3a3' },
  [Subject.CHRISTIAN_RELIGIOUS_STUDIES]: { name: 'Christian Religious Studies', icon: '✝️', color: '#f0d98a' },
  [Subject.ISLAMIC_RELIGIOUS_STUDIES]: { name: 'Islamic Religious Studies', icon: '🕌', color: '#86d6a5' },
};

const DEFAULT_ICON = '📚';
const DEFAULT_COLOR = '#d6b98c';

const APP_SUBJECTS = new Set<string>(Object.values(Subject));

/** True when the key is one of the app's real subjects. */
export function isAppSubject(key: string): key is Subject {
  return APP_SUBJECTS.has(key);
}

function titleCase(key: string): string {
  return key
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function wordConnectSubjectMeta(key: string): WordConnectSubjectMeta {
  const hit = META[key as Subject];
  if (hit) return hit;
  return { name: titleCase(key), icon: DEFAULT_ICON, color: DEFAULT_COLOR };
}

// Keys the first prototype used before the game was moved onto the app's
// real subjects. Kept so old DB rows / old sessions can be remapped (see
// the AddWordConnectOverhaul migration and the seeder).
export const LEGACY_SUBJECT_KEY_MAP: Record<string, Subject> = {
  math: Subject.MATHEMATICS,
  science: Subject.GENERAL_SCIENCE,
  english: Subject.ENGLISH,
  history: Subject.HISTORY,
  geo: Subject.GEOGRAPHY,
  tech: Subject.COMPUTER_STUDIES,
};
