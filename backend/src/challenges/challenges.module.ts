import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Challenge } from './entities/challenge.entity';
import { ChallengeQuestion } from './entities/challenge-question.entity';
import { ChallengeEntry } from './entities/challenge-entry.entity';
import { Question } from 'src/questions/entities/question.entity';
import { StudentProfile } from 'src/students/entities/student-profile.entity';
import { User } from 'src/user/entities/user.entity';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { EntitlementsModule } from 'src/entitlements/entitlements.module';
import { ChallengeStore } from './challenge.store';
import { ChallengesService } from './challenges.service';
import { ChallengesAdminService } from './challenges-admin.service';
import { ChallengeLifecycleService } from './challenge-lifecycle.service';
import { ChallengeNotifier } from './challenge-notifier.service';
import { ChallengeQuestionsService } from './challenge-questions.service';
import { ChallengesController } from './challenges.controller';
import { ChallengesAdminController } from './challenges-admin.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Challenge, ChallengeQuestion, ChallengeEntry, Question, StudentProfile, User]),
    NotificationsModule,
    EntitlementsModule,
  ],
  controllers: [ChallengesController, ChallengesAdminController],
  providers: [ChallengeStore, ChallengesService, ChallengesAdminService, ChallengeLifecycleService, ChallengeNotifier, ChallengeQuestionsService],
})
export class ChallengesModule {}
