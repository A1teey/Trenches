import Link from "next/link";

const TABS = [
  { key: "today", href: "/", label: "Today" },
  { key: "history", href: "/history", label: "History" },
  { key: "settings", href: "/settings", label: "Settings" },
] as const;

/** Today / History / Settings switch shown at the top of each screen. */
export function AppTabs({ current }: { current: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Sections" className="mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-black/5 p-1 dark:bg-white/10">
      {TABS.map((t) => {
        const active = t.key === current;
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-10 items-center justify-center rounded-xl text-sm font-semibold transition ${
              active ? "bg-[var(--background)] shadow-sm" : "opacity-60 hover:opacity-100"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
