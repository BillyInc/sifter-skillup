import { useLocalSearchParams } from "expo-router";
import { OrganisationReviewsScreen } from "../../../src/screens/admin/OrganisationReviewsScreen";

// One organisation of the list. The same people may open it.
export default function OrganisationReviewRoute() {
  const { organisationId } = useLocalSearchParams<{ organisationId: string }>();
  return <OrganisationReviewsScreen organisationId={String(organisationId)} />;
}
