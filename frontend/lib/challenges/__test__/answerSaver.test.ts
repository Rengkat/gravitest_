import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerSaver } from "../answerSaver";

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("AnswerSaver", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = (send: (q: string, k: string | null) => Promise<void>, extra: object = {}) => {
    const statuses: string[] = [];
    const onFatal = vi.fn();
    const saver = new AnswerSaver({ send, isFatal: (e: any) => e?.fatal === true, onStatus: (s) => statuses.push(s), onFatal, retryDelayMs: 1000, ...extra });
    return { saver, statuses, onFatal };
  };

  it("saves each answer and reports saved", async () => {
    const send = vi.fn(async () => {});
    const { saver, statuses } = make(send);
    saver.set("q1", "A");
    saver.set("q2", "B");
    await flush();
    expect(send.mock.calls).toEqual([["q1", "A"], ["q2", "B"]]);
    expect(saver.pending).toBe(0);
    expect(statuses[statuses.length - 1]).toBe("saved");
  });

  it("when the student changes their mind mid-save, the newest choice is what ends up on the server", async () => {
    const first = deferred();
    const send = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const { saver } = make(send);
    saver.set("q1", "A"); // in flight
    saver.set("q1", "C"); // changed their mind before A landed
    first.resolve();
    await flush();
    expect(send.mock.calls).toEqual([["q1", "A"], ["q1", "C"]]);
    expect(saver.pending).toBe(0);
  });

  it("keeps an answer through a bad connection and retries with a growing delay until it lands", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const { saver, statuses } = make(send);
    saver.set("q1", "A");
    await flush();
    expect(statuses).toContain("retrying");
    expect(saver.pending).toBe(1); // not lost

    vi.advanceTimersByTime(1000); // first retry
    await flush();
    expect(send).toHaveBeenCalledTimes(2);
    expect(saver.pending).toBe(1);

    vi.advanceTimersByTime(1999); // the second wait is 2s, not 1s
    await flush();
    expect(send).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
    expect(saver.pending).toBe(0);
    expect(statuses[statuses.length - 1]).toBe("saved");
  });

  it("accepts new answers while a retry is waiting, and sends them all", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const { saver } = make(send);
    saver.set("q1", "A");
    await flush();
    saver.set("q2", "B");
    saver.set("q3", null);
    vi.advanceTimersByTime(1000);
    await flush();
    expect(send.mock.calls.map((c) => c[0])).toEqual(["q1", "q1", "q2", "q3"]);
    expect(saver.pending).toBe(0);
  });

  it("stops for good when time is up, tells the screen, and refuses later answers", async () => {
    const send = vi.fn().mockRejectedValue({ fatal: true });
    const { saver, onFatal } = make(send);
    saver.set("q1", "A");
    await flush();
    expect(onFatal).toHaveBeenCalledTimes(1);
    saver.set("q2", "B");
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(await saver.flush()).toBe(false);
  });

  it("flush resolves true at once when there is nothing to save", async () => {
    const { saver } = make(vi.fn(async () => {}));
    expect(await saver.flush()).toBe(true);
  });

  it("flush waits for everything to be saved — even through a retry — before Submit goes ahead", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const { saver } = make(send);
    saver.set("q1", "A");
    await flush();
    const done = saver.flush(); // Submit pressed while a retry is pending: it retries immediately
    await flush();
    expect(await done).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("flush gives up after its timeout rather than hanging Submit forever", async () => {
    const send = vi.fn().mockRejectedValue(new Error("still offline"));
    const { saver } = make(send);
    saver.set("q1", "A");
    await flush();
    const done = saver.flush(5000);
    await flush();
    vi.advanceTimersByTime(5001);
    expect(await done).toBe(false);
  });
});
