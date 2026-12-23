import { useRouter } from "expo-router";
import { useEffect } from "react";

import { forgetSharedLink } from "@/lib/sharedLink";

/** Shown by a layout, in place of its pages, once the person who opened a link may see it. */
export function OpenSharedLink({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href as never);
    forgetSharedLink();
  }, [href, router]);
  return null;
}
