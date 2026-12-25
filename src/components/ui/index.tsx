/**
 * Sifter LevelUp — Base Component Library
 * Shared component primitives for the Sifter platform.
 *
 * Components:
 *   SifterCard        — primary card shell (all variants)
 *   SifterButton      — primary / ghost / danger / track-coloured
 *   Badge             — pill badges (level, track, status, XP)
 *   LevelBadge        — the level badge from Stitch header
 *   ProgressBar       — animated fill bar (XP, lesson, track progress)
 *   StatChip          — icon + number + label grid cell
 *   StatGrid          — 2x2 or 2x1 grid of StatChips
 *   SectionHeader     — title + optional right action
 *   Divider           — themed horizontal rule
 *   Tag               — small category pill (Scholar, Project Win, etc.)
 *   SkillBar          — named skill with percentage and animated fill
 *   AvatarBadge       — circular avatar with level ring
 *   EmptyStateCard    — illustrated empty state
 *   PressableCard     — card with press animation (scale + shadow)
 *
 * All components:
 *   - useTheme() for dark/light
 *   - spring-physics press animations via Animated
 *   - respond to touch with micro-interactions
 *   - Notion-meets-professional illustration aesthetic
 */

import React, { useRef, useEffect, type ReactNode } from 'react';
import { Feather } from '@expo/vector-icons';
import {
  View, Text, TouchableOpacity,
  Animated, StyleSheet, ViewStyle, type StyleProp,
} from 'react-native';
import {
  useTheme, Spacing, Radius, FontSize, FontWeight,
  Shadow, AnimPreset, Brand,
} from '../../theme';
import { readableOn } from '../../theme/contrast';
import { streaksEnabled } from '../../lib/streaks';
import { TOUCH_TARGET_MIN } from '../../theme/touchTarget';

// Re-exported so existing `import { TOUCH_TARGET_MIN } from '@/components/ui'` keeps working.
export { TOUCH_TARGET_MIN };

// ─── SifterCard ────────────────────────────────────────────────────────────────
// The primary surface unit. All content lives inside cards.

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;    // higher shadow tier
  accent?: string;       // left border accent colour
  noPadding?: boolean;
  onPress?: () => void;
}

export function SifterCard({
  children, style, elevated, accent, noPadding, onPress,
}: CardProps) {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn  = () => onPress && Animated.spring(scale, { toValue: 0.985, ...AnimPreset.springGentle }).start();
  const onPressOut = () => onPress && Animated.spring(scale, { toValue: 1, ...AnimPreset.springGentle }).start();

  const cardStyle: ViewStyle = {
    backgroundColor: elevated ? colors.surface.raised : colors.surface.raised,
    borderRadius: Radius.md,
    padding: noPadding ? 0 : Spacing.md,
    ...(elevated ? Shadow.xs : {}),
    ...(accent ? { borderLeftWidth: 2, borderLeftColor: accent } : {}),
    borderWidth: accent ? 0 : StyleSheet.hairlineWidth,
    borderColor: colors.borderRole.subtle,
  };

  if (onPress) {
    return (
      <Animated.View style={[cardStyle, style, { transform: [{ scale }] }]}>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          activeOpacity={1}
          style={{ flex: 1 }}
        >
          {children}
        </TouchableOpacity>
      </Animated.View>
    );
  }

  return (
    <View style={[cardStyle, style]}>
      {children}
    </View>
  );
}

// ─── PressableCard ─────────────────────────────────────────────────────────────
// Card with full press animation — scale + glow edge on press

interface PressableCardProps {
  children: ReactNode;
  onPress: () => void;
  /** A second action (Save) beside the card's button, never inside it. */
  aside?: ReactNode;
  style?: StyleProp<ViewStyle>;
  glowColor?: string;
  disabled?: boolean;
}

