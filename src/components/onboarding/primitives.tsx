/**
 * Shared onboarding form building blocks.
 *
 * Selectors that depend on CCMAS/NCE/IBASS data accept a `comingSoon` flag so
 * they render an honest "Live soon" state instead of an empty dropdown.
 */
import React, { useId, useState } from "react";
import { Feather } from "@expo/vector-icons";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ScrollView,
  Switch,
  Platform,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "../../theme";
import { LockedPill } from "../careerIntelligence/ComingSoon";
import { listboxRole, LiveStatus, SpacePressable, a11yState, a11yToggle, focusFieldBox, onboardingFocusScope, webNoTabStop } from "./a11y";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";

export interface ChoiceOption {
  label: string;
  value: string;
}

export function Stepper({
  step,
  total,
  onBack,
}: {
  step: number;
  total: number;
  onBack?: () => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.stepper}>
      {onBack ? (
        <TouchableOpacity accessibilityRole="button" onPress={onBack} hitSlop={10} style={styles.stepBack}>
          <Text
            style={[
              styles.stepBackText,
              { color: colors.accentRole.action },
              CompassFonts.bodyBold,
            ]}
          >
            Back
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.stepBack} />
      )}
      <Text
        style={[
          styles.stepLabel,
          { color: colors.textRole.muted },
          CompassFonts.body,
        ]}
      >
        Step {step} of {total}
      </Text>
      <View style={styles.stepDots}>
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.stepDot,
              {
                backgroundColor:
                  i < step ? colors.accentRole.action : colors.borderRole.subtle,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

export function OptionCard({
  icon,
  title,
  subtitle,
  selected,
  accessibilityLabel,
  onPress,
  tabStop,
}: {
  icon?: React.ComponentProps<typeof Feather>["name"];
  title: string;
  subtitle?: string;
  selected?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
  /**
   * Roving tabindex for a radiogroup that handles arrow keys (web only): pass
   * `false` for every card except the checked one, so the group is one Tab stop.
   * Left undefined, the card keeps its normal tab stop.
   */
  tabStop?: boolean;
}) {
  const { colors } = useTheme();
  const subtitleId = useId();

  return (
    <SpacePressable
      accessibilityRole="radio"
      {...a11yState({ checked: Boolean(selected) })}
      accessibilityLabel={accessibilityLabel ?? title}
      // The label is the title; the subtitle is its description (web), so it is
      // read once, after the name and state, rather than as part of the name.
      {...(subtitle && Platform.OS === "web" ? { "aria-describedby": subtitleId } : null)}
      {...(tabStop === false ? webNoTabStop() : null)}
      pressedOpacity={0.85}
      onPress={onPress}
      style={[
        styles.optionCard,
        {
          backgroundColor: colors.surface.raised,
          borderColor: selected
            ? colors.accentRole.action
            : colors.borderRole.subtle,
          borderWidth: selected ? 2 : 1,
          // The thicker selected border takes its extra pixel from the padding,
          // so choosing a card never changes its box (or moves Continue).
          padding: Spacing.lg - (selected ? 1 : 0),
        },
      ]}
    >
      {icon ? (
        <View style={styles.optionIcon}>
          <Feather name={icon} size={20} color={colors.textRole.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.optionTitle,
            { color: colors.textRole.primary },
            CompassFonts.bodyBold,
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            nativeID={subtitleId}
            style={[
              styles.optionSub,
              { color: colors.textRole.muted },
              CompassFonts.body,
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {/* Always laid out, only shown when chosen: if it appeared on selection it
          would narrow the text column and could wrap the subtitle onto another
          line, moving everything below the card. The state itself reaches
          assistive tech through the radio's checked state, not this text. */}
      <Text
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.optionCheck,
          { color: colors.accentRole.action, opacity: selected ? 1 : 0 },
          CompassFonts.bodyBold,
        ]}
      >
        Selected
      </Text>
    </SpacePressable>
  );
}

export function ChoiceChips({
  options,
  value,
  onChange,
  multi,
  label,
  maxSelected,
  neutralValue,
}: {
  options: ChoiceOption[];
  value: string | string[] | undefined;
  onChange: (value: any) => void;
  multi?: boolean;
  label?: string;
  maxSelected?: number;
  /**
   * An option that is the resting/default answer (e.g. "I don't know yet").
   * It still reports selected to assistive tech, but is drawn with a quiet
   * outline instead of the solid action fill, so it does not read as a choice.
   */
  neutralValue?: string;
}) {
  const { colors } = useTheme();
  const selectedSet = new Set(
    Array.isArray(value) ? value : value ? [value] : [],
  );

  const toggle = (v: string) => {
    if (multi) {
      const next = new Set(selectedSet);
      if (next.has(v)) {
        next.delete(v);
      } else if (!maxSelected || next.size < maxSelected) {
        next.add(v);
      }
      onChange(Array.from(next));
    } else {
      onChange(v);
    }
  };

  return (
    <View style={{ gap: Spacing.sm }}>
      {label ? (
        <Text
          style={[
            styles.fieldLabel,
            { color: colors.textRole.secondary },
            CompassFonts.bodyBold,
          ]}
        >
          {label}
          {multi && maxSelected ? ` (${selectedSet.size}/${maxSelected})` : ""}
        </Text>
      ) : null}
      <View style={styles.chipWrap}>
        {options.map((o) => {
          const on = selectedSet.has(o.value);
          const quiet = on && neutralValue !== undefined && o.value === neutralValue;
          const solid = on && !quiet;
          return (
            <TouchableOpacity
              key={o.value}
              activeOpacity={0.85}
              onPress={() => toggle(o.value)}
              accessibilityRole="button"
              accessibilityLabel={label ? `${label}: ${o.label}` : o.label}
              {...a11yToggle(on)}
              style={[
                styles.chip,
                {
                  backgroundColor: solid
                    ? colors.accentRole.action
                    : quiet
                      ? colors.surface.subtle
                      : colors.surface.raised,
                  borderColor: solid
                    ? colors.accentRole.action
                    : colors.borderRole.subtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: solid
                      ? colors.textRole.inverse
                      : colors.textRole.primary,
                  },
                  CompassFonts.bodyBold,
                ]}
              >
                {o.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export function SelectField({
  label,
  value,
  placeholder = "Select...",
  options = [],
  onSelect,
  comingSoon,
  hint,
}: {
  label?: string;
  value?: string;
  placeholder?: string;
  options?: ChoiceOption[];
  onSelect?: (value: string) => void;
  comingSoon?: boolean;
  hint?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selectedLabel = options.find((o) => o.value === value)?.label;
  const searchable = options.length > 8;
  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions = normalizedQuery
    ? options.filter((o) => o.label.toLowerCase().includes(normalizedQuery))
    : options;

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text
          style={[
            styles.fieldLabel,
            { color: colors.textRole.secondary },
            CompassFonts.bodyBold,
          ]}
        >
          {label}
        </Text>
      ) : null}
      <TouchableOpacity
        activeOpacity={comingSoon ? 1 : 0.85}
        onPress={() => !comingSoon && setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label ? `${label}: ` : ""}${
          comingSoon
            ? "available once your institution data is added"
            : selectedLabel ?? placeholder
        }`}
        {...a11yState({ expanded: open, disabled: Boolean(comingSoon) })}
        style={[
          styles.select,
          {
            backgroundColor: colors.surface.subtle,
            borderColor: colors.borderRole.subtle,
          },
        ]}
      >
        <Text
          style={[
            styles.selectText,
            {
              color: selectedLabel
                ? colors.textRole.primary
                : colors.textRole.placeholder,
            },
            CompassFonts.body,
          ]}
          numberOfLines={1}
        >
          {comingSoon
            ? "Available once your institution data is added"
            : selectedLabel ?? placeholder}
        </Text>
        {comingSoon ? (
          <LockedPill label="Live soon" />
        ) : (
          <View
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Feather name="chevron-down" size={18} color={colors.textRole.muted} />
          </View>
        )}
      </TouchableOpacity>
      {hint ? (
        <Text
          style={[
            styles.hint,
            { color: colors.textRole.muted },
            CompassFonts.body,
          ]}
        >
          {hint}
        </Text>
      ) : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
        // react-native-web renders the modal as role="dialog"; name it. Native
        // ignores the extra prop.
        {...({ "aria-label": label ?? "Select" } as object)}
      >
        <TouchableOpacity
          accessible={false}
          focusable={false}
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={close}
        >
          <TouchableOpacity
            accessible={false}
            focusable={false}
            activeOpacity={1}
            {...onboardingFocusScope()}
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.surface.raised,
                borderColor: colors.borderRole.subtle,
              },
            ]}
          >
            <Text
              style={[
                styles.modalTitle,
                { color: colors.textRole.primary },
                CompassFonts.bodyBold,
              ]}
            >
              {label ?? "Select"}
            </Text>
            {searchable ? (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search options"
                accessibilityLabel={`Search ${label ?? "options"}`}
                placeholderTextColor={colors.textRole.placeholder}
                style={[
                  styles.modalSearch,
                  {
                    backgroundColor: colors.surface.subtle,
                    borderColor: colors.borderRole.subtle,
                    color: colors.textRole.primary,
                  },
                  CompassFonts.body,
                ]}
                autoCorrect={false}
              />
            ) : null}
            <LiveStatus
              message={
                !normalizedQuery
                  ? ""
                  : filteredOptions.length === 0
                    ? "No matching options"
                    : `${filteredOptions.length} ${filteredOptions.length === 1 ? "option matches" : "options match"}`
              }
            />
            <ScrollView
              style={{ maxHeight: 360 }}
              role={listboxRole()}
              accessibilityLabel={label ?? "Options"}
            >
              {filteredOptions.map((o) => (
                <SpacePressable
                  key={o.value}
                  role="option"
                  accessibilityLabel={o.label}
                  {...a11yState({ selected: value === o.value })}
                  style={[
                    styles.modalRow,
                    { borderBottomColor: colors.borderRole.subtle },
                  ]}
                  onPress={() => {
                    onSelect?.(o.value);
                    close();
                  }}
                >
                  <Text
                    style={[
                      styles.modalRowText,
                      { color: colors.textRole.primary },
                      CompassFonts.body,
                    ]}
                  >
                    {o.label}
                  </Text>
                  {value === o.value ? (
                    <Text
                      style={[
                        styles.selectedText,
                        { color: colors.accentRole.action },
                        CompassFonts.bodyBold,
                      ]}
                    >
                      Selected
                    </Text>
                  ) : null}
                </SpacePressable>
              ))}
              {filteredOptions.length === 0 ? (
                <Text
                  style={[
                    styles.empty,
                    { color: colors.textRole.muted },
                    CompassFonts.body,
                  ]}
                >
                  No matching options
                </Text>
              ) : null}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

export function SearchField({
  label,
  value,
  onChangeText,
  placeholder = "Search...",
  comingSoon,
  accessibilityLabel,
  onKeyPress,
  onBlur,
  combobox,
}: {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  comingSoon?: boolean;
  /** Overrides the accessible name. Defaults to the visible label, then the placeholder. */
  accessibilityLabel?: string;
  onKeyPress?: TextInputProps["onKeyPress"];
  /**
   * Exposes the field as a combobox that controls a listbox (web only). The
   * parent owns the listbox and the ids.
   */
  combobox?: { expanded: boolean; listId?: string; activeId?: string };
}) {
  const { colors } = useTheme();
  const comboProps =
    combobox && Platform.OS === "web"
      ? ({
          role: "combobox",
          "aria-expanded": combobox.expanded,
          "aria-controls": combobox.expanded ? combobox.listId : undefined,
          "aria-activedescendant": combobox.activeId,
          "aria-autocomplete": "list",
        } as object)
      : null;

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text
          style={[
            styles.fieldLabel,
            { color: colors.textRole.secondary },
            CompassFonts.bodyBold,
          ]}
        >
          {label}
        </Text>
      ) : null}
      <View
        {...focusFieldBox()}
        style={[
          styles.search,
          {
            backgroundColor: colors.surface.subtle,
            borderColor: colors.borderRole.subtle,
          },
        ]}
      >
        <View
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Feather name="search" size={16} color={colors.textRole.muted} />
        </View>
        <TextInput
          style={[
            styles.searchInput,
            { color: colors.textRole.primary },
            CompassFonts.body,
          ]}
          value={value}
          onChangeText={onChangeText}
          onKeyPress={onKeyPress}
          onBlur={onBlur}
          placeholder={placeholder}
          placeholderTextColor={colors.textRole.placeholder}
          editable={!comingSoon}
          accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
          {...comboProps}
           autoCorrect={false}
         />
         {value ? (
           <TouchableOpacity
             accessibilityRole="button"
             accessibilityLabel={`Clear ${label?.toLowerCase() ?? "search"}`}
             onPress={() => onChangeText("")}
             style={styles.clearInputButton}
           >
             <Text style={[styles.clearInputText, { color: colors.textRole.muted }]}>Clear</Text>
           </TouchableOpacity>
         ) : null}
         {comingSoon ? <LockedPill label="Live soon" /> : null}
      </View>
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.toggleRow}>
      <Text
        style={[
          styles.toggleLabel,
          { color: colors.textRole.primary },
          CompassFonts.body,
        ]}
      >
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{
          true: colors.accentRole.action,
          false: colors.borderRole.subtle,
        }}
        thumbColor={
          Platform.OS === "android"
            ? value
              ? colors.textRole.inverse
              : "#f4f3f4"
            : undefined
        }
      />
    </View>
  );
}

export const onboardingFieldStyle: ViewStyle = { gap: 6 };

const styles = StyleSheet.create({
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  stepBack: { minWidth: 64, minHeight: TOUCH_TARGET_MIN, justifyContent: "center" },
  stepBackText: { fontSize: FontSize.md },
  stepLabel: { fontSize: FontSize.md },
  stepDots: {
    flexDirection: "row",
    gap: 5,
    minWidth: 64,
    justifyContent: "flex-end",
  },
  stepDot: { width: 18, height: 6, borderRadius: 3 },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
  },
  optionIcon: { minWidth: 36 },
  optionTitle: { fontSize: FontSize.lg },
  optionSub: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
    marginTop: 2,
  },
  optionCheck: { fontSize: FontSize.md },
  fieldLabel: { fontSize: FontSize.md },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  chip: {
    borderWidth: 1.5,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    minHeight: 44,
    justifyContent: "center",
  },
  chipText: { fontSize: FontSize.md },
  select: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 13,
    minHeight: 48,
  },
  selectText: { flex: 1, fontSize: FontSize.md },
  hint: { fontSize: FontSize.md },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: Spacing.xl,
  },
  modalSheet: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    marginBottom: Spacing.xs,
  },
  modalSearch: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: FontSize.md,
  },
  modalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
    paddingVertical: 13,
    minHeight: TOUCH_TARGET_MIN,
    borderBottomWidth: 1,
  },
  modalRowText: { flex: 1, fontSize: FontSize.md },
  selectedText: { fontSize: FontSize.md },
  empty: {
    paddingVertical: Spacing.lg,
    textAlign: "center",
    fontSize: FontSize.md,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 0,
    minHeight: 48,
  },
  // The input itself is the tap target for the whole row, so it fills the
  // 44px minimum rather than collapsing to its text line.
  searchInput: { flex: 1, fontSize: FontSize.md, minHeight: TOUCH_TARGET_MIN },
  clearInputButton: { minHeight: TOUCH_TARGET_MIN, minWidth: TOUCH_TARGET_MIN, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.xs },
  clearInputText: { fontSize: FontSize.md, fontWeight: "700" },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
  },
  toggleLabel: {
    flex: 1,
    fontSize: FontSize.md,
    paddingRight: Spacing.md,
  },
});
