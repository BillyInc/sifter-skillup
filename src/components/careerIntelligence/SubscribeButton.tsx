/**
 * SubscribeButton: a "Subscribe" / "Subscribed" toggle for an opportunity,
 * organisation or application window.
 *
 * The starting state comes from the learner's own subscriptions. The server
 * removes a subscription by its own id (not the listing's id), so that id is
 * kept from the list or from the subscribe reply. The state only changes when
 * the server confirms it; a failure says so and leaves it as it was.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme, FontSize } from "../../theme";
import { SifterButton } from "../ui";
import { careerData } from "../../lib/careerData";
import type {
  DataState,
  Subscription,
  SubscriptionTarget,
} from "../../types/career";
import { useAuth } from "@/hooks/useAuth";

export interface SubscribeButtonProps {
  target: SubscriptionTarget;
  targetId: string;
  onChange?: (subscribed: boolean) => void;
  style?: StyleProp<ViewStyle>;
}

// A list shows one button per card. Buttons that load together share one request.
let listRequest: {
  userId: string;
  result: Promise<DataState<Subscription[]>>;
} | null = null;

function loadSubscriptions(userId: string) {
  if (listRequest?.userId === userId) return listRequest.result;
  const request = { userId, result: careerData.getSubscriptions() };
  listRequest = request;
  const clear = () => {
    if (listRequest === request) listRequest = null;
  };
  request.result.then(clear, clear);
  return request.result;
}

// A list can stay mounted behind the detail screen, so tell every other button
// for the same item when its subscription changes.
type ChangeListener = (key: string, subscriptionId: string | null) => void;
const changeListeners = new Set<ChangeListener>();

export function SubscribeButton({
  target,
  targetId,
  onChange,
  style,
}: SubscribeButtonProps) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const userId = user?.id;
  const itemKey = `${userId ?? ""}|${target}|${targetId}`;
  const [subscriptionId, setSubscriptionId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const currentKey = useRef(itemKey);
  // A ref, not state: two quick presses can arrive before a re-render.
  const inFlight = useRef(false);
  const subscribed = subscriptionId !== null;

  useEffect(() => {
    currentKey.current = itemKey;
    inFlight.current = false;
    setSubscriptionId(null);
    setBusy(false);
    setMessage(null);
    if (!userId) return;

    // Once the learner has changed this item, an older list reply is stale.
    let acceptList = true;
    const onChanged: ChangeListener = (key, id) => {
      if (key !== itemKey) return;
      acceptList = false;
      setSubscriptionId(id);
      setMessage(null);
    };
    changeListeners.add(onChanged);

    void loadSubscriptions(userId).then(
      (result) => {
        if (!acceptList) return;
        if (result.status !== "real") {
          setMessage("We couldn't check if you're subscribed.");
          return;
        }
        const match = result.data?.find(
          (item) => item.target === target && item.targetId === targetId,
        );
        setSubscriptionId(match?.id ?? null);
      },
      () => {
        if (acceptList) setMessage("We couldn't check if you're subscribed.");
      },
    );

    return () => {
      acceptList = false;
      changeListeners.delete(onChanged);
    };
  }, [itemKey, target, targetId, userId]);

  const onPress = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    const key = itemKey;
    let confirmed = false;
    let nextId: string | null = null;
    try {
      if (subscriptionId) {
        const result = await careerData.unsubscribe(subscriptionId);
        confirmed = result.status === "real";
      } else {
        const result = await careerData.subscribe(target, targetId);
        nextId = result.data?.id ?? null;
        confirmed = result.status === "real" && nextId !== null;
      }
    } catch {
      // Not confirmed: the failure message below is shown.
    }
    if (confirmed) changeListeners.forEach((notify) => notify(key, nextId));
    if (currentKey.current !== key) return;
    inFlight.current = false;
    setBusy(false);
    if (confirmed) {
      onChange?.(nextId !== null);
    } else {
      setMessage(
        subscribed
          ? "Couldn't unsubscribe just now. Try again."
          : "Couldn't subscribe just now. Try again.",
      );
    }
  };

  return (
    <View style={[styles.wrap, style]}>
      <SifterButton
        label={subscribed ? "Subscribed" : "Subscribe"}
        icon={subscribed ? "🔕" : "🔔"}
        onPress={onPress}
        variant={subscribed ? "track" : "ghost"}
        color={subscribed ? colors.gold : undefined}
        loading={busy}
        size="sm"
        fullWidth={false}
      />
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.hint, { color: colors.textMuted }]}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4, alignItems: "flex-start" },
  hint: { fontSize: FontSize.xs, fontWeight: "600", maxWidth: 240 },
});

export default SubscribeButton;