export function PressableCard({
  children, onPress, aside, style, glowColor, disabled,
}: PressableCardProps) {
  const { colors } = useTheme();
  const scale   = useRef(new Animated.Value(1)).current;
  const glow    = useRef(new Animated.Value(0)).current;

  const onPressIn = () => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 0.985, ...AnimPreset.springGentle }),
      Animated.timing(glow,  { toValue: 1, duration: 100, useNativeDriver: false }),
    ]).start();
  };
  const onPressOut = () => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, ...AnimPreset.springGentle }),
      Animated.timing(glow,  { toValue: 0, duration: 200, useNativeDriver: false }),
    ]).start();
  };

  const borderColor = glowColor
    ? glow.interpolate({ inputRange: [0,1], outputRange: [colors.border, glowColor] })
    : colors.border;

  return (
    <Animated.View style={[
      {
        backgroundColor: colors.surface.raised,
        borderRadius: Radius.sm,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor,
        transform: [{ scale }],
        overflow: 'hidden',
      },
      aside ? { flexDirection: 'row', alignItems: 'center' } : null,
      style,
    ]}>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        activeOpacity={1}
        disabled={disabled}
        style={{ flex: 1 }}
      >
        {children}
      </TouchableOpacity>
      {aside}
    </Animated.View>
  );
}



// ─── SifterButton ──────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive' | 'success' | 'track';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  color?: string;       // overrides for 'track' variant
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Ref to the pressable, so a caller can restore focus to it. */
  buttonRef?: React.Ref<any>;
  /**
   * DOM id of text that explains the button (for example why it is disabled).
   * Sent as `aria-describedby`, which react-native-web renders; native ignores it.
   */
  describedBy?: string;
}

export function SifterButton({
  label, onPress, variant = 'primary', color,
  loading, disabled, icon, size = 'md', fullWidth = true, style, buttonRef, describedBy,
}: ButtonProps) {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn  = () => Animated.spring(scale, { toValue: 0.985, ...AnimPreset.springGentle }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1,    ...AnimPreset.springGentle }).start();

  // The primary CTA is the design system's brand orange, filled. It used to be
  // a hardcoded '#111111' with '#fff' text, which bypassed the token system
  // entirely -- so the orange primary never actually reached the main button.
  const bg = variant === 'primary'  ? colors.accentRole.fill
    : variant === 'secondary'     ? colors.bgSecondary
    : variant === 'destructive'   ? colors.red
    : variant === 'success'       ? colors.xpGreen
    : variant === 'track'         ? (color ?? colors.accent)
    : colors.bgSecondary;

  const borderColor = variant === 'ghost' ? colors.border : variant === 'secondary' ? colors.border : 'transparent';
  // Dark label on the orange fill: white would be 2.36:1, below AA. Every
  // other filled variant keeps a white label, which each of them passes.
  //
  // 'track' takes whatever colour the caller passes, so the label is chosen
  // against that fill. The dark label stays where it already meets AA (the
  // dark-theme accent, #FF8A00); on the darker light-theme accent #C2410C it
  // is 3.45:1, so the on-primary white (5.18:1) is used there instead.
  const txtColor    = variant === 'ghost' ? colors.text
    : variant === 'secondary' ? colors.text
    : variant === 'track'     ? readableOn(bg, colors.accentRole.onFill, Brand.onPrimary)
    : colors.accentRole.onFill;

  // 'sm' is narrower (padding), not smaller type: FontSize.sm is 11px, too small for a button label.
  const fontSize = size === 'lg' ? FontSize.lg : FontSize.md;

  return (
    <Animated.View style={[
      fullWidth && { width: '100%' },
      { transform: [{ scale }] },
      style,
    ]}>
      <TouchableOpacity
        ref={buttonRef}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: Boolean(loading || disabled) }}
        {...(describedBy ? { 'aria-describedby': describedBy } : null)}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={loading || disabled}
        activeOpacity={1}
        style={{
          backgroundColor: bg,
          borderWidth: (variant === 'ghost' || variant === 'secondary') ? 1 : 0,
          borderColor,
          borderRadius: Radius.md,
          paddingVertical: size === 'sm' ? 7 : size === 'lg' ? 11 : 9,
          paddingHorizontal: size === 'sm' ? 12 : 16,
          // The padding above yields ~34px at size 'md' (9 + 9 + a 13px line),
          // under the 44pt iOS / 48dp Material minimum. 54 other places in this
          // codebase already set a 44+ minimum; the shared button did not, so
          // all 48 of its call sites shipped an undersized target.
          //
          // This applies to every size on purpose. A small button is visually
          // smaller — narrower text, tighter horizontal padding — but the area
          // a finger has to hit does not get to shrink with it.
          minHeight: TOUCH_TARGET_MIN,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: Spacing.sm,
          opacity: (loading || disabled) ? 0.5 : 1,
          ...(variant === 'ghost' || variant === 'secondary' ? {} : Shadow.sm),
        }}
      >
        {icon && (icon in (Feather.glyphMap ?? {})
          ? <Feather name={icon as keyof typeof Feather.glyphMap} size={fontSize + 2} color={txtColor} />
          : <Text style={{ fontSize: fontSize + 2 }}>{icon}</Text>)}
        <Text style={{
          color: txtColor,
          fontSize,
          fontWeight: FontWeight.heavy,
          letterSpacing: 0.2,
        }}>
          {loading ? '…' : label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─── Badge ─────────────────────────────────────────────────────────────────────
// Small pill for status, type, category

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'track' | 'scholar' | 'xp';

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  color?: string;
  icon?: string;
  size?: 'sm' | 'md';
}

