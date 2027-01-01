/**
 * Choose what a saved plan is about: a field, an area in it, or a role.
 *
 * It lists the same fields, areas and roles as Explore. The server checks the
 * choice again and writes the catalogue's own name.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";
import { rolesForPathwaySelection } from "@/lib/areaRoleOptions";
import { careerData, type DomainClusterGroup } from "@/lib/careerData";
import { formatCareerLabel } from "@/lib/careerLabels";
import { visibleDomainAreas } from "@/lib/d078RoutePresentation";
import { areaTarget, fieldTarget, roleTarget } from "@/lib/planView";
import type { DomainV2 } from "@/types/career";
import type { PlanTarget, SavedPlan } from "@/types/careerPlan";
import { PlanAlert, PlanButton, PlanDialog, PlanText, focusOn, headingLevel, planStyles } from "./planUi";

const LIST_FAILED = "We could not load the catalogue. Try again.";

/** "Co Pilot" and "co-pilot" are the same search. */
const searchText = (text: string) => text.trim().toLowerCase().replace(/[\s_-]+/g, " ");

type Field = { id: string; name: string };
type Loaded<T> = { is: "loading" } | { is: "failed" } | { is: "ready"; data: T };

export function TargetDialog({
  entry,
  visible,
  onClose,
  onChoose,
}: {
  entry: SavedPlan | null;
  visible: boolean;
  onClose: () => void;
  onChoose: (entry: SavedPlan, target: PlanTarget | null) => void;
}) {
  const { colors } = useTheme();
  const [fields, setFields] = useState<Loaded<Field[]>>({ is: "loading" });
  const [field, setField] = useState<Field | null>(null);
  const [detail, setDetail] = useState<Loaded<DomainV2>>({ is: "loading" });
  const [areaId, setAreaId] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const heading = useRef<Text>(null);
  /** Only the newest request may fill the list. */
  const request = useRef(0);

  const loadFields = useCallback(async () => {
    const run = ++request.current;
    setFields({ is: "loading" });
    const answer = await careerData.getDomainClusters();
    if (run !== request.current) return;
    setFields(answer.status === "real" && answer.data ? { is: "ready", data: fieldsOf(answer.data) } : { is: "failed" });
  }, []);

  const openField = async (next: Field) => {
    const run = ++request.current;
    setField(next);
    setAreaId(null);
    setFind("");
    setDetail({ is: "loading" });
    focusOn(heading.current);
    const answer = await careerData.getDomainV2ForStudent(next.id);
    if (run !== request.current) return;
    setDetail(answer.status === "real" && answer.data ? { is: "ready", data: answer.data } : { is: "failed" });
  };

  // Start from the list of fields each time a plan's target is being chosen.
  const planId = visible ? entry?.id : undefined;
  useEffect(() => {
    if (!planId) return;
    setField(null);
    setAreaId(null);
    setFind("");
    void loadFields();
    return () => {
      request.current += 1;
    };
  }, [planId, loadFields]);

  if (!entry) return <PlanDialog visible={false} title="Choose a target" onClose={onClose}>{null}</PlanDialog>;

  const choose = (target: PlanTarget | null) => target && onChoose(entry, target);
  const wanted = searchText(find);
  const matches = (name: string) => searchText(name).includes(wanted);
  const saved = entry.plan.target;

  const domain = field && detail.is === "ready" ? detail.data : null;
  const areas = domain ? visibleDomainAreas(domain) : [];
  const area = areas.find((a) => a.id === areaId) ?? null;
  const roles = domain ? rolesForPathwaySelection(domain, areaId).filter((role) => matches(role.name)) : [];
  const back = (to: () => void) => () => {
    setFind("");
    to();
    focusOn(heading.current);
  };

  return (
    <PlanDialog visible={visible} title="Choose a target" onClose={onClose}>
      <PlanText>For the plan: {entry.plan.title}</PlanText>
      <Text
        ref={heading}
        accessibilityRole="header"
        {...headingLevel(3)}
        style={[styles.heading, CompassFonts.bodyBold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}
      >
        {area ? formatCareerLabel(area.name) : field ? field.name : "Fields"}
      </Text>

      {!field ? (
        <Status state={fields} onRetry={() => void loadFields()}>
          {(all) => {
            const list = all.filter((f) => matches(f.name));
            return (
              <>
                <Find label="Find a field" value={find} onChange={setFind} />
                {list.map((f) => <Row key={f.id} label={f.name} onPress={() => void openField(f)} />)}
                {list.length ? null : <PlanText>No field has that in its name.</PlanText>}
              </>
            );
          }}
        </Status>
      ) : (
        <Status state={detail} onRetry={() => void openField(field)}>
          {(found) => (
            <>
              <View style={planStyles.actions}>
                {area ? (
                  <PlanButton label="Use this specialisation" tone="primary" accessibilityLabel={`Use this specialisation: ${formatCareerLabel(area.name)}`} onPress={() => choose(areaTarget(found.id, area.id, area.name))} />
                ) : (
                  <PlanButton label="Use this field" tone="primary" accessibilityLabel={`Use this field: ${field.name}`} onPress={() => choose(fieldTarget(found.id, field.name))} />
                )}
              </View>
              {!area && areas.length ? (
                <>
                  <PlanText strong>Specialisations in this field</PlanText>
                  {areas.map((a) => <Row key={a.id} label={formatCareerLabel(a.name)} onPress={back(() => setAreaId(a.id))} />)}
                </>
              ) : null}
              <PlanText strong>{area ? "Jobs in this specialisation" : "Jobs in this field"}</PlanText>
              {found.id === "D078" && !area ? (
                <PlanText>Open a specialisation to see its jobs.</PlanText>
              ) : (
                <>
                  <Find label="Find a job" value={find} onChange={setFind} />
                  {roles.map((role) => (
                    <Row
                      key={role.key}
                      label={formatCareerLabel(role.name)}
                      accessibilityLabel={`Use this job: ${formatCareerLabel(role.name)}`}
                      onPress={() => choose(roleTarget(role, areaId))}
                    />
                  ))}
                  {roles.length ? null : <PlanText>{wanted ? "No job here has that in its name." : "No jobs are recorded here yet."}</PlanText>}
                </>
              )}
            </>
          )}
        </Status>
      )}

      <View style={planStyles.actions}>
        {area ? <PlanButton label={`Back to ${field?.name}`} onPress={back(() => setAreaId(null))} /> : null}
        {field ? (
          <PlanButton
            label="Back to all fields"
            onPress={back(() => {
              setField(null);
              if (fields.is !== "ready") void loadFields();
            })}
          />
        ) : null}
        {saved && !field ? <PlanButton label="Remove the target" onPress={() => onChoose(entry, null)} /> : null}
        <PlanButton label="Cancel" onPress={onClose} />
      </View>
    </PlanDialog>
  );
}

function fieldsOf(groups: DomainClusterGroup[]): Field[] {
  const byId = new Map(groups.flatMap((group) => group.domains).map((d) => [d.id, { id: d.id, name: d.name }]));
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function Status<T>({ state, onRetry, children }: { state: Loaded<T>; onRetry: () => void; children: (data: T) => React.ReactNode }) {
  const { colors } = useTheme();
  if (state.is === "ready") return <View style={planStyles.stack}>{children(state.data)}</View>;
  if (state.is === "failed") {
    return (
      <PlanAlert message={LIST_FAILED}>
        <PlanButton label="Try again" onPress={onRetry} />
      </PlanAlert>
    );
  }
  return (
    <View accessibilityLiveRegion="polite" style={styles.loading}>
      <ActivityIndicator color={colors.accentRole.action} />
      <PlanText muted>Loading the catalogue</PlanText>
    </View>
  );
}

function Find({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={planStyles.tight}>
      <PlanText>{label}</PlanText>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        style={[styles.input, CompassFonts.body, { color: colors.textRole.primary, borderColor: colors.borderRole.control, backgroundColor: colors.surface.base }]}
      />
    </View>
  );
}

function Row({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={[styles.row, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}
    >
      <Text style={[styles.rowText, CompassFonts.bodySemibold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: FontSize.lg },
  loading: { alignItems: "center", gap: Spacing.sm, padding: Spacing.lg },
  input: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: FontSize.md },
  row: { minHeight: TOUCH_TARGET_MIN, justifyContent: "center", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs },
  rowText: { fontSize: FontSize.md },
});
