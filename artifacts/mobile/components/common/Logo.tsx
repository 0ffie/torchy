import React from "react";
import { Image, StyleSheet } from "react-native";

const LOGO_SOURCE = require("@/assets/branding/torchy-logo.jpeg");

const SIZE_MAP = {
  small: 32,
  medium: 48,
  large: 80,
};

interface LogoProps {
  size?: keyof typeof SIZE_MAP | number;
  style?: object;
}

export default function Logo({ size = "medium", style }: LogoProps) {
  const px = typeof size === "number" ? size : SIZE_MAP[size];
  return (
    <Image
      source={LOGO_SOURCE}
      style={[{ width: px, height: px }, styles.base, style]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 4,
  },
});
