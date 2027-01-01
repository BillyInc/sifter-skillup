/**
 * DetailScaffold — shared chrome for every Explore detail screen (programme,
 * role, domain). Provides a back button and an optional Save action row, a
 * title/eyebrow header, and a scrollable body that renders a DataState
 * gracefully (Coming Soon / Pending / Error) before showing content.
 */
import React, { useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Platform,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { parentRouteFor } from "../../lib/backFallback";
import { Feather } from "@expo/vector-icons";
import {
  useTheme,
  Spacing,
  FontSize,
  webContainer,
  CompassFonts,
  Radius,
} from "../../theme";
import type { DataState, SavedEntityType } from "../../types/career";
import type { PlanTarget } from "../../types/careerPlan";
import { DataStateView } from "./DataStateView";
import { SaveButton, type SaveButtonProps } from "./SaveButton";
import { SavePlanButton } from "./SavePlanSheet";
import { PdfExportButton } from "./PdfExportButton";
import { ShareExportButton } from "./ShareExportButton";
import { CareerDisclaimer } from "./CareerDisclaimer";
import { GuidanceReportButton, type GuidanceReportSelection } from "./GuidanceReportButton";
import { useAuth } from "@/hooks/useAuth";
import { PageHero, useHeroInk } from "@/components/shell/PageHero";
import { ROUTES } from "@/components/brand/RouteGraphic";
import { StoredPlanTray } from "@/components/careerIntelligence/StoredPlanTray";
import { DetailScrollProvider, DetailViewportOverlayProvider } from "./DetailScrollContext";

export interface DetailScaffoldProps<T> {
  eyebrow?: string;
  title: string;
  /** The pages above this one, from Explore down. Shown in place of the kind of page. */
  path?: { label: string; onPress: () => void }[];
  /** Compact action rendered alongside the title. */
  titleAccessory?: ReactNode;
  /** Visible contextual back label. */
  backLabel?: string;
  /** A deterministic back transition for a focused guidance flow. */
  onBack?: () => void;
  /** When provided, a Save bookmark action appears in the header. `label` is the
   *  loaded name shown in My World; undefined until it is known, never a placeholder. */
  save?: { entityType: SavedEntityType; entityId: string; plan?: SaveButtonProps["plan"]; label: string | undefined };
  /** The page's own target for "Save as a plan". Absent until the page has loaded. */
  planTarget?: PlanTarget | null;
  /** Show online report printing/download action. */
  pdf?: boolean;
  /** Export is only available after the guidance route reaches its review step. */
  reportActionsEnabled?: boolean;
  pdfTitle?: string;
  /** Authenticated report endpoint; fails closed when offline. */
  pdfPath?: string;
  /** Explicitly add this selected branch to the student's report path. */
  reportSelection?: GuidanceReportSelection;
  /** When an administrator is guiding a student, save to that student. */
  targetStudentId?: string;
  /** The data envelope the body renders from. */
  state: DataState<T>;
  /** Render the populated body. */
  children: (data: T) => ReactNode;
  /** Retry a transient request failure. */
  onRetry?: () => void;
  /** Optional content rendered above the DataStateView (e.g. tabs). */
  header?: ReactNode;
  empty?: (data: T) => boolean;
  /** Show the career-guidance disclaimer at the foot of the body. Default true. */
  disclaimer?: boolean;
  /** External ref to the inner ScrollView (for section nav scroll-to). */
  scrollRef?: RefObject<ScrollView | null>;
  /** Scroll event handler (for section nav active tracking). */
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Let the D078 method-aware journey use its three-column desktop layout. */
  wideContent?: boolean;
  /** The D078 body supplies its own full-size screen heading. */
  hideScreenTitle?: boolean;
  /** Hide staff-style entity eyebrows on the D078 learning journey. */
  hideEyebrow?: boolean;
  /** The loaded page has its own Back, which keeps the choices made on it. */
  contentHasBack?: boolean;
}

/** The colour each kind of page has in the route mark. */
const ROUTE_OF_KIND: Record<string, (typeof ROUTES)[number] | undefined> = {
  PROGRAMME: ROUTES[0],
  JOB: ROUTES[1],
  OPPORTUNITY: ROUTES[2],
};

/** Pages pass the kind in capitals; it is shown as a word. */
function kindLabel(eyebrow: string) {
  return eyebrow === eyebrow.toUpperCase() ? eyebrow.charAt(0) + eyebrow.slice(1).toLowerCase() : eyebrow;
}

export function d078ContentGutter(width: number): number {
  return width < 768 ? 16 : 24;
}

export function DetailScaffold<T>({
  eyebrow,
  title,
  path,
  titleAccessory,
  backLabel = "Back",
  onBack,
  save,
  planTarget,
  pdf,
  reportActionsEnabled = false,
  pdfTitle,
  pdfPath,
  reportSelection,
  targetStudentId,
  state,
  children,
  onRetry,
  header,
  empty,
  disclaimer = true,
  scrollRef,
  onScroll,
  wideContent = false,
  hideScreenTitle = false,
  hideEyebrow = false,
  contentHasBack = false,
}: DetailScaffoldProps<T>) {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isGuest = !user || user.auth_provider === "guest";
  const fallbackScrollRef = useRef<ScrollView>(null);
  const activeScrollRef = scrollRef ?? fallbackScrollRef;
  const [viewportOverlay, setViewportOverlay] = useState<(() => ReactNode) | null>(null);
  const setViewportOverlayRenderer = useCallback((renderOverlay: (() => ReactNode) | null) => {
    setViewportOverlay(() => renderOverlay);
  }, []);
  const scrollOffsetRef = useRef(0);
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
    onScroll?.(event);
  };
  const pathname = usePathname();
  const routeParams = useLocalSearchParams<{ domain_id?: string | string[] }>();
  const goBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    const canGoBack = typeof (router as typeof router & { canGoBack?: () => boolean }).canGoBack === "function"
      && (router as typeof router & { canGoBack: () => boolean }).canGoBack();
    if (canGoBack) {
      router.back();
    } else {
      // No history (deep link / refreshed tab): go to this route's parent, not
      // always the Explore root.
      const domainParam = routeParams?.domain_id;
      router.replace(parentRouteFor(pathname ?? "", {
        domainId: Array.isArray(domainParam) ? domainParam[0] : domainParam,
      }) as never);
    }
  };

  // One Save: where the plan also has a place for this, that button keeps both.
  const choice = hideScreenTitle || isGuest ? undefined : reportSelection;

  // The Social Sciences specialisation and job pages write their own way back and title.
  const plainTop = contentHasBack;
  const heroInk = useHeroInk();
  const ink = plainTop
    ? { title: colors.textRole.primary, body: colors.textRole.secondary }
    : heroInk;
  const Top = plainTop ? View : PageHero;
  const kindColor = ROUTE_OF_KIND[eyebrow ?? ""]?.[heroInk.navy || isDark ? "dark" : "light"];

  return (
    <DetailScrollProvider value={{ scrollRef: activeScrollRef, scrollOffsetRef }}>
      <DetailViewportOverlayProvider value={{ setOverlay: setViewportOverlayRenderer }}>
      <View style={styles.viewport}>
      <ScrollView
      ref={activeScrollRef}
      onScroll={handleScroll}
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[
        styles.scroll,
        webContainer as object,
        wideContent ? styles.wideWebContainer : null,
        wideContent ? { paddingHorizontal: d078ContentGutter(width) } : null,
        viewportOverlay ? styles.scrollWithViewportOverlay : null,
      ]}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
    >
      <Top
        style={[styles.header, contentHasBack ? styles.headerBare : null]}
        {...(hideScreenTitle && !plainTop ? { compact: true, inset: d078ContentGutter(width) } : null)}
      >
        {contentHasBack ? null : <View style={styles.breadcrumbRow}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={goBack}
            hitSlop={10}
            style={[styles.back, wideContent ? styles.d078Back : null]}
          >
            <Feather name="arrow-left" size={17} color={ink.title} />
            <Text style={[styles.backText, styles.backLabel, wideContent ? styles.d078BackText : null, { color: ink.title }]}>
              {backLabel}
            </Text>
          </TouchableOpacity>
          {path && !hideEyebrow ? path.map((step, index) => <React.Fragment key={step.label}>
            <Text style={[styles.crumbSep, { color: ink.body }]}>{index ? "›" : "|"}</Text>
            <TouchableOpacity accessibilityRole="link" onPress={step.onPress} hitSlop={10} style={styles.crumb}><Text numberOfLines={1} style={[styles.crumbText, { color: ink.body }]}>{step.label}</Text></TouchableOpacity>
          </React.Fragment>) : null}
        </View>}

        <View style={styles.titleRow}>
          {!hideScreenTitle ? <View style={styles.titleBlock}>
            {eyebrow && !hideEyebrow ? (
              <View style={styles.kind}>
                {kindColor ? <View style={[styles.kindDot, { backgroundColor: kindColor }]} /> : null}
                <Text style={[styles.eyebrow, { color: ink.body }]}>{kindLabel(eyebrow)}</Text>
              </View>
            ) : null}
            <View style={styles.titleContentRow}>
              <Text accessibilityRole="header" style={[styles.title, styles.titleText, CompassFonts.displayBold, { color: ink.title }]}>
                {title}
              </Text>
              {titleAccessory}
            </View>
          </View> : <View style={styles.titleSpacer} />}
          <View style={[styles.actions, hideScreenTitle ? [styles.actionsFarRight, styles.actionsBare] : null]}>
            {planTarget && !targetStudentId ? <SavePlanButton target={planTarget} /> : null}
            {planTarget !== undefined && !isGuest ? <StoredPlanTray studentId={targetStudentId} pageHasTray={hideScreenTitle} /> : null}
            {save && !hideScreenTitle && (!choice || targetStudentId) ? (
              <SaveButton
                entityType={save.entityType}
                entityId={save.entityId}
                label={save.label}
                compact
                plan={save.plan}
              />
            ) : null}
            {!choice ? null : <GuidanceReportButton selection={choice} targetStudentId={targetStudentId} />}
            {reportActionsEnabled && pdf && !isGuest ? <PdfExportButton title={pdfTitle ?? (pdfPath ? "Open / print report" : "Save as PDF")} documentPath={pdfPath} /> : null}
            {reportActionsEnabled && pdfPath && !isGuest ? <ShareExportButton documentPath={pdfPath} fileName={`${(pdfTitle ?? title).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-report.html`} /> : null}
          </View>
        </View>
      </Top>

      {header}

      <View style={styles.bodyWrap}>
        <DataStateView state={state} empty={empty} spinnerOnPending={!state.data} onRetry={onRetry}>
          {children}
        </DataStateView>
      </View>

      {disclaimer ? <CareerDisclaimer variant="footer" /> : null}
      </ScrollView>
      {viewportOverlay ? <View pointerEvents="box-none" style={styles.viewportOverlay}>{viewportOverlay()}</View> : null}
      </View>
      </DetailViewportOverlayProvider>
    </DetailScrollProvider>
  );
}

