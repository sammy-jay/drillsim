"use client";

import { useEffect, useRef, useState } from "react";
import { ALL_LESSON_IDS } from "@/lib/learn/catalog";
import { useLearn } from "@/lib/learn/progress";

const VALID = new Set(ALL_LESSON_IDS);

const LEARNER_KEY = "drillsim-learner-id-v1";

/**
 * Optional server sync. When the deployment has MONGODB_URI configured, completed and passed
 * lessons are merged with the server copy under an anonymous learner ID kept in this browser.
 * Without it the API answers { enabled: false } and progress stays local.
 */
export function LearnSync() {
  const { state, mergeRemote } = useLearn();
  const idRef = useRef("");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    let id: string;
    try {
      id = window.localStorage.getItem(LEARNER_KEY) ?? window.crypto.randomUUID();
      window.localStorage.setItem(LEARNER_KEY, id);
    } catch {
      id = window.crypto.randomUUID();
    }
    idRef.current = id;
    fetch(`/api/learning?learnerId=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { enabled: boolean; progress: { completedLessonIds: string[]; passedLessonIds: string[] } | null } | null) => {
        if (!active || !res?.enabled) return;
        setEnabled(true);
        if (res.progress) mergeRemote(res.progress.completedLessonIds.filter((x) => VALID.has(x)), res.progress.passedLessonIds.filter((x) => VALID.has(x)));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mergeRemote]);

  const completedKey = state.completed.join("|");
  const passedKey = state.passed.join("|");
  useEffect(() => {
    if (!enabled || !idRef.current) return;
    const t = setTimeout(() => {
      fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          learnerId: idRef.current,
          progress: { completedLessonIds: completedKey ? completedKey.split("|").filter((x) => VALID.has(x)) : [], passedLessonIds: passedKey ? passedKey.split("|").filter((x) => VALID.has(x)) : [] },
        }),
      }).catch(() => undefined);
    }, 400);
    return () => clearTimeout(t);
  }, [enabled, completedKey, passedKey]);

  return null;
}
