import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class KarmenSessionIdDto {
  @IsUUID()
  sessionId!: string;
}

export class SubmitKarmenAnswerDto extends KarmenSessionIdDto {
  // The map region the player picked (its key, e.g. "akwa-ibom"). null = the
  // countdown reached zero. The server owns the clock: it works out the time
  // bonus itself and only believes "time's up" if its own clock agrees.
  @IsOptional()
  @IsString()
  @MaxLength(60)
  chosenKey!: string | null;
}

export class AnswerKarmenInterrogationDto extends KarmenSessionIdDto {
  @IsInt()
  @Min(0)
  @Max(9)
  selectedIndex!: number;
}
