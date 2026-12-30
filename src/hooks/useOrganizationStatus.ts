import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { adminData } from "@/lib/adminData";
import type { EducatorProfile, VerificationStatus } from "@/types/institution";

/**
 * The organisation's status, read again whenever `visit` changes, on coming
 * back to the page or to the app, and on `readAgain`. The profile is kept from
 * sign-in, and a review can change the status after that. A read that fails
 * keeps the last known status; the server decides either way.
 */
export function useOrganizationStatus(
  profile: EducatorProfile | null,
  visit: string,
): { status: VerificationStatus | undefined; readAgain: () => void } {
  const [read, setRead] = useState<{
    organizationId: string;
    status: VerificationStatus;
  } | null>(null);
  const organizationId = profile?.organizationId;
  const latest = useRef(0);
  const readAgain = useCallback(() => {
    const asked = ++latest.current;
    if (!organizationId) return;
    void adminData.getMyOrganization().then(({ data }) => {
      if (asked === latest.current && data?.id === organizationId)
        setRead({ organizationId, status: data.verificationStatus });
    });
  }, [organizationId]);
  useEffect(() => {
    readAgain();
    return () => {
      latest.current += 1;
    };
  }, [readAgain, visit]);
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (opened.current) readAgain();
      opened.current = true;
    }, [readAgain]),
  );
  useEffect(() => {
    const returned = AppState?.addEventListener?.("change", (state) => {
      if (state === "active") readAgain();
    });
    return () => returned?.remove?.();
  }, [readAgain]);
  return {
    status:
      read && read.organizationId === organizationId
        ? read.status
        : profile?.verificationStatus,
    readAgain,
  };
}
