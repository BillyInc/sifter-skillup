/**
 * NotesFab — a floating action button (bottom-right) that opens a global
 * quick-note hub. Tapping it opens a lightweight modal to jot a note without
 * leaving the current screen.
 *
 * Saves go through careerData.upsertNote — the SAME single note mutation the
 * per-entity NotesWidget uses — so both surfaces share one payload shape and
 * one offline-first behaviour (careerData queues + flushes internally).
 *
 * Text that could not be saved stays in the box. A note sent later and refused
 * by the server has no page of its own to say so, so it comes back here.
 *
 * Self-contained: drop <NotesFab /> onto any screen. It carries its own modal
 * state and styling.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  TextInput,
  TouchableWithoutFeedback,
} from "react-native";
import { useTheme, Spacing, FontSize, Radius, Shadow, Brand } from "../../theme";
import { careerData } from "../../lib/careerData";
import { dropRefusedWrite, refusedNote } from "../../lib/careerCache";
import type { NoteEntityType } from "../../types/career";
import { useAuth } from "@/hooks/useAuth";

export interface NotesFabProps {
  /** Optional entity context stamped onto the note. Defaults to a global note. */
  entityType?: NoteEntityType;
  entityId?: string;
}

export function NotesFab({ entityType = "global", entityId }: NotesFabProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The refused note shown in the box, if any.
  const refusedId = useRef<string | null>(null);
  const userId = useAuth().user?.id;
  const currentUser = useRef(userId);
  const typed = useRef("");
  typed.current = body;

  // One account's text must not be offered to the next.
  useEffect(() => {
    if (currentUser.current === userId) return;
    currentUser.current = userId;
    refusedId.current = null;
    setBody("");
    setStatus(null);
  }, [userId]);

  const onOpen = () => {
    setOpen(true);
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
        accessibilityLabel="Quick note"
        style={[styles.fab, { backgroundColor: Brand.primary }, Shadow.lg]}
      >
        <Text style={styles.fabIcon}>📝</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <TouchableWithoutFeedback onPress={close}>
          <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
            <TouchableWithoutFeedback onPress={() => {}}>
              <View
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
                  📝 Quick note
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
                    style={[styles.input, { color: colors.text }]}
                    value={body}
                    onChangeText={setBody}
                    accessibilityLabel="Your quick note"
                    placeholder="Jot something down…"
                    placeholderTextColor={colors.textMuted}
                    multiline
                    autoFocus
                    textAlignVertical="top"
                  />
                </View>

                {/* Always there: a live region added with its text is not read out. */}
                <Text
                  accessibilityLiveRegion="polite"
                  style={[status ? styles.status : styles.noStatus, { color: colors.textMuted }]}
                >
                  {status ?? ""}
                </Text>

                <View style={styles.actions}>
                  <Pressable onPress={close} hitSlop={8} style={styles.btn}>
                    <Text style={[styles.btnText, { color: colors.textMuted }]}>
                      Close
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={onSave}
                    hitSlop={8}
                    disabled={busy || body.trim().length === 0}
                    style={[
                      styles.btn,
                      styles.saveBtn,
                      {
                        backgroundColor: colors.accent,
                        opacity: body.trim().length === 0 || busy ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.btnText, { color: colors.textInverse }]}
                    >
                      {busy ? "Saving…" : "Save note"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
}

export default NotesFab;

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: Spacing.lg,
    bottom: Spacing.xl,
    width: 52,
    height: 52,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  fabIcon: { fontSize: 22 },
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
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.lg,
  },
  saveBtn: { minWidth: 110, alignItems: "center" },
  btnText: { fontSize: FontSize.sm, fontWeight: "800" },
});
