export interface StoreDb {
  /** The answer of GET <path> (`/v1/search?q=…`, `/v1/resources?…`, `/v1/resource/<id>[@v]`, `/v1/t/<slug>[@v]`, `/v1/publishers`, `/v1/rev`, `/v1/sync?rev=0` = all of it…)
   *  from the kept file, at once and however old; only without one is it downloaded first. description_yaml is empty: ask the store itself for it.
   *  null: no catalogue here (no Worker or WASM, or never downloaded and the store cannot be reached). */
  ask(path: string): Promise<{ status: number; body: unknown } | null>;
  /** Asks the store for a newer file; questions meanwhile get the old one. `false`: only when the last time, failed or not, is over 5 minutes ago.
   *  true: the catalogue changed, ask again. Never throws. */
  refresh(now?: boolean): Promise<boolean>;
}
/** One per page. Nothing is loaded before the first call. The file is kept in IndexedDB.
 *  `keep: false`: `url` is already a copy on this machine (the PC app's): read at the start and at every refresh, not kept again, no ?rev=, no 5 minutes. */
export function openStore(url?: string, options?: { keep?: boolean }): StoreDb;
