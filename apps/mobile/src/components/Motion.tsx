import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation, FadeInDown, ReduceMotion, useAnimatedStyle, useReducedMotion,
  useSharedValue, withRepeat, withTiming, ZoomIn,
} from "react-native-reanimated";

export const enterPanel = FadeInDown.duration(280).reduceMotion(ReduceMotion.System);
export const popIn = ZoomIn.duration(200).reduceMotion(ReduceMotion.System);

function Dot({ index }: { index: number }) {
  const reduced = useReducedMotion();
  const phase = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    phase.set(withRepeat(withTiming(2 * Math.PI, { duration: 1250 }), -1));
    return () => cancelAnimation(phase);
  }, [reduced, phase]);
  const motion = useAnimatedStyle(() => {
    const lift = reduced ? 0 : Math.max(0, Math.sin(phase.get() - index * 0.95));
    return { transform: [{ translateY: -7 * lift }], opacity: reduced ? 1 : 0.5 + lift / 2 };
  });
  return <Animated.View style={[styles.dot, index === 1 && styles.accent, motion]} />;
}

export function LoadingMark({ label }: { label: string }) {
  return (
    <Animated.View entering={enterPanel} style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={styles.row}><Dot index={0} /><Dot index={1} /><Dot index={2} /></View>
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center", alignItems: "center", padding: 20, gap: 10 },
  row: { flexDirection: "row", gap: 6, paddingTop: 8 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#6554D9" },
  accent: { backgroundColor: "#31A572" },
  label: { fontWeight: "600", color: "#534D70", fontSize: 13, textAlign: "center" },
});
