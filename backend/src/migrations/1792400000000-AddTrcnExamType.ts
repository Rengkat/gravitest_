import { MigrationInterface, QueryRunner } from 'typeorm';

// New professional exam: TRCN (Teachers Registration Council of Nigeria, Professional Qualifying
// Examination) and the five PQE sections its questions are tagged with.
//
// Same approach as AddProfessionalExamTypes: find every Postgres enum type that already holds a known
// value of the right kind and add the new labels. ADD VALUE IF NOT EXISTS makes it safe to re-run.
const EXAM_TYPES = ['trcn'];
const SUBJECTS = ['pedagogy', 'literacy', 'numeracy', 'ict', 'safeguarding'];

export class AddTrcnExamType1792400000000 implements MigrationInterface {
  name = 'AddTrcnExamType1792400000000';

  private async addAll(q: QueryRunner, probe: string, labels: string[]) {
    const types: { typname: string }[] = await q.query(
      `SELECT t.typname FROM pg_type t
         WHERE t.typtype = 'e'
           AND EXISTS (SELECT 1 FROM pg_enum e WHERE e.enumtypid = t.oid AND e.enumlabel = $1)`,
      [probe],
    );
    for (const { typname } of types) {
      for (const label of labels) {
        await q.query(`ALTER TYPE "${typname}" ADD VALUE IF NOT EXISTS '${label}'`);
      }
    }
  }

  public async up(q: QueryRunner): Promise<void> {
    await this.addAll(q, 'coren', EXAM_TYPES); // every ExamType enum already contains 'coren'
    await this.addAll(q, 'constitutional_law', SUBJECTS); // every Subject enum contains 'constitutional_law'
  }

  public async down(): Promise<void> {
    // Postgres cannot drop an enum value; the extra labels are harmless, so down is a no-op.
  }
}
