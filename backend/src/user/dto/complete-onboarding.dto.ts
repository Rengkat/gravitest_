import { IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from 'src/common/enums/enums';

/** The two self-service learner tracks a user can pick while finishing onboarding. */
export const ONBOARDING_ACCOUNT_TYPES = [
  UserRole.STUDENT,
  UserRole.PROFESSIONAL_STUDENT,
] as const;

export type OnboardingAccountType = (typeof ONBOARDING_ACCOUNT_TYPES)[number];

export class CompleteOnboardingDto {
  @ApiPropertyOptional({
    enum: ONBOARDING_ACCOUNT_TYPES,
    description:
      'Learner track chosen in /complete-registration. Needed for social-login sign-ups, which ' +
      'start as "student" because the provider never asks. Ignored once the user is onboarded.',
  })
  @IsOptional()
  @IsIn(ONBOARDING_ACCOUNT_TYPES)
  accountType?: OnboardingAccountType;
}
