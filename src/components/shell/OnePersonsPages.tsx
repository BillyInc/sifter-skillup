import { Fragment, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";

/**
 * Wraps every page of the root navigator (see screenLayout in app/_layout.tsx).
 * Pages stay mounted underneath the sign-in page and through browser Back and
 * Forward. When a different account signs in they are mounted again, in the same
 * render, so nothing the last person typed or left open is shown to the next.
 *
 * Signing out alone changes nothing here, so the same person coming back is not
 * a change, and neither is the first sign-in after opening the app.
 */
export function OnePersonsPages({ children }: { children: ReactNode }) {
  const id = useAuth().user?.id;
  const [person, setPerson] = useState({ id, count: 0 });
  if (id && id !== person.id) setPerson({ id, count: person.id ? person.count + 1 : person.count });
  return <Fragment key={person.count}>{children}</Fragment>;
}
