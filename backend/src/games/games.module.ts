import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GamesService } from './games.service';
import { GamesController } from './games.controller';
import { ScholarAdminController } from './scholar-admin.controller';
import { GamesAdminController } from './games-admin.controller';
import { KarmenSettingsService } from './karmen-settings.service';
import { KarmenSettingsEntity } from './entities/karmen-settings.entity';
import { KarmenRegion } from './entities/karmen-region.entity';
import { KarmenArtifact } from './entities/karmen-artifact.entity';
import { KarmenWitness } from './entities/karmen-witness.entity';
import { ScholarSettingsService } from './scholar-settings.service';
import { ScholarSettingsEntity } from './entities/scholar-settings.entity';
import { GameSession } from './entities/game-session.entity';
import { KarmenCase } from './entities/karmen-case.entity';
import { KarmenInterrogationQuestion } from './entities/karmen-interrogation.entity';
import { KarmenSession } from './entities/karmen-session.entity';
import { KarmenService } from './karmen.service';
import { KarmenController } from './karmen.controller';
import { KarmenAdminController } from './karmen-admin.controller';
import { KarmenSeedService } from './seed/karmen-seed.service';
import { WordConnectPuzzle } from './entities/word-connect-puzzle.entity';
import { WordConnectSession } from './entities/word-connect-session.entity';
import { WordConnectService } from './word-connect.service';
import { WordConnectController } from './word-connect.controller';
import { WordConnectAdminController } from './word-connect-admin.controller';
import { WordConnectSeedService } from './seed/word-connect-seed.service';
import { QuestionsModule } from 'src/questions/questions.module';
import { StudentsModule } from 'src/students/students.module';
import { SubscriptionsModule } from 'src/subscriptions/subscriptions.module';

@Module({
  controllers: [
    GamesController,
    ScholarAdminController,
    GamesAdminController,
    KarmenController,
    KarmenAdminController,
    WordConnectController,
    WordConnectAdminController,
  ],
  providers: [
    GamesService,
    ScholarSettingsService,
    KarmenSettingsService,
    KarmenService,
    KarmenSeedService,
    WordConnectService,
    WordConnectSeedService,
  ],
  imports: [
    TypeOrmModule.forFeature([
      GameSession,
      ScholarSettingsEntity,
      KarmenSettingsEntity,
      KarmenRegion,
      KarmenArtifact,
      KarmenWitness,
      KarmenCase,
      KarmenInterrogationQuestion,
      KarmenSession,
      WordConnectPuzzle,
      WordConnectSession,
    ]),
    QuestionsModule,
    StudentsModule,
    SubscriptionsModule,
  ],
  exports: [GamesService, KarmenService, WordConnectService],
})
export class GamesModule {}
