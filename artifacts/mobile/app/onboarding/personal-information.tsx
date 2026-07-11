import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

interface Field {
  key: "firstName" | "lastName" | "email" | "phone" | "city" | "country";
  label: string;
  placeholder: string;
  keyboardType?: "default" | "email-address" | "phone-pad";
  autoCapitalize?: "none" | "words" | "sentences";
}

const FIELDS: Field[] = [
  { key: "firstName", label: "First name", placeholder: "e.g. Alex", autoCapitalize: "words" },
  { key: "lastName", label: "Last name", placeholder: "e.g. Smith", autoCapitalize: "words" },
  { key: "email", label: "Email address", placeholder: "you@example.com", keyboardType: "email-address", autoCapitalize: "none" },
  { key: "phone", label: "Phone number", placeholder: "+1 555 000 0000", keyboardType: "phone-pad" },
  { key: "city", label: "City", placeholder: "e.g. New York", autoCapitalize: "words" },
  { key: "country", label: "Country", placeholder: "e.g. United States", autoCapitalize: "words" },
];

type FormData = { [K in Field["key"]]: string };

export default function OnboardingPersonalInfoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, updateProfile } = useProfile();
  const { user } = useAuth();
  const [form, setForm] = useState<FormData>({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    city: "",
    country: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState<Partial<FormData>>({});

  useEffect(() => {
    setForm({
      firstName: profile.firstName || "",
      lastName: profile.lastName || "",
      email: profile.email || user?.email || "",
      phone: profile.phone || "",
      city: profile.city || "",
      country: profile.country || "",
    });
  }, [profile, user]);

  const validate = (): boolean => {
    const newErrors: Partial<FormData> = {};
    if (!form.firstName.trim()) newErrors.firstName = "Required";
    if (!form.lastName.trim()) newErrors.lastName = "Required";
    if (!form.email.trim()) newErrors.email = "Required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) newErrors.email = "Invalid email";
    if (!form.phone.trim()) newErrors.phone = "Required";
    if (!form.city.trim()) newErrors.city = "Required";
    if (!form.country.trim()) newErrors.country = "Required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setIsSaving(true);
    try {
      await updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        personalInfoCompleted: true,
      });
      router.replace("/onboarding/location" as any);
    } catch {
      Alert.alert("Error", "Could not save your information. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.light.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepText}>Step 1 of 3</Text>
        </View>
        <Text style={styles.headerTitle}>Personal Information</Text>
        <Text style={styles.headerSub}>Tell us a bit about yourself so businesses can serve you better.</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {FIELDS.map((field, i) => (
            <View key={field.key} style={[styles.fieldWrap, i < FIELDS.length - 1 && styles.fieldBorder]}>
              <Text style={styles.fieldLabel}>{field.label}</Text>
              <TextInput
                style={[styles.fieldInput, errors[field.key] && styles.fieldInputError]}
                value={form[field.key]}
                onChangeText={(v) => {
                  setForm((prev) => ({ ...prev, [field.key]: v }));
                  if (errors[field.key]) setErrors((prev) => ({ ...prev, [field.key]: undefined }));
                }}
                placeholder={field.placeholder}
                placeholderTextColor={Colors.light.mutedForeground}
                keyboardType={field.keyboardType ?? "default"}
                autoCapitalize={field.autoCapitalize ?? "sentences"}
                autoCorrect={false}
              />
              {errors[field.key] && (
                <Text style={styles.errorText}>{errors[field.key]}</Text>
              )}
            </View>
          ))}
        </View>

        <Pressable
          onPress={handleSave}
          disabled={isSaving}
          style={({ pressed }) => [styles.saveBtn, { opacity: pressed || isSaving ? 0.8 : 1 }]}
        >
          <Text style={styles.saveBtnText}>{isSaving ? "Saving…" : "Continue"}</Text>
          {!isSaving && <Feather name="arrow-right" size={18} color="#fff" />}
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    gap: 6,
  },
  stepBadge: {
    alignSelf: "flex-start",
    backgroundColor: Colors.light.primary + "15",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 4,
  },
  stepText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  headerSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    lineHeight: 20,
  },
  scroll: {
    padding: 20,
    gap: 16,
  },
  card: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
  },
  fieldWrap: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  fieldBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  fieldLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  fieldInput: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    paddingVertical: 4,
  },
  fieldInputError: {
    color: "#EF4444",
  },
  errorText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "#EF4444",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    shadowColor: Colors.light.primary,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  saveBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
