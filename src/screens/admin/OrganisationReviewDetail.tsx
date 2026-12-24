/**
 * One organisation as Sifter's staff see it: who sent which document and when,
 * earlier decisions, and the decisions on offer now. The server says what is on
 * offer and what it does; every decision is confirmed first, and a refusal or
 * an unclear answer reads the organisation again and keeps the typed reason.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { OrganizationProblem } from "@/components/admin/AdminOrganizationGate";
import { LiveStatus } from "@/components/onboarding/a11y";
import { seatRoleLabel } from "@/lib/adminSeat";
import {
  MARK_WORDS, documentLink, readReview, sendDecision, statusWords, typeWords, when,
  type OrganisationReview, type ReviewCase, type ReviewDecision, type ReviewDocument, type ReviewProblem,
} from "@/lib/organisationReviews";
import { PlanAlert, PlanButton, PlanDialog, PlanText, focusAfterDialogs, headingLevel, planStyles } from "@/screens/myworld/planUi";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";

type Action = ReviewDecision["action"];
type Asking = { action: Action; item?: ReviewCase };

const VERBS: Readonly<Record<Action, string>> = { approve: "Approve", reject: "Reject", suspend: "Suspend", lift: "Lift the suspension of" };
const MAX_REASON = 1000;

function docs(item: ReviewCase): string {
  if (!item.waits) return decidedOn(item).fileName;
  return item.deciding === 1 ? "this document" : `these ${item.deciding} documents`;
}
const decidedOn = (item: ReviewCase) => item.documents.find((row) => row.id === item.decideOn) ?? item.documents[0];

/** What the organisation has afterwards, as the rest of the app treats the status. */
function outcome(status: string): string {
  if (status === "verified") return "The organisation becomes Verified.";
  if (status === "rejected") return "The organisation becomes Rejected. It cannot add students, invite staff or make new claim codes until it sends another document.";
  if (status === "suspended") return "It cannot add students, invite staff or make new claim codes, and another document does not change that. Only the Sifter team can lift the suspension.";
  return `The organisation becomes ${statusWords(status)}.`;
}

