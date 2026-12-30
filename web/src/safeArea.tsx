import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

/** Web has no system insets, so the context value is always zero insets. */
export const SafeAreaInsetsContext = createContext(ZERO_INSETS);

export function SafeAreaProvider({ children }: { children?: ReactNode }) { return <>{children}</>; }
export function SafeAreaView({ children, style, ...props }: { children?: ReactNode; style?: unknown; [key: string]: unknown }) { return <View {...props} style={style}>{children}</View>; }
export function useSafeAreaInsets() { return useContext(SafeAreaInsetsContext); }
export function useSafeAreaFrame() { return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }; }

