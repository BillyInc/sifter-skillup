/**
 * CareerProfileScreen - the LevelUp Profile tab (career intelligence).
 *
 * This is the career-side profile: the user's starting point, everything they
 * have saved/bookmarked, their notes (grouped by category), account actions,
 * and an "About" blurb. Opportunity subscriptions and notification controls
 * are deliberately absent until delivery is live. The gamified learning profile
 * (worker character / XP / portfolio) is
 * the legacy ProfileScreen and folds into My World in a later phase - it is
 * intentionally preserved and NOT shown here.
 *
 * All data-driven blocks read careerData (currently `coming_soon`) through
 * DataStateView, so they degrade gracefully - never mock rows.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { GlyphIcon } from "@/components/icons/GlyphIcon";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  Brand,
  webContainer,
} from "@/theme";
import { DataStateView, LockedPill } from "@/components/careerIntelligence";
import { careerData } from "@/lib/careerData";
import { notSavedYet } from "@/lib/personalRows";
import { useSent } from "@/hooks/useWaitingChanged";
import { askSavedItems, useSavedItems } from "@/lib/savedItems";
import { useSavedItemNames } from "@/lib/savedItemNames";
import { getStartingPoint } from "@/lib/startingPoint";
import {
  type DataState,
  type SavedItem,
  type Note,
} from "../types/career";
import type {
  StartingPointProfile,
  UserType,
} from "../types/onboarding";
import { TEXT_MIN } from "@/theme/touchTarget";
import { useAuth } from "@/hooks/useAuth";
import { isAdminAccount, type AccountType } from "@/lib/accountType";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { useSignOutWarning } from "@/hooks/useSignOutWarning";
import { AccountActionError } from "@/components/account/AccountActionError";
import { getDisplayName } from "@/lib/displayName";
import { savedItemMeta } from "@/screens/myworld/entityMeta";
import Avatar from "@/components/account/Avatar";

const USER_TYPE_LABEL: Record<UserType, string> = {
  js1: "Junior secondary (JS1)",
  js2: "Junior secondary (JS2)",
  js3: "Junior secondary (JS3)",
  senior_secondary: "Senior secondary (SS1/SS2)",
  ss3_secondary: "Senior secondary (SS3)",
  jamb: "JAMB / UTME candidate",
  student: "In a programme",
  skilled_worker: "Skilled worker / artisan",
  professional: "Working professional",
  graduate: "Graduate",
};

const UNCATEGORISED = "Uncategorised";
/** After this long the starting point card stops only saying "Loading": a read may wait 3 minutes. */
export const STARTING_POINT_SLOW_MS = 8_000;

