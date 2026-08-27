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
import { useI18n } from "@/context/I18nContext";
import { ApiError, postPublicApi } from "@/lib/api";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useI18n();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const C = Colors.dark;

  const handleSubmit = async () => {
    if (!email.trim()) {
      setError(t.auth.errors.emailRequired);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await postPublicApi("/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "REQUEST_TIMEOUT") {
        setError("Torchy is taking longer than expected to respond. Please try again.");
      } else if (caught instanceof ApiError && caught.code === "NETWORK_OFFLINE") {
        setError("You appear to be offline. Check your connection and try again.");
      } else {
        setError(t.common.error);
      }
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
            <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={22} color={C.text} />
          </Pressable>

          <Text style={[styles.heading, { color: C.text }]}>{t.auth.forgotPassword}</Text>
          <Text style={[styles.sub, { color: C.mutedForeground }]}>{t.auth.forgotPasswordDesc}</Text>

          {sent ? (
            <View style={[styles.successBox, { backgroundColor: C.card, borderColor: C.success }]}>
              <Feather name="check-circle" size={16} color={C.success} />
              <Text style={[styles.successText, { color: C.success }]}>{t.auth.forgotPasswordSuccess}</Text>
            </View>
          ) : (
            <>
              {error ? (
                <View style={[styles.errorBox, { backgroundColor: C.card, borderColor: C.destructive }]}>
                  <Feather name="alert-circle" size={14} color={C.destructive} />
                  <Text style={[styles.errorText, { color: C.destructive }]}>{error}</Text>
                </View>
              ) : null}
              <Text style={[styles.label, { color: C.mutedForeground }]}>{t.auth.email}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: C.input, color: C.text, borderColor: C.border }]}
                placeholder={t.auth.emailPlaceholder}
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
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>{t.auth.resetPasswordButton}</Text>}
              </Pressable>
            </>
          )}

          <Pressable style={styles.backLink} onPress={() => router.replace("/auth/login" as any)}>
            <Text style={[styles.backLinkText, { color: C.primary }]}>{t.auth.backToLogin}</Text>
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
