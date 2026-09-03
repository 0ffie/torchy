import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import Colors from "@/constants/colors";

interface FilterChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FilterChip({ label, active, onPress }: FilterChipProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    scale.stopAnimation();
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 0.94,
        stiffness: 100,
        damping: 10,
        mass: 1,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        stiffness: 100,
        damping: 10,
        mass: 1,
        useNativeDriver: true,
      }),
    ]).start();
    onPress();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      style={[
        { transform: [{ scale }] },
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
