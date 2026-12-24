import { useCallback, useRef, useState } from "react";

const LIMIT = 80;
/** Changes with the same key this close together are one undo step (dragging a slider, typing). */
const COALESCE_MS = 700;

export type History<T> = {
  value: T;
  /** Change the document. Pass a key for continuous edits so they undo as one step. */
  set: (next: T | ((prev: T) => T), coalesceKey?: string) => void;
  /** Replace without an undo step (e.g. after loading). */
  reset: (next: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Increases on every change, so callers can tell "changed since saved". */
  revision: number;
};

export function useHistory<T>(initial: T): History<T> {
  const [state, setState] = useState({ past: [] as T[], present: initial, future: [] as T[], revision: 0 });
  const last = useRef<{ key: string; at: number } | null>(null);

  const set = useCallback((next: T | ((prev: T) => T), coalesceKey?: string) => {
    // Decide merging here, not inside the updater: React may run an updater twice.
    const now = Date.now();
    const merge = coalesceKey !== undefined && last.current?.key === coalesceKey && now - last.current.at < COALESCE_MS;
    last.current = coalesceKey === undefined ? null : { key: coalesceKey, at: now };
    setState((s) => {
      const value = typeof next === "function" ? (next as (prev: T) => T)(s.present) : next;
      if (Object.is(value, s.present)) return s;
      const past = merge ? s.past : [...s.past, s.present].slice(-LIMIT);
      return { past, present: value, future: [], revision: s.revision + 1 };
    });
  }, []);

  const reset = useCallback((next: T) => {
    last.current = null;
    setState((s) => ({ past: [], present: next, future: [], revision: s.revision + 1 }));
  }, []);

  const undo = useCallback(() => {
    last.current = null;
    setState((s) => {
      const prev = s.past[s.past.length - 1];
      if (prev === undefined) return s;
      return { past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future], revision: s.revision + 1 };
    });
  }, []);

  const redo = useCallback(() => {
    last.current = null;
    setState((s) => {
      const [next, ...rest] = s.future;
      if (next === undefined) return s;
      return { past: [...s.past, s.present], present: next, future: rest, revision: s.revision + 1 };
    });
  }, []);

  return {
    value: state.present,
    set,
    reset,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    revision: state.revision,
  };
}
