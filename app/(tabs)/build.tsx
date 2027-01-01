import { Redirect } from "expo-router";

/** Build used to be a page of its own. Its ideas now open from each field, so an old link gets the fields. */
export default function BuildRoute() {
  return <Redirect href="/(tabs)/explore/domains" />;
}
