/**
 * MyWorldScreen — the student's My World tab.
 *
 * Two faces, gated by a single feature flag (`featureFlags.myWorldLive`):
 *
 *  • OFF (pre-launch): the PERSONAL PAGE — the student's OPEN personal hub. It
 *    surfaces the things they've personally collected off the discipline →
 *    domain/role mapping: SAVED domains/roles/programmes (grouped by type, each
 *    tappable into Explore and removable), and PERSONAL NOTES filed into folders
 *    by category (each editable + re-fileable via a bottom-sheet). The
 *    interactive upskilling tracks + Portfolio stay behind a single LOCKED
 *    locked preview card — never the whole tab, only a card inside the page.
 *
 *  • ON (live): the LEARNING-WORLD GATEWAY. My World becomes the doorway into the
 *    interactive upskilling world. It shows a compact character/XP/streak
 *    snapshot, the three primary sections (Tracks · Portfolio · Guild), the SAME
 *    personal saved/notes blocks as the OFF branch, and a "More" grid.
 *
 * All personal data comes from careerData read methods and renders through
 * DataStateView, so empty / coming-soon / locked states are graceful and honest
 * — never mock rows. Data refreshes on focus and after every mutation.
 */
import { openExternalUrl } from "@/lib/safeUrl";
import { CHOICES_ON_DEVICE } from "@/lib/heldOnDevice";
import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Pressable,
  } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  webContainer,
  CompassFonts,
} from "@/theme";
import { Feather } from "@expo/vector-icons";
import { DataStateView, LockedPill } from "@/components/careerIntelligence";
import { careerData, type GuidanceReportPath, type ReportStatus } from "@/lib/careerData";
import { readConsideringId } from "@/lib/jsUniversityStep";
import { isOnlyOnDevice } from "@/lib/personalRows";
import { onQueueFlushed } from "@/lib/careerCache";
import { useSavedItemNames } from "@/lib/savedItemNames";
import { openStudentDocument, shareTextSummary } from "@/lib/provisioningData";
import { LearningPlanShareSheet } from "@/components/careerIntelligence/LearningPlanShareSheet";
import { buildLearningPlanShareInputFromStacks, type LearningPlanShareCopy, type LearningPlanShareInput } from "@/lib/learningPlanShare";
import { exploreNav } from "@/lib/exploreNav";
import { currentRouteItems, currentRouteOpener, currentRouteRows } from "@/lib/currentRoute";
import { getStartingPoint } from "@/lib/startingPoint";
import {
  type DataState,
  type SavedItem,
  type Note,
  type SavedEntityType,
  locked,
} from "@/types/career";
import { useAuth } from "@/hooks/useAuth";
import { withMyWorldLearningGate } from "@/lib/learningGate";
import { featureFlags } from "@/lib/featureFlags";
// Same source of truth as the shell nav: this screen names itself what the
// nav calls it.
import { WORLD_NAV } from "@/lib/worldNav";
import { xpEngine, type XPSnapshot } from "@/lib/XPEngine";
import { streakEngine, type StreakStatus } from "@/lib/StreakEngine";
import { PdfExportButton } from "@/components/careerIntelligence";
import { useD078Runtime } from "@/hooks/useD078Runtime";
import { D078RuntimeStatus } from "@/components/careerIntelligence/D078RuntimeBoundary";
import { isSavedEntityType, noteMeta, savedItemMeta } from "@/screens/myworld/entityMeta";
import { RowBoundary } from "@/components/RowBoundary";
import { GlyphIcon } from "@/components/icons/GlyphIcon";
import { CollectionsSection } from "@/screens/myworld/CollectionsSection";
import { HeldPathNotice } from "@/screens/myworld/HeldPathNotice";
import { PlansSection } from "@/screens/myworld/PlansSection";
import { d078ProgrammeIdFromSnapshot, isD078Snapshot, isSplitD078Snapshot } from "@/lib/d078SnapshotShape";
import { currentRecord, fitsChoices, otherProgramme, savedRecord, type GuidanceRecord } from "@/lib/guidanceRecords";

/** Plural section titles for the saved-items groups (order = display order). */
const SAVED_GROUP_ORDER: { type: SavedEntityType; title: string }[] = [
  { type: "programme", title: "Programmes" },
  { type: "school", title: "Schools" },
  { type: "domain", title: "Domains" },
  { type: "subgroup", title: "Subgroups" },
  { type: "role", title: "Roles" },
  { type: "comparison", title: "Comparisons" },
  { type: "opportunity", title: "Opportunities" },
  { type: "organisation", title: "Employers" },
  { type: "elite_pathway", title: "Pathways" },
  { type: "resource", title: "Saved learning" },
];

/** One row that cannot be drawn; the rest of the page still shows. */
const ROW_UNAVAILABLE = "This one can't be shown right now.";
const SECTION_UNAVAILABLE = "This part of the page can't be shown right now.";

const UNCATEGORISED = "Uncategorised";

/** Read-model returned by the personal-data hook, plus a manual refetch. */
interface PersonalData {
  saved: DataState<SavedItem[]> | null;
  notes: DataState<Note[]> | null;
  refresh: () => void;
}

/** Shared hook: load the personal saved/notes envelopes; refetch on focus and
 *  on demand (after any mutation). Active-guarded so late responses are dropped. */
function usePersonalData(enabled = true): PersonalData {
  const [saved, setSaved] = useState<DataState<SavedItem[]> | null>(null);
  const [notes, setNotes] = useState<DataState<Note[]> | null>(null);

  const load = useCallback(async (isActive: () => boolean) => {
    const showSaved = (state: DataState<SavedItem[]>) => { if (isActive()) setSaved(state); };
    // Each is shown as soon as it is known.
    await Promise.all([
      careerData.getSavedItems({ onLate: showSaved }).then(showSaved),
      careerData.getAllNotes().then((state) => { if (isActive()) setNotes(state); }),
    ]);
  }, []);

  // Refetch every time the tab regains focus.
  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        setSaved(
          locked<SavedItem[]>(
            "Create an account to save programmes, schools, domains, roles and notes.",
          ),
        );
        setNotes(
          locked<Note[]>(
            "Create an account to keep private notes across your career search.",
          ),
        );
        return;
      }
      let active = true;
      void load(() => active);
      return () => {
        active = false;
      };
    }, [enabled, load]),
  );

  // Imperative refetch used after mutations (fire-and-forget, always active).
  const refresh = useCallback(() => {
    if (enabled) void load(() => true);
  }, [enabled, load]);

  // What waited on this device has reached the account: show the account's rows.
  useEffect(() => onQueueFlushed((sentIds, refusedIds) => {
    if (sentIds.size || refusedIds.size) refresh();
  }), [refresh]);

  return { saved, notes, refresh };
}

function LoadingLine({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text accessibilityLiveRegion="polite" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.secondary }]}>{text}</Text>;
}

