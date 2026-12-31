import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { careerAccount, isCurrentAccount } from "../lib/careerCache";
import { isAdminAccount, needsLegacyTypeSelection } from "../lib/accountType";
import { takeGuestSave } from "../lib/guestSave";
import { saveItem } from "../lib/savedItems";
import { showToast } from "./careerIntelligence/Toast";

/**
 * Mounted once at the root: saves the item a guest pressed Save on, once they
 * have an account and finished its setup. Renders nothing.
 */
export function GuestSaveCarrier() {
  const { user } = useAuth();
  const ready = Boolean(user?.id && user.auth_provider !== "guest" && user.onboarding_completed
    && user.account_type !== "pending" && !needsLegacyTypeSelection(user));
  const admin = isAdminAccount(user?.account_type);

  useEffect(() => {
    if (!ready) return;
    const item = takeGuestSave();
    // An organisation has no My World to put it in.
    if (!item || admin) return;
    const name = item.label ?? "Your item";
    const account = careerAccount();
    // The answer is not said to the next person on this device.
    const say = (message: string, variant: "info" | "warning") => {
      if (isCurrentAccount(account)) showToast(message, variant, 5000);
    };
    void saveItem(item.entityType, item.entityId, item.label)
      .then((result) => {
        if (result.status === "real") say(`${name} is saved in My World.`, "info");
        else if (result.status === "pending") say(result.meta?.notice ?? `${name} is saved on this device.`, "info");
        else say(`${name} was not saved. Open it and press Save again.`, "warning");
      })
      .catch(() => say(`${name} was not saved. Open it and press Save again.`, "warning"));
  }, [admin, ready, user?.id]);

  return null;
}

export default GuestSaveCarrier;
