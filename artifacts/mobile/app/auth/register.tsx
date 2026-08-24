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

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { register } = useAuth();
  const { t, isRTL } = useI18n();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"customer" | "business">("customer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const C = Colors.dark;

  const dlog = (label: string, ...args: unknown[]) => {
    if (__DEV__) console.log(`[REGISTER] ${label}`, ...args);
  };

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password) {
      setError(t.auth.errors.allFields);
      return;
    }
    if (password.length < 8) {
      setError(t.auth.errors.shortPassword);
      return;
    }
    setError(null);
    setLoading(true);
    dlog("SIGNUP_STARTED");
    try {
      await register(email.trim(), password, name.trim(), role);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t.auth.errors.registerFailed;
      dlog("SIGNUP_FAILED", msg);
      setError(msg);
    } finally {
      setLoading(false);
      dlog("SIGNUP_FINISHED");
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

          <Text style={[styles.heading, { color: C.text }]}>{t.auth.createAccountHeading}</Text>
          <Text style={[styles.sub, { color: C.mutedForeground }]}>{t.auth.createAccountSub}</Text>

          <View style={[styles.roleToggle, { backgroundColor: C.card }]}>
            {(["customer", "business"] as const).map((r) => (
              <Pressable
                key={r}
                style={[
                  styles.roleOption,
                  role === r && { backgroundColor: C.primary },
                ]}
                onPress={() => setRole(r)}
              >
                <Feather
                  name={r === "customer" ? "user" : "briefcase"}
                  size={14}
                  color={role === r ? "#fff" : C.mutedForeground}
                />
                <Text style={[styles.roleText, { color: role === r ? "#fff" : C.mutedForeground }]}>
                  {r === "customer" ? t.auth.customer : t.auth.business}
                </Text>
              </Pressable>
            ))}
          </View>

          {error ? (
            <View style={[styles.errorBox, { backgroundColor: C.card, borderColor: C.destructive }]}>
              <Feather name="alert-circle" size={14} color={C.destructive} />
              <Text style={[styles.errorText, { color: C.destructive }]}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.form}>
            <Text style={[styles.label, { color: C.mutedForeground }]}>
              {role === "business" ? t.auth.businessName : t.auth.name}
            </Text>
            <TextInput
              style={[styles.input, { backgroundColor: C.input, color: C.text, borderColor: C.border }]}
              placeholder={t.auth.namePlaceholder}
              placeholderTextColor={C.mutedForeground}
              autoCapitalize="words"
              value={name}
              onChangeText={setName}
            />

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
                placeholder={t.auth.passwordPlaceholder}
                placeholderTextColor={C.mutedForeground}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <Pressable style={styles.eyeButton} onPress={() => setShowPassword(p => !p)}>
                <Feather name={showPassword ? "eye-off" : "eye"} size={18} color={C.mutedForeground} />
              </Pressable>
            </View>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: C.primary, opacity: loading ? 0.7 : 1 }]}
              onPress={handleRegister}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>{t.auth.registerButton}</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: C.mutedForeground }]}>{t.auth.hasAccount} </Text>
            <Pressable onPress={() => router.replace("/auth/login" as any)}>
              <Text style={[styles.footerLink, { color: C.primary }]}>{t.auth.signIn}</Text>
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
  sub: { fontSize: 15, fontFamily: "Inter_400Regular", marginBottom: 20 },
  roleToggle: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
    gap: 4,
  },
  roleOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  roleText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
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
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 24,
  },
  primaryBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 32 },
  footerText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  footerLink: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
