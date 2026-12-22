/**
 * worldNav — the single source of truth for how the fourth destination
 * (`/(tabs)/myworld`) NAMES ITSELF to the user.
 *
 * The saved area is called "My World" everywhere users see it, whatever
 * `featureFlags.myWorldLive` says (owner decision, December 2026; it used to
 * read "Saved" while the flag was off). The verb "Save"/"Saved" stays on the
 * buttons that save an item.
 *
 * The flag still decides what the route shows, and so the icon and strapline:
 *
 *  • flag OFF (pre-launch default): the saved-items page, `/api/career/saved`
 *    plus personal notes, with the bookmark glyph.
 *  • flag ON: the learning-world gateway (Tracks · Portfolio · Guild).
 *
 * The route, the `/(tabs)/myworld` path and the `myworld` NavId are the same in
 * both states.
 *
 * This lives in `lib/` rather than in the shell so that screens can consume the
 * label without importing from `components/shell` — the shell already depends
 * on lib, and the reverse edge would be a cycle waiting to happen.
 */
import { featureFlags } from './featureFlags';

export interface WorldNav {
  /** Destination name as used in nav items, list rows and buttons. */
  label: 'My World';
  /** Uppercase form for screen eyebrows. */
  eyebrow: 'MY WORLD';
  /** Feather glyph (a `keyof typeof Feather.glyphMap` member). */
  icon: 'book-open' | 'bookmark';
  /** Nav strapline. */
  sub: string;
}

const NAME = { label: 'My World', eyebrow: 'MY WORLD' } as const;

export const WORLD_NAV: WorldNav = featureFlags.myWorldLive
  ? { ...NAME, icon: 'book-open', sub: 'Tracks · Portfolio · Guild' }
  : { ...NAME, icon: 'bookmark',  sub: 'Saved items & your notes' };
