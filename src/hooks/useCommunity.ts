/**
 * useCommunity — All community state, realtime, and API logic.
 *
 * Handles:
 *  - Cursor-based infinite scroll (scales to millions of posts)
 *  - Supabase Realtime subscriptions (live likes, comments, notifications)
 *  - Feed algorithm: Following feed + Discover (trending by field/track)
 *  - @mention and #hashtag parsing
 *  - Reactions (6 types)
 *  - Report / block / mute
 *  - Private account enforcement
 *  - DM: user can only open their own inbox (no unsolicited messages)
 *  - Poll creation and voting
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { offlineWrite, type EnqueueResult } from '../lib/offlineQueue';

import { API_BASE } from '../lib/config';
import { watchWriteRefusal } from '../lib/writeRefusals';

/**
 * offlineWrite resolves `{ queued: false }` (it does not throw) when nothing
 * was stored, e.g. there is no signed-in profile. Callers must not treat that
 * as success: roll back any optimistic change, then throw so the screen can
 * show its own error.
 */
function assertQueued(
  result: EnqueueResult,
  message: string,
): asserts result is Extract<EnqueueResult, { queued: true }> {
  if (!result.queued) throw new Error(message);
}

let Haptics: any = null;
if (Platform.OS !== 'web') {
  try {
    Haptics = require('expo-haptics');
  } catch {}
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type ReactionType = '❤️' | '🔥' | '💡' | '🏆' | '😂' | '👀';
export const REACTIONS: ReactionType[] = ['❤️', '🔥', '💡', '🏆', '😂', '👀'];

export interface Author {
  id:         string;
  name:       string;
  avatar:     string;
  track?:     string;
  field?:     string;
  guild?:     string;
  isPrivate?: boolean;
  isFollowing?: boolean;
  isBlocked?: boolean;
}

export interface Poll {
  question:   string;
  options:    Array<{ id: string; text: string; votes: number }>;
  totalVotes: number;
  votedId?:   string;  // which option current user voted
  endsAt?:    string;
}

export interface Attachment {
  type:       'portfolio' | 'image';
  title?:     string;
  url?:       string;
  imageUri?:  string;
  badgeEarned?: string;
  trackName?:   string;
}

export interface Post {
  id:           string;
  author:       Author;
  content:      string;
  attachments?: Attachment[];
  poll?:        Poll;
  reactions:    Partial<Record<ReactionType, number>>;
  myReaction?:  ReactionType;
  comments:     number;
  quotes:       number;
  isBookmarked: boolean;
  quotedPost?:  Omit<Post, 'quotedPost'>;
  hashtags:     string[];
  mentions:     string[];
  createdAt:    string;
  isPinned?:    boolean;
}

export interface Comment {
  id:          string;
  author:      Author;
  content:     string;
  reactions:   Partial<Record<ReactionType, number>>;
  myReaction?: ReactionType;
  createdAt:   string;
  replies?:    Comment[];
}

export interface Notification {
  id:          string;
  type:        'reaction' | 'comment' | 'quote' | 'follow' | 'follow_request' | 'mention' | 'poll_ended' | 'guild_invite';
  actor:       Author;
  postId?:     string;
  postSnippet?: string;
  reaction?:   ReactionType;
  isRead:      boolean;
  createdAt:   string;
}

export interface TrendingTopic {
  tag:         string;
  postCount:   number;
  field?:      string;
}

export type FeedMode = 'following' | 'discover';

// ── Mention / hashtag parser ───────────────────────────────────────────────────

export function parseContent(text: string): { hashtags: string[]; mentions: string[] } {
  const hashtags = (text.match(/#(\w+)/g) ?? []).map(t => t.slice(1).toLowerCase());
  const mentions = (text.match(/@(\w+)/g) ?? []).map(t => t.slice(1).toLowerCase());
  return { hashtags, mentions };
}

/** Render content with coloured @mentions and #hashtags */
export function highlightContent(text: string): Array<{ text: string; type: 'plain' | 'mention' | 'hashtag' }> {
  const parts: Array<{ text: string; type: 'plain' | 'mention' | 'hashtag' }> = [];
  const regex = /(@\w+|#\w+)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index), type: 'plain' });
    parts.push({ text: match[0], type: match[0].startsWith('@') ? 'mention' : 'hashtag' });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), type: 'plain' });
  return parts;
}

// ── Feed cursor pagination ────────────────────────────────────────────────────

type FeedScope = { key: string; epoch: number };

interface FeedState {
  posts:       Post[];
  cursor:      string | null;  // ISO timestamp of oldest post — never use page numbers (doesn't scale)
  hasMore:     boolean;
  loading:     boolean;
  refreshing:  boolean;
}

const EMPTY_FEED: FeedState = { posts: [], cursor: null, hasMore: true, loading: false, refreshing: false };

/** The feed belongs to one (user, mode); the key is unambiguous for any id. */
const feedOwnerKey = (userId: string, mode: FeedMode) => JSON.stringify([userId, mode]);

/**
 * Identifies the owner session an async action started in. An action takes a
 * scope when it starts and applies every later change (result, rollback)
 * through it; once the user has changed, the scope is dead and the change is
 * dropped, even if the same user has since signed back in (new epoch).
 */
interface Scope { owner: string; epoch: number }

/**
 * State that belongs to one signed-in user. The stored value is tagged with its
 * owner and only ever returned for that owner, so no committed render can show
 * another user's data (not even for the render before an effect would reset
 * it). `begin()` takes a scope for an async action; `apply(scope, update)`
 * drops the change when the user has changed since, so late responses and
 * optimistic rollbacks never reach the new owner.
 */
function useUserScoped<T>(userId: string, empty: T) {
  const userRef = useRef(userId);
  const epochRef = useRef(0);
  // Assigned before the state is read so updaters queued for this render see it.
  if (userRef.current !== userId) epochRef.current++;
  userRef.current = userId;
  const [stored, setStored] = useState<{ owner: string; value: T }>(() => ({ owner: userId, value: empty }));
  const value = stored.owner === userId ? stored.value : empty;
  const valueRef = useRef(value);
  valueRef.current = value;
  const lastEpoch = useRef(epochRef.current);
  // Forget the previous owner's data, so signing back in does not resurface it.
  useEffect(() => {
    if (lastEpoch.current === epochRef.current) return;
    lastEpoch.current = epochRef.current;
    setStored({ owner: userId, value: empty });
  }, [userId, empty]);
  const begin = useCallback((): Scope => ({ owner: userRef.current, epoch: epochRef.current }), []);
  /** Returns whether the change was applied (false: the scope is dead, it was dropped). */
  const apply = useCallback((scope: Scope, update: (v: T) => T): boolean => {
    const live = () => scope.owner === userRef.current && scope.epoch === epochRef.current;
    if (!live()) return false;
    setStored(s => {
      if (!live()) return s;
      return { owner: scope.owner, value: update(s.owner === scope.owner ? s.value : empty) };
    });
    return true;
  }, [empty]);
  const api = useMemo(() => ({ valueRef, begin, apply }), [valueRef, begin, apply]);
  return [value, api] as const;
}

const EMPTY_IDS = new Set<string>();
const EMPTY_NOTIFS: { notifications: Notification[]; unreadCount: number } = { notifications: [], unreadCount: 0 };
const EMPTY_SEARCH: { query: string; results: Post[]; loading: boolean } = { query: '', results: [], loading: false };
const EMPTY_THREADS: { threads: DMThread[]; loading: boolean } = { threads: [], loading: false };

// ── Main hook ─────────────────────────────────────────────────────────────────

export function useCommunity(currentUserId: string, currentUserTrack?: string) {
  const [feedMode, setFeedMode] = useState<FeedMode>('following');
  // Same owner-key pattern as useDMs: the stored feed is tagged with the
  // (user, mode) it was loaded for and is only ever returned for that owner,
  // so no committed render can show another user's (or mode's) posts, even for
  // one render before an effect would have reset it.
  const feedKey = feedOwnerKey(currentUserId, feedMode);
  // Assigned before the state is read so updaters queued for this render see it.
  const feedKeyRef = useRef(feedKey);
  // Bumped when the owner changes, so an action that started for an earlier
  // session of the same key (A -> B -> A) is also dead.
  const feedEpochRef = useRef(0);
  if (feedKeyRef.current !== feedKey) feedEpochRef.current++;
  feedKeyRef.current = feedKey;
  const [feedState, setFeedState] = useState<FeedState & { ownerKey: string }>(
    () => ({ ownerKey: feedKey, ...EMPTY_FEED }),
  );
  const feed: FeedState = feedState.ownerKey === feedKey ? feedState : EMPTY_FEED;
  /** The owner an action starts in; every later change must go through it. */
  const feedScope = useCallback((): FeedScope => ({ key: feedKeyRef.current, epoch: feedEpochRef.current }), []);
  // Apply a change to the feed of the scope the action STARTED in. A change
  // issued for an owner that has since changed (after an await, e.g. a rollback)
  // is dropped, never applied to the new owner's feed.
  const setFeedFor = useCallback((scope: FeedScope, update: (s: FeedState) => FeedState) => {
    const live = () => scope.key === feedKeyRef.current && scope.epoch === feedEpochRef.current;
    if (!live()) return;
    setFeedState(s => {
      if (!live()) return s;
      return { ...update(s.ownerKey === scope.key ? s : EMPTY_FEED), ownerKey: scope.key };
    });
  }, []);
  const [blockedIds, blocked] = useUserScoped<Set<string>>(currentUserId, EMPTY_IDS);
  const [mutedIds, muted] = useUserScoped<Set<string>>(currentUserId, EMPTY_IDS);
  const [{ notifications, unreadCount }, notifState] = useUserScoped(currentUserId, EMPTY_NOTIFS);
  const [trending, setTrending] = useState<TrendingTopic[]>([]);
  const [{ query: searchQuery, results: searchResults, loading: searchLoading }, searchState] = useUserScoped(currentUserId, EMPTY_SEARCH);
  const searchSeq = useRef(0);
  const realtimeRef = useRef<any>(null);
  // Latest committed state, read when an optimistic change needs rolling back.
  const feedRef = useRef(feed);
  feedRef.current = feed;
  // Bumped whenever the server REPLACES the feed (refresh, not load-more), so a
  // late rollback never overwrites a value that came from the server after the
  // optimistic one. Load-more leaves earlier posts untouched.
  const feedGen = useRef(0);
  // The load-more request in flight, tagged with the feed generation it was
  // issued for: two calls in the same tick both pass the render-time `loading`
  // guard and would reuse one cursor. A request from an older generation (the
  // feed was since replaced by a refresh or a feed-mode switch) no longer
  // blocks, so a load-more that never settles cannot wedge pagination.
  const loadingMore = useRef<{ gen: number } | null>(null);
  // Token of the latest refresh issued, and of the one still in flight (if any).
  const refreshSeq = useRef(0);
  const refreshActive = useRef<number | null>(null);
  // Release per-write refusal watchers when the hook unmounts or the user changes.
  const releasers = useRef(new Set<() => void>());
  // Bumped when the hook unmounts or the user changes, so an operation that is
  // still awaiting offlineWrite does not register a watcher afterwards.
  const lifeRef = useRef(0);
  // Follows queued but not yet settled, per target; see followUser.
  const followPending = useRef(new Map<string, {
    pending: number;
    refused: boolean;
    accepted: boolean;
    /** A later write was released without a verdict: the server's state is unknown. */
    released: boolean;
    gen: number;
    base: ReadonlyArray<readonly [string, boolean | undefined]>;
  }>());
  const ownerRef = useRef(currentUserId);
  ownerRef.current = currentUserId;
  useEffect(() => {
    const rel = releasers.current;
    const pend = followPending.current;
    return () => {
      lifeRef.current++;
      for (const r of Array.from(rel)) r();
      rel.clear();
      pend.clear();
    };
  }, [currentUserId]);

  // ── Load initial feed ───────────────────────────────────────────────────────

  const loadFeed = useCallback(async (refresh = false) => {
    // A stale callback (older render: another user or mode) or a signed-out
    // hook must not fetch, or its token could load a feed for nobody.
    const myKey = feedOwnerKey(currentUserId, feedMode);
    if (!currentUserId || myKey !== feedKeyRef.current) return;
    const scope = feedScope();
    const gen = feedGen.current;
    const mine = { gen };
    // Each refresh takes a token; only the latest one may apply its result, so
    // a slow earlier refresh (another mode or user) cannot overwrite a newer one.
    let seq = 0;
    if (refresh) {
      seq = ++refreshSeq.current;
      refreshActive.current = seq;
    } else {
      const inFlight = loadingMore.current;
      if (inFlight && inFlight.gen === gen) return;
      loadingMore.current = mine;
    }
    // Release only what this call owns, then read the flags from the refs: a
    // refresh and a load-more each own their own flag, and a stale request
    // never clears a flag that belongs to a newer one.
    const release = () => {
      if (loadingMore.current === mine) loadingMore.current = null;
      if (refresh && refreshActive.current === seq) refreshActive.current = null;
    };
    const flags = () => ({
      loading:    loadingMore.current !== null && loadingMore.current.gen === feedGen.current,
      refreshing: refreshActive.current !== null,
    });
    const started = flags();
    setFeedFor(scope, s => ({ ...s, ...started }));
    try {
      const cursor = refresh ? null : feedRef.current.cursor;
      const params: Record<string, string> = {
        mode:   feedMode,
        userId: currentUserId,
        limit:  '20',
        ...(cursor ? { cursor } : {}),
        ...(currentUserTrack ? { track: currentUserTrack } : {}),
      };
      const qs = new URLSearchParams(params).toString();
      // Backend returns posts sorted newest-first, with next_cursor for pagination
      const res = await fetch(`${API_BASE}/api/community/feed?${qs}`, {
        headers: { Authorization: `Bearer ${await import('../lib/api').then(m => m.API.getToken())}` },
      });
      if (!res.ok) throw new Error('Feed load failed');
      const data = await res.json();
      const newPosts: Post[] = (data.posts ?? []).filter((p: Post) => !blockedIds.has(p.author.id) && !mutedIds.has(p.author.id));

      release();
      // Drop a result that belongs to an older refresh, user, mode or feed.
      // Load-more appends, so only a replaced feed (gen) makes it stale: older
      // posts keep their optimistic flags and a late rollback must still apply.
      const stale = myKey !== feedKeyRef.current
        || (refresh ? seq !== refreshSeq.current : gen !== feedGen.current);
      if (stale) {
        const f = flags();
        setFeedFor(scope, s => ({ ...s, ...f }));
        return;
      }
      if (refresh) feedGen.current++;
      const f = flags();
      setFeedFor(scope, s => {
        const seen = new Set<string>(refresh ? [] : s.posts.map(p => p.id));
        // Drop posts already shown and duplicate ids inside the page itself.
        const fresh = newPosts.filter(n => !seen.has(n.id) && (seen.add(n.id), true));
        const nextCursor: string | null = data.next_cursor ?? null;
        // A load-more that adds nothing and returns the cursor it was asked
        // with would repeat forever on scroll-end: stop paginating.
        const stuck = !refresh && fresh.length === 0 && nextCursor === s.cursor;
        return {
          posts:   refresh ? fresh : [...s.posts, ...fresh],
          cursor:  nextCursor,
          hasMore: stuck ? false : (data.has_more ?? false),
          ...f,
        };
      });
    } catch {
      release();
      if (myKey !== feedKeyRef.current) return;
      const f = flags();
      const stale = refresh ? seq !== refreshSeq.current : gen !== feedGen.current;
      // A failure leaves an empty feed with hasMore true, which a list would
      // retry on every end-reached. Stop paginating; refresh() retries.
      setFeedFor(scope, s => ({ ...s, ...f, ...(!stale && s.posts.length === 0 ? { hasMore: false } : {}) }));
    } finally {
      release();
    }
  }, [feedMode, currentUserId, currentUserTrack, blockedIds, mutedIds, setFeedFor, feedScope]);

  const loadMore = useCallback(() => {
    if (!feed.hasMore || feed.loading) return;
    loadFeed(false);
  }, [feed.hasMore, feed.loading, loadFeed]);

  const refresh = useCallback(() => loadFeed(true), [loadFeed]);

  // ── Reload when feed mode changes ───────────────────────────────────────────

  // The feed belongs to one (user, mode); what is returned is derived from the
  // owner key above, so nothing of the old owner is ever exposed. When either
  // changes, bump the generation (stops older load-more pages and follow
  // rollbacks), drop the stored feed (so returning to a previous owner, e.g.
  // after sign-out, does not resurface it), and load the new one. loadFeed does
  // nothing when signed out. Older refreshes are rejected by the owner-key
  // check when they land, and the refresh flag is released by the request that
  // owns it, so neither needs resetting here.
  useEffect(() => {
    feedGen.current++;
    setFeedState({ ownerKey: feedKey, ...EMPTY_FEED });
    loadFeed(true);
    // Intentionally keyed on the owner only: loadFeed is re-created whenever the
    // blocked/muted sets change, and re-running this would reset and reload the
    // feed on every block or mute. feedKey is derived from exactly these two.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadFeed, feedKey: see above
  }, [feedMode, currentUserId]);

  // ── Trending topics ─────────────────────────────────────────────────────────

  useEffect(() => {
    const load = async () => {
      try {
      const res = await fetch(`${API_BASE}/api/community/trending`);
        if (res.ok) { const d = await res.json(); setTrending(d.topics ?? []); }
      } catch {}
    };
    load();
    const t = setInterval(load, 5 * 60 * 1000); // refresh trending every 5 min
    return () => clearInterval(t);
  }, []);

  // ── Supabase Realtime ───────────────────────────────────────────────────────

  useEffect(() => {
    if (!currentUserId || !supabase) return;

    // Both scopes are taken when the subscription is made, never at event time:
    // an event that fires after the owner changed (or after A -> out -> A) must
    // be dropped, not applied to whoever is current by then. The effect re-runs
    // (new subscription, new scope) whenever the owner, the mode or the
    // blocked/muted sets change, so the sets read below are the ones in force.
    const scope = feedScope();

    // Subscribe to new posts in feed
    const postChannel = supabase
      .channel(`community:feed:${currentUserId}`)
      .on('postgres_changes', {
        event:  'INSERT',
        schema: 'sifter_dev',
        table:  'posts',
        filter: `audience=eq.public`,
      }, payload => {
        const post = payload.new as Post;
        if (blockedIds.has(post.author?.id) || mutedIds.has(post.author?.id)) return;
        setFeedFor(scope, s => ({ ...s, posts: [post, ...s.posts] }));
      })
      // Subscribe to reaction updates — live like/reaction counts
      .on('postgres_changes', {
        event:  '*',
        schema: 'sifter_dev',
        table:  'post_reactions',
      }, payload => {
        const { post_id, reaction_type, count } = payload.new as any;
        setFeedFor(scope, s => ({
          ...s,
          posts: s.posts.map(p =>
            p.id === post_id
              ? { ...p, reactions: { ...p.reactions, [reaction_type]: count } }
              : p
          ),
        }));
      })
      .subscribe();

    // Subscribe to personal notifications
    const notifScope = notifState.begin();
    const notifChannel = supabase
      .channel(`notifications:${currentUserId}`)
      .on('postgres_changes', {
        event:  'INSERT',
        schema: 'sifter_dev',
        table:  'notifications',
        filter: `recipient_id=eq.${currentUserId}`,
      }, payload => {
        const notif = payload.new as Notification;
        const applied = notifState.apply(notifScope, v => ({
          notifications: [notif, ...v.notifications],
          unreadCount: v.unreadCount + 1,
        }));
        // A dropped (stale) notification must not buzz the new owner's device.
        if (applied && Haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      })
      .subscribe();

    realtimeRef.current = { postChannel, notifChannel };
    return () => {
      if (!supabase) return;
      supabase.removeChannel(postChannel);
      supabase.removeChannel(notifChannel);
    };
  }, [currentUserId, feedKey, blockedIds, mutedIds, setFeedFor, feedScope, notifState]);

  // ── Actions ─────────────────────────────────────────────────────────────────

  const react = useCallback(async (postId: string, reaction: ReactionType) => {
    if (Haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const scope = feedScope();
    const before = feedRef.current.posts.find(p => p.id === postId);
    setFeedFor(scope, s => ({
      ...s,
      posts: s.posts.map(p => {
        if (p.id !== postId) return p;
        const removing = p.myReaction === reaction;
        const prev = p.reactions ?? {};
        const oldReaction = p.myReaction;
        const updated = { ...prev };
        if (oldReaction) updated[oldReaction] = Math.max(0, (updated[oldReaction] ?? 1) - 1);
        if (!removing) updated[reaction] = (updated[reaction] ?? 0) + 1;
        return { ...p, reactions: updated, myReaction: removing ? undefined : reaction };
      }),
    }));
    const result = await offlineWrite('/api/posts/react', 'POST', { postId, reaction }, 'normal');
    if (!result.queued) {
      if (before) {
        setFeedFor(scope, s => ({
          ...s,
          posts: s.posts.map(p => p.id === postId
            ? { ...p, reactions: before.reactions, myReaction: before.myReaction }
            : p),
        }));
      }
      assertQueued(result, 'Could not save your reaction. Please sign in again and retry.');
    }
  }, [setFeedFor, feedScope]);

  const submitPost = useCallback(async (params: {
    content:      string;
    quotedPostId?: string;
    poll?:        { question: string; options: string[]; durationHours?: number };
    imageUri?:    string;
  }) => {
    const { hashtags, mentions } = parseContent(params.content);
    const optimistic: Post = {
      id:          `temp_${Date.now()}`,
      author:      { id: currentUserId, name: 'You', avatar: '👤', track: currentUserTrack },
      content:     params.content,
      reactions:   {},
      comments:    0,
      quotes:      0,
      isBookmarked: false,
      hashtags,
      mentions,
      createdAt:   new Date().toISOString(),
    };
    if (params.poll) {
      optimistic.poll = {
        question:   params.poll.question,
        options:    params.poll.options.map((t, i) => ({ id: String(i), text: t, votes: 0 })),
        totalVotes: 0,
      };
    }
    const scope = feedScope();
    setFeedFor(scope, s => ({ ...s, posts: [optimistic, ...s.posts] }));
    if (Haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const result = await offlineWrite('/api/posts', 'POST', { ...params, hashtags, mentions }, 'high');
    if (!result.queued) {
      // Nothing was saved (no signed-in profile): take the optimistic post back
      // and let the caller show the failure instead of losing it silently.
      setFeedFor(scope, s => ({ ...s, posts: s.posts.filter(p => p.id !== optimistic.id) }));
      throw new Error('Could not save your post. Please sign in again and retry.');
    }
  }, [currentUserId, currentUserTrack, setFeedFor, feedScope]);

  const votePoll = useCallback(async (postId: string, optionId: string) => {
    const scope = feedScope();
    const before = feedRef.current.posts.find(p => p.id === postId)?.poll;
    setFeedFor(scope, s => ({
      ...s,
      posts: s.posts.map(p => {
        if (p.id !== postId || !p.poll) return p;
        const opts = p.poll.options.map(o => o.id === optionId ? { ...o, votes: o.votes + 1 } : o);
        return { ...p, poll: { ...p.poll, options: opts, totalVotes: p.poll.totalVotes + 1, votedId: optionId } };
      }),
    }));
    const result = await offlineWrite('/api/posts/vote', 'POST', { postId, optionId }, 'high');
    if (!result.queued) {
      if (before) {
        setFeedFor(scope, s => ({ ...s, posts: s.posts.map(p => p.id === postId ? { ...p, poll: before } : p) }));
      }
      assertQueued(result, 'Could not save your vote. Please sign in again and retry.');
    }
  }, [setFeedFor, feedScope]);

  const bookmark = useCallback(async (postId: string, folderId?: string) => {
    const scope = feedScope();
    const before = feedRef.current.posts.find(p => p.id === postId)?.isBookmarked;
    setFeedFor(scope, s => ({
      ...s,
      posts: s.posts.map(p => p.id === postId ? { ...p, isBookmarked: !p.isBookmarked } : p),
    }));
    const result = await offlineWrite('/api/posts/bookmark', 'POST', { postId, folderId }, 'normal');
    if (!result.queued) {
      if (before !== undefined) {
        setFeedFor(scope, s => ({ ...s, posts: s.posts.map(p => p.id === postId ? { ...p, isBookmarked: before } : p) }));
      }
      assertQueued(result, 'Could not save your bookmark. Please sign in again and retry.');
    }
  }, [setFeedFor, feedScope]);

  const reportPost = useCallback(async (postId: string, reason: string) => {
    const result = await offlineWrite('/api/moderation/report', 'POST', { postId, reason, reporterId: currentUserId }, 'high');
    // A report that was not stored must never look sent.
    assertQueued(result, 'Your report could not be saved. Please sign in again and retry.');
  }, [currentUserId]);

  const blockUser = useCallback(async (userId: string) => {
    const scope = feedScope();
    const idScope = blocked.begin();
    const had = blocked.valueRef.current.has(userId);
    const removed = feedRef.current.posts;
    blocked.apply(idScope, prev => new Set([...prev, userId]));
    setFeedFor(scope, s => ({ ...s, posts: s.posts.filter(p => p.author.id !== userId) }));
    const result = await offlineWrite('/api/users/block', 'POST', { targetId: userId }, 'high');
    if (!result.queued) {
      if (!had) blocked.apply(idScope, prev => { const n = new Set(prev); n.delete(userId); return n; });
      setFeedFor(scope, s => {
        const have = new Set(s.posts.map(p => p.id));
        const restored = removed.filter(p => p.author.id === userId && !have.has(p.id));
        return { ...s, posts: [...s.posts, ...restored] };
      });
      assertQueued(result, 'Could not block this user. Please sign in again and retry.');
    }
  }, [setFeedFor, feedScope, blocked]);

  const muteUser = useCallback(async (userId: string) => {
    const scope = feedScope();
    const idScope = muted.begin();
    const had = muted.valueRef.current.has(userId);
    const removed = feedRef.current.posts;
    muted.apply(idScope, prev => new Set([...prev, userId]));
    setFeedFor(scope, s => ({ ...s, posts: s.posts.filter(p => p.author.id !== userId) }));
    const result = await offlineWrite('/api/users/mute', 'POST', { targetId: userId }, 'normal');
    if (!result.queued) {
      if (!had) muted.apply(idScope, prev => { const n = new Set(prev); n.delete(userId); return n; });
      setFeedFor(scope, s => {
        const have = new Set(s.posts.map(p => p.id));
        const restored = removed.filter(p => p.author.id === userId && !have.has(p.id));
        return { ...s, posts: [...s.posts, ...restored] };
      });
      assertQueued(result, 'Could not mute this user. Please sign in again and retry.');
    }
  }, [setFeedFor, feedScope, muted]);

  const followUser = useCallback(async (userId: string, isPrivate: boolean) => {
    // Private accounts get a follow REQUEST — public accounts get instant follow
    const action = isPrivate ? 'follow-request' : 'follow';
    const owner = currentUserId;
    const life = lifeRef.current;
    const scope = feedScope();
    // Optimistic "following" only for an instant follow; a request is pending.
    // The pre-write value is captured once per target, by the FIRST pending
    // follow: a second call would otherwise snapshot the optimistic state and
    // "roll back" to following.
    let entry = isPrivate ? undefined : followPending.current.get(userId);
    if (!isPrivate && !entry) {
      entry = {
        pending: 0, refused: false, accepted: false, released: false, gen: feedGen.current,
        base: feedRef.current.posts.filter(p => p.author.id === userId).map(p => [p.id, p.author.isFollowing] as const),
      };
      followPending.current.set(userId, entry);
    } else if (entry && entry.gen !== feedGen.current) {
      // A refresh replaced the feed since this target's earlier follow. This
      // write is issued against the new feed: its rollback target and its
      // "server has not updated the feed since" check must be the new ones,
      // not the pre-refresh values (which would suppress its rollback). An
      // earlier accepted outcome still counts: the server did take a follow.
      entry.gen = feedGen.current;
      entry.base = feedRef.current.posts.filter(p => p.author.id === userId).map(p => [p.id, p.author.isFollowing] as const);
    }
    const setFollowing = (flags: ReadonlyArray<readonly [string, boolean | undefined]>, onlyIfOptimistic: boolean) => {
      const byId = new Map(flags);
      setFeedFor(scope, s => ({
        ...s,
        posts: s.posts.map(p =>
          byId.has(p.id) && (!onlyIfOptimistic || p.author.isFollowing === true)
            ? { ...p, author: { ...p.author, isFollowing: byId.get(p.id) } }
            : p),
      }));
    };
    // One write for this target finished. Roll back only when none is left
    // pending and none was accepted, and only if the server has not updated the
    // feed since (a server-driven value wins).
    const finish = (outcome: 'refused' | 'accepted' | 'released') => {
      if (!entry || followPending.current.get(userId) !== entry) return;
      if (outcome === 'refused') entry.refused = true;
      else if (outcome === 'accepted') entry.accepted = true;
      else entry.released = true;
      entry.pending--;
      if (entry.pending > 0) return;
      followPending.current.delete(userId);
      // A released write may still be delivered later, so with one in the mix
      // the outcome is unknown: keep the current state rather than roll back.
      // When a follow's watcher is evicted (cap or TTL) the UI therefore
      // self-heals only on the next feed refresh.
      if (entry.refused && !entry.accepted && !entry.released && entry.gen === feedGen.current) setFollowing(entry.base, true);
    };
    if (entry) {
      entry.pending++;
      setFollowing(entry.base.map(([id]) => [id, true] as const), false);
    }
    const result = await offlineWrite(`/api/users/${action}`, 'POST', { targetId: userId }, 'normal');
    if (!result.queued) {
      finish('refused');
      assertQueued(result, 'Could not follow this user. Please sign in again and retry.');
      return;
    }
    if (!entry) return;
    // The hook unmounted (or the user changed) while the write was persisted:
    // nothing may be registered now, or it would outlive the cleanup.
    if (life !== lifeRef.current) return;
    // The server may refuse later (drain time): undo the optimistic follow.
    // The toast itself is shown once, app-wide, by <RefusalToasts />.
    // `release` may not be assigned yet if the refusal already happened.
    let release: (() => void) | undefined;
    let ended = false;
    const done = (outcome: 'refused' | 'accepted') => {
      ended = true;
      if (release) releasers.current.delete(release);
      if (owner === ownerRef.current) finish(outcome);
    };
    // A write the queue dropped without the server applying it (401 expiry,
    // give-up, eviction, ...) is rolled back like a refusal, without a toast.
    // Sign-out ('released') is not rolled back.
    release = watchWriteRefusal(
      result.id,
      () => done('refused'),
      o => {
        // Released (sign-out, watcher evicted): no verdict, change nothing.
        if (o === 'released') {
          ended = true;
          if (release) releasers.current.delete(release);
          if (owner === ownerRef.current) finish('released');
        } else done(o === 'dropped' ? 'refused' : 'accepted');
      },
    );
    // Already refused: nothing left to release.
    if (!ended) releasers.current.add(release);
  }, [currentUserId, setFeedFor, feedScope]);

  const markNotificationsRead = useCallback(async () => {
    const scope = notifState.begin();
    // The read flag each notification had when it was marked. A refusal puts
    // back only these; a notification that arrived during the await is not in
    // the map and keeps its live state.
    const was = new Map(notifState.valueRef.current.notifications.map(n => [n.id, n.isRead] as const));
    notifState.apply(scope, v => ({ notifications: v.notifications.map(n => ({ ...n, isRead: true })), unreadCount: 0 }));
    const result = await offlineWrite('/api/notifications/read-all', 'POST', {}, 'normal');
    if (!result.queued) {
      notifState.apply(scope, v => {
        let reopened = 0;
        const notifications = v.notifications.map(n => {
          if (was.get(n.id) !== false) return n;
          reopened++;
          return { ...n, isRead: false };
        });
        return { notifications, unreadCount: v.unreadCount + reopened };
      });
      assertQueued(result, 'Could not mark notifications as read. Please sign in again and retry.');
    }
  }, [notifState]);

  // ── Search ──────────────────────────────────────────────────────────────────

  const setSearchQuery = useCallback((q: string | ((prev: string) => string)) => {
    searchState.apply(searchState.begin(), v => ({ ...v, query: typeof q === 'function' ? q(v.query) : q }));
  }, [searchState]);


  // Only the latest search may apply its result or clear the loading flag; a
  // user change kills the scope of any search still in flight.
  const search = useCallback(async (q: string) => {
    const scope = searchState.begin();
    // Signed out: nothing to search, and no token should be sent for nobody.
    if (!scope.owner) return;
    const seq = ++searchSeq.current;
    if (!q.trim()) {
      searchState.apply(scope, v => ({ ...v, results: [], loading: false }));
      return;
    }
    searchState.apply(scope, v => ({ ...v, loading: true }));
    try {
      const res = await fetch(
        `${API_BASE}/api/community/search?q=${encodeURIComponent(q)}&userId=${scope.owner}`,
        { headers: { Authorization: `Bearer ${await import('../lib/api').then(m => m.API.getToken())}` } }
      );
      const d = res.ok ? await res.json() : null;
      if (seq === searchSeq.current && d) searchState.apply(scope, v => ({ ...v, results: d.posts ?? [] }));
    } catch {} finally {
      if (seq === searchSeq.current) searchState.apply(scope, v => ({ ...v, loading: false }));
    }
  }, [searchState]);

  // Load notifications for the signed-in user. A response that lands after the
  // user changed is dropped; signed out, nothing is requested.
  useEffect(() => {
    if (!currentUserId) return;
    const scope = notifState.begin();
    const load = async () => {
      try {
        const res = await fetch(
        `${API_BASE}/api/notifications?userId=${currentUserId}`,
          { headers: { Authorization: `Bearer ${await import('../lib/api').then(m => m.API.getToken())}` } }
        );
        if (res.ok) {
          const d = await res.json();
          const list: Notification[] = d.notifications ?? [];
          notifState.apply(scope, () => ({ notifications: list, unreadCount: list.filter(n => !n.isRead).length }));
        }
      } catch {}
    };
    load();
  }, [currentUserId, notifState]);

  return {
    // Feed
    feed, feedMode, setFeedMode, loadMore, refresh,
    // Actions
    react, submitPost, votePoll, bookmark,
    reportPost, blockUser, muteUser, followUser,
    // Notifications
    notifications, unreadCount, markNotificationsRead,
    // Discovery
    trending,
    // Search
    searchQuery, setSearchQuery, search, searchResults, searchLoading,
    // Utils
    blockedIds, mutedIds,
  };
}

// ── DM — user-initiated only ──────────────────────────────────────────────────
//
// Design decision: no unsolicited DMs. A user can only open their own inbox.
// Others cannot "slide into your DMs" — you have to tap their profile and
// choose to message them. This eliminates harassment and spam at the UX level.

export interface DMThread {
  id:            string;
  participant:   Author;
  lastMessage:   string;
  lastAt:        string;
  unread:        number;
}

export interface DMMessage {
  id:        string;
  senderId:  string;
  content:   string;
  createdAt: string;
  isRead:    boolean;
}

export interface FailedDM {
  queueId:     string;
  recipientId: string;
  content:     string;
}

const NO_FAILED_DMS: FailedDM[] = [];

export function useDMs(currentUserId: string) {
  // Threads belong to the signed-in user only: see useUserScoped.
  const [{ threads, loading }, dm] = useUserScoped(currentUserId, EMPTY_THREADS);
  const loadSeq = useRef(0);
  // Messages the server refused after they were queued. A composer should show
  // these as "not sent" (and may restore the text), never as delivered.
  // Tagged with the account it belongs to so another account never sees it.
  const [failed, setFailed] = useState<{ owner: string; items: FailedDM[] }>({ owner: currentUserId, items: [] });
  const failedMessages = failed.owner === currentUserId ? failed.items : NO_FAILED_DMS;
  const ownerRef = useRef(currentUserId);
  ownerRef.current = currentUserId;
  const releasers = useRef(new Set<() => void>());
  // See useCommunity: invalidates sends still awaiting offlineWrite.
  const lifeRef = useRef(0);
  // Owner changed or hook unmounted: forget the old account's unsent text and
  // stop listening for its refusals.
  useEffect(() => {
    const rel = releasers.current;
    return () => {
      lifeRef.current++;
      for (const r of Array.from(rel)) r();
      rel.clear();
      setFailed({ owner: ownerRef.current, items: [] });
    };
  }, [currentUserId]);

  const loadThreads = useCallback(async () => {
    // Signed out: nothing to load, and no token should be sent for nobody.
    const scope = dm.begin();
    if (!scope.owner) return;
    const seq = ++loadSeq.current;
    dm.apply(scope, v => ({ ...v, loading: true }));
    try {
      const res = await fetch(
        `${API_BASE}/api/dms/threads`,
        { headers: { Authorization: `Bearer ${await import('../lib/api').then(m => m.API.getToken())}` } }
      );
      // Only the latest request of the owner it was issued for may apply.
      const d = res.ok ? await res.json() : null;
      if (seq === loadSeq.current && d) dm.apply(scope, v => ({ ...v, threads: d.threads ?? [] }));
    } catch {} finally {
      if (seq === loadSeq.current) dm.apply(scope, v => ({ ...v, loading: false }));
    }
  }, [dm]);

  const sendMessage = useCallback(async (recipientId: string, content: string) => {
    const life = lifeRef.current;
    const result = await offlineWrite('/api/dms/send', 'POST', {
      senderId: currentUserId,
      recipientId,
      content,
    }, 'high');
    // A message that was not stored was not sent: tell the caller so it keeps
    // the text in the composer instead of showing it as delivered.
    assertQueued(result, 'Your message could not be saved. Please sign in again and retry.');
    // Unmounted (or user changed) while persisting: do not retain the content
    // or a watcher past the cleanup.
    if (life !== lifeRef.current) return;
    // Refused by the server later (403/404): mark it failed. The toast is
    // shown app-wide by <RefusalToasts />; the reason is never revealed.
    const owner = currentUserId;
    let release: (() => void) | undefined;
    let ended = false;
    const done = (refused: boolean) => {
      ended = true;
      if (release) releasers.current.delete(release);
      if (!refused || owner !== ownerRef.current) return;
      setFailed(prev => ({
        owner,
        items: [...(prev.owner === owner ? prev.items : []), { queueId: result.id, recipientId, content }],
      }));
    };
    // A dropped write was never delivered, so it is "not sent" too.
    // Only a write the queue lost is "not sent"; released (sign-out, watcher
    // evicted while still queued) says nothing, so the message is left alone.
    release = watchWriteRefusal(result.id, () => done(true), o => done(o === 'dropped'));
    if (!ended) releasers.current.add(release);
  }, [currentUserId]);

  const dismissFailedMessage = useCallback((queueId: string) => {
    setFailed(prev => ({ ...prev, items: prev.items.filter(m => m.queueId !== queueId) }));
  }, []);

  // Realtime for DMs
  useEffect(() => {
    if (!currentUserId || !supabase) return;
    const channel = supabase
      .channel(`dms:${currentUserId}`)
      .on('postgres_changes', {
        event:  'INSERT',
        schema: 'sifter_dev',
        table:  'dm_messages',
        filter: `recipient_id=eq.${currentUserId}`,
      }, () => { loadThreads(); })
      .subscribe();
    return () => {
      if (!supabase) return;
      supabase.removeChannel(channel);
    };
  }, [currentUserId, loadThreads]);

  return { threads, loading, loadThreads, sendMessage, failedMessages, dismissFailedMessage };
}
