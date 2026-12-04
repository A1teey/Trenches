import Link from "next/link";
import type { SyncState } from "@/lib/offline/sync";

/** A quiet line under the tabs: offline, or entries still waiting to be sent. */
export function SyncStatus({
  online,
  state,
  waiting,
}: {
  online: boolean;
  state: SyncState;
  waiting: number;
}) {
  const entries = waiting === 1 ? "1 entry" : `${waiting} entries`;
  let message: React.ReactNode = null;

  if (state === "signed-out" && waiting) {
    message = (
      <>
        {entries} saved on this phone.{" "}
        <Link href="/login" className="font-semibold underline">
          Log in again
        </Link>{" "}
        to sync.
      </>
    );
  } else if (!online || (state === "offline" && waiting)) {
    message = waiting
      ? `You're offline. ${entries} saved on this phone — they'll sync when you're back online.`
      : "You're offline. You can still log — it'll sync when you're back online.";
  } else if (waiting) {
    message = `Syncing ${entries}…`;
  }

  if (!message) return null;
  return (
    <p
      role="status"
      className="mt-4 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
    >
      {message}
    </p>
  );
}
