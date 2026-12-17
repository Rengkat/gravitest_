import { MigrationInterface, QueryRunner } from 'typeorm';

// Adds the Subject (paper) values needed to mirror the real professional syllabuses: ICAN Skills and
// Case Study, CIBN Chartered, CIS Level 1/2, ICEN, NIM, PCN, MLSCN, NIESV, NIQS and ARCON papers.
//
// Same approach as AddTrcnExamType: find every Postgres enum type that already holds a known Subject
// value and add the new labels. ADD VALUE IF NOT EXISTS makes it safe to re-run.
const SUBJECTS = [
  'public_sector_accounting',
  'corporate_strategic_management_and_ethics',
  'case_study',
  'strategic_bank_management',
  'financial_markets',
  'corporate_finance',
  'fixed_income_analysis',
  'investment_banking',
  'microeconomics',
  'macroeconomics',
  'mathematics_for_economists',
  'intermediate_economic_theory',
  'econometrics',
  'public_finance',
  'monetary_economics',
  'applied_econometrics',
  'development_economics',
  'economic_policy_analysis',
  'business_ethics',
  'functional_management',
  'clinical_pharmacy',
  'pharmaceutics',
  'pharmaceutical_chemistry',
  'pharmacognosy',
  'pharmacy_law_and_ethics',
  'chemical_pathology',
  'haematology',
  'histopathology',
  'feasibility_and_appraisal',
  'compulsory_acquisition',
  'construction_law',
  'procurement_and_tendering',
  'contract_administration',
  'bills_of_quantities',
  'cost_control',
  'building_codes_and_regulations',
  'architectural_design',
  'site_supervision',
];

export class AddProfessionalPaperSubjects1792600000000 implements MigrationInterface {
  name = 'AddProfessionalPaperSubjects1792600000000';

  public async up(q: QueryRunner): Promise<void> {
    const types: { typname: string }[] = await q.query(
      `SELECT t.typname FROM pg_type t
         WHERE t.typtype = 'e'
           AND EXISTS (SELECT 1 FROM pg_enum e WHERE e.enumtypid = t.oid AND e.enumlabel = $1)`,
      ['constitutional_law'], // every Subject enum contains 'constitutional_law'
    );
    for (const { typname } of types) {
      for (const label of SUBJECTS) {
        await q.query(
          `ALTER TYPE "${typname}" ADD VALUE IF NOT EXISTS '${label}'`,
        );
      }
    }
  }

  public async down(): Promise<void> {
    // Postgres cannot drop an enum value; the extra labels are harmless, so down is a no-op.
  }
}
