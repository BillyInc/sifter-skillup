/**
 * Tells a learner on Home that a school has asked for their permission, and
 * where to answer: My School, which lists the same requests. It never answers
 * for them and does not say which answer to give.
 *
 * Nothing is shown when there is no request. A check that failed says so,
 * because an empty Home would read as "nobody asked".
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { studentAccountApi } from "@/lib/provisioningData";
import { a11yState } from "@/components/onboarding/a11y";
import { checkedWriteHeaders } from "@/lib/onboardingDraft";
import { CompassFonts, useTheme } from "@/theme";
import type { StudentConsentRequest } from "@/types/institution";
import { homeStyles as styles } from "./StageHome";

export const MY_SCHOOL_HREF = "/(tabs)/settings/my-school";
export const REQUEST_CHECK_FAILED = "We could not check for school permission requests.";
export const REQUEST_CHECK_RUNNING = "Checking for school permission requests…";

export function requestLine(requests: Pick<StudentConsentRequest, "schoolName">[]): string {
  return requests.length === 1
    ? `${requests[0]?.schoolName?.trim() || "A school"} has sent you a permission request.`
    : `You have ${requests.length} school permission requests.`;
}

type Answer = { requests: StudentConsentRequest[] } | "failed" | null;

/** Mount with `key={userId}`: nothing about one account may outlive it. */
export function SchoolRequestNotice({ userId }: { userId: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [answer, setAnswer] = useState<Answer>(null);
  const [retrying, setRetrying] = useState(false);
  const newest = useRef(0);

  const check = useCallback(async () => {
    const mine = ++newest.current;
    let next: Answer;
    try {
      const requests = await studentAccountApi.listConsentRequests();
      // Another tab may have signed in as someone else: that answer is theirs.
      await checkedWriteHeaders(userId);
      next = { requests: requests.filter((item) => item.status === "pending") };
    } catch {
      next = "failed";
    }
    if (mine !== newest.current) return;
    setAnswer(next);
    setRetrying(false);
  }, [userId]);

  // Home stays mounted while My School is open. Leaving clears the line, so a
  // request answered there is not shown again while the new check is running.
  useFocusEffect(useCallback(() => {
    void check();
    return () => {
      newest.current += 1;
      setAnswer(null);
    };
  }, [check]));

  const line = !answer ? null
    : answer !== "failed" ? (answer.requests.length ? requestLine(answer.requests) : null)
    : retrying ? REQUEST_CHECK_RUNNING : REQUEST_CHECK_FAILED;
  // iOS has no live regions.
  useEffect(() => {
    if (line && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(line);
  }, [line]);

  if (!answer || !line) return null;
  const failed = answer === "failed";
  // It stays focusable while it checks, so a keyboard user keeps their place.
  const retry = () => {
    if (retrying) return;
    setRetrying(true);
    void check();
  };

  return (
    <View
      testID="school-request-notice"
      style={[styles.primary, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <Text
        role="status"
        accessibilityLiveRegion="polite"
        aria-live="polite"
        style={[styles.routeTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}
      >
        {line}
      </Text>
      {failed ? null : (
        <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>
          {answer.requests.length === 1
            ? "You can read it and choose your answer in My School."
            : "You can read them and choose your answers in My School."}
        </Text>
      )}
      <TouchableOpacity
        accessibilityRole="button"
        {...a11yState({ busy: retrying })}
        activeOpacity={0.7}
        onPress={() => (failed ? retry() : router.push(MY_SCHOOL_HREF as never))}
        style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
      >
        <Text style={[styles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
          {retrying ? "Trying again…" : failed ? "Try again" : "Open My School"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
