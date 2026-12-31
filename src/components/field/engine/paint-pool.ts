/*
 * The workers that paint the cutaway rock (section.worker.ts), so painting overlaps with
 * building the scene and compiling shaders instead of holding up the page. Kept apart from
 * the scene code so a page can start them, and let them warm up, before that code has loaded.
 */

export type PaintReply = {
  id: number;
  rock: Uint8ClampedArray<ArrayBuffer>;
  fluids: Uint8ClampedArray<ArrayBuffer>;
  lith: Uint8Array<ArrayBuffer>;
};

let workers: Worker[] | null | undefined;
let nextId = 1;
let turn = 0;
const waiting = new Map<number, (r: PaintReply | null) => void>();

/** The pool, started on first use; null where workers can't run (painting then happens on the page). */
export function paintWorkers(): Worker[] | null {
  if (workers !== undefined) return workers;
  if (typeof Worker === "undefined") return (workers = null);
  // Leave cores for the page and for the GPU's shader compiler.
  const n = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
  const pool: Worker[] = [];
  const fail = () => {
    // A worker that failed to load: everyone waiting paints on the page instead.
    for (const w of pool) w.terminate();
    workers = null;
    for (const done of waiting.values()) done(null);
    waiting.clear();
  };
  try {
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL("./section.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<PaintReply>) => {
        waiting.get(e.data.id)?.(e.data);
        waiting.delete(e.data.id);
      };
      w.onerror = fail;
      pool.push(w);
    }
    workers = pool;
  } catch {
    for (const w of pool) w.terminate();
    workers = null;
  }
  return workers;
}

/** Sends a job to the next worker; resolves with its reply, or null if there are no workers. */
export function askPainter(job: Record<string, unknown>): Promise<PaintReply | null> {
  const pool = paintWorkers();
  if (!pool) return Promise.resolve(null);
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    pool[turn++ % pool.length].postMessage({ ...job, id });
  });
}

/**
 * Start the workers now and have each paint a scrap, so the code is loaded and running at
 * full speed by the time the real sections are asked for.
 */
export function warmPainters() {
  const pool = paintWorkers();
  if (pool) for (const w of pool) w.postMessage({ id: 0, kind: "warm" });
}