/** The Saved domains & roles + My notes blocks — shared by both branches. */
function PersonalCareerBlocks({ saved, notes, refresh }: PersonalData) {
  const { colors } = useTheme();
  const [editing, setEditing] = useState<Note | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  return (
    <>
      {featureFlags.savedPlans ? <RowBoundary message={SECTION_UNAVAILABLE}><PlansSection /></RowBoundary> : null}
      {/* ── Collections: named groups of saved items ──────────────── */}
      <RowBoundary message={SECTION_UNAVAILABLE}><CollectionsSection saved={saved} /></RowBoundary>

      {/* ── Saved domains & roles (grouped by entity type) ────────── */}
      <Text style={[styles.section, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>
        Saved domains & roles
      </Text>
      {actionNotice ? <Text accessibilityLiveRegion="polite" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.secondary }]}>{actionNotice}</Text> : null}
      {saved ? (
        <DataStateView
          state={saved}
          onRetry={refresh}
          empty={(items) => items.length === 0}
          emptyTitle="No bookmarks yet"
          emptyBody="Programmes, fields and roles you bookmark in Explore show here. What you add to your learning plan is kept separately, under Your guidance report."
        >
          {(items) => (
            <View style={styles.savedGroups}>
              {groupSavedByType(items).map((group) => (
                <View key={group.title} style={styles.savedGroup}>
                  <Text
                    style={[styles.groupLabel, CompassFonts.bodyBold, { color: colors.textRole.muted }]}
                  >
                    {group.title} · {group.items.length}
                  </Text>
                  <View style={styles.list}>
                    {group.items.map((item) => (
                      <RowBoundary key={item.id} message={ROW_UNAVAILABLE}>
                        <SavedItemRow
                          item={item}
                          onRemoved={(label) => { refresh(); setActionNotice(`${label} removed from My World.`); }}
                        />
                      </RowBoundary>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}
        </DataStateView>
      ) : <LoadingLine text="Loading your saved items…" />}

      {/* ── My notes, filed into folders by category ──────────────── */}
      <Text style={[styles.section, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>My notes</Text>
      {notes ? (
        <DataStateView
          state={notes}
          onRetry={refresh}
          empty={(rows) => rows.length === 0}
          emptyTitle="No notes yet"
          emptyBody="Jot thoughts on any domain or role and they'll file here by category."
        >
          {(rows) => (
            <View style={styles.noteGroups}>
              {groupNotesByCategory(rows).map((group) => (
                <NoteFolder
                  key={group.category}
                  category={group.category}
                  notes={group.notes}
                  onOpenNote={setEditing}
                />
              ))}
            </View>
          )}
        </DataStateView>
      ) : <LoadingLine text="Loading your notes…" />}

      {/* ── Bottom-sheet note editor (body + category + delete) ────── */}
      <NoteEditorSheet
        note={editing}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          setEditing(null);
          refresh();
          setActionNotice(message);
        }}
      />
    </>
  );
}

export default function MyWorldScreen() {
  const { user } = useAuth();
  if (!user || user.auth_provider === "guest") return <GuestMyWorldGate />;
  // Pre-launch the flag is OFF → personal page. Live → learning-world gateway.
  // The learning/game layer is disabled for the current release. My World
  // remains the saved-careers and notes space until it is deliberately enabled.
  return featureFlags.myWorldLive ? <LiveWorldHub /> : <PersonalPage />;
}

function GuestMyWorldGate() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={[styles.guestGate, { backgroundColor: colors.surface.base }]}>
      <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{WORLD_NAV.eyebrow}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Your private space</Text>
      <Text style={[styles.bannerText, { color: colors.textRole.secondary }, CompassFonts.body]}>
        Create an account to save programmes, universities, fields and roles, and to write private notes. They are kept here.
      </Text>
      <TouchableOpacity onPress={() => router.push("/(auth)/signup" as any)} style={[styles.guestCta, { backgroundColor: colors.accentRole.action }]}>
        <Text style={[styles.guestCtaText, CompassFonts.bodyBold]}>Create account</Text>
      </TouchableOpacity>
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * OFF branch — the pre-launch personal page.
 * ──────────────────────────────────────────────────────────────────────────── */
function PersonalPage() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const isGuest = !user || user.auth_provider === "guest";
  const [pathVersion, setPathVersion] = useState(0);
  const personal = usePersonalData(!isGuest);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{WORLD_NAV.eyebrow}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        Your saved careers,{"\n"}bookmarks & notes
      </Text>

      {isGuest ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: colors.surface.subtle,
              borderColor: `${colors.accentRole.action}30`,
            },
          ]}
        >
          <Text style={[styles.bannerText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>
            {"You\u2019re browsing as a guest. Create an account to save domains, roles, programmes, schools, comparisons and notes here."}
          </Text>
        </View>
      ) : null}

      <HeldPathNotice key={user?.id} onChanged={() => setPathVersion((version) => version + 1)} />
      <PersonalCareerBlocks {...personal} />
      <RowBoundary message={SECTION_UNAVAILABLE}><GuidanceReportCard pathVersion={pathVersion} /></RowBoundary>

      {/* ── LOCKED: Learning Tracks & Portfolio (single card) ─────── */}
    </ScrollView>
  );
}

/** The single locked preview card — interactive upskilling tracks +
 *  Portfolio live behind this and stay locked in this phase. */
function LockedTracksCard({ router }: { router: ReturnType<typeof useRouter> }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.lockedCard,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
    >
      <View style={styles.lockedHead}>
        <GlyphIcon glyph="🧭" size={28} color={colors.textRole.primary} />
        <View style={{ flex: 1 }}>
          <View style={styles.lockedHeadRow}>
            <Text style={[styles.lockedTitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
              Skill Tracks & Portfolio
            </Text>
            <LockedPill />
          </View>
          <Text style={[styles.lockedBody, { color: colors.textRole.secondary }]}>
            Interactive upskilling for your domain — guided levels and a
            verifiable Portfolio of what you{"\u2019"}ve built — stays locked until the
            learning layer opens. Master
            your field, learn alongside your guild, and show employers your work.
          </Text>
        </View>
      </View>

      <View style={styles.lockedBullets}>
        {LOCKED_BULLETS.map((b) => (
          <View key={b.title} style={styles.lockedBullet}>
            <GlyphIcon glyph={b.icon} size={16} color={colors.textRole.secondary} fallbackStyle={styles.lockedBulletIcon} />
            <Text style={[styles.lockedBulletText, { color: colors.textRole.secondary }]}>
              <Text style={[CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
                {b.title}.{" "}
              </Text>
              {b.body}
            </Text>
          </View>
        ))}
      </View>

      {/* Secondary links to the live career-mapping areas. */}
      <View style={styles.lockedLinks}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push("/(tabs)/explore")}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
            Explore programmes & roles →
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push("/(tabs)/explore")}
          style={styles.linkBtn}
        >
          <Text style={[styles.linkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
            Compare demand signals →
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * ON branch — the live learning-world gateway.
 * Wires navigation into the existing upskilling routes; logic is preserved.
 * ──────────────────────────────────────────────────────────────────────────── */

/** A primary section card (Tracks · Portfolio · Guild). */
function PrimaryCard({
  icon,
  title,
  body,
  accent,
  links,
}: {
  icon: string;
  title: string;
  body: string;
  accent: string;
  links: { label: string; href: Href }[];
}) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View
      style={[
        styles.primaryCard,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
    >
      <View style={styles.primaryHead}>
        <View style={[styles.primaryIconWrap, { backgroundColor: `${accent}1A` }]}>
          <Text style={styles.primaryIcon}>{icon}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.primaryTitle, CompassFonts.displayBold, { color: colors.textRole.primary }]}>
            {title}
          </Text>
          <Text style={[styles.primaryBody, { color: colors.textRole.secondary }]}>
            {body}
          </Text>
        </View>
      </View>
      <View style={styles.primaryLinks}>
        {links.map((l) => (
          <TouchableOpacity
            key={l.label}
            activeOpacity={0.7}
            onPress={() => router.push(withMyWorldLearningGate(String(l.href)) as Href)}
            style={[styles.chip, { borderColor: `${accent}55` }]}
          >
            <Text style={[styles.chipText, CompassFonts.bodyBold, { color: accent }]}>{l.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function LiveWorldHub() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const isGuest = user?.auth_provider === "guest";
  const [pathVersion, setPathVersion] = useState(0);
  const personal = usePersonalData();

  const [xp, setXp] = useState<XPSnapshot | null>(null);
  const [streak, setStreak] = useState<StreakStatus | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [xpSnap, streakSnap] = await Promise.all([
        xpEngine.snapshot(),
        streakEngine.status(),
      ]);
      if (!active) return;
      setXp(xpSnap);
      setStreak(streakSnap);
    })();
    return () => {
      active = false;
    };
  }, []);

  const stageName = xp?.stage.name ?? "Raw Recruit";
  const stage = xp?.stage.stage ?? 1;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{WORLD_NAV.eyebrow}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        Welcome back —{"\n"}{"let\u2019s level up"}
      </Text>

      {isGuest ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: colors.surface.subtle,
              borderColor: `${colors.accentRole.action}30`,
            },
          ]}
        >
          <Text style={[styles.bannerText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>
            {"You\u2019re browsing as a guest. Create an account to keep your XP, streak and portfolio."}
          </Text>
        </View>
      ) : null}

      <HeldPathNotice key={user?.id} onChanged={() => setPathVersion((version) => version + 1)} />

      {/* ── Character / XP / streak snapshot → full profile ───────── */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => router.push("/(tabs)/myworld/game-profile")}
        style={[
          styles.snapshot,
          { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
        ]}
      >
        <View style={styles.snapshotAvatar}>
          <GlyphIcon glyph="🧑‍💻" size={28} color={colors.textRole.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.snapshotStage, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
            {stageName}
          </Text>
          <View style={styles.snapshotStats}>
            <Text style={[styles.snapshotStat, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
              {xp?.totalXp ?? 0} XP
            </Text>
            <Text style={[styles.snapshotDot, { color: colors.textRole.muted }]}>
              ·
            </Text>
            <Text style={[styles.snapshotStat, CompassFonts.bodyBold, { color: colors.accentRole.warning }]}>
              {streak?.streak ?? 0}
            </Text>
            <GlyphIcon glyph="🔥" size={14} color={colors.accentRole.warning} accessibilityLabel="day streak" />
            <Text style={[styles.snapshotDot, { color: colors.textRole.muted }]}>
              ·
            </Text>
            <Text style={[styles.snapshotStat, CompassFonts.bodyBold, { color: colors.accentRole.status }]}>
              Stage {stage}/8
            </Text>
          </View>
        </View>
        <Text style={[styles.snapshotArrow, CompassFonts.bodyBold, { color: colors.textRole.muted }]}>›</Text>
      </TouchableOpacity>

      {/* ── Three primary live sections ──────────────────────────── */}
      {PRIMARY_SECTIONS.map((s) => (
        <PrimaryCard key={s.title} {...s} accent={resolveAccent(s.accent, colors)} />
      ))}

      {/* ── Personal career-mapping blocks (shared with OFF branch) ─ */}
      <PersonalCareerBlocks {...personal} />
      <RowBoundary message={SECTION_UNAVAILABLE}><GuidanceReportCard pathVersion={pathVersion} /></RowBoundary>

      {/* ── More: the rest of the learning world ─────────────────── */}
      <Text style={[styles.section, { color: colors.textRole.secondary }]}>More</Text>
      <View style={styles.moreGrid}>
        {MORE_LINKS.map((m) => (
          <TouchableOpacity
            key={m.label}
            activeOpacity={0.7}
            onPress={() => router.push(withMyWorldLearningGate(String(m.href)) as Href)}
            style={[
              styles.moreTile,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
            ]}
          >
            <GlyphIcon glyph={m.icon} size={22} color={colors.textRole.primary} fallbackStyle={styles.moreIcon} />
            <Text
              style={[styles.moreLabel, { color: colors.textRole.primary }]}
              numberOfLines={2}
            >
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ height: Spacing.xxxl }} />
    </ScrollView>
  );
}

/**
 * The completed guidance report belongs in the student's personal workspace,
 * not only on Explore detail screens. It is intentionally hidden until the
 * saved path contains a programme and a named, supported institution: an
 * unfinished path is resumable, but it is not presented as a finished report.
 */
function GuidanceReportCard({ pathVersion }: { pathVersion: number }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const [state, setState] = useState<DataState<GuidanceReportPath | null> | null>(null);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [pendingDeleteSnapshotId, setPendingDeleteSnapshotId] = useState<string | null>(null);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  const [shareInput, setShareInput] = useState<LearningPlanShareInput>({});

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setState(null);
      const show = (next: DataState<GuidanceReportPath | null>) => { if (active) setState(next); };
      void careerData.getGuidancePath({ onLate: show }).then(show);
      return () => {
        active = false;
      };
    }, []),
  );

  // Another path became the saved one while this page was open.
  useEffect(() => {
    if (pathVersion) void careerData.getGuidancePath().then(setState);
  }, [pathVersion]);

  const path = state?.status === "real" ? state.data?.path : null;
  const withId = (entries: unknown) => (Array.isArray(entries) ? entries : [])
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object" && typeof entry.snapshotId === "string"));
  const savedSnapshots = withId(path?.learningPlanSnapshots);
  const automaticSnapshots = withId(path?.automaticLearningPlanSnapshots);
  const keptSnapshots = [...automaticSnapshots, ...savedSnapshots];
  const storedRoute = path?.learningPlanSnapshot && typeof path.learningPlanSnapshot === "object" ? path.learningPlanSnapshot as Record<string, unknown> : null;
  // An older app could change the programme and leave the other one's route in
  // place. That route is listed on its own; it is not the current choices' route.
  const currentRoute = storedRoute && path && !otherProgramme(storedRoute, path) ? storedRoute : null;
  const earlierRoutes = currentRoute ? [] : withId([storedRoute]).filter((entry) => !keptSnapshots.some((kept) => kept.snapshotId === entry.snapshotId));
  const listedSnapshots = [...keptSnapshots, ...earlierRoutes];
  const d078 = useD078Runtime([currentRoute, ...listedSnapshots].some(isD078Snapshot));
  // The current choices, unless a listed route was selected. Their route can also
  // be one of the versions: then that one row stands for both.
  const currentVersion = currentRoute && path && fitsChoices(currentRoute, path)
    ? listedSnapshots.find((entry) => entry.snapshotId === currentRoute.snapshotId) ?? null : null;
  const selectedVersion = selectedSnapshotId ? listedSnapshots.find((entry) => entry.snapshotId === selectedSnapshotId) ?? null : currentVersion;
  const selectedSnapshotUnavailable = Boolean(selectedSnapshotId && !selectedVersion);
  // Every sentence, label, link and report below comes from this one record.
  const record: GuidanceRecord | null = !path || selectedSnapshotUnavailable ? null
    : selectedVersion && (selectedVersion !== currentVersion || !path.programme?.name) ? savedRecord(selectedVersion) : currentRecord(path, currentRoute);
  const activeSnapshotId = typeof record?.snapshot?.snapshotId === "string" ? record.snapshot.snapshotId : null;
  // The server prints a listed route by its id, and the current choices without one.
  const reportSnapshotId = selectedVersion ? activeSnapshotId : null;
  const onDeviceOnly = state?.meta?.verification === "pending";
  // The server decides what can be printed: it also reads the profile and the
  // school. "unknown" means it could not be asked, for example when offline.
  // An answer is about one record, so it is never used for another one.
  const [lastAnswer, setLastAnswer] = useState<{ path: unknown; id: string | null; status: ReportStatus | "unknown" } | null>(null);
  const reportStatus = lastAnswer?.path === path && lastAnswer?.id === reportSnapshotId ? lastAnswer.status : null;
  useEffect(() => {
    if (!path || onDeviceOnly) return undefined;
    let active = true;
    void careerData.getReportStatus(reportSnapshotId).then((next) => {
      if (active) setLastAnswer({ path, id: reportSnapshotId, status: next.status === "real" && typeof next.data?.ready === "boolean" ? next.data : "unknown" });
    });
    return () => { active = false; };
  }, [path, reportSnapshotId, onDeviceOnly]);
  // A professional may have a role and no programme. Who is reading matters only then.
  const noProgrammeChosen = Boolean(path) && !path?.programme?.name;
  const [reader, setReader] = useState<{ userId?: string; type: string | null } | null>(null);
  useEffect(() => {
    if (!noProgrammeChosen) return undefined;
    let active = true;
    void getStartingPoint(userId).catch(() => null)
      .then((profile) => { if (active) setReader({ userId, type: profile?.userType ?? null }); });
    return () => { active = false; };
  }, [noProgrammeChosen, userId]);
  const nameOf = useSavedItemNames(path ? currentRouteItems(path) : []);
  if (!path) return null;

  const readerType = reader && reader.userId === userId ? reader.type : undefined;
  const routeRows = currentRouteRows(path, nameOf);
  const routeOpener = currentRouteOpener(path, exploreNav);
  const programme = record?.programme;
  const university = record?.university;
  const academicContext = record?.academicContext ?? {};
  const institutionType = String(
    university?.institutionType ?? university?.institution_type ?? university?.type
      ?? (university?.name ? "university" : academicContext.institutionType) ?? "",
  ).trim().toLowerCase().replace(/[ -]+/g, "_");
  const institutionName = String(
    university?.name ?? university?.schoolName
      ?? (institutionType === "tutorial_centre" || institutionType === "tutorial_center"
        ? academicContext.tutorialCentreName
        : academicContext.schoolName) ?? "",
  ).trim();
  const institutionLabels: Record<string, string> = {
    university: "University",
    secondary_school: "Secondary school",
    school: "School",
    tutorial_centre: "Tutorial centre",
    tutorial_center: "Tutorial centre",
  };
  const pathInstitutionLabel = institutionLabels[institutionType];
  const answered = reportStatus && reportStatus !== "unknown" ? reportStatus : null;
  const checkingReport = !onDeviceOnly && reportStatus === null;
  // While another record is being checked the buttons stay, so they do not
  // flicker. They print the record on screen, and the server checks each print.
  const lastReady = lastAnswer?.path === path && lastAnswer?.status !== "unknown" && Boolean(lastAnswer?.status.ready);
  const ready = answered ? answered.ready
    : reportStatus === "unknown" && Boolean(programme?.name && institutionName && pathInstitutionLabel);
  const notReadyReason = onDeviceOnly
    ? "This path is only on this device. You can print it once it has been saved to your account."
    : answered?.reason
      || "Printing is unavailable until a named university, secondary school, or tutorial centre is attached.";
  const reportInstitution = answered?.institutionName
    ? `${answered.institutionTypeLabel}: ${answered.institutionName}`
    : `${pathInstitutionLabel}: ${institutionName}`;
  const programmeName = answered?.programmeName || (typeof programme?.name === "string" && programme.name ? programme.name : "your selected programme");
  const resumeInProgress = path.resume?.status === "in_progress";
  const learningPlanSnapshot = record?.snapshot ?? null;
  const d078ProgrammeId = d078ProgrammeIdFromSnapshot(learningPlanSnapshot)
    ?? (typeof programme?.id === "string" ? programme.id : undefined);
  // Web only: the D078 data is still downloading or could not be loaded, so the
  // saved route's labels, editing and sharing are not available yet. Say so
  // instead of guessing. The server makes the report files and keeps the saved
  // versions, so those actions do not wait.
  const d078Missing = !d078.runtime && isD078Snapshot(learningPlanSnapshot);
  const d078Selection = d078.runtime?.d078SelectionFromSnapshot(learningPlanSnapshot, d078ProgrammeId) ?? null;
  const d078RouteStacks = d078.runtime?.d078RouteStacksFromSnapshot(learningPlanSnapshot, d078ProgrammeId);
  // Which of the two lists the server prints depends on ids this page may not have,
  // so the notice shows for every split version (see isSplitD078Snapshot).
  const savedInTwoParts = Boolean(d078RouteStacks) && isSplitD078Snapshot(learningPlanSnapshot);
  const d078Label = (id: unknown) => typeof id === "string" ? d078.runtime?.d078Node(id)?.label ?? id : "";
  const d078RouteSummaries = (d078RouteStacks?.stacks ?? []).map((stack, index) => {
    const selection = stack.selection;
    const methodLabels = [
      ...selection.methodIds.map(d078Label),
      ...selection.combinationIds.map((id) => d078.runtime?.d078CombinationLabel(id) ?? id),
      ...Object.values(selection.componentMethodIds).flat().map(d078Label),
    ].filter(Boolean);
    const area = selection.areaId ? d078.runtime?.d078AreaLabel(selection.areaId) ?? selection.areaId : "";
    const role = selection.roleId ? d078Label(selection.roleId).replace(/\b\w/g, (letter) => letter.toLocaleUpperCase()) : "";
    const items = selection.addedItemIds.map(d078Label).filter(Boolean);
    return { key: stack.id, number: index + 1, methods: methodLabels, area, role, items };
  });
  const hasD078Snapshot = isD078Snapshot(learningPlanSnapshot) && Boolean(d078Selection);
  const learningPlanStacks = learningPlanSnapshot && Array.isArray(learningPlanSnapshot.stacks)
    ? learningPlanSnapshot.stacks
    : [];
  const hasSavedPlan = learningPlanStacks.length > 0 || hasD078Snapshot || listedSnapshots.length > 0;
  const learningPlanItemCount = learningPlanStacks.reduce((total, stack) => (
    total + (stack && typeof stack === "object" && Array.isArray((stack as { selectedIds?: unknown[] }).selectedIds)
      ? (stack as { selectedIds: unknown[] }).selectedIds.length
      : 0)
  ), 0);
  const learningPlanRouteSummaries = learningPlanStacks.map((stack, index) => {
    const saved = stack && typeof stack === "object" ? stack as {
      route?: Record<string, unknown>;
      selectedIds?: unknown[];
      order?: unknown[];
      removedIds?: unknown[];
    } : {};
    const route = saved.route ?? {};
    const findName = (entries: Record<string, unknown>[], id: unknown) => {
      if (!id) return undefined;
      const match = entries.find((entry) => String(entry.id ?? "") === String(id));
      return typeof match?.name === "string" ? match.name : undefined;
    };
    const names = learningPlanSnapshot ? savedRecord(learningPlanSnapshot) : null;
    const domainName = findName([...(record?.domains ?? []), ...(names?.domains ?? [])], route.domainId);
    const areaName = findName([...(record?.subgroups ?? []), ...(names?.subgroups ?? [])], route.areaId);
    const roleName = findName([...(record?.roles ?? []), ...(names?.roles ?? [])], route.roleId);
    const routeLabel = [
      typeof programme?.name === "string" ? programme.name : undefined,
      domainName ?? (typeof route.domainId === "string" ? route.domainId : undefined),
      areaName ?? (typeof route.areaId === "string" ? route.areaId : undefined),
      roleName ?? (typeof route.roleId === "string" ? route.roleId : undefined),
    ].filter(Boolean).join(" · ") || `Saved route ${index + 1}`;
    return {
      key: `${String(route.domainId ?? "route")}-${String(route.areaId ?? "all")}-${String(route.roleId ?? "all")}-${index}`,
      label: routeLabel,
      selected: Array.isArray(saved.selectedIds) ? saved.selectedIds.length : 0,
      ordered: Array.isArray(saved.order) ? saved.order.length : 0,
      removed: Array.isArray(saved.removedIds) ? saved.removedIds.length : 0,
    };
  });
  const savedJambProgrammeId = typeof programme?.jambProgrammeId === "string"
    ? programme.jambProgrammeId
    : typeof programme?.jamb_programme_id === "string"
      ? programme.jamb_programme_id
      : "";
  const savedProgrammeId = typeof programme?.id === "string" && !savedJambProgrammeId ? programme.id : "";
  const savedUniversityId = typeof university?.id === "string" ? university.id : "";
  const editLearningPlan = () => {
    if (selectedSnapshotUnavailable) return;
    if (hasD078Snapshot && learningPlanSnapshot) {
      const href = d078.runtime?.d078SavedRouteHref(learningPlanSnapshot, {
        snapshotProgrammeId: d078ProgrammeId,
        programmeId: savedProgrammeId || undefined,
        jambProgrammeId: savedJambProgrammeId || undefined,
        schoolId: savedUniversityId || undefined,
        snapshotId: activeSnapshotId || undefined,
      });
      if (href) {
        router.push(href as Href);
        return;
      }
      setDownloadNotice("This saved Sociology route could not be restored from its saved details. Select another saved version or try again later.");
      return;
    }
    const params = [
      "guided=1",
      "focus=guidance",
      ...(savedJambProgrammeId ? [`jamb_programme_id=${encodeURIComponent(savedJambProgrammeId)}`] : []),
      ...(savedProgrammeId ? [`programme_id=${encodeURIComponent(savedProgrammeId)}`] : []),
      ...(savedUniversityId ? [`school_id=${encodeURIComponent(savedUniversityId)}`] : []),
      ...(activeSnapshotId ? [`snapshot_id=${encodeURIComponent(activeSnapshotId)}`] : []),
    ];
    router.push(`/(tabs)/explore/pathways?${params.join("&")}` as never);
  };

  const openLearningPlanShare = () => {
    if (selectedSnapshotUnavailable) return;
    const shareStacks = learningPlanStacks.map((stack, index) => {
      const record = stack && typeof stack === "object" ? stack as {
        selectedIds?: unknown[];
        itemSummaries?: Array<{ id?: unknown; name?: unknown }>;
      } : {};
      return {
        routeLabel: learningPlanRouteSummaries[index]?.label,
        selectedIds: record.selectedIds,
        itemSummaries: record.itemSummaries,
      };
    });
    const fallbackRoute = [
      programmeName,
      ...(record?.domains ?? []).map((domain) => typeof domain.name === "string" ? domain.name : ""),
    ].filter(Boolean).join(" / ");
    setShareInput(hasD078Snapshot
      ? d078.runtime?.d078ShareInputForAllRoutesFromSnapshot(learningPlanSnapshot, d078ProgrammeId) ?? {}
      : buildLearningPlanShareInputFromStacks(shareStacks, fallbackRoute));
    setShareNotice(null);
    setShareSheetVisible(true);
  };

  const shareSelectedCopy = (copy: LearningPlanShareCopy) => {
    setShareSheetVisible(false);
    void shareTextSummary(copy.title, copy.message).then((shared) => {
      setShareNotice(shared
        ? "Your private details were left out. Choose an available sharing option to continue."
        : "Sharing is unavailable right now. You can copy the message instead.");
    });
  };

  const copySelectedShareCopy = (copy: LearningPlanShareCopy) => {
    setShareSheetVisible(false);
    void Clipboard.setStringAsync(copy.message).then(() => {
      setShareNotice("Platform-specific message copied. Paste it into your social post or email.");
    }).catch(() => {
      setShareNotice("Could not copy the message. Reopen share options to try again.");
    });
  };

  const confirmDeleteSnapshot = (snapshotId: string) => {
    setPendingDeleteSnapshotId(snapshotId);
  };

  const deleteSavedSnapshot = async () => {
    const snapshotId = pendingDeleteSnapshotId;
    if (!snapshotId) return;
    setPendingDeleteSnapshotId(null);
    try {
      const result = await careerData.deleteGuidanceSnapshot(snapshotId);
      if (result.status === "real") {
        setState(result);
        if (selectedSnapshotId === snapshotId) setSelectedSnapshotId(null);
        setShareNotice("Saved version deleted from My World.");
      } else {
        setDownloadNotice(result.meta?.notice ?? "This saved version could not be deleted. Try again when you are online.");
      }
    } catch {
      setDownloadNotice("This saved version could not be deleted. Try again when you are online.");
    }
  };

  /**
   * The address of the report for the route on screen. The current route has no
   * id the server can find, so check first that another device did not replace it.
   */
  const reportDocument = async (file: "html" | "docx"): Promise<string | null> => {
    setDownloadNotice(null);
    const address = (id: string | null) => `/api/student/report.${file}${id ? `?snapshot_id=${encodeURIComponent(id)}` : ""}`;
    if (reportSnapshotId) return address(reportSnapshotId);
    const now = await careerData.getGuidancePath({ fresh: true });
    if (now.status !== "real" || now.meta?.verification === "pending") {
      setDownloadNotice("Your saved route could not be checked, so nothing was printed. Try again when you are online.");
      return null;
    }
    const latest = now.data?.path;
    const choices = (from?: GuidanceReportPath["path"]) => JSON.stringify([
      from?.learningPlanSnapshot?.snapshotId ?? null, from?.programme?.name, from?.university?.name,
      ...[from?.domains, from?.subgroups, from?.roles].map((list) => (list ?? []).map((entry) => entry.id)),
    ]);
    if (choices(latest) === choices(path)) return address(null);
    if (activeSnapshotId && withId([...(latest?.automaticLearningPlanSnapshots ?? []), ...(latest?.learningPlanSnapshots ?? [])]).some((entry) => entry.snapshotId === activeSnapshotId)) return address(activeSnapshotId);
    setSelectedSnapshotId(null);
    setState(now);
    setDownloadNotice("Your current route was changed somewhere else. It is shown here now. Check it, then print it.");
    return null;
  };

  const downloadEditableCopy = async () => {
    if (selectedSnapshotUnavailable) return;
    const reportPath = await reportDocument("docx");
    if (!reportPath) return;
    const opened = await openStudentDocument(reportPath, {
      download: "sifter-guidance-report.docx",
    });
    setDownloadNotice(opened
      ? "Editable copy downloaded."
      : "The editable copy is unavailable right now. Try again when you are online.");
  };

  const currentSelected = !selectedVersion && !selectedSnapshotUnavailable;
  const currentChoices = [path.programme?.name, ...currentRouteItems(path).map(nameOf)]
    .filter((name): name is string => typeof name === "string" && Boolean(name));
  /** Current choices that have no learning plan yet. */
  const currentWithoutPlan = !currentRoute && currentChoices.length > 0;
  const currentWithoutPlanShown = currentWithoutPlan && currentSelected;
  /** Nothing is chosen now; there are only saved routes to select from. */
  const nothingCurrentShown = !currentRoute && !currentWithoutPlan && currentSelected;
  /** A professional's route needs no programme, so nobody asks them to choose one. */
  const roleOnly = noProgrammeChosen && readerType === "professional" && !ready && (currentSelected || selectedVersion === currentVersion);
  const readerUnknown = noProgrammeChosen && readerType === undefined;
  const openRouteLabel = routeOpener?.kind === "role" ? "Open your role" : routeOpener?.kind === "area" ? "Open your area" : "Open your field";
  const versionRow = (snapshot: Record<string, unknown>, index: number, { ownRow = false, deletable = true }: { ownRow?: boolean; deletable?: boolean } = {}) => {
    // `ownRow`: the current route on a row of its own, not a listed version.
    const createdAt = typeof snapshot.createdAt === "string" ? new Date(snapshot.createdAt) : null;
    const dateLabel = createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt.toLocaleString() : `Saved version ${index + 1}`;
    const isSelected = ownRow ? currentSelected : snapshot === selectedVersion;
    const ofProgramme = ownRow ? null : otherProgramme(snapshot, path);
    return <View key={String(snapshot.snapshotId)} style={[styles.reportRouteRow, { borderColor: isSelected ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: isSelected ? colors.surface.raised : "transparent" }]}>
      <TouchableOpacity onPress={() => setSelectedSnapshotId(ownRow ? null : String(snapshot.snapshotId))}
        accessibilityRole="button" accessibilityState={{ selected: isSelected }} style={styles.savedVersionSelect}>
        <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: isSelected ? colors.accentRole.action : colors.textRole.primary }]}>{dateLabel}</Text>
        <Text style={[styles.reportRouteMeta, CompassFonts.body, { color: colors.textRole.muted }]}>{!ownRow && snapshot === currentVersion ? "Current route · " : ""}{ofProgramme ? `${ofProgramme.name} · ` : ""}{isSelected ? "Selected for preview and export" : "Tap to preview and export"}</Text>
      </TouchableOpacity>
      {deletable ? <TouchableOpacity onPress={() => confirmDeleteSnapshot(String(snapshot.snapshotId))}
        accessibilityRole="button" accessibilityLabel={`Delete saved version ${dateLabel}`} style={styles.deleteVersionButton}>
        <Feather name="trash-2" size={16} color={colors.textRole.muted} />
      </TouchableOpacity> : null}
    </View>;
  };

  return (
    <View style={[styles.reportCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
      <Text style={[styles.reportEyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>YOUR GUIDANCE REPORT</Text>
      <Text style={[styles.reportTitle, CompassFonts.displaySemi, { color: colors.textRole.primary }]}>Keep your guidance together</Text>
      {d078Missing ? <D078RuntimeStatus failed={d078.failed} onRetry={d078.retry} /> : <Text style={[styles.reportBody, CompassFonts.body, { color: colors.textRole.secondary }]}>
        {roleOnly
          ? !routeOpener ? "Choose a field or a role in Explore and it is kept here."
            : onDeviceOnly ? "Open your choices to keep reading or to change them." : "Your choices are saved. Open them to keep reading or to change them."
          : checkingReport
          ? `Your saved route for ${programmeName}. Checking whether it can be printed.`
          : hasD078Snapshot
          ? ready
            ? `Your saved ${answered?.programmeName ?? programme?.name ?? "Sociology"} route is ready to print with ${reportInstitution}. University-specific admission requirements are included only when a university is selected.`
            : onDeviceOnly ? "Your Sociology route can be reopened, but it cannot be printed yet."
            : "Your saved Sociology route can be reopened, but it cannot be printed yet."
          : ready
          ? `Your saved route connects ${programmeName} with ${reportInstitution}. Open the report when you are ready to print, save or share it.`
          : !currentSelected && selectedVersion !== currentVersion
            ? "This saved route is not complete enough to create a report."
          : onDeviceOnly
            ? "Your choices are kept here so you can read or change them."
          : resumeInProgress
            ? "Your choices are saved, but they cannot be printed yet."
            : "Your saved guidance is not complete enough to create a report yet."}
      </Text>}
      {!hasSavedPlan && (routeRows.length || (routeOpener && !roleOnly)) ? <View accessibilityLabel="Current route" style={[styles.reportPlanSummary, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
        <Text style={[styles.reportPlanTitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Your current route</Text>
        {routeRows.map((row) => <Text key={row.label} style={[styles.reportPlanBody, CompassFonts.body, { color: colors.textRole.secondary }]}>{row.label}: {row.value}</Text>)}
        {routeOpener && !roleOnly ? <TouchableOpacity onPress={() => routeOpener.open(router)} style={[styles.reportPlanEdit, { borderColor: colors.borderRole.subtle }]} accessibilityRole="button">
          <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>Open this route</Text>
        </TouchableOpacity> : null}
      </View> : null}
      {hasSavedPlan ? <View style={[styles.reportPlanSummary, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
        <Text style={[styles.reportPlanTitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{nothingCurrentShown ? "No current route. Select a saved one below." : currentWithoutPlanShown ? "No learning plan for this route yet" : onDeviceOnly && currentSelected ? "Focused learning plan" : "Focused learning plan saved"}</Text>
        {d078Missing || currentWithoutPlanShown || nothingCurrentShown ? null : <Text style={[styles.reportPlanBody, CompassFonts.body, { color: colors.textRole.secondary }]}>
          {hasD078Snapshot ? `${d078RouteSummaries.length} separate Sociology · Social Sciences route${d078RouteSummaries.length === 1 ? "" : "s"}. Each route keeps its own methods, area, role and added learning choices in the report.` : `${learningPlanStacks.length} route${learningPlanStacks.length === 1 ? "" : "s"} · ${learningPlanItemCount} selected learning item${learningPlanItemCount === 1 ? "" : "s"}. Routes remain separate in the report.`}
        </Text>}
        {hasD078Snapshot ? d078RouteSummaries.map((route) => <View key={route.key} style={[styles.reportRouteRow, { borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Route {route.number}{route.area ? ` · ${route.area}` : " · Field only"}{route.role ? ` · ${route.role}` : ""}</Text>
          <Text style={[styles.reportRouteMeta, CompassFonts.body, { color: colors.textRole.secondary }]}>
            {route.methods.length ? route.methods.join(" · ") : "No method or design selected yet"}{route.items.length ? `\nAdded: ${route.items.join(" · ")}` : "\nNo extra items added"}
          </Text>
        </View>) : null}
        {savedInTwoParts ? <Text style={[styles.reportPlanBody, CompassFonts.body, { color: colors.textRole.secondary }]}>
          These choices were saved in two parts, shown together here. The printed report may leave some out. To print all of them, open them below and press Save first.
        </Text> : null}
        {currentWithoutPlan ? <View style={styles.reportRouteList} accessibilityLabel="Current route">
          <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Current route</Text>
          <TouchableOpacity onPress={() => setSelectedSnapshotId(null)} accessibilityRole="button" accessibilityState={{ selected: currentWithoutPlanShown }}
            style={[styles.reportRouteRow, { borderColor: currentWithoutPlanShown ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: currentWithoutPlanShown ? colors.surface.raised : "transparent" }]}>
            <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: currentWithoutPlanShown ? colors.accentRole.action : colors.textRole.primary }]}>{currentChoices.join(" · ")}</Text>
            <Text style={[styles.reportRouteMeta, CompassFonts.body, { color: colors.textRole.muted }]}>{currentWithoutPlanShown ? "Selected for preview and export" : "Tap to preview and export"}</Text>
          </TouchableOpacity>
        </View> : null}
        {currentRoute && typeof currentRoute.snapshotId === "string" && !currentVersion ? <View style={styles.reportRouteList} accessibilityLabel="Current route">
          <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Current route</Text>
          {versionRow(currentRoute, 0, { ownRow: true, deletable: false })}
        </View> : null}
        {earlierRoutes.length > 0 ? <View style={styles.reportRouteList} accessibilityLabel="Earlier route">
          <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Earlier route</Text>
          {earlierRoutes.map((snapshot, index) => versionRow(snapshot, index, { deletable: false }))}
        </View> : null}
        {savedSnapshots.length > 0 ? <View style={styles.reportRouteList} accessibilityLabel="Saved learning plan versions">
          <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Saved versions</Text>
          {savedSnapshots.map((snapshot, index) => versionRow(snapshot, index))}
        </View> : null}
        {automaticSnapshots.length > 0 ? <View style={styles.reportRouteList} accessibilityLabel="Routes kept automatically">
          <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Kept automatically</Text>
          <Text style={[styles.reportRouteMeta, CompassFonts.body, { color: colors.textRole.muted }]}>Copies of routes that another route replaced. Some may have come from a school that gave you a card. The 10 newest are kept.</Text>
          {automaticSnapshots.map((snapshot, index) => versionRow(snapshot, index))}
        </View> : null}
        <View style={styles.reportRouteList} accessibilityLabel="Saved learning plan route stacks">
          {learningPlanRouteSummaries.map((summary) => <View key={summary.key} style={[styles.reportRouteRow, { borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.reportRouteLabel, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{summary.label}</Text>
            <Text style={[styles.reportRouteMeta, CompassFonts.body, { color: colors.textRole.muted }]}>
              {summary.selected} selected · {summary.ordered} ordered{summary.removed ? ` · ${summary.removed} not included in this route` : ""}
            </Text>
          </View>)}
        </View>
        {d078Missing || nothingCurrentShown ? null : <TouchableOpacity onPress={editLearningPlan} disabled={selectedSnapshotUnavailable} style={[styles.reportPlanEdit, { borderColor: colors.borderRole.subtle }]} accessibilityRole="button" accessibilityState={{ disabled: selectedSnapshotUnavailable }} accessibilityLabel="Edit saved learning plan">
          <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>{currentSelected || selectedVersion === currentVersion ? "Open this route to keep editing" : "Open this version as an editable copy"}</Text>
        </TouchableOpacity>}
      </View> : null}
      {selectedSnapshotUnavailable || (checkingReport && !lastReady) ? null : ready || checkingReport ? (
        <View style={styles.reportActions}>
          <PdfExportButton title="Print / save report" documentPath={() => reportDocument("html")} />
          {d078Missing ? null : <TouchableOpacity onPress={openLearningPlanShare} style={[styles.reportLink, { borderColor: colors.borderRole.subtle }]} accessibilityRole="button" accessibilityLabel="Share learning plan summary">
            <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>Share summary</Text>
          </TouchableOpacity>}
          <TouchableOpacity onPress={() => { void downloadEditableCopy(); }} style={[styles.reportLink, { borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>Download editable copy</Text>
          </TouchableOpacity>
        </View>
      ) : readerUnknown || (!currentSelected && selectedVersion !== currentVersion) ? null : roleOnly ? (
        <TouchableOpacity onPress={() => (routeOpener ? routeOpener.open(router) : router.push("/(tabs)/explore" as never))} accessibilityRole="button" style={[styles.reportLink, styles.reportLinkAlone, { borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>{routeOpener ? openRouteLabel : "Explore fields and roles"}</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity onPress={() => router.push("/(tabs)/explore/admission" as never)} style={[styles.reportLink, { borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>Continue</Text>
        </TouchableOpacity>
      )}
      {!ready && !checkingReport && !selectedSnapshotUnavailable && !roleOnly && !readerUnknown ? <Text accessibilityRole="alert" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.muted }]}>{notReadyReason}</Text> : null}
      {onDeviceOnly && (roleOnly || readerUnknown) ? <Text accessibilityRole="alert" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.muted }]}>{CHOICES_ON_DEVICE}</Text> : null}
      {selectedSnapshotUnavailable ? <Text accessibilityRole="alert" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.muted }]}>That saved version is no longer available. Select another saved version to continue.</Text> : null}
      {downloadNotice ? <Text accessibilityLiveRegion="polite" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.muted }]}>{downloadNotice}</Text> : null}
      {shareNotice ? <Text accessibilityLiveRegion="polite" style={[styles.reportNotice, CompassFonts.body, { color: colors.textRole.muted }]}>{shareNotice}</Text> : null}
      <LearningPlanShareSheet
        visible={shareSheetVisible}
        input={shareInput}
        onClose={() => setShareSheetVisible(false)}
        onShare={shareSelectedCopy}
        onCopy={copySelectedShareCopy}
      />
      <Modal transparent visible={Boolean(pendingDeleteSnapshotId)} animationType="fade" onRequestClose={() => setPendingDeleteSnapshotId(null)}>
        <Pressable style={[styles.deleteSnapshotBackdrop, { backgroundColor: colors.overlay }]} onPress={() => setPendingDeleteSnapshotId(null)}>
          <Pressable style={[styles.deleteSnapshotCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]} onPress={() => {}}>
            <Text style={[styles.sheetTitle, CompassFonts.displaySemi, { color: colors.textRole.primary }]}>Delete saved version?</Text>
            <Text style={[styles.reportBody, CompassFonts.body, { color: colors.textRole.secondary }]}>This removes this version from your My World archive. It will not change your other saved versions.</Text>
            <View style={styles.sheetActions}>
              <TouchableOpacity onPress={() => setPendingDeleteSnapshotId(null)} style={[styles.sheetDeleteBtn, { borderColor: colors.borderRole.subtle }]} accessibilityRole="button">
                <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>Keep version</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { void deleteSavedSnapshot(); }} style={[styles.sheetDeleteBtn, { borderColor: colors.accentRole.danger }]} accessibilityRole="button">
                <Text style={[styles.reportLinkText, CompassFonts.bodyBold, { color: colors.accentRole.danger }]}>Delete version</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Accent key → theme colour (kept data-driven so sections stay declarative). */
function resolveAccent(
  key: "accent" | "green" | "gold",
  colors: ReturnType<typeof useTheme>["colors"],
): string {
  if (key === "accent") return colors.accentRole.action;
  if (key === "green") return colors.accentRole.success;
  return colors.accentRole.status;
}

const PRIMARY_SECTIONS: {
  icon: string;
  title: string;
  body: string;
  accent: "accent" | "green" | "gold";
  links: { label: string; href: Href }[];
}[] = [
  {
    icon: "🗺️",
    title: "Tracks",
    body: "Your upskilling world — islands, fields and levels. Master your domain step by step.",
    accent: "accent",
    links: [
      { label: "Map", href: "/(tabs)/map" },
      { label: "Fields", href: "/(tabs)/fields" },
      { label: "World", href: "/world" },
      { label: "Skills", href: "/(tabs)/skills" },
    ],
  },
  {
    icon: "📁",
    title: "Portfolio",
    body: "Verifiable proof of what you've built — artifacts, linked platforms and XP for employers.",
    accent: "green",
    links: [
      { label: "Portfolio", href: "/(tabs)/portfolio" },
      { label: "Hub", href: "/(tabs)/portfolio/hub" },
      { label: "GitHub sync", href: "/(tabs)/profile/github" },
    ],
  },
  {
    icon: "👥",
    title: "Guild",
    body: "Learn alongside your guild — group progress, rankings and community chat.",
    accent: "gold",
    links: [
      { label: "Guild", href: "/(tabs)/guild" },
      { label: "Community", href: "/(tabs)/guild" },
      { label: "Leaderboard", href: "/(tabs)/guild" },
      { label: "Feed", href: "/(tabs)/feed" },
    ],
  },
];

const MORE_LINKS: { icon: string; label: string; href: Href }[] = [
  { icon: "🧠", label: "Skills directory", href: "/(tabs)/skills" },
  { icon: "🎤", label: "Interview mode", href: "/(tabs)/skills/interview" },
  { icon: "🛍️", label: "Merchandise", href: "/merchandise" },
  { icon: "🎁", label: "Referral", href: "/(tabs)/referral" },
  { icon: "📓", label: "Diary", href: "/(tabs)/profile/diary" },
  { icon: "🔥", label: "Streaks", href: "/(tabs)/streaks" },
  { icon: "🐙", label: "GitHub sync", href: "/(tabs)/profile/github" },
  { icon: "⬇️", label: "Downloads", href: "/(tabs)/portfolio" },
];

const LOCKED_BULLETS: { icon: string; title: string; body: string }[] = [
  {
    icon: "🎯",
    title: "Domain Knowledge Track",
    body: "Master your field from the ground up.",
  },
  {
    icon: "🕹️",
    title: "Guided levels",
    body: "Interactive, step-by-step progress through real career skills.",
  },
  {
    icon: "📁",
    title: "Portfolio",
    body: "Verifiable completion records to show employers.",
  },
];

/** Group saved items by entity type, in a stable display order. Empty groups
 *  are dropped so the list only shows types the user actually has. */
function groupSavedByType(
  items: SavedItem[],
): { title: string; items: SavedItem[] }[] {
  return [
    ...SAVED_GROUP_ORDER.map(({ type, title }) => ({ title, items: items.filter((i) => i.entityType === type) })),
    // A type this app does not know is still the learner's own: show it, so it can be removed.
    { title: "Other saved items", items: items.filter((i) => !isSavedEntityType(i.entityType)) },
  ].filter((g) => g.items.length > 0);
}

/** Group notes by their `category`; ungrouped notes fall under "Uncategorised".
 *  Categories are sorted alphabetically with "Uncategorised" always last so the
 *  list reads predictably; notes inside a group keep their incoming order. */
function groupNotesByCategory(
  rows: Note[],
): { category: string; notes: Note[] }[] {
  const buckets = new Map<string, Note[]>();
  for (const note of rows) {
    const key = note.category?.trim() || UNCATEGORISED;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(note);
    else buckets.set(key, [note]);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => {
      if (a === UNCATEGORISED) return 1;
      if (b === UNCATEGORISED) return -1;
      return a.localeCompare(b);
    })
    .map(([category, notes]) => ({ category, notes }));
}

/** A single saved/bookmarked entity row — taps into Explore, with a remove ✕. */
function SavedItemRow({
  item,
  onRemoved,
}: {
  item: SavedItem;
  onRemoved: (label: string) => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [removeNotice, setRemoveNotice] = useState<string | null>(null);
  /** Removed here, and still to be removed from the account. */
  const [leaving, setLeaving] = useState(false);
  // Listed again after a new read: the account still has it.
  useEffect(() => { setLeaving(false); setRemoveNotice(null); }, [item]);
  const meta = savedItemMeta(item.entityType);
  const onlyHere = isOnlyOnDevice(item);
  const canOpen = isSavedEntityType(item.entityType);
  const name = useSavedItemNames([item])(item);
  /** A university a JS3 student is considering for one programme. */
  const considering = item.entityType === "school" ? readConsideringId(item.entityId) : null;

  const open = () => {
    if (item.entityType === "domain") exploreNav.domain(router, encodeURIComponent(item.entityId));
    else if (item.entityType === "role") exploreNav.role(router, encodeURIComponent(item.entityId));
    else if (item.entityType === "programme")
      exploreNav.programme(router, item.entityId);
    else if (item.entityType === "elite_pathway")
      exploreNav.elitePathway(router, encodeURIComponent(item.entityId));
    else if (item.entityType === "school" && considering)
      exploreNav.programme(router, considering.jambProgrammeId, { ...considering, resumeStage: "university_context" });
    else if (item.entityType === "school")
      router.push("/(tabs)/explore/admission" as never);
    else if (item.entityType === "subgroup")
      exploreNav.subgroupDirect(router, item.entityId);
    else if (item.entityType === "resource")
      void openExternalUrl(item.entityId);
    else if (item.entityType === "opportunity" || item.entityType === "organisation")
      router.push(`/(tabs)/opportunities/${item.entityType}/${encodeURIComponent(item.entityId)}` as never);
    else if (item.entityType === "comparison") exploreNav.compare(router);
  };

  const remove = async () => {
    if (removing) return;
    setRemoving(true);
    setRemoveNotice(null);
    try {
      const result = await careerData.removeSavedItem(item.id);
      if (result.status === "real") onRemoved(name);
      else {
        setLeaving(result.status === "pending");
        setRemoveNotice(result.meta?.notice ?? "This item could not be removed yet.");
      }
    } catch {
      setRemoveNotice("This item could not be removed yet. Try again.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <View>
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
        removing && { opacity: 0.5 },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={open}
        disabled={!canOpen}
        style={styles.rowMain}
        accessibilityRole={canOpen ? "button" : undefined}
        accessibilityLabel={canOpen ? `Open ${name}` : name}
      >
        <GlyphIcon glyph={meta.icon} size={20} color={colors.textRole.secondary} fallbackStyle={styles.rowIcon} />
        <View style={{ flex: 1 }}>
          <Text
            style={[styles.rowTitle, { color: colors.textRole.primary }]}
            numberOfLines={1}
          >
            {name}
          </Text>
          <View style={[styles.typeChip, { backgroundColor: colors.surface.subtle }]}>
            <Text style={[styles.typeChipText, { color: colors.textRole.muted }]}>
              {meta.label}
            </Text>
          </View>
          {leaving ? null : <View style={styles.selectedRow}>
            <Feather name={item.sending ? "clock" : onlyHere ? "smartphone" : "check-circle"} size={13} color={onlyHere ? colors.textRole.secondary : colors.accentRole.action} />
            <Text style={[styles.selectedText, { color: onlyHere ? colors.textRole.secondary : colors.accentRole.action }]}>{item.sending ? "Being saved" : onlyHere ? "Only on this device" : "Saved in My World"}</Text>
          </View>}
        </View>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.6}
        onPress={remove}
        disabled={removing}
        style={styles.removeBtn}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${name}`}
      >
        <GlyphIcon glyph="✕" size={16} color={colors.textRole.muted} />
      </TouchableOpacity>
    </View>
    {removeNotice ? <Text accessibilityLiveRegion="polite" style={[styles.removeNotice, CompassFonts.body, { color: colors.textRole.secondary }]}>{removeNotice}</Text> : null}
    </View>
  );
}

/** A collapsible category folder holding a set of notes. */
function NoteFolder({
  category,
  notes,
  onOpenNote,
}: {
  category: string;
  notes: Note[];
  onOpenNote: (note: Note) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(true);
  return (
    <View style={styles.noteGroup}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => setOpen((v) => !v)}
        style={styles.folderHeader}
        accessibilityRole="button"
        accessibilityLabel={`${category} folder, ${notes.length} notes`}
      >
        <Text style={[styles.folderChevron, { color: colors.textRole.muted }]}>
          {open ? "▾" : "▸"}
        </Text>
        <GlyphIcon glyph={open ? "📂" : "📁"} size={16} color={colors.textRole.secondary} />
        <Text style={[styles.folderName, { color: colors.textRole.primary }]} numberOfLines={1}>
          {category}
        </Text>
        <Text style={[styles.folderCount, { color: colors.textRole.muted }]}>
          {notes.length}
        </Text>
      </TouchableOpacity>
      {open ? (
        <View style={styles.folderNotes}>
          {notes.map((note) => (
            <RowBoundary key={note.id} message={ROW_UNAVAILABLE}>
              <NoteCard note={note} onPress={() => onOpenNote(note)} />
            </RowBoundary>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A single note card within a category folder — tap to edit. */
function NoteCard({ note, onPress }: { note: Note; onPress: () => void }) {
  const { colors } = useTheme();
  const meta = noteMeta(note.entityType);
  const label = note.entityLabel || meta.label;
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[
        styles.noteCard,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
      accessibilityRole="button"
      // Quick notes all share one label, so their own words tell them apart.
      accessibilityLabel={isSavedEntityType(note.entityType) ? `Edit note on ${label}` : `Edit ${label.toLowerCase()}: ${note.body.slice(0, 80)}`}
    >
      <View style={styles.noteHead}>
        <View style={styles.noteEntityRow}>
          <GlyphIcon glyph={meta.icon} size={12} color={colors.textRole.muted} />
          <Text style={[styles.noteEntity, { color: colors.textRole.muted }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
        <Text style={[styles.noteTime, { color: colors.textRole.muted }]}>
          {formatWhen(note.updatedAt)}
        </Text>
      </View>
      <Text style={[styles.noteBody, { color: colors.textRole.primary }]} numberOfLines={2}>
        {note.body}
      </Text>
    </TouchableOpacity>
  );
}

/** Bottom-sheet editor for a note: edit body + category, or delete. Presented
 *  when `note` is non-null. All writes go through careerData then refetch. */
function NoteEditorSheet({
  note,
  onClose,
  onSaved,
}: {
  note: Note | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { colors } = useTheme();
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Hydrate the fields whenever a new note is opened.
  useEffect(() => {
    setBody(note?.body ?? "");
    setCategory(note?.category ?? "");
    setNotice(null);
  }, [note]);

  const visible = note !== null;

  const save = async () => {
    if (!note || busy) return;
    const trimmedBody = body.trim();
    if (trimmedBody.length === 0) {
      setNotice("A note can't be empty.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const result = await careerData.updateNote(
        note.id,
        trimmedBody,
        // Sent even when blank: leaving it out keeps the old folder.
        category.trim(),
      );
      if (result.status === "real") {
        onSaved("Note saved to My World.");
      } else {
        setNotice(result.meta?.notice ?? "Couldn't save right now — try again.");
      }
    } catch {
      setNotice("Couldn't save right now — try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!note || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await careerData.deleteNote(note.id);
      if (result.status === "real") {
        onSaved("Note deleted from My World.");
      } else {
        setNotice(result.meta?.notice ?? "Couldn't delete right now — try again.");
      }
    } catch {
      setNotice("Couldn't delete right now — try again.");
    } finally {
      setBusy(false);
    }
  };

  const label = note ? note.entityLabel || noteMeta(note.entityType).label : "";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.sheetBackdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel="Close editor"
      >
        {/* Stop taps inside the sheet from closing it. */}
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
          ]}
          onPress={() => {}}
        >
          <View style={[styles.sheetHandle, { backgroundColor: colors.borderRole.subtle }]} />

          <Text style={[styles.sheetTitle, { color: colors.textRole.primary }]}>Edit note</Text>
          {label ? (
            <View style={styles.noteEntityRow}>
              {note ? <GlyphIcon glyph={noteMeta(note.entityType).icon} size={13} color={colors.textRole.muted} /> : null}
              <Text style={[styles.sheetSubtitle, { color: colors.textRole.muted }]}>{label}</Text>
            </View>
          ) : null}

          <Text style={[styles.fieldLabel, { color: colors.textRole.secondary }]}>Note</Text>
          <View
            style={[
              styles.inputWrap,
              { backgroundColor: colors.surface.base, borderColor: colors.borderRole.subtle },
            ]}
          >
            <TextInput
              style={[styles.bodyInput, { color: colors.textRole.primary }]}
              value={body}
              onChangeText={setBody}
              placeholder="Jot a thought…"
              placeholderTextColor={colors.textRole.muted}
              multiline
              textAlignVertical="top"
              editable={!busy}
            />
          </View>

          <Text style={[styles.fieldLabel, { color: colors.textRole.secondary }]}>
            Folder / category
          </Text>
          <View
            style={[
              styles.inputWrap,
              { backgroundColor: colors.surface.base, borderColor: colors.borderRole.subtle },
            ]}
          >
            <TextInput
              style={[styles.categoryInput, { color: colors.textRole.primary }]}
              value={category}
              onChangeText={setCategory}
              placeholder="e.g. Admissions, To research (blank = Uncategorised)"
              placeholderTextColor={colors.textRole.muted}
              editable={!busy}
              returnKeyType="done"
            />
          </View>

          {notice ? (
            <Text style={[styles.sheetNotice, { color: colors.accentRole.danger }]}>{notice}</Text>
          ) : null}

          <View style={styles.sheetActions}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={remove}
              disabled={busy}
              style={[styles.sheetDeleteBtn, { borderColor: colors.borderRole.subtle }]}
              accessibilityRole="button"
              accessibilityLabel="Delete note"
            >
              <Text style={[styles.sheetDeleteText, { color: colors.accentRole.danger }]}>
                Delete
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={save}
              disabled={busy}
              style={[
                styles.sheetSaveBtn,
                { backgroundColor: colors.accentRole.action, opacity: busy ? 0.5 : 1 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Save note"
            >
              <Text style={[styles.sheetSaveText, { color: colors.textRole.inverse }]}>
                {busy ? "Saving…" : "Save"}
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Compact relative "when" label for a note's updated time. */
function formatWhen(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const diffMs = Date.now() - t;
  const day = 86_400_000;
  if (diffMs < day) return "today";
  if (diffMs < 2 * day) return "yesterday";
  const days = Math.floor(diffMs / day);
  if (days < 7) return `${days}d ago`;
  return new Date(t).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const styles = StyleSheet.create({
  guestGate: {
    flex: 1,
    padding: Spacing.xl,
    gap: Spacing.md,
    justifyContent: "center",
  },
  guestCta: {
    minHeight: 44,
    justifyContent: "center",
    alignSelf: "flex-start",
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  guestCtaText: { color: "#fff", fontSize: FontSize.md },
  scroll: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  eyebrow: {
    fontSize: FontSize.md,
    letterSpacing: 1.5,
    marginTop: Spacing.sm,
  },
  title: {
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.15,
  },
  banner: { borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1 },
  bannerText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
  },
  reportCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  reportEyebrow: {
    fontSize: FontSize.md,
    letterSpacing: 1.1,
  },
  reportTitle: {
    fontSize: FontSize.lg,
  },
  reportBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.45,
  },
  reportPlanSummary: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  reportPlanTitle: {
    fontSize: FontSize.md,
  },
  reportPlanBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },
  reportRouteList: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  reportRouteRow: {
    flexDirection: "column",
    alignItems: "flex-start",
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  reportRouteLabel: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.35,
    flexShrink: 1,
  },
  reportRouteMeta: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.3,
    flexShrink: 1,
  },
  reportPlanEdit: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.xs,
  },
  reportActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  reportLink: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  reportLinkText: {
    fontSize: FontSize.md,
  },
  reportNotice: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
  },
  section: {
    fontSize: FontSize.md,
    letterSpacing: 0.5,
    marginTop: Spacing.md,
    textTransform: "uppercase",
  },
  list: { gap: Spacing.sm },

  // ── Saved: groups + rows ────────────────────────────────────
  savedGroups: { gap: Spacing.lg },
  savedGroup: { gap: Spacing.sm },
  groupLabel: {
    fontSize: FontSize.md,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    minHeight: 44,
    flexWrap: "wrap",
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    minHeight: 44,
  },
  rowIcon: { fontSize: 22 },
  noteEntityRow: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 },
  rowTitle: { fontSize: FontSize.md },
  typeChip: {
    alignSelf: "flex-start",
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 1,
    marginTop: 3,
  },
  typeChipText: {
    fontSize: FontSize.md,
    letterSpacing: 0.3,
  },
  savedVersionSelect: { flex: 1, minHeight: 44, justifyContent: "center", gap: 2 },
  deleteVersionButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  selectedRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  selectedText: { fontSize: FontSize.md, fontWeight: "700" },
  removeBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.xs,
  },
  removeIcon: { fontSize: FontSize.lg },
  reportLinkAlone: { alignSelf: "flex-start" },
  removeNotice: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.4, marginTop: Spacing.xs },

  // ── Notes: folders + cards ──────────────────────────────────
  noteGroups: { gap: Spacing.md },
  noteGroup: { gap: Spacing.sm },
  folderHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 44,
  },
  folderChevron: { fontSize: FontSize.md, width: 14 },
  folderIcon: { fontSize: 16 },
  folderName: {
    flex: 1,
    fontSize: FontSize.md,
  },
  folderCount: {
    fontSize: FontSize.md,
  },
  folderNotes: { gap: Spacing.sm, paddingLeft: Spacing.lg },
  noteCard: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 3,
    minHeight: 44,
  },
  noteHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  noteEntity: { flex: 1, fontSize: FontSize.md },
  noteTime: { fontSize: FontSize.md },
  noteBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },

  // ── Note editor bottom-sheet ────────────────────────────────
  sheetBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  deleteSnapshotBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
  },
  deleteSnapshotCard: {
    width: "100%" as any,
    maxWidth: 440,
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  sheet: {
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
    gap: Spacing.sm,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: Radius.full,
    marginBottom: Spacing.sm,
  },
  sheetTitle: { fontSize: FontSize.xl },
  sheetSubtitle: {
    fontSize: FontSize.md,
    marginBottom: Spacing.xs,
  },
  fieldLabel: {
    fontSize: FontSize.md,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: Spacing.xs,
  },
  inputWrap: {
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
  },
  bodyInput: { minHeight: 96, paddingVertical: 11, fontSize: FontSize.md },
  categoryInput: { minHeight: 44, paddingVertical: 11, fontSize: FontSize.md },
  sheetNotice: {
    fontSize: FontSize.md,
  },
  sheetActions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  sheetDeleteBtn: {
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetDeleteText: { fontSize: FontSize.md },
  sheetSaveBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetSaveText: { fontSize: FontSize.md },

  // ── Live hub: snapshot ──────────────────────────────────────
  snapshot: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    minHeight: 44,
  },
  snapshotAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  snapshotEmoji: { fontSize: 30 },
  snapshotStage: { fontSize: FontSize.md },
  snapshotStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: 3,
  },
  snapshotStat: { fontSize: FontSize.md },
  snapshotDot: { fontSize: FontSize.md },
  snapshotArrow: { fontSize: FontSize.xxl },

  // ── Live hub: primary cards ─────────────────────────────────
  primaryCard: {
    padding: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  primaryHead: {
    flexDirection: "row",
    gap: Spacing.md,
    alignItems: "flex-start",
  },
  primaryIconWrap: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryIcon: { fontSize: 24 },
  primaryTitle: { fontSize: FontSize.lg },
  primaryBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
    marginTop: 3,
  },
  primaryLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: FontSize.md },

  // ── Live hub: more grid ─────────────────────────────────────
  moreGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  moreTile: {
    width: "31%",
    flexGrow: 1,
    minHeight: 80,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  moreIcon: { fontSize: 24 },
  moreLabel: {
    fontSize: FontSize.md,
    textAlign: "center",
  },

  // ── OFF branch: locked card ─────────────────────────────────
  lockedCard: {
    marginTop: Spacing.lg,
    padding: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.lg,
  },
  lockedHead: {
    flexDirection: "row",
    gap: Spacing.md,
    alignItems: "flex-start",
  },
  lockedIcon: { fontSize: 28 },
  lockedHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  lockedTitle: { fontSize: FontSize.lg },
  lockedBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
    marginTop: 4,
  },
  lockedBullets: { gap: Spacing.sm },
  lockedBullet: { flexDirection: "row", gap: Spacing.sm, alignItems: "flex-start" },
  lockedBulletIcon: { fontSize: 16 },
  lockedBulletText: {
    flex: 1,
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },
  lockedLinks: { gap: Spacing.xs },
  linkBtn: {
    minHeight: 44,
    justifyContent: "center",
  },
  linkText: { fontSize: FontSize.md },
});
