import { describe, expect, it } from 'vitest';
import { areaForResource } from '@/lib/permissions';
import { coerce, RESOURCES } from '@/lib/resources';
import { TRASH } from '@/lib/trash';
import { BLOCKS } from '@/lib/blocks/registry';

/**
 * The three lists the admin runs on, checked against each other.
 *
 * Every screen in the panel is driven by a resource in RESOURCES, guarded by
 * an area in AREAS, and deleted through a spec in TRASH. Adding a screen
 * means adding to all three, and forgetting one does not break the screen —
 * it breaks a button on it, weeks later. That is what these catch: the
 * discount codes went live with no trash spec, and deleting a code answered
 * "that cannot be deleted from here" until somebody tried it.
 */
describe('every resource the admin can edit', () => {
  const names = Object.keys(RESOURCES);

  it('exists', () => {
    expect(names.length).toBeGreaterThan(10);
  });

  it('can be deleted, because deleting means moving it to the trash', () => {
    const missing = names.filter((n) => !TRASH[n]);
    expect(missing, 'resources with no trash spec').toEqual([]);
  });

  it('belongs to exactly one area, so somebody is allowed to reach it', () => {
    const homeless = names.filter((n) => !areaForResource(n));
    expect(homeless, 'resources in no area').toEqual([]);
  });

  it('names the same table in both lists', () => {
    // A trash spec on the wrong table would copy one record and delete
    // another.
    const wrong = names
      .filter((n) => TRASH[n] && TRASH[n].model !== RESOURCES[n].model)
      .map((n) => `${n}: ${String(RESOURCES[n].model)} vs ${TRASH[n].model}`);
    expect(wrong, 'resource and trash spec disagree').toEqual([]);
  });

  it('accepts only fields it means to, and orders itself by something', () => {
    for (const [name, cfg] of Object.entries(RESOURCES)) {
      expect(cfg.fields.length, name).toBeGreaterThan(0);
      expect(Object.keys(cfg.defaultOrder).length, name).toBeGreaterThan(0);
      // Only what is listed in `fields` is ever written, so a field named in
      // one of the coercion lists but not in `fields` is silently dead.
      for (const list of ['decimals', 'ints', 'bools', 'jsons', 'dates'] as const) {
        for (const field of cfg[list] ?? []) {
          expect(cfg.fields, `${name}.${list} names ${field}`).toContain(field);
        }
      }
    }
  });
});

describe('every trash spec', () => {
  it('belongs to a resource the admin has', () => {
    const orphans = Object.keys(TRASH).filter((n) => !RESOURCES[n]);
    expect(orphans, 'trash specs for nothing').toEqual([]);
  });
});

/**
 * An empty box on a form is the ordinary way to arrive at null, and a column
 * that will not take null is the ordinary way for that to become a 500.
 *
 * The rule used to be a list of field names kept by hand in `coerce`, which
 * worked until somebody added a required text column and did not think to add
 * it — campaigns, where a new one is created with no subject yet, and the
 * button answered "Something went wrong on our end." Prisma already knows
 * which columns those are, so it is asked rather than remembered.
 */
describe('a blank field on its way to a column that will not take null', () => {
  const coerceFor = (name: string, input: Record<string, unknown>) =>
    coerce(RESOURCES[name as keyof typeof RESOURCES], input);

  it('writes an empty subject as empty rather than as nothing at all', () => {
    // The exact payload the "New campaign" button sends.
    const data = coerceFor('campaigns', { name: 'Untitled campaign', subject: '', status: 'DRAFT' });
    expect(data.subject).toBe('');
    expect(data.name).toBe('Untitled campaign');
  });

  it('does the same for the rest of a campaign, not just the one that broke', () => {
    const data = coerceFor('campaigns', {
      name: 'x', preheader: '', fromName: '', fromEmail: '', replyTo: '',
    });
    for (const k of ['preheader', 'fromName', 'fromEmail', 'replyTo']) {
      expect(data[k], k).toBe('');
    }
  });

  it('still lets a column that permits nothing hold nothing', () => {
    // scheduledAt is a date that may genuinely be unset, and must not be
    // turned into an empty string on its way past.
    expect(coerceFor('campaigns', { scheduledAt: '' }).scheduledAt).toBeNull();
  });

  it('covers every name the hand-written list used to', () => {
    // The list this replaced. None of them may regress.
    const cases: [string, string][] = [
      ['pages', 'title'],
      ['products', 'title'],
      ['products', 'description'],
      ['collections', 'title'],
      ['nav', 'label'],
      ['nav', 'href'],
      ['faqs', 'question'],
      ['faqs', 'answer'],
    ];
    for (const [resource, field] of cases) {
      expect(coerceFor(resource, { [field]: '' })[field], `${resource}.${field}`).toBe('');
    }
  });

  it('leaves a value that was actually typed alone', () => {
    expect(coerceFor('campaigns', { subject: 'Spring uniforms are in' }).subject).toBe(
      'Spring uniforms are in'
    );
  });
});

/**
 * A tile's sub-heading used to be stored only as `links`, a list of words the
 * page joined with "|". That line could be edited in the admin but not on the
 * page itself, because there was nothing sensible to type into: a visitor
 * editing in place types a sentence, not a list. `subheading` holds that
 * sentence, and tiles written before it still render from `links`.
 */
describe('a photo tile’s sub-heading', () => {
  const tiles = BLOCKS.find((b) => b.type === 'tileGroups');
  const groups = tiles?.fields.find((f) => f.name === 'groups');
  const tileFields = groups?.fields?.find((f) => f.name === 'tiles')?.fields ?? [];

  it('is a field the admin can edit', () => {
    const f = tileFields.find((x) => x.name === 'subheading');
    expect(f, 'no subheading field on a tile').toBeTruthy();
    expect(f?.type).toBe('text');
  });

  it('sits above the link line it replaces, so the two read in order', () => {
    const names = tileFields.map((f) => f.name);
    expect(names.indexOf('subheading')).toBeGreaterThan(names.indexOf('title'));
    expect(names.indexOf('subheading')).toBeLessThan(names.indexOf('links'));
  });

  it('leaves the old link line in place, because tiles still carry one', () => {
    expect(tileFields.find((x) => x.name === 'links')).toBeTruthy();
  });
});
