"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { readStore, useLocalStore, writeStore } from "@/lib/localStore";
import { engKey, type EngTool } from "@/lib/sync/keys";

export type { EngTool };

/*
 * Saved inputs for the engineering tools. Each tool keeps one object in the browser store,
 * one entry per input, and the account sync copies it to the signed-in user's account, so a
 * tool opens exactly as it was left, on any device.
 */

/** When the inputs last changed (ms since epoch), kept alongside them. */
const AT = "_at";

type Saved = Record<string, unknown>;
const EMPTY: Saved = {};

const isRecord = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The stored value if it still has the shape of the default, else the default. Objects are laid
 * over their default, so an input added in a later version starts at its default value.
 */
function coerce<T>(stored: unknown, init: T): T {
  if (stored === undefined) return init;
  if (init === null) return stored as T;
  if (Array.isArray(init)) return (Array.isArray(stored) ? stored : init) as T;
  if (typeof stored !== typeof init) return init;
  if (typeof init === "number") return (Number.isFinite(stored) ? stored : init) as T;
  if (isRecord(init)) return (isRecord(stored) ? { ...init, ...stored } : init) as T;
  return stored as T;
}

/**
 * Like `useState`, but the value is saved under `tool` and comes back on the next visit.
 * `initial` is read once, on the first render.
 */
export function useSaved<T>(tool: EngTool, field: string, initial: T) {
  const [init] = useState(initial);
  const [obj, setObj] = useLocalStore<Saved>(engKey(tool), EMPTY);
  const stored = isRecord(obj) ? obj[field] : undefined;
  const value = useMemo(() => coerce(stored, init), [stored, init]);
  const set = useCallback(
    (next: T | ((prev: T) => T)) =>
      setObj((prev) => {
        const p = isRecord(prev) ? prev : {};
        const cur = coerce(p[field], init);
        const v = typeof next === "function" ? (next as (prev: T) => T)(cur) : next;
        return { ...p, [field]: v, [AT]: Date.now() };
      }),
    [setObj, field, init],
  );
  return [value, set] as const;
}

/** When the tool's inputs were last saved, or null while they are the defaults. */
export function useSavedAt(tool: EngTool): number | null {
  const [obj] = useLocalStore<Saved>(engKey(tool), EMPTY);
  const at = isRecord(obj) ? obj[AT] : undefined;
  return typeof at === "number" ? at : null;
}

/** Mark the tool as changed now, for inputs a tool keeps under a key of its own. */
export function touchSaved(tool: EngTool) {
  const o = readStore(engKey(tool));
  writeStore(engKey(tool), { ...(isRecord(o) ? o : {}), [AT]: Date.now() }, "user");
}

const resetters = new Map<EngTool, Set<() => void>>();

/** Run `fn` when the tool is reset, for inputs it keeps under a key of its own. Pass a stable `fn`. */
export function useOnReset(tool: EngTool, fn: () => void) {
  useEffect(() => {
    let set = resetters.get(tool);
    if (!set) resetters.set(tool, (set = new Set()));
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }, [tool, fn]);
}

/** Back to the defaults, here and in the account. */
export function resetSaved(tool: EngTool) {
  resetters.get(tool)?.forEach((f) => f());
  writeStore(engKey(tool), {}, "user");
}