export function OrganisationReviewDetail({ userId, id }: { userId: string; id: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [data, setData] = useState<OrganisationReview | null>(null);
  const [problem, setProblem] = useState<ReviewProblem | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const mounted = useRef(true);
  const heading = useRef<Text>(null);
  const cancel = useRef<View>(null);

  const load = useCallback(async () => {
    setProblem(null);
    const answer = await readReview(userId, id);
    if (!mounted.current) return;
    if (answer.kind === "ready") setData(answer.data);
    else {
      setData(null);
      setProblem(answer);
    }
  }, [userId, id]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => { mounted.current = false; };
  }, [load]);

  const ask = (action: Action, item?: ReviewCase) => {
    setMissing(false);
    setAsking({ action, item });
  };
  const needsReason = asking?.action === "reject" || asking?.action === "suspend";

  const send = async () => {
    if (!asking || !data || sending.current) return;
    if (needsReason && !reason.trim()) return setMissing(true);
    sending.current = true;
    setBusy(true);
    const answer = await sendDecision(userId, id, data.version, {
      action: asking.action,
      ...(asking.item ? { documentId: asking.item.decideOn } : {}),
      ...(needsReason ? { reason: reason.trim() } : {}),
    });
    sending.current = false;
    if (!mounted.current) return;
    setBusy(false);
    setAsking(null);
    if (answer.kind === "ready") {
      setNotice({ text: answer.data.message, bad: false });
      setReason("");
      if (answer.data.organisation) setData(answer.data.organisation);
      else await load();
    } else if (answer.kind === "failed") {
      setNotice({ text: answer.message, bad: true });
      await load();
    } else {
      setData(null);
      setProblem(answer);
    }
    focusAfterDialogs(() => heading.current);
  };

  const all = <PlanButton label="All organisations" tone="link" role="link" onPress={() => router.replace("/(admin)/organisation-reviews" as never)} />;
  const told = notice?.bad ? <PlanAlert message={reason ? `${notice.text} The reason you wrote is still here.` : notice.text} /> : null;
  if (problem?.kind === "code") return <OrganizationProblem needsCode onRetry={() => void load()} />;
  if (problem?.kind === "gone") return <View style={planStyles.stack}><PlanAlert message="We could not find this organisation." />{all}</View>;
  if (problem) {
    return (
      <View style={planStyles.stack}>
        {told}
        <PlanAlert message={problem.message}><PlanButton label="Try again" onPress={() => void load()} /></PlanAlert>
        {all}
      </View>
    );
  }
  if (!data) {
    return (
      <View style={styles.loading} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.accentRole.action} />
        <PlanText>Loading the organisation…</PlanText>
      </View>
    );
  }
  const box = [styles.box, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }];
  const after = asking?.action === "approve" ? asking.item!.afterApprove : asking?.action === "reject" ? asking.item!.afterReject : asking?.action === "suspend" ? "suspended" : data.afterLift;
  const othersWait = data.cases.some((item) => item.waits && item !== asking?.item);
  const title = asking ? (asking.action === "suspend" && data.canLift ? `Save a new reason for ${data.name}?` : `${VERBS[asking.action]} ${data.name}?`) : "";
  return (
    <View style={styles.page}>
      {all}
      <LiveStatus message={notice && !notice.bad ? notice.text : ""} />
      {notice?.bad ? told : notice ? <View aria-hidden><PlanText strong>{notice.text}</PlanText></View> : null}

      <View style={box}>
        <Text ref={heading} accessibilityRole="header" {...headingLevel(2)} style={[styles.title, CompassFonts.displayBold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{data.name}</Text>
        <PlanText strong>{`Status: ${statusWords(data.status)}`}</PlanText>
        <PlanText>{typeWords(data.type)}</PlanText>
        <PlanText>{data.address ?? "No address given"}</PlanText>
        {data.ownSeat ? <PlanText strong>You have a seat in this organisation, so another member of the Sifter team has to decide.</PlanText> : null}
        {data.canLift ? <PlanText>{`Documents can be decided on after the suspension is lifted. It then becomes ${statusWords(data.afterLift)}.`}</PlanText> : null}
        <View style={planStyles.actions}>
          {data.canLift ? <PlanButton label="Lift suspension" tone="primary" onPress={() => ask("lift")} /> : null}
          {data.canSuspend ? <PlanButton label={data.canLift ? "Save a new reason" : "Suspend organisation"} tone={data.canLift ? "outline" : "danger"} onPress={() => ask("suspend")} /> : null}
        </View>
      </View>

      <Text accessibilityRole="header" {...headingLevel(2)} style={[styles.title, CompassFonts.displayBold, { color: colors.textRole.primary }]}>Documents</Text>
      {data.cases.length ? null : <PlanText>This organisation has not sent a document, so there is nothing to approve or reject.</PlanText>}
      {data.cases.length > 1 ? <PlanText>The organisation&apos;s status follows the last decision, whoever sent the document.</PlanText> : null}
      {data.cases.map((item) => (
        <CaseBox key={item.documents[0].id} item={item} box={box} status={data.status} userId={userId} id={id} onAsk={(action) => ask(action, item)} />
      ))}

      <PlanDialog visible={asking !== null} title={title} onClose={() => { if (!busy) setAsking(null); }} initialFocus={needsReason ? undefined : cancel}>
        {asking?.item ? <PlanText>{`This marks ${docs(asking.item)} from ${asking.item.sender ?? "this person"} as ${asking.action === "approve" ? "approved" : "rejected"}.`}</PlanText> : null}
        <PlanText>{after === data.status ? `The organisation stays ${statusWords(after)}.` : outcome(after)}</PlanText>
        {asking?.item?.documentOnly ? <PlanText>This decision is about the document only, not about the organisation.</PlanText> : null}
        {othersWait && (asking?.action === "reject" || asking?.action === "lift") ? <PlanText>Another document still waits. It changes nothing until someone decides on it.</PlanText> : null}
        {asking && !asking.item && data.canRecord ? <PlanText>Your name is saved with the document, but not the date and time. Its decision stays as it is.</PlanText> : null}
        {asking?.action === "lift" && !data.canRecord ? <PlanText>There is no document to save this with, so your name and the time cannot be stored. Keep your own note.</PlanText> : null}
        {asking?.action === "approve" && asking.item?.seat === "invited" ? <PlanText>{CLAIM_NOTE}</PlanText> : null}
        {needsReason ? (
          <View style={planStyles.tight}>
            <PlanText strong>Reason (required)</PlanText>
            <TextInput
              value={reason}
              onChangeText={(text) => { setReason(text); setMissing(false); }}
              multiline
              maxLength={MAX_REASON}
              accessibilityLabel="Reason (required)"
              aria-invalid={missing}
              style={[styles.input, CompassFonts.body, { color: colors.textRole.primary, borderColor: missing ? colors.accentRole.danger : colors.borderRole.control, backgroundColor: colors.surface.base }]}
            />
            <PlanText muted>
              {asking?.action === "suspend" && !data.canRecord
                ? "There is no document to save this with, so your name and reason cannot be stored. Keep your own note."
                : "Saved with the document. The organisation may see it, so do not write internal notes here."}
            </PlanText>
            {missing ? <PlanAlert message="Write a reason first." /> : null}
          </View>
        ) : null}
        <View style={planStyles.actions}>
          <PlanButton label="Cancel" busy={busy} buttonRef={cancel} onPress={() => setAsking(null)} />
          {asking ? (
            <PlanButton
              label={busy ? "Saving…" : asking.action === "lift" ? "Lift suspension" : asking.action === "suspend" && data.canLift ? "Save reason" : VERBS[asking.action]}
              tone={needsReason ? "danger" : "primary"}
              busy={busy}
              onPress={() => void send()}
            />
          ) : null}
        </View>
      </PlanDialog>
    </View>
  );
}

const CLAIM_NOTE = "This person claimed the organisation and has no access to it yet. Approving the document does not open their access.";

function seatWords(item: ReviewCase): string {
  if (!item.seat || item.seat === "revoked") return "Has no seat in this organisation now";
  if (item.seat === "invited") return "Claimed this organisation, no access yet";
  const role = seatRoleLabel(item.role) || "member";
  return `${role[0].toUpperCase()}${role.slice(1)}${item.seat === "suspended" ? ", seat paused" : ""}`;
}

function CaseBox({ item, box, status, userId, id, onAsk }: { item: ReviewCase; box: object[]; status: string; userId: string; id: string; onAsk: (action: Action) => void }) {
  const { colors } = useTheme();
  const sender = item.sender ?? "Name not given";
  const { mark, fileName } = decidedOn(item);
  const label = (action: "approve" | "reject") => {
    if (item.waits) return `${VERBS[action]}${item.deciding === 1 ? "" : ` ${item.deciding} documents`}`;
    return `${VERBS[action]} ${(mark === "approved") === (action === "approve") ? "again" : "instead"}`;
  };
  const from = item.waits ? `from ${sender}` : `${fileName} from ${sender}`;
  const last = mark === "approved" ? "approve" : "reject";
  const becomes = last === "approve" ? item.afterApprove : item.afterReject;
  return (
    <View role="group" accessibilityLabel={`${item.waits ? "Documents" : "Decided documents"} from ${sender}`} style={box}>
      <Text accessibilityRole="header" {...headingLevel(3)} style={[styles.sender, CompassFonts.bodyBold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{sender}</Text>
      <PlanText>{seatWords(item)}</PlanText>
      {item.documents.map((row) => <DocumentRow key={row.id} row={row} userId={userId} id={id} />)}
      {!item.waits && item.last && item.canApprove && becomes !== status ? (
        <PlanText strong>{`The last decision was ${MARK_WORDS[mark]} and the organisation is ${statusWords(status)}. Choose ${label(last)} to make it ${statusWords(becomes)}.`}</PlanText>
      ) : null}
      {item.canApprove || item.canReject ? (
        <View style={planStyles.actions}>
          {item.canApprove ? <PlanButton label={label("approve")} accessibilityLabel={`${label("approve")} ${from}`} tone={item.waits ? "primary" : "outline"} onPress={() => onAsk("approve")} /> : null}
          {item.canReject ? <PlanButton label={label("reject")} accessibilityLabel={`${label("reject")} ${from}`} tone={item.waits ? "danger" : "outline"} onPress={() => onAsk("reject")} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function DocumentRow({ row, userId, id }: { row: ReviewDocument; userId: string; id: string }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const open = async () => {
    setBusy(true);
    setMessage("");
    // The tab opens with the press; a browser blocks one that opens after the answer.
    const tab = Platform.OS === "web" ? window.open("", "_blank") : null;
    if (tab) tab.opener = null;
    const answer = await documentLink(userId, id, row.id);
    setBusy(false);
    if (answer.kind !== "ready") {
      tab?.close();
      setMessage(answer.kind === "failed" ? answer.message : "We could not open this document. Load this page again.");
    } else if (tab) tab.location.replace(answer.data.url);
    else if (Platform.OS === "web") setMessage("Your browser blocked the new tab. Allow pop-ups for this site, then try again.");
    else await Linking.openURL(answer.data.url).catch(() => setMessage("We could not open this document. Please try again."));
  };

  return (
    <View style={[styles.document, { borderColor: colors.borderRole.subtle }]}>
      <PlanText strong>{row.fileName}</PlanText>
      <PlanText>{`${MARK_WORDS[row.mark]} · sent ${when(row.sentAt)}`}</PlanText>
      <PlanText muted>{`${Math.max(1, Math.round(row.fileSize / 1024)).toLocaleString("en-GB")} KB · ${row.method.replace(/_/g, " ")}`}</PlanText>
      {row.decidedAt ? <PlanText>{`Decided ${when(row.decidedAt)}`}</PlanText> : null}
      {row.decidedAt || row.decidedBy ? <PlanText>{`Last saved by ${row.decidedBy ?? "someone who is no longer listed"}`}</PlanText> : null}
      {row.documentOnly ? <PlanText>About this document only, not about the organisation</PlanText> : null}
      {row.reason ? <PlanText>{`Reason: ${row.reason}`}</PlanText> : null}
      <PlanButton label={busy ? "Opening…" : "Open document"} accessibilityLabel={`Open document ${row.fileName}`} busy={busy} onPress={() => void open()} />
      {message ? <PlanAlert message={message} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: Spacing.lg },
  loading: { gap: Spacing.sm, alignItems: "center", padding: Spacing.xl },
  box: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  title: { fontSize: FontSize.lg },
  sender: { fontSize: FontSize.md },
  document: { borderTopWidth: 1, paddingTop: Spacing.sm, gap: 2, alignItems: "flex-start" },
  input: { minHeight: TOUCH_TARGET_MIN * 2, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, fontSize: FontSize.md, textAlignVertical: "top" },
});