export function Badge({ label, variant = 'default', color, icon, size = 'md' }: BadgeProps) {
  const { colors } = useTheme();

  const config: Record<BadgeVariant, { bg: string; text: string }> = {
    default:  { bg: colors.bgSecondary, text: colors.textSoft },
    success:  { bg: colors.greenSoft,   text: colors.green },
    warning:  { bg: colors.goldSoft,    text: colors.gold },
    danger:   { bg: colors.redSoft,     text: colors.red },
    info:     { bg: colors.accentSoft,  text: colors.accent },
    track:    { bg: color ? color + '20' : colors.accentSoft, text: color ?? colors.accent },
    scholar:  { bg: colors.accentSoft, text: colors.accent },
    xp:       { bg: colors.greenSoft,   text: colors.xpGreen },
  };

  const { bg, text } = config[variant];
  const pad = size === 'sm' ? { paddingHorizontal: 6, paddingVertical: 2 } : { paddingHorizontal: Spacing.sm, paddingVertical: 2 };
  const fs  = size === 'sm' ? FontSize.xs : FontSize.xs;

  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: bg, borderRadius: Radius.full }, pad]}>
      {icon && <Text style={{ fontSize: fs }}>{icon}</Text>}
      <Text style={{ fontSize: fs, fontWeight: FontWeight.bold, color: text }}>{label}</Text>
    </View>
  );
}

// ─── LevelBadge ────────────────────────────────────────────────────────────────
// The gold level badge from the Stitch header

interface LevelBadgeProps {
  level: number;
  style?: StyleProp<ViewStyle>;
}

export function LevelBadge({ level, style }: LevelBadgeProps) {
  const { colors } = useTheme();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 1200, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  return (
    <Animated.View style={[
      {
        backgroundColor: colors.levelBadge,
        borderRadius: Radius.full,
        paddingHorizontal: Spacing.sm,
        paddingVertical: 4,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        ...Shadow.glowGold,
        transform: [{ scale: pulseAnim }],
      },
      style,
    ]}>
      <Text style={{ fontSize: FontSize.xs }}>✦</Text>
      <Text style={{
        fontSize: FontSize.sm,
        fontWeight: FontWeight.black,
        color: colors.levelBadgeText,
        letterSpacing: 0.3,
      }}>
        LVL{level}
      </Text>
    </Animated.View>
  );
}

// ─── ProgressBar ───────────────────────────────────────────────────────────────
// Animated fill bar — snaps to value with spring, bounces slightly

