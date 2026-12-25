/**
 * NotesWidget: a small "My notes" panel for any career-intelligence entity.
 *
 * Loads the learner's latest note for this entity and saves on request. Nothing
 * is kept until the learner presses Save, so the line under the box always says
 * where the text actually is: not saved yet, being saved, saved, waiting to be
 * sent, or failed (with the text left in place and a retry). A note saved offline is
 * read back from the queue, and the line changes once it has really been sent,
 * or once the server has refused it. While a save of this note runs, Save stays
 * off, also for a learner who left the page and came back.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme, Spacing, Radius, FontSize } from "../../theme";
import { SifterButton } from "../ui";
import { careerData } from "../../lib/careerData";
import { noteBeingSaved, onQueueFlushed, onSavesChanged, onWriteSettled, queuedNote, type NoteSave, type QueuedNote } from "../../lib/careerCache";
import type { SavedEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";

export interface NotesWidgetProps {
  entityType: SavedEntityType;
  entityId: string;
  style?: StyleProp<ViewStyle>;
}

type NoteStatus =
  | { kind: "idle" | "saved" | "refused" | "load_failed" }
  // unclear: it may be on the account already, but the server does not say.
  | { kind: "queued"; unclear?: QueuedNote["unclear"] }
  | { kind: "failed"; signIn?: boolean };

/** The first wait before the account is asked again whether it has the note. Each next one is twice as long, five times over. */
const LOOK_AGAIN_MS = 10_000;

function hintFor(
  status: NoteStatus,
  { unsaved, cleared, saving }: { unsaved: boolean; cleared: boolean; saving: boolean },
): string {
  if (saving) {
    return unsaved ? "Saving your note. What you changed since you pressed Save is not saved yet." : "Saving…";
  }
  if (status.kind === "failed") {
    return status.signIn
      ? "Your note was not saved. Copy your text, then sign in again to save it."
      : "Your note was not saved. Your text is still in the box, so you can try again.";
  }
  if (cleared && status.kind === "refused") {
    return "Clearing the box doesn't remove the note kept on this device. It wasn't accepted, so it isn't in your account.";
  }
  if (cleared && status.kind === "queued" && status.unclear) {
    return "Clearing the box doesn't cancel or delete your note. We are still checking whether it reached your account.";
  }
  if (cleared) {
    return status.kind === "queued"
      ? "Clearing the box doesn't cancel your note. It is still waiting to be sent."
      : "Clearing the box doesn't delete your saved note. You can delete it in My World.";
  }
  if (unsaved) return "Not saved yet. Press Save note to keep it.";
  if (status.kind === "saved") return "Note saved to your account.";
  if (status.kind === "queued" && status.unclear) {
    return status.unclear === "long"
      ? "We still can't tell whether your note reached your account. We'll keep checking, but copy your text somewhere safe, as it could be lost."
      : "We can't tell yet whether your note reached your account. We'll check again, and send it if it didn't. Stay signed in until then, or it could be lost.";
  }
  if (status.kind === "queued") {
    return "Not sent yet. We'll keep trying to send your note. Stay signed in until then, or it could be lost.";
  }
  if (status.kind === "refused") {
    return "Your note wasn't accepted, so it isn't saved to your account. Your text is still in the box. Change it or try again.";
  }
  if (status.kind === "load_failed") {
    return "We couldn't load your saved note. You can still write a new one.";
  }
  return "Notes are saved to your account when you press Save note.";
}

