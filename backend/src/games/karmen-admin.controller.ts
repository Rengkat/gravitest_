import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { KarmenCase } from './entities/karmen-case.entity';
import { KarmenInterrogationQuestion } from './entities/karmen-interrogation.entity';
import { KarmenRegion } from './entities/karmen-region.entity';
import { KarmenArtifact } from './entities/karmen-artifact.entity';
import { KarmenWitness } from './entities/karmen-witness.entity';
import { KarmenSettingsService } from './karmen-settings.service';
import { KarmenService } from './karmen.service';
import { cleanClueVariants, sanitizeSvg } from './karmen-rules';
import {
  CreateKarmenArtifactDto,
  CreateKarmenCaseDto,
  CreateKarmenInterrogationDto,
  CreateKarmenWitnessDto,
  UpdateKarmenArtifactDto,
  UpdateKarmenCaseDto,
  UpdateKarmenInterrogationDto,
  UpdateKarmenSettingsDto,
  UpdateKarmenWitnessDto,
} from './dto/karmen-admin.dto';

// Admin control of "Where is Madam Koi Koi?": the rules (settings) and ALL the
// content the game draws on (locations, interrogations, artifacts, witnesses)
// are managed here, on top of the seeded prototype content, so nothing about the
// game needs a deploy to change. The map geometry itself is read-only (regions).
@ApiTags('Admin — Where is Madam Koi Koi?')
@ApiBearerAuth()
@Controller('admin/games/karmen')
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class KarmenAdminController {
  constructor(
    @InjectRepository(KarmenCase) private readonly caseRepo: Repository<KarmenCase>,
    @InjectRepository(KarmenInterrogationQuestion) private readonly interrogationRepo: Repository<KarmenInterrogationQuestion>,
    @InjectRepository(KarmenRegion) private readonly regionRepo: Repository<KarmenRegion>,
    @InjectRepository(KarmenArtifact) private readonly artifactRepo: Repository<KarmenArtifact>,
    @InjectRepository(KarmenWitness) private readonly witnessRepo: Repository<KarmenWitness>,
    private readonly settings: KarmenSettingsService,
    private readonly karmen: KarmenService,
  ) {}

  // ── Settings ───────────────────────────────────────────
  @Get('settings')
  @ApiOperation({ summary: 'Current settings (defaults merged in)' })
  getSettings() {
    return this.settings.get();
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update settings (validated as a whole)' })
  updateSettings(@Request() req: any, @Body() dto: UpdateKarmenSettingsDto) {
    return this.settings.update(dto, req.user?.id);
  }

  @Delete('settings')
  @ApiOperation({ summary: 'Reset settings to defaults' })
  resetSettings(@Request() req: any) {
    return this.settings.reset(req.user?.id);
  }

  @Get('readiness')
  @ApiOperation({ summary: 'Can a full game be dealt right now, and what is missing?' })
  async readiness() {
    const [r, interrogations, witnesses, artifacts] = await Promise.all([
      this.karmen.getReadiness(),
      this.interrogationRepo.count({ where: { isActive: true } }),
      this.witnessRepo.count({ where: { isActive: true } }),
      this.artifactRepo.count({ where: { isActive: true } }),
    ]);
    return { ...r, interrogations, witnesses, artifacts };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Real play numbers for this game' })
  stats() {
    return this.karmen.getAdminStats();
  }

  // ── Map regions (read-only: the boundaries) ────────────
  @Get('regions')
  @ApiOperation({ summary: 'Every map region (name, zone, key) and which case uses it' })
  async regions() {
    const [regions, cases] = await Promise.all([this.regionRepo.find({ order: { name: 'ASC' } }), this.caseRepo.find()]);
    const used = new Map(cases.filter((c) => c.regionKey).map((c) => [c.regionKey as string, c]));
    return regions.map((r) => ({
      key: r.key,
      name: r.name,
      zone: r.zone,
      caseId: used.get(r.key)?.id ?? null,
      caseActive: used.get(r.key)?.isActive ?? false,
    }));
  }

  // ── Cases (locations) ──────────────────────────────────
  @Get('cases')
  listCases() {
    return this.caseRepo.find({ order: { name: 'ASC' } });
  }

  @Post('cases')
  async createCase(@Body() dto: CreateKarmenCaseDto) {
    await this.assertCaseLinks(dto.regionKey, dto.wrongAnswers);
    const clueVariants = this.checkVariants(dto.clueVariants) ?? {};
    return this.caseRepo.save(
      this.caseRepo.create({ ...dto, clueVariants, wrongAnswers: dto.wrongAnswers ?? [], isActive: dto.isActive ?? true }),
    );
  }

  @Patch('cases/:id')
  async updateCase(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateKarmenCaseDto) {
    if (dto.regionKey !== undefined || dto.wrongAnswers !== undefined) {
      await this.assertCaseLinks(dto.regionKey, dto.wrongAnswers, id);
    }
    const clueVariants = this.checkVariants(dto.clueVariants);
    await this.caseRepo.update(id, { ...dto, ...(clueVariants !== undefined ? { clueVariants } : {}) });
    return this.caseRepo.findOne({ where: { id } });
  }

  /** Cleaned variants (or undefined when not submitted); bad input is a 400 with every problem listed. */
  private checkVariants(raw: unknown) {
    if (raw === undefined) return undefined;
    const { value, errors } = cleanClueVariants(raw);
    if (errors.length) throw new BadRequestException(errors);
    return value;
  }

  @Delete('cases/:id')
  async removeCase(@Param('id', ParseUUIDPipe) id: string) {
    await this.caseRepo.delete(id);
    return { message: 'Case removed' };
  }

  /** A case must point at a real map region that no other case uses, and its decoys must be real region names. */
  private async assertCaseLinks(regionKey: string | undefined, wrong: string[] | undefined, selfId?: string) {
    if (regionKey !== undefined) {
      const region = await this.regionRepo.findOne({ where: { key: regionKey } });
      if (!region) throw new BadRequestException(`"${regionKey}" is not a region on the map.`);
      const clash = await this.caseRepo.findOne({ where: { regionKey } });
      if (clash && clash.id !== selfId) throw new BadRequestException(`${region.name} already has a case.`);
    }
    if (wrong?.length) {
      const names = new Set((await this.regionRepo.find({ select: ['name'] })).map((r) => r.name.toLowerCase()));
      const unknown = wrong.filter((n) => !names.has(n.trim().toLowerCase()));
      if (unknown.length) throw new BadRequestException(`Not on the map: ${unknown.join(', ')}.`);
    }
  }

  // ── Interrogation questions ────────────────────────────
  @Get('interrogations')
  listInterrogations() {
    return this.interrogationRepo.find({ order: { createdAt: 'DESC' } });
  }

  @Post('interrogations')
  createInterrogation(@Body() dto: CreateKarmenInterrogationDto) {
    this.assertSvg(dto.witnessSvg);
    return this.interrogationRepo.save(
      this.interrogationRepo.create({ ...dto, isActive: dto.isActive ?? true }),
    );
  }

  @Patch('interrogations/:id')
  async updateInterrogation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateKarmenInterrogationDto,
  ) {
    this.assertSvg(dto.witnessSvg);
    await this.interrogationRepo.update(id, dto);
    return this.interrogationRepo.findOne({ where: { id } });
  }

  @Delete('interrogations/:id')
  async removeInterrogation(@Param('id', ParseUUIDPipe) id: string) {
    await this.interrogationRepo.delete(id);
    return { message: 'Interrogation question removed' };
  }

  // ── Artifacts ──────────────────────────────────────────
  @Get('artifacts')
  listArtifacts() {
    return this.artifactRepo.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
  }

  @Post('artifacts')
  createArtifact(@Body() dto: CreateKarmenArtifactDto) {
    this.assertSvg(dto.iconSvg);
    return this.artifactRepo.save(this.artifactRepo.create({ ...dto, isActive: dto.isActive ?? true }));
  }

  @Patch('artifacts/:id')
  async updateArtifact(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateKarmenArtifactDto) {
    this.assertSvg(dto.iconSvg);
    await this.artifactRepo.update(id, dto);
    return this.artifactRepo.findOne({ where: { id } });
  }

  @Delete('artifacts/:id')
  async removeArtifact(@Param('id', ParseUUIDPipe) id: string) {
    await this.artifactRepo.delete(id);
    return { message: 'Artifact removed' };
  }

  // ── Witnesses ──────────────────────────────────────────
  @Get('witnesses')
  listWitnesses() {
    return this.witnessRepo.find({ order: { sortOrder: 'ASC', label: 'ASC' } });
  }

  @Post('witnesses')
  createWitness(@Body() dto: CreateKarmenWitnessDto) {
    this.assertSvg(dto.avatarSvg);
    return this.witnessRepo.save(this.witnessRepo.create({ ...dto, isActive: dto.isActive ?? true }));
  }

  @Patch('witnesses/:id')
  async updateWitness(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateKarmenWitnessDto) {
    this.assertSvg(dto.avatarSvg);
    await this.witnessRepo.update(id, dto);
    return this.witnessRepo.findOne({ where: { id } });
  }

  @Delete('witnesses/:id')
  async removeWitness(@Param('id', ParseUUIDPipe) id: string) {
    await this.witnessRepo.delete(id);
    return { message: 'Witness removed' };
  }

  /** Avatars/icons are rendered as markup: refuse anything that could run code. */
  private assertSvg(svg: string | null | undefined) {
    if (svg && !sanitizeSvg(svg)) {
      throw new BadRequestException('That SVG is not allowed: use a plain <svg> with no scripts, event handlers or external links.');
    }
  }
}