export default function CareerProfileScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, signOut } = useAuth();
  // Account deletion lives on Settings and Profile; this screen only offers sign-out.
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const isGuest = user?.auth_provider === "guest";
  const { warning, mayLeave } = useSignOutWarning(signOutOpen);
  // The setup page refuses these a starting point while they have a place in an
  // organisation (AccountTypeGate). Whether they have is asked here too: "in",
  // "none", or undefined while it is not known. Then neither is claimed.
  const isAdministrator = user?.onboarding_completed === true && isAdminAccount(user.account_type as AccountType | undefined);
  const [place, setPlace] = useState<{ userId: string; is: "in" | "none" } | null>(null);
  const organisationPlace = place && place.userId === user?.id ? place.is : undefined;

  const [profile, setProfile] = useState<StartingPointProfile | null>(null);
  // Whose starting point has been read. Until it is this user's, the card says
  // it is loading instead of asking a finished user to start onboarding.
  const [profileFor, setProfileFor] = useState<string | null>(null);
  const profileLoaded = Boolean(user?.id) && profileFor === user?.id;
  // Whose starting point is taking too long. A late answer still replaces the card.
  const [slowFor, setSlowFor] = useState<string | null>(null);
  const profileSlow = !profileLoaded && Boolean(user?.id) && slowFor === user?.id;
  const saved = useSavedItems(!isGuest);
  const [notes, setNotes] = useState<DataState<Note[]> | null>(null);
  // Notifications and opportunity subscriptions stay out of this screen
  // until their delivery and preference contract is live.

  // The newest request for notes; an answer to an earlier one is not used.
  const notesAsked = useRef(0);
  const loadNotes = useCallback(async () => {
    const asked = ++notesAsked.current;
    const state = await careerData.getAllNotes();
    if (asked === notesAsked.current) setNotes(state);
  }, []);

  const loadProfileData = useCallback(async (isActive: () => boolean) => {
    if (isGuest) {
      notesAsked.current += 1;
      setProfile(null);
      setNotes(null);
      return;
    }
    // Shown as soon as it is known: it does not wait for saved items or notes.
    const startingPoint = getStartingPoint(user?.id)
      .catch(() => null)
      .then((sp) => {
        if (!isActive()) return;
        setProfile(sp);
        setProfileFor(user?.id ?? null);
      });
    await Promise.all([
      askSavedItems(),
      loadNotes(),
      startingPoint,
    ]);
  }, [isGuest, loadNotes, user?.id]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadProfileData(() => active);
      return () => {
        active = false;
      };
    }, [loadProfileData]),
  );

  useSent("/api/career/notes", () => { if (!isGuest) void loadNotes(); });

  useEffect(() => {
    if (isGuest || !user?.id || profileLoaded) return;
    const id = user.id;
    const timer = setTimeout(() => setSlowFor(id), STARTING_POINT_SLOW_MS);
    return () => clearTimeout(timer);
  }, [isGuest, profileLoaded, user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (!isAdministrator || !user?.id) return undefined;
      const id = user.id;
      let active = true;
      getEducatorProfile(id).then(
        (seat) => { if (active) setPlace({ userId: id, is: seat ? "in" : "none" }); },
        () => { if (active) setPlace(null); },
      );
      return () => { active = false; };
    }, [isAdministrator, user?.id]),
  );

  const displayName = getDisplayName(user);

  const runSignOut = useCallback(async () => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      if (!isGuest && !(await mayLeave())) return;
      await signOut();
      setSignOutOpen(false);
      router.replace("/(auth)/sign-in");
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, isGuest, mayLeave, router, signOut]);

  if (isGuest) return <GuestProfileView onSignOut={runSignOut} busy={actionBusy} />;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.surface.base }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
          PROFILE
        </Text>
        <View style={styles.identity}>
          <Avatar user={user} size={56} />
          <Text style={[styles.title, styles.identityName, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
            {displayName ?? "Your profile"}
          </Text>
        </View>
        {user?.email ? (
          <Text style={[styles.subtle, { color: colors.textRole.muted }]}>
            {user.email}
          </Text>
        ) : null}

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
              {"You\u2019re browsing as a guest. Create an account to keep your saved items, notes and alerts."}
            </Text>
          </View>
        ) : null}

        {/*  Starting point  */}
        <Section title={isAdministrator && organisationPlace !== "none" ? "Your organisation account" : "Your starting point"}>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
            ]}
          >
            {isAdministrator ? (
              <Text style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>
                {organisationPlace === "none"
                  ? "You have no active place in an organisation at the moment. You can choose a student starting point, or join or set up an organisation."
                  : `This is an organisation account.${organisationPlace === "in" ? " Starting points are for student accounts." : ""}`}
              </Text>
            ) : !profileLoaded ? (
              <Text accessibilityLiveRegion="polite" style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>
                {!profileSlow
                  ? "Loading your starting point\u2026"
                  : user?.onboarding_completed
                    ? "Your starting point is taking a long time to load. You can keep waiting, or set it again."
                    : "This is taking a long time to load. You can keep waiting, or start onboarding."}
              </Text>
            ) : profile ? (
              <>
                <Text style={[styles.cardEyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
                  {USER_TYPE_LABEL[profile.userType] ?? "Profile"}
                </Text>
                <Text style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
                  {summariseStartingPoint(profile)}
                </Text>
              </>
            ) : (
              <Text style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>
                {user?.onboarding_completed
                  ? "We can\u2019t show your starting point right now. You can set it again if you need to."
                  : "Tell us where you\u2019re starting from so we can tailor the domains, roles and Opportunities we show you."}
              </Text>
            )}
            {isAdministrator || profileLoaded || profileSlow ? <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              // An organisation form that was started is continued, not cleared.
              onPress={() => router.push(isAdministrator ? "/(auth)/onboarding" : "/(auth)/onboarding?restart=1")}
              style={styles.linkBtn}
            >
              <Text style={[styles.linkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
                {isAdministrator ? organisationPlace === "none" ? "Choose a starting point or an organisation" : "Join or set up an organisation" : profile ? "Update your starting point" : user?.onboarding_completed ? "Set your starting point" : "Start onboarding"}
              </Text>
            </TouchableOpacity> : null}
          </View>
        </Section>

        {/*  My World: everything saved  */}
        <Section title="My World">
          {saved ? (
            <DataStateView
              state={saved}
              onRetry={() => { void loadProfileData(() => true); }}
              empty={(items) => items.length === 0}
              emptyTitle="No bookmarks yet"
              emptyBody="Programmes, fields and roles you bookmark in Explore show here. Your learning plan is kept in My World too."
            >
              {(items) => (
                <View style={styles.list}>
                  {items.map((item) => (
                    <SavedRow key={item.id} item={item} />
                  ))}
                </View>
              )}
            </DataStateView>
          ) : null}
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityRole="button"
            onPress={() => router.push("/(tabs)/myworld")}
            style={styles.linkBtn}
          >
            <Text style={[styles.linkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
              Open My World
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.7}
            onPress={() => router.push("/(tabs)/explore")}
            style={styles.linkBtn}
          >
            <Text style={[styles.linkText, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>
              Explore & save domains 
            </Text>
          </TouchableOpacity>
        </Section>

        {/*  My notes  */}
        <Section title="My notes">
          {notes ? (
            <DataStateView
              state={notes}
              onRetry={() => { void loadProfileData(() => true); }}
              empty={(rows) => rows.length === 0}
              emptyTitle="No notes yet"
              emptyBody="Notes you write on a domain or role appear here, grouped by category."
            >
              {(rows) => (
                <View style={styles.noteGroups}>
                  {groupNotesByCategory(rows).map((group) => (
                    <View key={group.category} style={styles.noteGroup}>
                      <Text style={[styles.groupLabel, CompassFonts.bodyBold, { color: colors.textRole.muted }]}>
                        {group.category.toUpperCase()}
                      </Text>
                      {group.notes.map((note) => (
                        <NoteCard key={note.id} note={note} />
                      ))}
                    </View>
                  ))}
                </View>
              )}
            </DataStateView>
          ) : null}
        </Section>

        {/*  Learning layer (locked)  */}
        <Section title="Learning tracks">
          <TouchableOpacity
            accessibilityRole="button"
            activeOpacity={0.85}
            onPress={() => router.push("/(tabs)/myworld")}
            style={[
              styles.card,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
            ]}
          >
            <View style={styles.lockedHead}>
              <Text style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.primary, flex: 1 }]}>Learning Tracks and Portfolio</Text>
              <LockedPill />
            </View>
            <Text style={[styles.subtle, { color: colors.textRole.secondary }]}>
              Learning tracks and your portfolio are not open yet.
            </Text>
          </TouchableOpacity>
        </Section>

        {/*  Account  */}
        <Section title="Account">
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle, gap: 0 },
            ]}
          >
            <AccountRow
              icon="SET"
              label="Settings"
              sub="Theme, account and app preferences"
              onPress={() => router.push("/(tabs)/settings")}
            />
            <AccountRow
              icon="OUT"
              label="Sign out"
              danger
              onPress={() => setSignOutOpen(true)}
            />
          </View>
        </Section>

        {/*  About  */}
        <Section title={`About ${Brand.name}`}>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
            ]}
          >
            <Text style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
              {Brand.promise}
            </Text>
            <Text style={[styles.subtle, { color: colors.textRole.muted }]}>
              {Brand.name} maps your discipline to the domains, roles and Opportunities it
              unlocks - local, global and remote - and shows the honest bridge to
              get there. {Brand.tagline}
            </Text>
          </View>
        </Section>

        <View style={{ height: Spacing.xxxl }} />
      </ScrollView>
      <Modal visible={signOutOpen} transparent animationType="fade" onRequestClose={() => setSignOutOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.modalTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
              Sign out?
            </Text>
            <Text style={[styles.modalBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
              You will need to log in again to continue.
            </Text>
            {warning ? <AccountActionError message={warning} testID="sign-out-warning" /> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setSignOutOpen(false)} disabled={actionBusy} style={[styles.modalButton, { borderColor: colors.borderRole.subtle }]}>
                <Text style={[styles.modalButtonText, { color: colors.textRole.primary }]}>{warning ? 'Stay signed in' : 'Cancel'}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={runSignOut} disabled={actionBusy} style={[styles.modalButton, { backgroundColor: colors.accentRole.danger, borderColor: colors.accentRole.danger, opacity: actionBusy ? 0.6 : 1 }]}>
                <Text style={[styles.modalButtonText, { color: '#fff' }]}>{warning ? 'Sign out anyway' : 'Sign out'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/** Guest Profile is an account entry point, not a partially loaded student profile. */
function GuestProfileView({ onSignOut, busy }: { onSignOut: () => void; busy: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.surface.base }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>PROFILE</Text>
        <Text style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Guest browsing</Text>
        <Text style={[styles.subtle, { color: colors.textRole.secondary }]}>You are exploring Sifter LevelUp without an account.</Text>

        <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.cardBody, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Read-only preview</Text>
          <Text style={[styles.subtle, { color: colors.textRole.secondary }]}>Browse programmes, universities, domains, subgroups and roles. Create an account when you want to save guidance, write notes or keep your place.</Text>
          <View style={styles.modalActions}>
            <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/(auth)/signup' as any)} style={[styles.modalButton, { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }]}>
              <Text style={[styles.modalButtonText, { color: colors.textRole.inverse }]}>Create account</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={() => router.push('/(auth)/sign-in' as any)} style={[styles.modalButton, { borderColor: colors.borderRole.subtle }]}>
              <Text style={[styles.modalButtonText, { color: colors.textRole.primary }]}>Sign in</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Section title="Account">
          <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle, gap: 0 }]}>
            <AccountRow
              icon="SET"
              label="Settings"
              sub="Theme, legal and app preferences"
              onPress={() => router.push('/(tabs)/settings' as any)}
            />
            <AccountRow
              icon="OUT"
              label={busy ? "Ending guest session…" : "End guest session"}
              sub="Leave guest browsing and clear its data from this device"
              onPress={onSignOut}
            />
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Build a concise, honest one-line summary from whatever the profile has. */
function summariseStartingPoint(p: StartingPointProfile): string {
  const parts: string[] = [];
  switch (p.userType) {
    case "js1":
    case "js2":
    case "js3":
      parts.push(p.userType.toUpperCase());
      if (p.secondarySchoolName) parts.push(p.secondarySchoolName);
      break;
    case "senior_secondary":
      if (p.ssClass) parts.push(p.ssClass.toUpperCase());
      if (p.jambSubjects?.length)
        parts.push(`${p.jambSubjects.length} strong subjects`);
      break;
    case "jamb":
      if (p.intendedProgramme) parts.push(p.intendedProgramme);
      if (p.preferredSchool) parts.push(p.preferredSchool);
      if (p.jambSubjects?.length)
        parts.push(`${p.jambSubjects.length} subjects`);
      break;
    case "student":
      if (p.programmeName || p.discipline)
        parts.push(p.programmeName ?? p.discipline ?? "");
      if (p.schoolName) parts.push(p.schoolName);
      if (p.classification) parts.push(p.classification);
      break;
    case "graduate":
      if (p.programmeName || p.discipline)
        parts.push(p.programmeName ?? p.discipline ?? "");
      if (p.classification) parts.push(p.classification);
      if (p.schoolName) parts.push(p.schoolName);
      break;
    case "professional":
      if (p.currentField) parts.push(p.currentField);
      if (p.yearsExperience) parts.push(`${p.yearsExperience} experience`);
      break;
    case "skilled_worker":
      if (p.trade) parts.push(p.trade);
      if (p.yearsExperience) parts.push(`${p.yearsExperience} experience`);
      break;
  }
  return parts.filter(Boolean).join(" / ") || "Starting point chosen";
}

/** Group notes by category; ungrouped fall under "Uncategorised" (always last). */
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

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionWrap}>
      <Text style={[styles.section, { color: colors.textRole.secondary }, CompassFonts.bodyBold]}>{title}</Text>
      {children}
    </View>
  );
}