interface ProgressBarProps {
  progress: number;          // 0–1
  color?: string;
  trackColor?: string;
  height?: number;
  showLabel?: boolean;
  label?: string;
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ProgressBar({
  progress, color, trackColor, height = 6,
  showLabel, label, animate = true, style,
}: ProgressBarProps) {
  const { colors } = useTheme();
  const widthAnim = useRef(new Animated.Value(0)).current;
  const clipped   = Math.min(1, Math.max(0, progress));

  useEffect(() => {
    if (!animate) { widthAnim.setValue(clipped); return; }
    Animated.spring(widthAnim, {
      toValue: clipped,
      tension: 60,
      friction: 8,
      useNativeDriver: false,
    }).start();
  }, [clipped]);

  return (
    <View style={[{ gap: Spacing.xs }, style]}>
      {showLabel && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: FontSize.xs, fontWeight: FontWeight.semibold, color: colors.textSoft }}>
            {label ?? ''}
          </Text>
          <Text style={{ fontSize: FontSize.xs, fontWeight: FontWeight.bold, color: color ?? colors.accent }}>
            {Math.round(clipped * 100)}%
          </Text>
        </View>
      )}
      <View style={{
        height,
        backgroundColor: trackColor ?? colors.bgSecondary,
        borderRadius: Radius.full,
        overflow: 'hidden',
      }}>
        <Animated.View style={{
          height,
          backgroundColor: color ?? colors.accent,
          borderRadius: Radius.full,
          width: widthAnim.interpolate({
            inputRange: [0, 1],
            outputRange: ['0%', '100%'],
          }),
        }} />
      </View>
    </View>
  );
}

// ─── StatChip ──────────────────────────────────────────────────────────────────
// Single stat cell — icon, large number, label below

interface StatChipProps {
  icon: string;
  value: string | number;
  label: string;
  valueColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function StatChip({ icon, value, label, valueColor, style }: StatChipProps) {
  const { colors } = useTheme();
  return (
    <View style={[{
      backgroundColor: colors.card,
      borderRadius: Radius.lg,
      padding: Spacing.md,
      alignItems: 'flex-start',
      gap: Spacing.xs,
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      ...Shadow.xs,
    }, style]}>
      <View style={{
        width: 34, height: 34, borderRadius: Radius.md,
        backgroundColor: colors.bgSecondary,
        alignItems: 'center', justifyContent: 'center',
      }}>
        <Text style={{ fontSize: 16 }}>{icon}</Text>
      </View>
      <Text style={{
        fontSize: FontSize.xl,
        fontWeight: FontWeight.black,
        color: valueColor ?? colors.text,
        lineHeight: FontSize.xl * 1.2,
      }}>
        {value}
      </Text>
      <Text style={{
        fontSize: FontSize.xs,
        fontWeight: FontWeight.semibold,
        color: colors.textMuted,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
      }}>
        {label}
      </Text>
    </View>
  );
}

// ─── StatGrid ──────────────────────────────────────────────────────────────────
// 2x2 grid of StatChips — used on HomeScreen and ProfileScreen

interface StatGridProps {
  stats: { icon: string; value: string | number; label: string; valueColor?: string }[];
  style?: StyleProp<ViewStyle>;
}

export function StatGrid({ stats, style }: StatGridProps) {
  const rows: typeof stats[] = [];
  for (let i = 0; i < stats.length; i += 2) rows.push(stats.slice(i, i + 2));

  return (
    <View style={[{ gap: Spacing.sm }, style]}>
      {rows.map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: Spacing.sm }}>
          {row.map((s, si) => (
            <StatChip key={si} {...s} />
          ))}
        </View>
      ))}
    </View>
  );
}

// ─── SectionHeader ─────────────────────────────────────────────────────────────

interface SectionHeaderProps {
  title: string;
  icon?: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, icon, action, style }: SectionHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        {icon && <Text style={{ fontSize: FontSize.lg }}>{icon}</Text>}
        <Text style={{
          fontSize: FontSize.lg,
          fontWeight: FontWeight.black,
          color: colors.text,
        }}>
          {title}
        </Text>
      </View>
      {action && (
        <TouchableOpacity accessibilityRole="button" onPress={action.onPress} activeOpacity={0.7}>
          <Text style={{
            fontSize: FontSize.sm,
            fontWeight: FontWeight.bold,
            color: colors.accent,
          }}>
            {action.label}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Divider ───────────────────────────────────────────────────────────────────

interface DividerProps {
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export function Divider({ label, style }: DividerProps) {
  const { colors } = useTheme();
  if (label) return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }, style]}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <Text style={{ fontSize: FontSize.xs, color: colors.textMuted, fontWeight: FontWeight.medium }}>
        {label}
      </Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
  return <View style={[{ height: 1, backgroundColor: colors.border }, style]} />;
}

