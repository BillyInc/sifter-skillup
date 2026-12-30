/**
 * Organisation reviews: what Sifter's own staff read and decide about an
 * organisation. The server decides who may, what is on offer and what a
 * decision does; `version` tells it what the reviewer was looking at.
 */
import { ApiError } from "./errors";
import { request } from "./api";
import { needsSecurityCode } from "./educatorProfile";
import { checkedWriteHeaders } from "./onboardingDraft";

export type ReviewFilter = "waiting" | "all" | "verified" | "rejected" | "suspended" | "unverified";

export interface ReviewRow {
  id: string;
  name: string;
  type: string | null;
  place: string | null;
  status: string;
  /** When its oldest undecided document was sent. */
  waitingSince: string | null;
}

export interface ReviewDocument {
  id: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  method: string;
  mark: "pending" | "approved" | "rejected";
  sentAt: string;
  decidedAt: string | null;
  /** Who decided, or suspended or restored the organisation since: that is saved on the document decided on last. */
  decidedBy: string | null;
  reason: string | null;
  /** The decision was not one on the organisation. */
  documentOnly: boolean;
}

/** One person's documents that wait, or the ones already decided, newest first, and what a decision on them does. */
export interface ReviewCase {
  sender: string | null;
  role: string | null;
  /** Their seat now: active, invited (a claim that waits), suspended, revoked, or null for none. */
  seat: string | null;
  documents: ReviewDocument[];
  waits: boolean;
  /** Holds the last decision, which the organisation's status follows. */
  last: boolean;
  /** The document a decision names: the newest that waits, or the one decided on last. */
  decideOn: string;
  /** How many documents one decision marks. */
  deciding: number;
  canApprove: boolean;
  canReject: boolean;
  afterApprove: string;
  afterReject: string;
  /** A decision here marks the documents and leaves the organisation as it is. */
  documentOnly: boolean;
}

export interface OrganisationReview {
  id: string;
  name: string;
  type: string | null;
  address: string | null;
  status: string;
  version: string;
  /** The reader has a seat here, so someone else decides. */
  ownSeat: boolean;
  cases: ReviewCase[];
  canSuspend: boolean;
  canLift: boolean;
  afterLift: string;
  /** Whether a suspension and its lifting can be recorded: they are written on a document. */
  canRecord: boolean;
}

export interface ReviewDecision {
  action: "approve" | "reject" | "suspend" | "lift";
  documentId?: string;
  reason?: string;
}

/** Why there is no answer. `gone`: not found, or not for this account. */
export type ReviewProblem = { kind: "gone" } | { kind: "code" } | { kind: "failed"; message: string };
export type ReviewAnswer<T> = { kind: "ready"; data: T } | ReviewProblem;

const PATH = "/api/staff/organisation-reviews";
export const NOT_LOADED = "We could not load this. Check your connection and try again.";
export const NOT_CONFIRMED = "We could not confirm that your decision was saved. Read the latest details, then try again if needed.";

async function ask<T>(userId: string, path: string, unclear: string, body?: object): Promise<ReviewAnswer<T>> {
  try {
    const headers = await checkedWriteHeaders(userId);
    const data = await request<T>(`${PATH}${path}`, {
      cache: "no-store",
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      ...(headers ? { headers } : {}),
    });
    return { kind: "ready", data };
  } catch (error) {
    if (needsSecurityCode(error)) return { kind: "code" };
    if (error instanceof ApiError && error.status === 404) return { kind: "gone" };
    return { kind: "failed", message: (error instanceof ApiError && error.message) || unclear };
  }
}

export const readReviews = (userId: string, filter: ReviewFilter, search: string, page: number) =>
  ask<{ organisations: ReviewRow[]; more: boolean }>(
    userId, `?status=${filter}&q=${encodeURIComponent(search)}&page=${page}`, NOT_LOADED,
  );

export const readReview = (userId: string, id: string) =>
  ask<OrganisationReview>(userId, `/${encodeURIComponent(id)}`, NOT_LOADED);

export const sendDecision = (userId: string, id: string, version: string, decision: ReviewDecision) =>
  ask<{ message: string; organisation: OrganisationReview | null }>(
    userId, `/${encodeURIComponent(id)}/decision`, NOT_CONFIRMED, { version, ...decision },
  );

/** A private link that works for a minute. */
export const documentLink = (userId: string, id: string, documentId: string) =>
  ask<{ url: string }>(
    userId, `/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/link`,
    "We could not open this document. Check your connection and try again.",
  );

const STATUS_WORDS: Readonly<Record<string, string>> = {
  unverified: "Unverified",
  claimed: "Claimed, no document yet",
  pending: "Under review",
  verified: "Verified",
  rejected: "Rejected",
  suspended: "Suspended",
  revoked: "Verification withdrawn",
};
export const statusWords = (status: string) => STATUS_WORDS[status] ?? status;

const TYPE_WORDS: Readonly<Record<string, string>> = {
  secondary_school: "Secondary school",
  university: "University",
  tutorial_centre: "Tutorial centre",
  jamb_cafe: "JAMB café",
};
export const typeWords = (type: string | null) => (type ? TYPE_WORDS[type] ?? type.replace(/_/g, " ") : "Type not given");

export const MARK_WORDS: Readonly<Record<ReviewDocument["mark"], string>> = {
  pending: "Waiting for a decision",
  approved: "Approved",
  rejected: "Rejected",
};

/** "24 Dec 2026, 16:05" */
export function when(at: string | null): string {
  const date = at ? new Date(at) : null;
  if (!date || Number.isNaN(date.getTime())) return "date not known";
  return date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
