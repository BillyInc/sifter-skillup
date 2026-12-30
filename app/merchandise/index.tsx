import DisabledLearningScreen from "@/screens/DisabledLearningScreen";
import MerchandiseScreen from "@/screens/MerchandiseScreen";
import { featureFlags } from "@/lib/featureFlags";

// The shop belongs to the paused learning game: its prices, stock and "merch
// credits" are placeholders. RouteIntegrityGuard moves visitors on; this keeps
// the shop itself from being drawn before it does.
export default function MerchandiseRoute() {
  return featureFlags.learningGameEnabled
    ? <MerchandiseScreen />
    : <DisabledLearningScreen area="Merchandise" />;
}