// ─── Tag ───────────────────────────────────────────────────────────────────────
// Small category pills — "Scholar Discussion", "Project Win", field tags

interface TagProps {
  label: string;
  color?: string;
  onPress?: () => void;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Tag({ label, color, onPress, active, style }: TagProps) {
  const { colors } = useTheme();
  const bg   = active
    ? (color ?? colors.accent)
    : (color ? color + '18' : colors.bgSecondary);
  const text = active ? '#fff' : (color ?? colors.textSoft);

  const inner = (
    <View style={[{
      backgroundColor: bg,
      borderRadius: Radius.full,
      paddingHorizontal: Spacing.md,
      paddingVertical: 6,
      borderWidth: active ? 0 : 1.5,
      borderColor: color ? color + '40' : colors.border,
    }, style]}>
      <Text style={{
        fontSize: FontSize.sm,
        fontWeight: FontWeight.bold,
        color: text,
      }}>
        {label}
      </Text>
    </View>
  );

  if (onPress) return <TouchableOpacity accessibilityRole="button" onPress={onPress} activeOpacity={0.7}>{inner}</TouchableOpacity>;
  return inner;
}

// ─── SkillBar ──────────────────────────────────────────────────────────────────
// Named skill with percentage — used in Portfolio screen

interface SkillBarProps {
  name: string;
  percent: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function SkillBar({ name, percent, color, style }: SkillBarProps) {
  const { colors } = useTheme();
  return (
    <View style={[{ gap: Spacing.xs }, style]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{
          fontSize: FontSize.sm,
          fontWeight: FontWeight.bold,
          color: colors.text,
          letterSpacing: 0.3,
          textTransform: 'uppercase',
        }}>
          {name}
        </Text>
        <Text style={{
          fontSize: FontSize.sm,
          fontWeight: FontWeight.heavy,
          color: color ?? colors.accent,
        }}>
          {percent}%
        </Text>
      </View>
      <ProgressBar
        progress={percent / 100}
        color={color ?? colors.accent}
        height={5}
      />
    </View>
  );
}

// ─── AvatarBadge ───────────────────────────────────────────────────────────────
// Circular avatar with XP level ring

interface AvatarBadgeProps {
  emoji?: string;
  level?: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
  ringColor?: string;
}

export function AvatarBadge({
  emoji = '👤', level, size = 44, style, ringColor,
}: AvatarBadgeProps) {
  const { colors } = useTheme();
  const ringAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(ringAnim, { toValue: 1, duration: 2000, useNativeDriver: false }),
        Animated.timing(ringAnim, { toValue: 0, duration: 2000, useNativeDriver: false }),
      ])
    ).start();
  }, []);

  const ring = ringColor ?? colors.accent;

  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
      <Animated.View style={{
        width: size + 6,
        height: size + 6,
        borderRadius: (size + 6) / 2,
        borderWidth: 2.5,
        borderColor: ringAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [ring + '80', ring],
        }),
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <View style={{
          width: size, height: size, borderRadius: size / 2,
          backgroundColor: colors.bgSecondary,
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Text style={{ fontSize: size * 0.5 }}>{emoji}</Text>
        </View>
      </Animated.View>
      {level != null && (
        <View style={{
          position: 'absolute', bottom: -4, right: -4,
          backgroundColor: colors.levelBadge,
          borderRadius: Radius.full,
          paddingHorizontal: 5, paddingVertical: 1,
          borderWidth: 1.5, borderColor: colors.card,
        }}>
          <Text style={{
            fontSize: 9, fontWeight: FontWeight.black,
            color: colors.levelBadgeText,
          }}>
            {level}
          </Text>
        </View>
      )}
    </View>
  );
}

// ─── EmptyStateCard ────────────────────────────────────────────────────────────

interface EmptyStateCardProps {
  icon: string;
  title: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
}