export default DetailScaffold;

const styles = StyleSheet.create({
  viewport: { flex: 1, backgroundColor: "transparent" },
  // Web pages scroll the window. Absolute would pin a fallback tray to the
  // bottom of the document. Fixed keeps it on the viewport. Native stays
  // inside the bounded scaffold.
  viewportOverlay: (Platform.OS === "web"
    ? { position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 40 }
    : { ...StyleSheet.absoluteFillObject }) as typeof StyleSheet.absoluteFillObject,
  scrollWithViewportOverlay: { paddingBottom: 112 },
  wideWebContainer: { maxWidth: 1440 },
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  header: {
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  breadcrumbRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  back: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  d078Back: { minHeight: 44 },
  backText: { fontSize: FontSize.xs, fontWeight: "600" },
  backLabel: { fontSize: FontSize.md },
  headerBare: { paddingTop: 0, paddingBottom: 0, marginBottom: 0 },
  d078BackText: { fontSize: 16, lineHeight: 20 },
  crumb: { minHeight: 28, flexShrink: 1, justifyContent: "center" },
  crumbText: { fontSize: 15, lineHeight: 22 },
  crumbSep: { fontSize: FontSize.xs },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: Spacing.md,
    flexWrap: "wrap",
  },
  titleBlock: { flex: 1, minWidth: 220, gap: 3 },
  titleSpacer: { flex: 1, minWidth: 0 },
  actionsFarRight: { marginLeft: "auto" },
  actionsBare: { minHeight: 0 },
  titleContentRow: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md },
  titleText: { flexShrink: 1, minWidth: 0 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 36,
  },
  eyebrow: {
    fontSize: 16,
    lineHeight: 22,
  },
  kind: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  kindDot: { width: 11, height: 11, borderRadius: 6 },
  title: {
    flexShrink: 1,
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.2,
  },
  bodyWrap: {
    marginTop: Spacing.xs,
    borderRadius: Radius.sm,
  },
});
