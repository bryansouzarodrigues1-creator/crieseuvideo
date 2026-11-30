import { describe, expect, it } from 'vitest';
import { dailyLimit, quotaDay, quotaId, refund, reserve, type QuotaStore } from './freeQuota';

function memory(delay = false): QuotaStore & { rows: Map<string, number> } {
  const rows = new Map<string, number>();
  const tick = () => (delay ? new Promise<void>(r => setTimeout(r, Math.random() * 3)) : Promise.resolve());
  return {
    rows,
    async get(id) { await tick(); return rows.has(id) ? rows.get(id)! : null; },
    async create(id, c) { await tick(); if (rows.has(id)) return false; rows.set(id, c); return true; },
    async swap(id, from, to) { await tick(); if (rows.get(id) !== from) return false; rows.set(id, to); return true; }
  };
}

describe('free beta daily quota', () => {
  it('stops at the limit and reports usage', async () => {
    const s = memory();
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await reserve(s, 'editorial', 'u1', 3));
    expect(results.map(r => r.ok)).toEqual([true, true, true, false]);
    expect(results[3]).toMatchObject({ used: 3, limit: 3 });
  });
  it('never lets concurrent requests exceed the limit', async () => {
    const s = memory(true);
    const all = await Promise.all(Array.from({ length: 20 }, () => reserve(s, 'editorial', 'u1', 5).catch(() => ({ ok: false }))));
    expect(all.filter(r => r.ok).length).toBeLessThanOrEqual(5);
    expect([...s.rows.values()][0]).toBeLessThanOrEqual(5);
  });
  it('keeps users and days apart', async () => {
    const s = memory();
    const d1 = Date.UTC(2026, 10, 29, 15), d2 = d1 + 86400_000;
    expect((await reserve(s, 'e', 'a', 1, d1)).ok).toBe(true);
    expect((await reserve(s, 'e', 'b', 1, d1)).ok).toBe(true);
    expect((await reserve(s, 'e', 'a', 1, d1)).ok).toBe(false);
    expect((await reserve(s, 'e', 'a', 1, d2)).ok).toBe(true);
  });
  it('renews at midnight in Brasília, not UTC', () => {
    expect(quotaDay(Date.UTC(2026, 10, 29, 2, 59))).toBe('2026-11-28');
    expect(quotaDay(Date.UTC(2026, 10, 29, 3, 0))).toBe('2026-11-29');
    expect(quotaId('e', 'u', Date.UTC(2026, 10, 29, 12))).toBe('quota:e:u:2026-11-29');
  });
  it('refunds a failed generation but never below zero', async () => {
    const s = memory();
    const r = await reserve(s, 'e', 'u', 1);
    if (!r.ok) throw Error('expected slot');
    expect((await reserve(s, 'e', 'u', 1)).ok).toBe(false);
    await refund(s, r.id);
    await refund(s, r.id);
    expect(s.rows.get(r.id)).toBe(0);
    expect((await reserve(s, 'e', 'u', 1)).ok).toBe(true);
  });
  it('a zero limit closes the beta without creating rows', async () => {
    const s = memory();
    expect((await reserve(s, 'e', 'u', 0)).ok).toBe(false);
    expect(s.rows.size).toBe(0);
  });
  it('reads the limit from the environment safely', () => {
    expect(dailyLimit('7')).toBe(7);
    expect(dailyLimit('0')).toBe(0);
    expect(dailyLimit(undefined)).toBe(10);
    expect(dailyLimit('-3')).toBe(10);
    expect(dailyLimit('abc')).toBe(10);
  });
});
