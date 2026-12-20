"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { categoryKey, MAX_FRAME_CATEGORIES, MAX_FRAME_CATEGORY_LENGTH, normalizeFrameCategories } from "@memori-abadi/contracts";
import { cx, inputClass } from "@/components/ui";

/**
 * Free category tags for a frame: type a name and press Enter (or comma), or pick one already in use.
 * Suggestions are the categories of frames this person can already see, so spelling stays consistent.
 */
export function CategoryInput({
  value,
  onChange,
  suggestions,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
}) {
  const [draft, setDraft] = useState("");
  const listId = useId();
  const inputId = useId();
  const full = value.length >= MAX_FRAME_CATEGORIES;
  const taken = new Set(value.map(categoryKey));
  const unused = suggestions.filter((s) => !taken.has(categoryKey(s)));

  const add = (raw: string) => {
    const name = raw.trim();
    if (!name) return;
    // Reuse the spelling of an existing category ("christmas" → "Christmas").
    const existing = suggestions.find((s) => categoryKey(s) === categoryKey(name));
    onChange(normalizeFrameCategories([...value, existing ?? name]));
    setDraft("");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink">
        Categories
      </label>
      {value.length ? (
        <ul className="mb-2 flex flex-wrap gap-1.5" aria-label="Chosen categories">
          {value.map((c) => (
            <li key={c} className="inline-flex items-center gap-1 rounded-full bg-accent-50 py-1 pl-3 pr-1 text-xs font-semibold text-accent-600">
              {c}
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v !== c))}
                className="grid h-5 w-5 place-items-center rounded-full hover:bg-accent-600/10"
                aria-label={`Remove category ${c}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          id={inputId}
          value={draft}
          onChange={(e) => {
            // Picking from the list fills the whole value at once: add it straight away.
            const v = e.target.value;
            if (unused.some((s) => s === v)) add(v);
            else setDraft(v);
          }}
          onKeyDown={onKey}
          onBlur={() => add(draft)}
          list={listId}
          maxLength={MAX_FRAME_CATEGORY_LENGTH}
          disabled={full}
          className={cx(inputClass, "flex-1")}
          placeholder={full ? `Up to ${MAX_FRAME_CATEGORIES} categories` : "e.g. Christmas, Wedding, Birthday"}
        />
        <datalist id={listId}>
          {unused.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      {unused.length && !full ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Used before:</span>
          {unused.slice(0, 12).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="rounded-full px-2.5 py-0.5 text-xs text-ink ring-1 ring-inset ring-line hover:bg-cream"
            >
              + {s}
            </button>
          ))}
        </div>
      ) : null}
      <span className="mt-1 block text-xs text-muted">
        Optional. Press Enter after each one. Frames are grouped by category on this site and in the booth&apos;s design picker.
      </span>
    </div>
  );
}
