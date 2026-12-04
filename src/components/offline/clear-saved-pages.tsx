"use client";

import { useEffect } from "react";
import { clearAllOutboxes } from "@/lib/offline/outbox";

/**
 * On the login page: delete the saved offline copies of the app's pages, so
 * the next person to use this phone can't open the last parent's data
 * offline. Unsent entries are kept (they belong to an account and sync when
 * it signs back in) unless the account was just deleted.
 */
export function ClearSavedPages({ accountDeleted }: { accountDeleted: boolean }) {
  useEffect(() => {
    if ("caches" in window) {
      void caches.keys().then((names) =>
        Promise.all(names.filter((n) => n.startsWith("trenches-pages-")).map((n) => caches.delete(n))),
      );
    }
    if (accountDeleted) clearAllOutboxes();
  }, [accountDeleted]);
  return null;
}
