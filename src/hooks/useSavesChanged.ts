/**
 * Ask again when what the learner saved may have changed: they came back to a
 * screen that stayed open, or what waited on this device was sent or refused.
 * The first look is the screen's own.
 */
import { useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { onQueueFlushed } from "@/lib/careerCache";

export function useSavesChanged(refresh: () => void): void {
  const latest = useRef(refresh);
  latest.current = refresh;
  const opened = useRef(false);

  useFocusEffect(useCallback(() => {
    if (opened.current) latest.current();
    opened.current = true;
  }, []));

  useEffect(() => onQueueFlushed((sentIds, refusedIds) => {
    if (sentIds.size || refusedIds.size) latest.current();
  }), []);
}
