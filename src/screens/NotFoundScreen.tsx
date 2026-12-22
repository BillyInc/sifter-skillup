import { usePathname, useRouter } from "expo-router";

import { PlainMessageScreen } from "@/components/PlainMessageScreen";
import { useAuth } from "@/hooks/useAuth";
import { isAdminAccount, useEffectiveAccountType } from "@/lib/accountType";
import { isRetiredPath } from "@/lib/learningGate";

/** Any address that is not a page in the app. */
export default function NotFoundScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { accountType } = useEffectiveAccountType(user?.account_type, user?.id);

  // Retired pages without a file of their own (old /community links) are moved
  // on by RouteIntegrityGuard; do not flash "not found" on the way.
  if (isRetiredPath(pathname)) return null;

  // "/" sends admins to their own home and shows signed-out visitors the welcome page.
  const home = user && !isAdminAccount(accountType) ? "/(tabs)/home" : "/";
  return (
    <PlainMessageScreen
      title="Page not found"
      message="This address does not match a page in Sifter LevelUp. It may have been typed wrongly or removed."
      actions={[{ label: "Go to Home", onPress: () => router.replace(home as never) }]}
    />
  );
}
