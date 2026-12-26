"use client";

import { useCallback, useSyncExternalStore } from "react";

/*
 * Tiny localStorage-backed store for per-browser conveniences (saved reports, plotter data).
 * Server render and hydration use the fallback; the stored value arrives right after
 * hydration via useSyncExternalStore, so there is no hydration mismatch.
 * Pass a module-level constant as `fallback` so its identity is stable.
 */

const cache = new Map<string, { value: unknown }>();
const listeners = new Map<string, Set<() => void>>();
/** Notified of every local write made through this module, with the key and its origin. */
const writeListeners = new Set<(key: string, origin: WriteOrigin) => void>();

/** "user" = changed by the app; "sync" = written by account sync (must not be pushed back). */
export type WriteOrigin = "user" | "sync";

function emit(key: string, origin: WriteOrigin = "user") {
  listeners.get(key)?.forEach((l) => l());
  writeListeners.forEach((l) => l(key, origin));
}

function read<T>(key: string, fallback: T): T {
  // `undefined` in the cache means "nothing stored", so each caller gets its own fallback.
  const hit = cache.get(key);
  if (hit) return hit.value === undefined ? fallback : (hit.value as T);
  let value: unknown = undefined;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) value = JSON.parse(raw);
  } catch {
    /* storage unavailable or corrupt: fall back */
  }
  cache.set(key, { value });
  return value === undefined ? fallback : (value as T);
}

/** Returns false when the browser store refused the value (full or unavailable): it is then kept in memory only. */
function write<T>(key: string, value: T, origin: WriteOrigin = "user") {
  cache.set(key, { value });
  let stored = true;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode: keep in memory for this visit */
    stored = false;
  }
  emit(key, origin);
  return stored;
}

/* Imperative access for code outside React (account sync). */

/** Current stored value, or undefined if nothing is stored. */
export function readStore(key: string): unknown {
  return read<unknown>(key, undefined);
}

export function writeStore(key: string, value: unknown, origin: WriteOrigin = "sync") {
  return write(key, value, origin);
}

/** Keys in the browser store that match `re` (for keys made at run time, like per-project saves). */
export function storeKeys(re: RegExp): string[] {
  const out = new Set<string>();
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && re.test(k)) out.add(k);
    }
  } catch {
    /* storage unavailable */
  }
  for (const k of cache.keys()) if (re.test(k) && cache.get(k)?.value !== undefined) out.add(k);
  return [...out];
}

export function removeStore(key: string) {
  cache.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  listeners.get(key)?.forEach((l) => l());
}

export function onStoreWrite(listener: (key: string, origin: WriteOrigin) => void) {
  writeListeners.add(listener);
  return () => {
    writeListeners.delete(listener);
  };
}

export function useLocalStore<T>(key: string, fallback: T) {
  const subscribe = useCallback(
    (cb: () => void) => {
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(cb);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          cache.delete(key);
          cb();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        set!.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );

  const value = useSyncExternalStore(
    subscribe,
    () => read(key, fallback),
    () => fallback,
  );

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = read(key, fallback);
      write(key, typeof next === "function" ? (next as (p: T) => T)(prev) : next);
    },
    [key, fallback],
  );

  return [value, setValue] as const;
}