export function NotesWidget({ entityType, entityId, style }: NotesWidgetProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const isGuest = !user || user.auth_provider === "guest";
  const [body, setBody] = useState("");
  // The text the server (or the offline queue) already has. Anything else in
  // the box is unsaved.
  const [storedBody, setStoredBody] = useState("");
  // The text a save that has no answer yet was started with.
  const [saving, setSaving] = useState<string | null>(null);
  const [status, setStatus] = useState<NoteStatus>({ kind: "idle" });
  const userId = user?.id;
  // Identifies the note on screen, so a reply for another one is ignored.
  const noteKey = `${userId ?? ""}|${entityType}|${entityId}`;
  const currentKey = useRef(noteKey);
  const edited = useRef(false);
  // The note this box says is not on the account, whether it still waits to be
  // sent or was refused. Another tab can change that, so it is looked at again.
  const waiting = useRef<QueuedNote | null>(null);
  // Only the latest look may say what became of it.
  const looks = useRef(0);
  const nextLook = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Only the latest save may say so either, or turn Save on again.
  const follows = useRef(0);

  const showQueued = useCallback((note: QueuedNote) => {
    waiting.current = note;
    setStatus(note.refused ? { kind: "refused" } : { kind: "queued", unclear: note.unclear });
  }, []);

  // Show whether the note just queued, or the one we waited on, has been sent.
  // If it left the queue unseen (another tab can send it), ask the server.
  const checkQueued = useCallback(
    async ({ body, refused }: QueuedNote, tries = 0) => {
      clearTimeout(nextLook.current);
      looks.current += 1;
      const look = looks.current;
      const isCurrent = () => currentKey.current === noteKey && looks.current === look;
      const queued = await queuedNote(entityType, entityId).catch(() => null);
      if (!isCurrent()) return;
      if (queued) {
        // A newer text, saved in another tab, may have taken the place of this one.
        setStoredBody(queued.body);
        showQueued(queued);
        return;
      }
      const result = await careerData.getNotes(entityType, entityId);
      if (!isCurrent()) return;
      if (result.status !== "real") { // cannot tell: look again at the next change, or after a while
        nextLook.current = setTimeout(() => { if (waiting.current) void checkQueued(waiting.current, tries + 1); }, LOOK_AGAIN_MS * 2 ** Math.min(tries, 5));
        return;
      }
      waiting.current = null;
      const arrived = result.data?.some((saved) => saved.body === body);
      if (!arrived && refused) return;
      setStoredBody(arrived ? body : "");
      setStatus({ kind: arrived ? "saved" : "failed" });
    },
    [entityType, entityId, noteKey, showQueued],
  );

  // Told as soon as this note is settled, as the rest of the queue may take much
  // longer, and also when another tab sent it or looked for it.
  useEffect(() => {
    const sent = (note: QueuedNote) => {
      looks.current += 1;
      waiting.current = null;
      setStoredBody(note.body);
      setStatus({ kind: "saved" });
    };
    const lookAgain = () => { if (waiting.current) void checkQueued(waiting.current); };
    const stops = [
      onWriteSettled((id, outcome) => {
        const note = waiting.current;
        if (note?.id !== id) return;
        if (outcome.sent) sent(note);
        else lookAgain();
      }),
      onQueueFlushed((sentIds) => {
        const note = waiting.current;
        if (note && sentIds.has(note.id)) sent(note);
        else lookAgain();
      }),
      onSavesChanged(lookAgain),
    ];
    return () => {
      stops.forEach((stop) => stop());
      clearTimeout(nextLook.current);
    };
  }, [checkQueued]);

  // Say what became of a save, whether it was started here or on an earlier visit.
  const follow = useCallback(async ({ body: sent, done }: NoteSave) => {
    follows.current += 1;
    const mine = follows.current;
    const isCurrent = () => currentKey.current === noteKey && follows.current === mine;
    setSaving(sent);
    let next: NoteStatus = { kind: "failed" };
    try {
      const result = await done;
      if (result.status === "real") next = { kind: "saved" };
      else if (result.status === "pending") next = { kind: "queued" };
      else if (result.status === "locked") next = { kind: "failed", signIn: true };
    } catch {
      // Keep the failed state: the text stays in the box for another try.
    }
    if (!isCurrent()) return;
    waiting.current = null;
    looks.current += 1;
    if (next.kind === "failed") {
      const kept = await queuedNote(entityType, entityId).catch(() => null);
      if (!isCurrent()) return;
      if (kept?.body === sent) {
        // Refused: it stays on this device. Otherwise it is sent after a new sign-in.
        waiting.current = kept;
        if (kept.refused) next = { kind: "refused" };
      }
    }
    if (next.kind !== "failed") setStoredBody(sent);
    setStatus(next);
    if (next.kind === "queued") {
      const note = { id: "", body: sent };
      waiting.current = note; // until it is known which one, or that it was sent already
      await checkQueued(note);
    }
    if (isCurrent()) setSaving(null);
  }, [entityType, entityId, noteKey, checkQueued]);

  useEffect(() => {
    currentKey.current = noteKey;
    follows.current += 1;
    looks.current += 1;
    edited.current = false;
    waiting.current = null;
    setBody("");
    setStoredBody("");
    setSaving(null);
    setStatus({ kind: "idle" });
    if (isGuest) return;
    const running = noteBeingSaved(entityType, entityId);
    if (running) {
      setBody(running.body);
      void follow(running);
      return;
    }
    let active = true;
    void (async () => {
      // A note still waiting to be sent is newer than anything on the server.
      // Read the queue first: if the note is sent meanwhile, the server has it.
      const queued = await queuedNote(entityType, entityId).catch(() => null);
      if (!active) return;
      if (queued) {
        setStoredBody(queued.body);
        if (!edited.current) setBody(queued.body);
        showQueued(queued);
        return;
      }
      const result = await careerData.getNotes(entityType, entityId);
      if (!active) return;
      if (result.status !== "real") {
        if (!edited.current) setStatus({ kind: "load_failed" });
        return;
      }
      // Never replace text the learner typed while the note was loading.
      if (result.data?.length && !edited.current) {
        setBody(result.data[0].body);
        setStoredBody(result.data[0].body);
        setStatus({ kind: "saved" });
      }
    })();
    return () => {
      active = false;
    };
  }, [entityType, entityId, isGuest, noteKey, showQueued, follow]);

  const onChangeText = (text: string) => {
    edited.current = true;
    setBody(text);
    // The failure line says the text is still in the box; it no longer is.
    if (status.kind === "failed" && !text.trim()) setStatus({ kind: "idle" });
  };

  const onSave = () => {
    void follow({ body, done: careerData.upsertNote(entityType, entityId, body) });
  };

  const hasText = body.trim().length > 0;
  const unsaved = hasText && body !== (saving ?? storedBody);
  const cleared = !hasText && storedBody.length > 0;
  const refused = status.kind === "refused" && hasText && !unsaved;
  const failed = saving === null && (status.kind === "failed" || refused);
  const queued = status.kind === "queued" && hasText && !unsaved;
  const unclear = status.kind === "queued" && status.unclear;
  const hint = isGuest
    ? "Create an account to keep private notes."
    : hintFor(status, { unsaved, cleared, saving: saving !== null });

  return (
    <View style={[styles.wrap, style]}>
      <Text style={[styles.title, { color: colors.text }]}>📝 My notes</Text>

      <View
        style={[
          styles.inputWrap,
          { backgroundColor: colors.inputBg, borderColor: colors.inputBorder },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.text }]}
          value={body}
          onChangeText={onChangeText}
          accessibilityLabel="My notes"
          editable={!isGuest}
          placeholder="Jot a thought about this…"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
        />
      </View>

      <Text
        accessibilityLiveRegion="polite"
        style={[
          styles.hint,
          { color: !isGuest && (failed || (saving === null && queued && unclear === "long")) ? colors.red : colors.textMuted },
        ]}
      >
        {hint}
      </Text>

      <SifterButton
        label={failed ? "Try again" : queued ? (unclear ? "Check now" : "Send now") : "Save note"}
        icon="💾"
        onPress={onSave}
        variant="ghost"
        size="sm"
        loading={saving !== null}
        disabled={isGuest || !(unsaved || queued || refused)}
        fullWidth={false}
        style={{ alignSelf: "flex-start" }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  title: { fontSize: FontSize.md, fontWeight: "800" },
  inputWrap: {
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
  },
  input: { minHeight: 80, paddingVertical: 11, fontSize: FontSize.md },
  hint: {
    fontSize: FontSize.xs,
    fontWeight: "600",
    lineHeight: FontSize.xs * 1.5,
  },
});

export default NotesWidget;
