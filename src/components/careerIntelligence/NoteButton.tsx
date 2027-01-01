/**
 * NoteButton — "Add a note", beside the thing the note is about. It opens a
 * small dialog, so the page stays where it is. Without an entity it writes a
 * general note.
 *
 * Saves go through careerData.upsertNote — the SAME single note mutation the
 * per-entity NotesWidget uses — so both surfaces share one payload shape and
 * one offline-first behaviour (careerData queues + flushes internally).
 *
 * Text that could not be saved stays in the box. A note sent later and refused
 * by the server has no page of its own to say so, so it comes back here.
 *
 * A guest cannot open My World, where notes are read, so nothing is kept for one.
 *
 * It carries its own modal state and styling.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  Platform,
  TextInput,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, FontSize, Radius, Shadow } from "../../theme";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { careerData } from "../../lib/careerData";
import { dropRefusedWrite, refusedNote } from "../../lib/careerCache";
import type { NoteEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";

export interface NoteButtonProps {
  /** Optional entity context stamped onto the note. Defaults to a global note. */
  entityType?: NoteEntityType;
  entityId?: string;
  /** The thing's name, so a list of these buttons can be told apart. */
  about?: string;
  /** The note reached the account, or waits on this device to be sent. */
  onSaved?: () => void;
}

export function NoteButton({ entityType = "global", entityId, about, onSaved }: NoteButtonProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The refused note shown in the box, if any.
  const refusedId = useRef<string | null>(null);
  const { user } = useAuth();
  const userId = user?.id;
  const isGuest = !user || user.auth_provider === "guest";
  const currentUser = useRef(userId);
  const typed = useRef("");
  typed.current = body;
  const input = useRef<TextInput>(null);

  // Not autoFocus on web: the Modal must see what had focus before, or it
  // cannot give it back to the notes button on closing.
  useEffect(() => {
    if (open && !isGuest && Platform.OS === "web") input.current?.focus();
  }, [open, isGuest]);

  // One account's text must not be offered to the next.
  useEffect(() => {
    if (currentUser.current === userId) return;
    currentUser.current = userId;
    refusedId.current = null;
    setBody("");
    setStatus(null);
  }, [userId]);

  const title = about ? `Note about ${about}` : "Add a note";

  const onOpen = () => {
    setOpen(true);
    if (isGuest) return;
    void refusedNote(entityType, entityId)
      .then((note) => {
        // Never replace text already typed.
        if (!note || typed.current || currentUser.current !== userId) return;
        refusedId.current = note.id;
        setBody(note.body);
        setStatus(
          "This note wasn't accepted, so it isn't saved to your account. Change it and save again, or clear the box and close to discard it.",
        );
      })
      .catch(() => undefined);
  };

  const settleRefused = () => {
    if (refusedId.current) void dropRefusedWrite(refusedId.current).catch(() => undefined);
    refusedId.current = null;
  };

  const close = () => {
    // Clearing the box is how a refused note is discarded.
    if (!body.trim() && !busy) settleRefused();
    setOpen(false);
    setStatus(null);
  };

  const onSave = async () => {
    const text = body.trim();
    if (!text || busy) return;
    const author = userId;
    setBusy(true);
    try {
      // Same single mutation the NotesWidget uses; it handles the offline
      // queue + flush internally, so both surfaces behave identically.
      const result = await careerData.upsertNote(entityType, entityId, text);
      if (currentUser.current !== author) return;
      if (result.status === "real" || result.status === "pending") {
        setBody("");
        settleRefused();
        onSaved?.();
      }
      setStatus(
        result.status === "real"
          ? "Note saved."
          : (result.meta?.notice ?? "Couldn't save that note right now."),
      );
    } catch {
      if (currentUser.current === author) setStatus("Couldn't save that note right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={about ? `Add a note about ${about}` : "Add a note"}
        style={styles.trigger}
      >
        <Feather name="edit-3" size={14} color={colors.accentRole.action} />
        <Text style={[styles.triggerText, { color: colors.accentRole.action }]}>Add a note</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        // The web Modal takes Escape and is a dialog only once its animation ends.
        animationType={Platform.OS === "web" ? "none" : "fade"}
        onRequestClose={close}
        {...(Platform.OS === "web" ? { "aria-label": title } : null)}
      >
        {/* Taps only: a Pressable here would be a Tab stop without a name. */}
        <View
          testID="quick-note-backdrop"
          onStartShouldSetResponder={() => true}
          onResponderRelease={close}
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        >
          <View
            onStartShouldSetResponder={() => true}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.cardElevated,
                borderColor: colors.border,
              },
              Shadow.lg,
            ]}
          >
            <Text style={[styles.title, { color: colors.text }]}>
              {title}
            </Text>
            <View
              style={[
                styles.inputWrap,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                },
              ]}
            >
              <TextInput
                ref={input}
                style={[styles.input, { color: colors.text }]}
                value={body}
                onChangeText={setBody}
                accessibilityLabel="Your quick note"
                placeholder="Jot something down…"
                placeholderTextColor={colors.textMuted}
                multiline
                // Saving empties the box: nothing may be typed into it until then.
                editable={!isGuest && !busy}
                autoFocus={!isGuest && Platform.OS !== "web"}
                textAlignVertical="top"
              />
            </View>

            {/* Always there: a live region added with its text is not read out. */}
            <Text
              accessibilityLiveRegion="polite"
              style={[status || isGuest ? styles.status : styles.noStatus, { color: colors.textMuted }]}
            >
              {isGuest ? "Create an account to keep private notes." : status ?? ""}
            </Text>

            <View style={styles.actions}>
              <Pressable onPress={close} accessibilityRole="button" style={styles.btn}>
                <Text style={[styles.btnText, { color: colors.textMuted }]}>
                  Close
                </Text>
              </Pressable>
              <Pressable
                onPress={onSave}
                accessibilityRole="button"
                disabled={isGuest || busy || body.trim().length === 0}
                style={[
                  styles.btn,
                  styles.saveBtn,
                  {
                    backgroundColor: colors.accentRole.fill,
                    opacity: body.trim().length === 0 || busy ? 0.5 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.btnText, { color: colors.accentRole.onFill }]}
                >
                  {busy ? "Saving…" : "Save note"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default NoteButton;

const styles = StyleSheet.create({
  trigger: {
    minHeight: TOUCH_TARGET_MIN,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  triggerText: { fontSize: FontSize.md, fontWeight: "600" },
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  sheet: {
    width: "100%",
    maxWidth: 380,
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  title: { fontSize: FontSize.lg, fontWeight: "800" },
  inputWrap: {
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
  },
  input: { minHeight: 100, paddingVertical: 11, fontSize: FontSize.md },
  status: { fontSize: FontSize.xs, fontWeight: "600" },
  // Out of the layout while empty, so it adds no gap.
  noStatus: { position: "absolute" },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  btn: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.lg,
  },
  saveBtn: { minWidth: 110, alignItems: "center" },
  btnText: { fontSize: FontSize.sm, fontWeight: "800" },
});
