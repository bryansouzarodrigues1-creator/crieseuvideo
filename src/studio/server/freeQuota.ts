/** Durable per-user daily quota for the free beta.
 *
 * Storage: the existing service-role-only table `studio_ai_state` (id text PK,
 * kind, message, status_code int, updated_at). One row per user and day with
 * id `quota:<scope>:<userId>:<YYYY-MM-DD>` and the counter in `status_code`.
 * No schema change and no paid service: the database already exists.
 *
 * Increments are compare-and-set, so concurrent serverless instances cannot
 * both take the last slot. A generation that fails is refunded.
 */
export interface QuotaStore {
  get(id: string): Promise<number | null>;
  /** Creates the row with `count`; false when it already exists. */
  create(id: string, count: number): Promise<boolean>;
  /** Sets `to` only when the stored value is still `from`. */
  swap(id: string, from: number, to: number): Promise<boolean>;
}

export type Reservation = { ok: true; id: string; used: number; limit: number } | { ok: false; used: number; limit: number };

/** Day in Brasília time, so the quota renews at the user's midnight. */
export function quotaDay(now = Date.now()): string {
  return new Date(now - 3 * 3600_000).toISOString().slice(0, 10);
}
export function quotaId(scope: string, userId: string, now = Date.now()): string {
  return `quota:${scope}:${userId}:${quotaDay(now)}`;
}
export function dailyLimit(raw: string | undefined, fallback = 10): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 1000 ? n : fallback;
}

export async function reserve(store: QuotaStore, scope: string, userId: string, limit: number, now = Date.now()): Promise<Reservation> {
  const id = quotaId(scope, userId, now);
  for (let attempt = 0; attempt < 6; attempt++) {
    const used = await store.get(id);
    if (used === null) {
      if (limit < 1) return { ok: false, used: 0, limit };
      if (await store.create(id, 1)) return { ok: true, id, used: 1, limit };
      continue;
    }
    if (used >= limit) return { ok: false, used, limit };
    if (await store.swap(id, used, used + 1)) return { ok: true, id, used: used + 1, limit };
  }
  throw new Error('quota_contention');
}

/** Gives one slot back after a failed generation. Best effort, never below zero. */
export async function refund(store: QuotaStore, id: string): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const used = await store.get(id);
    if (!used || used <= 0) return;
    if (await store.swap(id, used, used - 1)) return;
  }
}

type Admin = { from(table: string): any };
export function supabaseQuotaStore(admin: Admin): QuotaStore {
  const table = () => admin.from('studio_ai_state');
  return {
    async get(id) {
      const { data, error } = await table().select('status_code').eq('id', id).maybeSingle();
      if (error) throw new Error('quota_read');
      return data ? Number(data.status_code) : null;
    },
    async create(id, count) {
      const { error } = await table().insert({ id, kind: 'quota', message: 'daily generations', status_code: count, updated_at: new Date().toISOString() });
      if (!error) return true;
      if (error.code === '23505') return false;
      throw new Error('quota_write');
    },
    async swap(id, from, to) {
      const { data, error } = await table().update({ status_code: to, updated_at: new Date().toISOString() }).eq('id', id).eq('status_code', from).select('id');
      if (error) throw new Error('quota_write');
      return Array.isArray(data) && data.length === 1;
    }
  };
}
