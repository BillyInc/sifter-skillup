import { useEffect, useState } from "react";
import { adminData } from "@/lib/adminData";
import type { EducatorProfile, VerificationStatus } from "@/types/institution";

/**
 * The organisation's status, read again whenever `visit` changes. The profile
 * is kept from sign-in, and a review can change the status after that. A read
 * that fails keeps the last known status; the server decides either way.
 */
export function useOrganizationStatus(
  profile: EducatorProfile | null,
  visit: string,
): VerificationStatus | undefined {
  const [read, setRead] = useState<{
    organizationId: string;
    status: VerificationStatus;
  } | null>(null);
  const organizationId = profile?.organizationId;
  useEffect(() => {
    if (!organizationId) return undefined;
    let active = true;
    void adminData.getMyOrganization().then(({ data }) => {
      if (active && data?.id === organizationId)
        setRead({ organizationId, status: data.verificationStatus });
    });
    return () => {
      active = false;
    };
  }, [organizationId, visit]);
  return read && read.organizationId === organizationId
    ? read.status
    : profile?.verificationStatus;
}
