export type SaveStatus = "idle" | "saving" | "saved" | "retrying";

interface Options {
  /** Sends one answer to the server. Rejects on failure. */
  send: (questionId: string, key: string | null) => Promise<void>;
  /** True when retrying is pointless (time is up, or the attempt was already submitted). */
  isFatal: (err: unknown) => boolean;
  onStatus?: (status: SaveStatus, pending: number) => void;
  onFatal?: (err: unknown) => void;
  /** First retry delay; doubles each time up to maxDelayMs. */
  retryDelayMs?: number;
  maxDelayMs?: number;
}

/**
 * Saves a student's answers without ever losing one. The newest choice per question always wins, one
 * request runs at a time, and a failed save (a dropped signal in a lab, a phone going to sleep) is retried
 * with a growing delay until it lands — while the student keeps answering. `flush()` lets the Submit button
 * wait until everything is safely on the server.
 */
export class AnswerSaver {
  private dirty = new Map<string, string | null>();
  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private delay: number;
  private fatal = false;
  private waiters: Array<(ok: boolean) => void> = [];
  private readonly base: number;
  private readonly max: number;

  constructor(private readonly opts: Options) {
    this.base = opts.retryDelayMs ?? 1500;
    this.max = opts.maxDelayMs ?? 10_000;
    this.delay = this.base;
  }

  /** Record a choice (null clears it) and start saving. */
  set(questionId: string, key: string | null): void {
    if (this.fatal) return;
    this.dirty.set(questionId, key);
    this.kick();
  }

  get pending(): number {
    return this.dirty.size;
  }

  /** Resolves true when everything is saved, false if saving can no longer succeed or `timeoutMs` passes. */
  flush(timeoutMs = 15_000): Promise<boolean> {
    if (this.fatal) return Promise.resolve(false);
    if (this.dirty.size === 0 && !this.running) return Promise.resolve(true);
    this.kick(true);
    return new Promise<boolean>((resolve) => {
      const t = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== done);
        resolve(false);
      }, timeoutMs);
      const done = (ok: boolean) => {
        clearTimeout(t);
        resolve(ok);
      };
      this.waiters.push(done);
    });
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.fatal = true;
    this.settle(false);
  }

  private kick(immediate = false): void {
    if (this.running) return;
    if (this.timer) {
      if (!immediate) return; // a retry is already scheduled
      clearTimeout(this.timer);
      this.timer = null;
    }
    void this.drain();
  }

  private async drain(): Promise<void> {
    this.running = true;
    this.opts.onStatus?.("saving", this.dirty.size);
    while (this.dirty.size > 0 && !this.fatal) {
      const [questionId, key] = this.dirty.entries().next().value as [string, string | null];
      try {
        await this.opts.send(questionId, key);
        // Only forget it if the student has not changed their mind while it was in flight.
        if (this.dirty.get(questionId) === key) this.dirty.delete(questionId);
        this.delay = this.base;
      } catch (err) {
        if (this.opts.isFatal(err)) {
          this.fatal = true;
          this.running = false;
          this.opts.onFatal?.(err);
          this.settle(false);
          return;
        }
        this.running = false;
        this.opts.onStatus?.("retrying", this.dirty.size);
        this.timer = setTimeout(() => {
          this.timer = null;
          void this.drain();
        }, this.delay);
        this.delay = Math.min(this.delay * 2, this.max);
        return;
      }
    }
    this.running = false;
    if (!this.fatal) {
      this.opts.onStatus?.("saved", 0);
      this.settle(true);
    }
  }

  private settle(ok: boolean): void {
    const ws = this.waiters;
    this.waiters = [];
    ws.forEach((w) => w(ok));
  }
}
