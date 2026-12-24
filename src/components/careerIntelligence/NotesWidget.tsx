/**
 * NotesWidget: a small "My notes" panel for any career-intelligence entity.
 *
 * Loads the learner's latest note for this entity and saves on request. Nothing
 * is kept until the learner presses Save, so the line under the box always says
 * where the text actually is: not saved yet, saved, waiting to be sent, or
 * failed (with the text left in place and a retry). A note saved offline is
 * read back from the queue, and the line changes once it has really been sent,
 * or once the server has refused it. A save that has no answer yet is shown as
 * such when the learner comes back, and a newer one replaces it on every open page.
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
import { onQueueFlushed, queuedNote, type QueuedNote } from "../../lib/careerCache";
import { noteOnItsWay, onNoteSave, saveNote, type NoteSave } from "../../lib/noteSaves";
import type { SavedEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";

export interface NotesWidgetProps {
  entityType: SavedEntityType;
  entityId: string;
  style?: StyleProp<ViewStyle>;
}

type NoteStatus =
  | { kind: "idle" | "saved" | "queued" | "refused" | "load_failed" }
  | { kind: "failed"; signIn?: boolean };

function hintFor(
  status: NoteStatus,
  { unsaved, cleared }: { unsaved: boolean; cleared: boolean },
): string {
  if (status.kind === "failed") {
    return status.signIn
      ? "Your note was not saved. Copy your text, then sign in again to save it."
      : "Your note was not saved. Your text is still in the box, so you can try again.";
  }
  if (cleared && status.kind === "refused") {
    return "Clearing the box doesn't remove the note kept on this device. It wasn't accepted, so it isn't in your account.";
  }
  if (cleared) {
    return status.kind === "queued"
      ? "Clearing the box doesn't cancel your note. It is still waiting to be sent."
      : "Clearing the box doesn't delete your saved note. You can delete it in My World.";
  }
  if (unsaved) return "Not saved yet. Press Save note to keep it.";
  if (status.kind === "saved") return "Note saved to your account.";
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
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<NoteStatus>({ kind: "idle" });
  const userId = user?.id;
  // Identifies the note on screen, so a reply for another one is ignored.
  const noteKey = `${userId ?? ""}|${entityType}|${entityId}`;
  const currentKey = useRef(noteKey);
  const edited = useRef(false);
  // The queued note this box is waiting on, if any.
  const waiting = useRef<QueuedNote | null>(null);
  // The save this box is waiting for. An answer to an earlier one says nothing about it.
  const following = useRef<NoteSave | null>(null);

  // A refused note is not waiting for anything but the learner.
  const showQueued = useCallback((note: QueuedNote) => {
    waiting.current = note.refused ? null : note;
    setStatus({ kind: note.refused ? "refused" : "queued" });
  }, []);

  // Show whether the note just queued, or the one we waited on, has been sent.
  // If it left the queue unseen (another tab can send it), ask the server.
  const checkQueued = useCallback(
    async (body: string) => {
      const checked = following.current;
      const isCurrent = () => currentKey.current === noteKey && following.current === checked;
      const queued = await queuedNote(entityType, entityId).catch(() => null);
      if (!isCurrent()) return;
      if (queued) {
        showQueued(queued);
        return;
      }
      const result = await careerData.getNotes(entityType, entityId);
      if (!isCurrent() || result.status !== "real") return;
      waiting.current = null;
      const arrived = result.data?.some((note) => note.body === body);
      if (!arrived) setStoredBody("");
      setStatus({ kind: arrived ? "saved" : "failed" });
    },
    [entityType, entityId, noteKey, showQueued],
  );

  useEffect(
    () =>
      onQueueFlushed((sentIds) => {
        const note = waiting.current;
        if (!note) return;
        if (sentIds.has(note.id)) {
          waiting.current = null;
          setStatus({ kind: "saved" });
        } else {
          void checkQueued(note.body);
        }
      }),
    [checkQueued],
  );

  const follow = useCallback(async (save: NoteSave) => {
    const sent = save.body;
    const isCurrent = () => currentKey.current === noteKey && following.current === save;
    following.current = save;
    waiting.current = null;
    setBusy(true);
    let next: NoteStatus = { kind: "failed" };
    try {
      const result = await save.answer;
      if (result.status === "real") next = { kind: "saved" };
      else if (result.status === "pending") next = { kind: "queued" };
      else if (result.status === "locked") next = { kind: "failed", signIn: true };
    } catch {
      // Keep the failed state: the text stays in the box for another try.
    }
    if (!isCurrent()) return;
    if (next.kind === "failed" && !next.signIn) {
      // Sent from the queue and refused: it stays on this device.
      const kept = await queuedNote(entityType, entityId).catch(() => null);
      if (!isCurrent()) return;
      if (kept?.refused && kept.body === sent) next = { kind: "refused" };
    }
    if (next.kind !== "failed") {
      setStoredBody(sent);
    }
    setStatus(next);
    if (next.kind === "queued") await checkQueued(sent);
    if (isCurrent()) setBusy(false);
  }, [checkQueued, entityId, entityType, noteKey]);

  // Saved on another page that shows the same note. Text not saved yet stays.
  const untouched = useRef(true);
  untouched.current = !body.trim() || body === storedBody || body === following.current?.body;
  useEffect(() => isGuest ? undefined : onNoteSave(entityType, entityId, (save) => {
    if (following.current === save || !untouched.current) return;
    edited.current = true; // what is still loading here is older
    setBody(save.body);
    void follow(save);
  }), [entityType, entityId, follow, isGuest]);

  useEffect(() => {
    currentKey.current = noteKey;
    following.current = null;
    edited.current = false;
    waiting.current = null;
    setBody("");
    setStoredBody("");
    setBusy(false);
    setStatus({ kind: "idle" });
    if (isGuest) return;
    // Its text is newer than what the queue or the server has.
    const onItsWay = noteOnItsWay(entityType, entityId);
    if (onItsWay) {
      setBody(onItsWay.body);
      void follow(onItsWay);
      return;
    }
    let active = true;
    void (async () => {
      // A note still waiting to be sent is newer than anything on the server.
      // Read the queue first: if the note is sent meanwhile, the server has it.
      const queued = await queuedNote(entityType, entityId).catch(() => null);
      if (!active) return;
      if (queued) {
        if (following.current) return;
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
  }, [entityType, entityId, follow, isGuest, noteKey, showQueued]);

  const onChangeText = (text: string) => {
    edited.current = true;
    setBody(text);
    // The failure line says the text is still in the box; it no longer is.
    if (status.kind === "failed" && !text.trim()) setStatus({ kind: "idle" });
  };

  // Newer text can be saved at once: it is sent after the one on its way.
  const saving = busy && body === following.current?.body;
  const onSave = () => {
    if (!saving) void follow(saveNote(entityType, entityId, body));
  };

  const hasText = body.trim().length > 0;
  const unsaved = hasText && body !== storedBody;
  const cleared = !hasText && storedBody.length > 0;
  const refused = status.kind === "refused" && hasText && !unsaved;
  const failed = status.kind === "failed" || refused;
  const queued = status.kind === "queued" && hasText && !unsaved;
  const hint = isGuest
    ? "Create an account to keep private notes."
    : hintFor(status, { unsaved, cleared });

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
          { color: !isGuest && failed ? colors.red : colors.textMuted },
        ]}
      >
        {hint}
      </Text>

      <SifterButton
        label={failed ? "Try again" : queued ? "Send now" : "Save note"}
        icon="💾"
        onPress={onSave}
        variant="ghost"
        size="sm"
        loading={saving}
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
