import { Subject } from 'src/common/enums/enums';
import type { WcWordClue } from '../word-connect-layout';
import {
  BIOLOGY,
  CHEMISTRY,
  ENGLISH,
  GENERAL_SCIENCE,
  MATHEMATICS,
  PHYSICS,
  type BankEntry,
} from './word-bank-sciences';
import {
  CHRISTIAN_RELIGIOUS_STUDIES,
  CIVIC_EDUCATION,
  ECONOMICS,
  GEOGRAPHY,
  GOVERNMENT,
  HISTORY,
  ISLAMIC_RELIGIOUS_STUDIES,
  LITERATURE_IN_ENGLISH,
} from './word-bank-humanities';
import {
  ACCOUNTING,
  AGRICULTURAL_SCIENCE,
  COMMERCE,
  COMPUTER_STUDIES,
} from './word-bank-business-tech';

// Entries dropped for clue quality (kept out here rather than hand-deleted
// so the reason is visible in review).
const EXCLUDED = new Set<string>([
  'FOOD', 'SEDIMENT', 'SPINAL', 'BANK', 'WRITE', 'AIRWAY', 'ERODE', 'ATOMIC', 'CRITICAL',
]);

function clean(entries: BankEntry[], subject: string): WcWordClue[] {
  const seen = new Set<string>();
  const out: WcWordClue[] = [];
  for (const [word, clue] of entries) {
    // BANK is only excluded for accounting; keep the others global.
    if (EXCLUDED.has(word) && !(word === 'BANK' && subject === 'economics')) continue;
    // Longer than the widest board a puzzle can use (see WC_LIMITS / profiles).
    if (word.length > 11) continue;
    if (seen.has(word)) continue;
    seen.add(word);
    out.push({ word, clue });
  }
  return out;
}

const RAW: Partial<Record<Subject, BankEntry[]>> = {
  [Subject.MATHEMATICS]: MATHEMATICS,
  [Subject.ENGLISH]: ENGLISH,
  [Subject.GENERAL_SCIENCE]: GENERAL_SCIENCE,
  [Subject.PHYSICS]: PHYSICS,
  [Subject.CHEMISTRY]: CHEMISTRY,
  [Subject.BIOLOGY]: BIOLOGY,
  [Subject.HISTORY]: HISTORY,
  [Subject.GEOGRAPHY]: GEOGRAPHY,
  [Subject.GOVERNMENT]: GOVERNMENT,
  [Subject.ECONOMICS]: ECONOMICS,
  [Subject.CIVIC_EDUCATION]: CIVIC_EDUCATION,
  [Subject.LITERATURE_IN_ENGLISH]: LITERATURE_IN_ENGLISH,
  [Subject.CHRISTIAN_RELIGIOUS_STUDIES]: CHRISTIAN_RELIGIOUS_STUDIES,
  [Subject.ISLAMIC_RELIGIOUS_STUDIES]: ISLAMIC_RELIGIOUS_STUDIES,
  [Subject.COMMERCE]: COMMERCE,
  [Subject.ACCOUNTING]: ACCOUNTING,
  [Subject.AGRICULTURAL_SCIENCE]: AGRICULTURAL_SCIENCE,
  [Subject.COMPUTER_STUDIES]: COMPUTER_STUDIES,
};

export const WORD_BANKS: Record<string, WcWordClue[]> = Object.fromEntries(
  Object.entries(RAW).map(([subject, entries]) => [subject, clean(entries as BankEntry[], subject)]),
);

export const WORD_BANK_SUBJECTS = Object.keys(WORD_BANKS);
