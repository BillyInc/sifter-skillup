import { useLocalSearchParams } from "expo-router";
import CompareTwoScreen from "@/screens/careerIntelligence/CompareTwoScreen";
import ProgrammeCompareScreen, { readIds } from "@/screens/careerIntelligence/ProgrammeCompareScreen";

export default function CompareRoute() {
  const { kind, ids } = useLocalSearchParams<{ kind?: string; ids?: string | string[] }>();
  if (kind === "domain" || kind === "role") return <CompareTwoScreen kind={kind} ids={readIds(ids).slice(0, 2)} />;
  return <ProgrammeCompareScreen />;
}
