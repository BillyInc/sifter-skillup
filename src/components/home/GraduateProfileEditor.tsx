/**
 * Edit the saved graduate profile in place. Opens GraduateSetupForm prefilled
 * from the saved profile. The draft is local: Cancel or a failed save leave the
 * saved profile untouched, and a save in flight cannot be submitted again.
 */
import React from "react";
import { View, Text, Platform } from "react-native";
import { useTheme, CompassFonts } from "../../theme";
import { GraduateSetupForm } from "../onboarding/GraduateSetupForm";
import type { StartingPointProfile } from "../../types/onboarding";
import {
  graduateEditChanged,
  graduateEditDraft,
  saveGraduateEdit,
} from "../../lib/graduateProfileEdit";
import { homeStyles as styles } from "./StageHome";

export interface GraduateProfileEditorProps {
  saved: StartingPointProfile;
  userId?: string | null;
  /** The server confirmed the save; the caller replaces its copy of the profile. */
  onSaved: (profile: StartingPointProfile) => void;
  onCancel: () => void;
}

export function GraduateProfileEditor({
  saved,
  userId,
  onSaved,
  onCancel,
}: GraduateProfileEditorProps) {
  const { colors } = useTheme();
  const [draft, setDraft] = React.useState<Partial<StartingPointProfile>>(() =>
    graduateEditDraft(saved),
  );
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  const alive = React.useRef(true);
  const headingRef = React.useRef<unknown>(null);

  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Move focus into the editor when it opens so keyboard and screen-reader
  // users land on it rather than on the button they pressed.
  React.useEffect(() => {
    const node = headingRef.current as { focus?: () => void } | null;
    if (Platform.OS === "web" && node && typeof node.focus === "function")
      node.focus();
  }, []);

  const patch = (p: Partial<StartingPointProfile>) => {
    setError(null);
    setDraft((prev) => ({ ...prev, ...p }));
  };

  const save = async () => {
    if (inFlight.current) return;
    if (!graduateEditChanged(saved, draft)) {
      onCancel();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const result = await saveGraduateEdit(saved, draft, userId);
    inFlight.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (result.ok) onSaved(result.profile);
    else setError(result.message);
  };

  const cancel = () => {
    if (inFlight.current) return;
    onCancel();
  };

  return (
    <View
      style={[
        styles.primary,
        {
          backgroundColor: colors.surface.raised,
          borderColor: colors.borderRole.subtle,
        },
      ]}
      testID="graduate-editor"
    >
      <Text
        ref={headingRef as never}
        accessibilityRole="header"
        // Focusable programmatically (web tabIndex -1) so focus can land here.
        {...(Platform.OS === "web" ? ({ tabIndex: -1 } as object) : null)}
        style={[
          styles.eyebrow,
          { color: colors.accentRole.action },
          CompassFonts.bodyBold,
        ]}
        testID="graduate-editor-heading"
      >
        Edit education details
      </Text>
      <GraduateSetupForm
        value={draft}
        onChange={patch}
        onContinue={save}
        submitLabel="Save changes"
        busy={busy}
        error={error}
        onCancel={cancel}
      />
    </View>
  );
}

export default GraduateProfileEditor;
