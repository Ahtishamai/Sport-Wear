import { describe, expect, it, vi } from 'vitest';
import { badRequest, forbidden, json, serverError, unauthorized } from '@/lib/api';

/**
 * Every answer the API gives is about one person: who is signed in, what they
 * ordered, what just changed. Next adds no cache headers of its own to a route
 * handler, and a 200 with none is one a proxy may keep and hand to the next
 * person who asks — so the helpers say so themselves.
 */
describe('an API response', () => {
  it('may not be stored by a browser or anything between', () => {
    expect(json({ customer: { email: 'coach@team.org' } }).headers.get('cache-control')).toBe(
      'private, no-store'
    );
  });

  it('says so when it is a refusal too', () => {
    expect(badRequest('No.').headers.get('cache-control')).toBe('private, no-store');
    expect(forbidden().headers.get('cache-control')).toBe('private, no-store');
    expect(unauthorized().headers.get('cache-control')).toBe('private, no-store');
  });

  it('still carries what it was asked to carry', async () => {
    const res = json({ ok: true }, 201);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
  });
});

/**
 * A migration that has not been run yet is not a crash, and should not read
 * like one. Prisma says P2021 for a table that is not there and P2022 for a
 * column; both mean the database is behind the code, and both are worth
 * answering with the name of the file to run rather than a stack trace.
 */
describe('an answer given while the database is behind the code', () => {
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  it('asks for the migration rather than reporting a fault', async () => {
    const spy = quiet();
    const res = serverError({ code: 'P2022', message: 'collections.seoIndex does not exist' });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/add-newsletter\.sql/);
    spy.mockRestore();
  });

  it('says the same for a table that is not there yet', async () => {
    const spy = quiet();
    const res = serverError({ code: 'P2021', message: 'campaigns does not exist' });
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('120');
    spy.mockRestore();
  });

  it('is still a fault when it is a real one', () => {
    const spy = quiet();
    expect(serverError(new Error('boom')).status).toBe(500);
    spy.mockRestore();
  });
});