function SavedRow({ item }: { item: SavedItem }) {
  const { colors } = useTheme();
  const nameOf = useSavedItemNames([item]);
  const meta = savedItemMeta(item.entityType);
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
    >
      <GlyphIcon glyph={meta.icon} size={20} color={colors.textRole.secondary} fallbackStyle={styles.rowIcon} accessibilityLabel={meta.label} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]} numberOfLines={1}>
          {nameOf(item)}
        </Text>
        <Text style={[styles.rowMeta, { color: colors.textRole.muted }]}>
          {[meta.label, notSavedYet(item)].filter(Boolean).join(" · ")}
        </Text>
      </View>
    </View>
  );
}

function NoteCard({ note }: { note: Note }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.noteCard,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
    >
      {note.entityLabel ? (
        <Text style={[styles.noteEntity, CompassFonts.bodyBold, { color: colors.textRole.muted }]}>
          {note.entityLabel}
        </Text>
      ) : null}
      <Text style={[styles.noteBody, { color: colors.textRole.primary }]}>{note.body}</Text>
    </View>
  );
}

function AccountRow({
  icon,
  label,
  sub,
  onPress,
  danger,
}: {
  icon: string;
  label: string;
  sub?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.7}
      onPress={onPress}
      style={styles.accountRow}
    >
      <GlyphIcon glyph={icon} size={18} color={danger ? colors.accentRole.danger : colors.textRole.secondary} fallbackStyle={styles.accountIcon} />
      <View style={{ flex: 1 }}>
        <Text
            style={[
              styles.accountLabel,
              CompassFonts.bodyBold,
              { color: danger ? colors.accentRole.danger : colors.textRole.primary },
            ]}
        >
          {label}
        </Text>
        {sub ? (
          <Text style={[styles.accountSub, { color: colors.textRole.muted }]}>
            {sub}
          </Text>
        ) : null}
      </View>
      <GlyphIcon glyph="chevron-right" size={16} color={colors.textRole.muted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  eyebrow: {
    fontSize: TEXT_MIN,
    letterSpacing: 1.5,
    marginTop: Spacing.sm,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  identityName: { flexShrink: 1 },
  title: {
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.15,
  },
  subtle: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  banner: { borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1 },
  bannerText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
  },
  sectionWrap: { gap: Spacing.sm, marginTop: Spacing.md },
  section: {
    fontSize: FontSize.md,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  card: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  cardEyebrow: {
    fontSize: TEXT_MIN,
    letterSpacing: 0.8,
  },
  cardBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
  },
  linkBtn: { minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: FontSize.md },
  list: { gap: Spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    minHeight: 44,
  },
  rowIcon: { fontSize: 22 },
  rowTitle: { fontSize: FontSize.md },
  rowMeta: { fontSize: TEXT_MIN, marginTop: 2 },
  noteGroups: { gap: Spacing.lg },
  noteGroup: { gap: Spacing.sm },
  groupLabel: { fontSize: TEXT_MIN, letterSpacing: 1 },
  noteCard: {
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: 2,
  },
  noteEntity: { fontSize: TEXT_MIN },
  noteBody: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  lockedHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: 44,
  },
  accountIcon: { fontSize: 18 },
  accountLabel: { fontSize: FontSize.md },
  accountSub: { fontSize: TEXT_MIN, marginTop: 2 },
  accountArrow: { fontSize: FontSize.lg },
  modalOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  modalCard: { width: '100%', maxWidth: 420, borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { fontSize: FontSize.xl },
  modalBody: { fontSize: FontSize.md, lineHeight: 20 },
  modalActions: { flexDirection: 'row', gap: Spacing.sm },
  modalButton: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: Radius.xl, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.sm },
  modalButtonText: { fontSize: FontSize.md, fontWeight: '800' },
});