export function EmptyStateCard({ icon, title, subtitle, action }: EmptyStateCardProps) {
  const { colors } = useTheme();
  return (
    <View style={{
      alignItems: 'center',
      padding: Spacing.xxl,
      gap: Spacing.sm,
    }}>
      <Text style={{ fontSize: 18 }}>{icon}</Text>
      <Text style={{
        fontSize: FontSize.lg,
        fontWeight: FontWeight.heavy,
        color: colors.text,
        textAlign: 'center',
      }}>
        {title}
      </Text>
      {subtitle && (
        <Text style={{
          fontSize: FontSize.sm,
          color: colors.textSoft,
          textAlign: 'center',
          lineHeight: FontSize.sm * 1.5,
        }}>
          {subtitle}
        </Text>
      )}
      {action && (
        <SifterButton
          label={action.label}
          onPress={action.onPress}
          size="sm"
          fullWidth={false}
          style={{ marginTop: Spacing.sm }}
        />
      )}
    </View>
  );
}

// ─── XPToast ───────────────────────────────────────────────────────────────────
// The "+10 XP" floating toast that appears after earning XP

interface XPToastProps {
  xp: number;
  visible: boolean;
  onHide: () => void;
}

export function XPToast({ xp, visible, onHide }: XPToastProps) {
  const { colors } = useTheme();
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity    = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    translateY.setValue(0);
    opacity.setValue(0);

    Animated.sequence([
      Animated.parallel([
        Animated.spring(translateY, { toValue: -40, ...AnimPreset.spring }),
        Animated.timing(opacity,   { toValue: 1, duration: 200, useNativeDriver: true }),
      ]),
      Animated.delay(800),
      Animated.parallel([
        Animated.timing(translateY, { toValue: -60, duration: 300, useNativeDriver: true }),
        Animated.timing(opacity,    { toValue: 0,   duration: 300, useNativeDriver: true }),
      ]),
    ]).start(onHide);
  }, [visible]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        alignSelf: 'center',
        backgroundColor: colors.xpGreen,
        borderRadius: Radius.full,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.sm,
        opacity,
        transform: [{ translateY }],
        ...Shadow.glowGreen,
        zIndex: 999,
      }}
    >
      <Text style={{
        color: '#fff',
        fontSize: FontSize.md,
        fontWeight: FontWeight.black,
      }}>
        +{xp} XP
      </Text>
    </Animated.View>
  );
}

// ─── StreakBadge ───────────────────────────────────────────────────────────────
// The flame streak badge — pulses when at risk

interface StreakBadgeProps {
  streak: number;
  atRisk?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function StreakBadge(props: StreakBadgeProps) {
  return streaksEnabled() ? <ActiveStreakBadge {...props} /> : null;
}

function ActiveStreakBadge({ streak, atRisk, style }: StreakBadgeProps) {
  const { colors } = useTheme();
  const shakeAnim  = useRef(new Animated.Value(0)).current;
  const scaleAnim  = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!atRisk) return;
    // Shake + pulse to signal urgency
    Animated.loop(
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 3,  duration: 80,  useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -3, duration: 80,  useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 2,  duration: 60,  useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0,  duration: 60,  useNativeDriver: true }),
        Animated.delay(2000),
      ])
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 1.1, duration: 600, useNativeDriver: true }),
        Animated.timing(scaleAnim, { toValue: 1,   duration: 600, useNativeDriver: true }),
      ])
    ).start();
  }, [atRisk]);

  const bg = atRisk ? colors.redSoft : colors.orangeSoft;
  const textColor = atRisk ? colors.red : colors.streakFire;

  return (
    <Animated.View style={[
      {
        backgroundColor: bg,
        borderRadius: Radius.full,
        paddingHorizontal: Spacing.md,
        paddingVertical: 5,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        transform: [
          { translateX: shakeAnim },
          { scale: scaleAnim },
        ],
      },
      style,
    ]}>
      <Text style={{ fontSize: FontSize.md }}>
        {atRisk ? '⚠️' : '🔥'}
      </Text>
      <Text style={{
        fontSize: FontSize.sm,
        fontWeight: FontWeight.black,
        color: textColor,
      }}>
        {streak}
      </Text>
    </Animated.View>
  );
}
