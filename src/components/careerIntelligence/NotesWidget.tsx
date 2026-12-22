/**
 * NotesWidget: a small "My notes" panel for any career-intelligence entity.
 *
 * Loads the learner's latest note for this entity and saves on request. Nothing
 * is kept until the learner presses Save, so the line under the box always says
 * where the text actually is: not saved yet, saved, waiting to be sent, or
 * failed (with the text left in place and a retry).
 */
import React, { useEffect, useRef, useState } from "react";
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
import type { SavedEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";

export interface NotesWidgetProps {
  entityType: SavedEntityType;
  entityId: string;
  style?: StyleProp<ViewStyle>;
}

type NoteStatus =
  | { kind: "idle" | "saved" | "queued" | "load_failed" }
  | { kind: "failed"; signIn?: boolean };

function hintFor(status: NoteStatus, unsaved: boolean): string {
  if (status.kind === "failed") {
    return status.signIn
      ? "Your note was not saved. Copy your text, then sign in again to save it."
      : "Your note was not saved. Your text is still in the box, so you can try again.";
  }
  if (unsaved) return "Not saved yet. Press Save note to keep it.";
  if (status.kind === "saved") return "Note saved to your account.";
  if (status.kind === "queued") {
    return "Not sent yet. We'll send your note when you're back online.";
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

  useEffect(() => {
    currentKey.current = noteKey;
    edited.current = false;
    setBody("");
    setStoredBody("");
    setBusy(false);
    setStatus({ kind: "idle" });
    if (isGuest) return;
    let active = true;
    void (async () => {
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
      }
    })();
    return () => {
      active = false;
    };
  }, [entityType, entityId, isGuest, noteKey]);

  const onChangeText = (text: string) => {
    edited.current = true;
    setBody(text);
    if (status.kind !== "failed") setStatus({ kind: "idle" });
  };

  const onSave = async () => {
    if (busy) return;
    const sent = body;
    const key = noteKey;
    setBusy(true);
    let next: NoteStatus = { kind: "failed" };
    try {
      const result = await careerData.upsertNote(entityType, entityId, sent);
      if (result.status === "real") next = { kind: "saved" };
      else if (result.status === "pending") next = { kind: "queued" };
      else if (result.status === "locked") next = { kind: "failed", signIn: true };
    } catch {
      // Keep the failed state: the text stays in the box for another try.
    }
    if (currentKey.current !== key) return;
    if (next.kind !== "failed") setStoredBody(sent);
    setStatus(next);
    setBusy(false);
  };

  const hasText = body.trim().length > 0;
  const unsaved = hasText && body !== storedBody;
  const failed = status.kind === "failed";
  const hint = isGuest
    ? "Create an account to keep private notes."
    : hintFor(status, unsaved);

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
        label={failed ? "Try again" : "Save note"}
        icon="💾"
        onPress={onSave}
        variant="ghost"
        size="sm"
        loading={busy}
        disabled={isGuest || !unsaved}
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
