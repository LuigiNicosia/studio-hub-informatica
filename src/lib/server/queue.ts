export class BusyError extends Error {}

export class Limiter {
  private active = 0;
  private waiting: (() => void)[] = [];
  private maxActive: number;
  private maxQueued: number;

  constructor(maxActive: number, maxQueued: number) {
    this.maxActive = maxActive;
    this.maxQueued = maxQueued;
  }

  async run<T>(job: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw new Error("Richiesta annullata");
    if (this.active < this.maxActive) this.active++;
    else await this.waitTurn(signal);
    try {
      return await job();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active--;
    }
  }

  private waitTurn(signal?: AbortSignal): Promise<void> {
    if (this.waiting.length >= this.maxQueued) throw new BusyError("Troppe richieste in corso: riprova tra poco.");
    return new Promise((resolve, reject) => {
      const start = () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      };
      const onAbort = () => {
        this.waiting = this.waiting.filter((w) => w !== start);
        reject(new Error("Richiesta annullata"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.waiting.push(start);
    });
  }
}
