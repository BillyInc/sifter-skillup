import DisabledLearningScreen from "@/screens/DisabledLearningScreen";
import { streaksEnabled } from "@/lib/streaks";

// RouteIntegrityGuard moves visitors on. Until it does, a paused streak is not named.
export default function StreaksRoute() {
  return <DisabledLearningScreen area={streaksEnabled() ? "Learning streaks" : undefined} />;
}
