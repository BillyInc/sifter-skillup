/**
 * opportunitiesNav — typed navigation helpers for the Opportunities stack.
 */
import type { Router } from "expo-router";

type Nav = Pick<Router, "push" | "replace" | "back">;
type DismissNav = Pick<Router, "dismissTo">;

export const opportunitiesNav = {
  /** The Opportunities tab root — the parent every Opportunities screen falls
   *  back to when there is no navigation history to pop. */
  hub(router: Nav) {
    router.replace("/(tabs)/opportunities" as never);
  },
  /** Back to the hub from a page only the hub opens. Returns to the hub already
   *  underneath (keeping its filters), or puts the hub in this page's place when
   *  it was opened from a link. Not router.back(): the tab history starts at
   *  Explore, so back() from a linked page lands there. */
  backToHub(router: DismissNav) {
    router.dismissTo("/(tabs)/opportunities" as never);
  },
  opportunity(router: Nav, opportunityId: string) {
    router.push(`/(tabs)/opportunities/opportunity/${opportunityId}` as never);
  },
  organisation(router: Nav, organisationId: string) {
    router.push(
      `/(tabs)/opportunities/organisation/${organisationId}` as never,
    );
  },
  scholarships(router: Nav) {
    router.push("/(tabs)/opportunities/scholarships" as never);
  },
  windows(router: Nav) {
    router.push("/(tabs)/opportunities/windows" as never);
  },
};
