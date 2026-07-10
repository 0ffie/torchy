import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Colors from "@/constants/colors";

interface FilterChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FilterChip({ label, active, onPress }: FilterChipProps) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePress = () => {
    scale.value = withSpring(0.94, {}, () => { scale.value = withSpring(1); });
    onPress();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      style={[
        animStyle,
        styles.chip,
        active
          ? { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary }
          : { backgroundColor: Colors.light.card, borderColor: Colors.light.border },
      ]}
    >
      <Text style={[styles.label, { color: active ? "#fff" : Colors.light.mutedForeground }]}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 100,
    borderWidth: 1.5,
    marginRight: 8,
  },
  label: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
});
