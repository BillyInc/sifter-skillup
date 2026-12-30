/**
 * Everything that needs the D078 route data (about 26 MB of JSON).
 *
 * Screens must not import this file, or the modules below, directly: use
 * `useD078Runtime` or `D078RuntimeBoundary`. On the web this is the one
 * dynamic-import target that keeps the data out of the first download. Keep it
 * the only one: Metro moves modules shared by two async chunks into a common
 * chunk that index.html loads up front.
 */
export {
  D078AreaRoute,
  D078MethodAwareJourney,
  D078RoleRoute,
} from "@/screens/careerIntelligence/D078MethodAwareJourney";
export { d078AreaLabel, d078CombinationLabel, d078Node, resolveD078AreaId } from "@/lib/d078RouteProjection";
export {
  d078RouteStacksFromSnapshot,
  d078SavedRouteHref,
  d078SelectionFromSnapshot,
  d078ShareInputForAllRoutesFromSnapshot,
} from "@/lib/d078Snapshot";
