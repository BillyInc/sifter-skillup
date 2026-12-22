import React from "react";
import { useLocalSearchParams } from "expo-router";
import PathwaysHubScreen from "./PathwaysHubScreen";

/** /explore/elite/:id: one published pathway, named by the address. */
export function ElitePathwayDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PathwaysHubScreen pathwayId={Array.isArray(id) ? id[0] : id} />;
}

export default ElitePathwayDetailScreen;
