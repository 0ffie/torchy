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
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/context/I18nContext";
import Logo from "@/components/common/Logo";

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const { t } = useI18n();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const C = Colors.dark;

  const dlog = (label: string, ...args: unknown[]) => {
    if (__DEV__) console.log(`[LOGIN] ${label}`, ...args);
  };

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError(t.auth.errors.emptyFields);
      return;
    }
    setError(null);
    setLoading(true);
    dlog("LOGIN_STARTED");
    try {
      await login(email.trim(), password);
      dlog("LOGIN_SUCCESS");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t.auth.errors.loginFailed;
      dlog("LOGIN_FAILED", msg);
      setError(msg);
    } finally {
      setLoading(false);
      dlog("LOGIN_FINISHED");
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: C.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[styles.container, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoRow}>
            <Logo size={40} />
            <Text style={[styles.brand, { color: C.text }]}>Torchy</Text>
          </View>

          <Text style={[styles.heading, { color: C.text }]}>{t.auth.welcomeBack}</Text>
          <Text style={[styles.sub, { color: C.mutedForeground }]}>{t.auth.signInSub}</Text>

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: C.card, borderColor: C.destructive }]}>
              <Feather name="alert-circle" size={14} color={C.destructive} />
              <Text style={[styles.errorText, { color: C.destructive }]}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <Text style={[styles.label, { color: C.mutedForeground }]}>{t.auth.email}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: C.input, color: C.text, borderColor: C.border }]}
              placeholder={t.auth.emailPlaceholder}
              placeholderTextColor={C.mutedForeground}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              value={email}
              onChangeText={setEmail}
            />

            <Text style={[styles.label, { color: C.mutedForeground }]}>{t.auth.password}</Text>
            <View>
              <TextInput
                style={[styles.input, { backgroundColor: C.input, color: C.text, borderColor: C.border, paddingRight: 48 }]}
                placeholder="••••••••"
                placeholderTextColor={C.mutedForeground}
                secureTextEntry={!showPassword}
                autoComplete="password"
                value={password}
                onChangeText={setPassword}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowPassword(p => !p)}>
                <Feather name={showPassword ? "eye-off" : "eye"} size={18} color={C.mutedForeground} />
              </Pressable>
            </View>

            <Pressable onPress={() => router.push("/auth/forgot-password" as any)}>
              <Text style={[styles.forgotLink, { color: C.primary }]}>{t.auth.forgotPasswordLink}</Text>
            </Pressable>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: C.primary, opacity: loading ? 0.7 : 1 }]}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>{t.auth.loginButton}</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: C.mutedForeground }]}>{t.auth.noAccount} </Text>
            <Pressable onPress={() => router.replace("/auth/register" as any)}>
              <Text style={[styles.footerLink, { color: C.primary }]}>{t.auth.signUp}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { paddingHorizontal: 24 },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 40 },
  brand: { fontSize: 22, fontFamily: "Inter_700Bold" },
  heading: { fontSize: 28, fontFamily: "Inter_700Bold", marginBottom: 6 },
  sub: { fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 28 },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1 },
  form: { gap: 6 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 4, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  eyeButton: {
    position: "absolute",
    right: 14,
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },
  forgotLink: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "right",
    marginTop: 8,
    marginBottom: 4,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 20,
  },
  primaryBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 32 },
  footerText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  footerLink: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
