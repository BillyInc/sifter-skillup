/** For what a page says while guidance choices, notes or removals wait on this device: they were sent or refused, in any tab. */
import { useCallback, useEffect, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { onWaitingChanged } from "@/lib/careerCache";

/** Also when the learner comes back to a screen that stayed open. The first look is the screen's own. */
export function useGuidanceChanged(refresh: () => void): void {
  const latest = useRef(refresh);
  latest.current = refresh;
  const opened = useRef(false);

  useFocusEffect(useCallback(() => {
    if (opened.current) latest.current();
    opened.current = true;
  }, []));

  useEffect(() => onWaitingChanged("/api/student/guidance-path", () => latest.current()), []);
}

export function useSent(endpoint: "/api/career/notes" | "/api/career/saved", onSent: () => void): void {
  const latest = useRef(onSent);
  latest.current = onSent;
  useEffect(() => onWaitingChanged(endpoint, (left) => { if (left) latest.current(); }), [endpoint]);
}
