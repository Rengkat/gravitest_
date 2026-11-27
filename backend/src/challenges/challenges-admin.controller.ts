import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UserId } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { ChallengesAdminService } from './challenges-admin.service';
import {
  AddQuestionsDto,
  AutoPickRequestDto,
  CancelChallengeDto,
  CreateChallengeDto,
  DisqualifyDto,
  ParticipantsQueryDto,
  PrizeStatusDto,
  QuestionBankQueryDto,
  ReorderQuestionsDto,
  UpdateChallengeDto,
} from './dto/challenge.dto';

@ApiTags('Challenges Admin')
@UseGuards(JwtAuthGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
@Controller('admin/challenges')
export class ChallengesAdminController {
  constructor(private readonly admin: ChallengesAdminService) {}

  @Get()
  @ApiOperation({ summary: 'List challenges (filter by status or title)' })
  list(@Query('status') status?: string, @Query('q') q?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.admin.list({ status, q, page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined });
  }

  @Post()
  @ApiOperation({ summary: 'Create a draft challenge' })
  create(@Body() dto: CreateChallengeDto, @UserId() adminId: string) {
    return this.admin.create(dto, adminId);
  }

  // Static routes first, so they are not read as an :id.
  @Get('question-bank')
  @ApiOperation({ summary: 'Browse the question bank for gradable multiple-choice questions' })
  bank(@Query() q: QuestionBankQueryDto) {
    return this.admin.searchBank(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'A challenge with its questions' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.get(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a challenge (fewer fields can change once it is published)' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateChallengeDto) {
    return this.admin.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a draft' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.remove(id);
  }

  @Post(':id/clone')
  @ApiOperation({ summary: 'Copy a challenge (settings and questions) into a new draft' })
  clone(@Param('id', ParseUUIDPipe) id: string, @UserId() adminId: string) {
    return this.admin.clone(id, adminId);
  }

  @Post(':id/questions')
  @ApiOperation({ summary: 'Add questions from the bank (drafts only)' })
  addQuestions(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddQuestionsDto) {
    return this.admin.addQuestions(id, dto.questionIds);
  }

  @Put(':id/questions/order')
  @ApiOperation({ summary: 'Reorder the questions' })
  reorder(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReorderQuestionsDto) {
    return this.admin.reorder(id, dto.challengeQuestionIds);
  }

  @Delete(':id/questions/:challengeQuestionId')
  @ApiOperation({ summary: 'Remove a question (drafts only)' })
  removeQuestion(@Param('id', ParseUUIDPipe) id: string, @Param('challengeQuestionId', ParseUUIDPipe) cqId: string) {
    return this.admin.removeQuestion(id, cqId);
  }

  @Post(':id/auto-pick')
  @ApiOperation({ summary: 'Pick random matching questions — preview, or apply with apply: true' })
  autoPick(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AutoPickRequestDto) {
    const { apply, ...filters } = dto;
    return this.admin.autoPick(id, filters, !!apply);
  }

  @Post(':id/publish')
  @ApiOperation({ summary: 'Publish: validates everything, freezes the questions, and tells the students' })
  publish(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.publish(id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel a published challenge (participants are notified)' })
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelChallengeDto) {
    return this.admin.cancel(id, dto.reason);
  }

  @Post(':id/finalize')
  @ApiOperation({ summary: 'End a live challenge now and announce the winners' })
  finalize(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.finalizeNow(id);
  }

  @Get(':id/participants')
  @ApiOperation({ summary: 'Everyone who joined, with scores, prizes and contact details' })
  participants(@Param('id', ParseUUIDPipe) id: string, @Query() q: ParticipantsQueryDto) {
    return this.admin.participants(id, q);
  }

  @Post(':id/entries/:entryId/disqualify')
  @ApiOperation({ summary: 'Disqualify an entry (results are re-ranked if the challenge is complete)' })
  disqualify(@Param('id', ParseUUIDPipe) id: string, @Param('entryId', ParseUUIDPipe) entryId: string, @Body() dto: DisqualifyDto) {
    return this.admin.disqualify(id, entryId, dto.reason);
  }

  @Patch(':id/entries/:entryId/prize')
  @ApiOperation({ summary: 'Mark a prize pending / paid / forfeited, with a note' })
  prize(@Param('id', ParseUUIDPipe) id: string, @Param('entryId', ParseUUIDPipe) entryId: string, @Body() dto: PrizeStatusDto) {
    return this.admin.setPrizeStatus(id, entryId, dto.status, dto.note);
  }

  @Get(':id/analytics')
  @ApiOperation({ summary: 'Participation, score spread and the hardest questions' })
  analytics(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.analytics(id);
  }
}
