export interface EssayPart {
  /** Permanent identifier, assigned server-side (see assignPartIds). Never derived from position or label. */
  id?: string;
  label: string;
  text?: string | null;
  imageUrl?: string | null;
  table?: string[][] | null;
  maxScore?: number | null;
  /** This part's own worked solution / mark scheme. Optional: when absent it is cut from the question's mark scheme by label. */
  modelAnswer?: string | null;
  children?: EssayPart[];
}
