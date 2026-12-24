import DisabledLearningScreen from "@/screens/DisabledLearningScreen";
import StreaksScreen from "@/screens/StreaksScreen";
import { streaksEnabled } from "@/lib/streaks";

// RouteIntegrityGuard moves visitors on. Until it does, a paused streak is not named.
export default function StreaksRoute() {
  return streaksEnabled() ? <StreaksScreen /> : <DisabledLearningScreen />;
}
