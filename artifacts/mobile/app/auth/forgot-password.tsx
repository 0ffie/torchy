import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  : "http://localhost:80";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const C = Colors.dark;

  const handleSubmit = async () => {
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      setSent(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: C.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={[styles.container, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable style={styles.back} onPress={() => router.back()}>
            <Feather name="arrow-left" size={22} color={C.text} />
          </Pressable>

          <Text style={[styles.heading, { color: C.text }]}>Reset password</Text>
          <Text style={[styles.sub, { color: C.mutedForeground }]}>
            Enter your email and we'll send you a reset link.
          </Text>

          {sent ? (
            <View style={[styles.successBox, { backgroundColor: C.card, borderColor: C.success }]}>
              <Feather name="check-circle" size={16} color={C.success} />
              <Text style={[styles.successText, { color: C.success }]}>
                If that email is registered, a reset link was sent.
              </Text>
            </View>
          ) : (
            <>
              {error ? (
                <View style={[styles.errorBox, { backgroundColor: C.card, borderColor: C.destructive }]}>
                  <Feather name="alert-circle" size={14} color={C.destructive} />
                  <Text style={[styles.errorText, { color: C.destructive }]}>{error}</Text>
                </View>
              ) : null}
              <Text style={[styles.label, { color: C.mutedForeground }]}>Email</Text>
              <TextInput
                style={[styles.input, { backgroundColor: C.input, color: C.text, borderColor: C.border }]}
                placeholder="you@example.com"
                placeholderTextColor={C.mutedForeground}
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <Pressable
                style={[styles.primaryBtn, { backgroundColor: C.primary, opacity: loading ? 0.7 : 1 }]}
                onPress={handleSubmit}
                disabled={loading}
              >
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Send Reset Link</Text>}
              </Pressable>
            </>
          )}

          <Pressable style={styles.backLink} onPress={() => router.replace("/auth/login" as any)}>
            <Text style={[styles.backLinkText, { color: C.primary }]}>Back to Sign In</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { paddingHorizontal: 24 },
  back: { marginBottom: 32 },
  heading: { fontSize: 26, fontFamily: "Inter_700Bold", marginBottom: 8 },
  sub: { fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 24 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 16 },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1 },
  successBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14, borderRadius: 10, borderWidth: 1, marginBottom: 16 },
  successText: { fontSize: 14, fontFamily: "Inter_500Medium", flex: 1 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 16 },
  primaryBtn: { borderRadius: 14, paddingVertical: 15, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  backLink: { alignItems: "center", marginTop: 28 },
  backLinkText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
