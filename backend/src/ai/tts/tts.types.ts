export type TtsProviderId = 'openai' | 'elevenlabs';
export const TTS_PROVIDERS: TtsProviderId[] = ['openai', 'elevenlabs'];

/** Teaching-friendly pace limits per provider (their APIs allow wider, but extremes sound wrong for a lesson). */
export const SPEED_RANGE: Record<TtsProviderId, [number, number]> = {
  openai: [0.5, 1.5],
  elevenlabs: [0.7, 1.2],
};

export interface TtsRequest {
  text: string;
  voiceId: string;
  model: string;
  /** 1 = the voice's natural pace. */
  speed: number;
}

export interface TtsResult {
  audio: Buffer;
  contentType: 'audio/mpeg';
}

export interface TtsProvider {
  readonly id: TtsProviderId;
  /** Used when a voice preset leaves the model blank. Admin-editable per preset, so a new model needs no deploy. */
  readonly defaultModel: string;
  isConfigured(): boolean;
  synthesize(req: TtsRequest): Promise<TtsResult>;
}

export type TtsErrorCode = 'not_configured' | 'provider_error' | 'timeout';

export class TtsError extends Error {
  constructor(
    message: string,
    readonly code: TtsErrorCode,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'TtsError';
  }
}

export const TTS_TIMEOUT_MS = 25_000;

/** fetch with a hard timeout, translating transport failures into TtsError. */
export async function ttsFetch(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TTS_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError')
      throw new TtsError(`${label} timed out`, 'timeout');
    throw new TtsError(
      `${label} request failed: ${(err as Error).message}`,
      'provider_error',
    );
  } finally {
    clearTimeout(timer);
  }
}

/** Reads a failed response into an error whose message is safe to log (never includes the API key). */
export async function ttsFailure(
  res: Response,
  label: string,
): Promise<TtsError> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    /* ignore */
  }
  return new TtsError(
    `${label} returned ${res.status}${detail ? `: ${detail}` : ''}`,
    'provider_error',
    res.status,
  );
}
