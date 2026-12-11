import { MigrationInterface, QueryRunner } from 'typeorm';

// New professional exams: CIS (stockbroking), Nigerian Law School (Bar Finals), MDCN and the
// medical fellowships (NPMCN / WACS / WACP), COREN — plus the subjects their papers are tagged with.
//
// ExamType and Subject are Postgres enums used by several tables (questions, passages, exam_sessions,
// student_profiles, library_contents, leaderboard entries, ...). Rather than guess each generated
// type name, this finds every enum type that already holds a known value of the right kind and adds
// the new labels to it. ADD VALUE IF NOT EXISTS makes it safe to re-run. Needs Postgres 12+ to run
// inside the migration transaction.
const EXAM_TYPES = ['cis', 'nls', 'mdcn', 'npmcn', 'wacs', 'wacp', 'coren'];
const SUBJECTS = [
  'banking_operations', 'credit_management', 'treasury_and_financial_markets',
  'banking_law_and_regulation', 'bank_risk_management',
  'capital_market_operations', 'portfolio_management', 'securities_regulation', 'investment_analysis',
  'civil_litigation', 'criminal_litigation', 'corporate_law_practice', 'property_law_practice',
  'legal_ethics_and_skills',
  'internal_medicine', 'general_surgery', 'obstetrics_and_gynaecology', 'paediatrics', 'psychiatry',
  'community_medicine',
  'engineering_ethics_and_practice', 'engineering_management',
];

export class AddProfessionalExamTypes1792300000000 implements MigrationInterface {
  name = 'AddProfessionalExamTypes1792300000000';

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
    await this.addAll(q, 'pcn', EXAM_TYPES); // every ExamType enum already contains 'pcn'
    await this.addAll(q, 'constitutional_law', SUBJECTS); // every Subject enum contains 'constitutional_law'
  }

  public async down(): Promise<void> {
    // Postgres cannot drop an enum value; the extra labels are harmless, so down is a no-op.
  }
}
