"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Bottom sheet built on <dialog>: Esc closes it, focus is trapped while open,
 * and tapping the dimmed backdrop dismisses it. Mount it to open it.
 */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // backdrop tap
      }}
      className="m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-[var(--background)] p-0 text-[var(--foreground)] backdrop:bg-black/40 sm:mx-auto sm:mb-4 sm:max-w-md sm:rounded-3xl"
    >
      <div className="px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div aria-hidden className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20" />
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 h-10 rounded-xl px-3 text-sm opacity-70 hover:opacity-100"
          >
            Cancel
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Row of big tappable options. Tapping the selected one again clears it if `optional`. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  optional = false,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
  optional?: boolean;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">
        {label}
        {optional && <span className="font-normal opacity-60"> (optional)</span>}
      </legend>
      <div className="flex gap-2">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected && optional ? null : o.value)}
              className={`h-12 flex-1 rounded-xl border px-2 text-base font-medium transition active:scale-95 ${
                selected
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-black/15 dark:border-white/20"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export const inputClass =
  "h-12 w-full rounded-xl border border-black/15 bg-transparent px-4 text-base outline-none focus:border-transparent focus:ring-2 focus:ring-indigo-500 dark:border-white/20";
