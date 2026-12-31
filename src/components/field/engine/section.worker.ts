import { UNKNOWN, sectionPainter, unknownRows, type SectionKind } from "./section";

/*
 * Paints cutaway sections (or strips of their columns) off the page's thread. Each request is
 * answered with the finished pixel buffers, handed over without copying.
 */

type Request = { id: number; kind: SectionKind | "unknown" | "warm"; onshore: boolean; x0: number; x1: number };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Request>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

scope.onmessage = (e) => {
  const { id, kind, onshore, x0, x1 } = e.data;
  if (kind === "warm") {
    // A scrap of each, so the real jobs run on optimised code; nothing is sent back.
    sectionPainter("face", true, 0, 16).step(Infinity);
    unknownRows(new Uint8ClampedArray(UNKNOWN.w * 4 * 2), 0, 2);
    return;
  }
  if (kind === "unknown") {
    const rock = new Uint8ClampedArray(UNKNOWN.w * UNKNOWN.h * 4);
    unknownRows(rock, 0, UNKNOWN.h);
    scope.postMessage({ id, rock }, [rock.buffer]);
    return;
  }
  const p = sectionPainter(kind, onshore, x0, x1);
  p.step(Infinity);
  const { rock, fluids, lith } = p.pixels;
  scope.postMessage({ id, rock, fluids, lith }, [rock.buffer, fluids.buffer, lith.buffer]);
};
