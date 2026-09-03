import React, { useRef } from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import Colors from "@/constants/colors";

interface SecondaryButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  fullWidth?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function SecondaryButton({ label, onPress, disabled, fullWidth }: SecondaryButtonProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    scale.stopAnimation();
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 0.96,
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
      disabled={disabled}
      style={[
        { transform: [{ scale }] },
        styles.btn,
        fullWidth && styles.fullWidth,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.card,
  },
  fullWidth: {
    width: "100%",
  },
  label: {
    color: Colors.light.navy,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
