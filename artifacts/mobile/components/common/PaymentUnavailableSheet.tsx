import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface Props {
  visible: boolean;
  onDismiss: () => void;
}

export function PaymentUnavailableSheet({ visible, onDismiss }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.handle} />

          <View style={styles.iconWrap}>
            <Feather name="lock" size={28} color={Colors.light.mutedForeground} />
          </View>

          <Text style={styles.title}>Online Payments Coming Soon</Text>
          <Text style={styles.body}>
            Online payments will be available once Tap Payments is connected. For now, please use{" "}
            <Text style={styles.emphasis}>Cash after completion</Text>.
          </Text>

          <Pressable
            onPress={onDismiss}
            style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.btnText}>Got it</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.light.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 16,
    alignItems: "center",
    gap: 12,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.border,
    marginBottom: 8,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: 8,
  },
  emphasis: {
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  btn: {
    marginTop: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 48,
    alignSelf: "stretch",
    alignItems: "center",
  },
  btnText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
});
