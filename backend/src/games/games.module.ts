import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GamesService } from './games.service';
import { GamesController } from './games.controller';
import { ScholarAdminController } from './scholar-admin.controller';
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
import { KarmenSettingsService } from './karmen-settings.service';
import { KarmenSettingsEntity } from './entities/karmen-settings.entity';
import { KarmenRegion } from './entities/karmen-region.entity';
import { KarmenArtifact } from './entities/karmen-artifact.entity';
import { KarmenWitness } from './entities/karmen-witness.entity';
import { WordConnectPuzzle } from './entities/word-connect-puzzle.entity';
import { WordConnectSession } from './entities/word-connect-session.entity';
import { WordConnectService } from './word-connect.service';
import { WordConnectController } from './word-connect.controller';
import { WordConnectAdminController } from './word-connect-admin.controller';
import { WordConnectSeedService } from './seed/word-connect-seed.service';
import { GameSetting } from './entities/game-setting.entity';
import { GameSettingsService } from './game-settings.service';
import { AlgebraHeistEquation } from './entities/algebra-heist-equation.entity';
import { AlgebraHeistSession } from './entities/algebra-heist-session.entity';
import { AlgebraHeistService } from './algebra-heist.service';
import { AlgebraHeistController } from './algebra-heist.controller';
import { AlgebraHeistAdminService } from './algebra-heist-admin.service';
import { AlgebraHeistAdminController } from './algebra-heist-admin.controller';
import { AlgebraHeistSettingsService } from './algebra-heist-settings.service';
import { AlgebraHeistSeedService } from './seed/algebra-heist-seed.service';
import { GamesStatsService } from './games-stats.service';
import { GamesOverviewController } from './games-overview.controller';
import { WordConnectAdminService } from './word-connect-admin.service';
import { QuestionsModule } from 'src/questions/questions.module';
import { StudentsModule } from 'src/students/students.module';
import { SubscriptionsModule } from 'src/subscriptions/subscriptions.module';

@Module({
  controllers: [
    GamesController,
    ScholarAdminController,
    KarmenController,
    KarmenAdminController,
    WordConnectController,
    WordConnectAdminController,
    GamesOverviewController,
    AlgebraHeistController,
    AlgebraHeistAdminController,
  ],
  providers: [
    GamesService,
    ScholarSettingsService,
    KarmenService,
    KarmenSettingsService,
    KarmenSeedService,
    WordConnectService,
    WordConnectSeedService,
    WordConnectAdminService,
    GameSettingsService,
    GamesStatsService,
    AlgebraHeistService,
    AlgebraHeistAdminService,
    AlgebraHeistSettingsService,
    AlgebraHeistSeedService,
  ],
  imports: [
    TypeOrmModule.forFeature([
      GameSession,
      ScholarSettingsEntity,
      KarmenCase,
      KarmenInterrogationQuestion,
      KarmenSession,
      KarmenSettingsEntity,
      KarmenRegion,
      KarmenArtifact,
      KarmenWitness,
      WordConnectPuzzle,
      WordConnectSession,
      GameSetting,
      AlgebraHeistEquation,
      AlgebraHeistSession,
    ]),
    QuestionsModule,
    StudentsModule,
    SubscriptionsModule,
  ],
  exports: [GamesService, KarmenService, WordConnectService, GameSettingsService, AlgebraHeistService],
})
export class GamesModule {}
