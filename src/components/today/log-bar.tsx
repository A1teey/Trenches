"use client";

import type { ActivityType } from "@/lib/activity";

// The three quick-log buttons, fixed to the bottom of the screen where a
// thumb can reach them.
const BUTTONS = [
  { type: "feed", label: "Log Feed", icon: "🍼", className: "bg-amber-500 text-amber-950" },
  { type: "sleep", label: "Log Sleep", icon: "🌙", className: "bg-indigo-600 text-white" },
  { type: "nappy", label: "Log Nappy", icon: "🧷", className: "bg-emerald-500 text-emerald-950" },
] as const;

export function LogBar({ onOpen }: { onOpen: (type: ActivityType) => void }) {
  return (
    <nav
      aria-label="Quick log"
      className="fixed inset-x-0 bottom-0 border-t border-black/10 bg-[var(--background)]/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-white/15"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
        {BUTTONS.map((b) => (
          <button
            key={b.type}
            type="button"
            onClick={() => onOpen(b.type)}
            className={`flex h-20 flex-col items-center justify-center gap-1 rounded-2xl text-sm font-semibold transition active:scale-95 ${b.className}`}
          >
            <span aria-hidden className="text-2xl">
              {b.icon}
            </span>
            {b.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
