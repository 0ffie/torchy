import React, { useState } from "react";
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
import { useBusiness } from "@/context/BusinessContext";
import { useAccountMode } from "@/context/AccountModeContext";
import { useI18n } from "@/context/I18nContext";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  inputBg: "#0F1C34",
};

const CATEGORIES = [
  "Plumbing", "Electrical", "AC Repair", "Carpentry", "Cleaning",
  "Painting", "Moving", "Appliance Repair", "Pest Control",
  "Landscaping", "Security", "IT Support", "General Handyman",
];

const CURRENCIES = ["QAR", "USD", "EUR", "AED", "SAR", "KWD", "BHD", "OMR"];

export default function CreateBusinessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { createBusiness } = useBusiness();
  const { setAccountMode } = useAccountMode();
  const { t, isRTL } = useI18n();

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [currency, setCurrency] = useState("QAR");
  const [serviceRadius, setServiceRadius] = useState("10");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const canNext0 = name.trim().length >= 2 && description.trim().length >= 10;
  const canNext1 = phone.trim().length >= 6 && city.trim().length >= 2;
  const canSubmit = selectedCategories.length > 0 && Number(serviceRadius) > 0;

  const handleCreate = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await createBusiness({
        name: name.trim(),
        description: description.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        city: city.trim(),
        country: country.trim(),
        currency,
        serviceRadiusKm: Number(serviceRadius) || 10,
        categories: selectedCategories,
        isAvailable: true,
      });
      await setAccountMode("business");
      router.replace("/business/dashboard");
    } catch (_) {
      Alert.alert(t.common.error, t.business.createFailed);
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: DARK.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={20} color={DARK.text} />
          </Pressable>
          <Text style={styles.headerTitle}>{t.business.createTitle}</Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Progress */}
        <View style={styles.progressRow}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[
                styles.progressDot,
                { backgroundColor: i <= step ? DARK.primary : DARK.border },
              ]}
            />
          ))}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {step === 0 && (
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>{t.business.step1Title}</Text>
              <Text style={styles.stepSub}>{t.business.step1Sub}</Text>

              <Field label={t.business.businessName} required>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder={t.business.businessNameCreatePlaceholder}
                  placeholderTextColor={DARK.muted}
                  maxLength={60}
                />
              </Field>

              <Field label={t.business.description} required>
                <TextInput
                  style={[styles.input, styles.textarea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder={t.business.descriptionCreatePlaceholder}
                  placeholderTextColor={DARK.muted}
                  multiline
                  numberOfLines={4}
                  maxLength={300}
                  textAlignVertical="top"
                />
              </Field>
            </View>
          )}

          {step === 1 && (
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>{t.business.step2Title}</Text>
              <Text style={styles.stepSub}>{t.business.step2Sub}</Text>

              <Field label={t.business.phone} required>
                <TextInput
                  style={styles.input}
                  value={phone}
                  onChangeText={setPhone}
                  placeholder={t.business.phonePlaceholder}
                  placeholderTextColor={DARK.muted}
                  keyboardType="phone-pad"
                />
              </Field>

              <Field label="Email">
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder={t.business.emailPlaceholder}
                  placeholderTextColor={DARK.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </Field>

              <Field label={t.business.city} required>
                <TextInput
                  style={styles.input}
                  value={city}
                  onChangeText={setCity}
                  placeholder={t.business.cityPlaceholder}
                  placeholderTextColor={DARK.muted}
                />
              </Field>

              <Field label={t.business.country}>
                <TextInput
                  style={styles.input}
                  value={country}
                  onChangeText={setCountry}
                  placeholder={t.business.countryPlaceholder}
                  placeholderTextColor={DARK.muted}
                />
              </Field>

              <Field label={t.business.currency}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.chipRow}>
                    {CURRENCIES.map((c) => (
                      <Pressable
                        key={c}
                        style={[
                          styles.chip,
                          currency === c && { backgroundColor: DARK.primary, borderColor: DARK.primary },
                        ]}
                        onPress={() => setCurrency(c)}
                      >
                        <Text style={[styles.chipText, currency === c && { color: "#fff" }]}>{c}</Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </Field>

              <Field label={t.business.serviceRadius}>
                <TextInput
                  style={styles.input}
                  value={serviceRadius}
                  onChangeText={setServiceRadius}
                  placeholder="10"
                  placeholderTextColor={DARK.muted}
                  keyboardType="numeric"
                />
              </Field>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>{t.business.categories}</Text>
              <Text style={styles.stepSub}>{t.business.step3Sub}</Text>

              <View style={styles.categoryGrid}>
                {CATEGORIES.map((cat) => {
                  const selected = selectedCategories.includes(cat);
                  return (
                    <Pressable
                      key={cat}
                      style={[
                        styles.categoryChip,
                        selected && { backgroundColor: DARK.primary + "22", borderColor: DARK.primary },
                      ]}
                      onPress={() => toggleCategory(cat)}
                    >
                      {selected && <Feather name="check" size={12} color={DARK.primary} />}
                      <Text style={[styles.categoryText, selected && { color: DARK.primary }]}>{cat}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>

        {/* Footer */}
        <View style={[styles.footer, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
          {step < 2 ? (
            <Pressable
              style={[styles.btn, !(step === 0 ? canNext0 : canNext1) && styles.btnDisabled]}
              onPress={() => setStep((s) => s + 1)}
              disabled={!(step === 0 ? canNext0 : canNext1)}
            >
              <Text style={styles.btnText}>{t.common.continue}</Text>
              <Feather name={isRTL ? "arrow-left" : "arrow-right"} size={18} color="#fff" />
            </Pressable>
          ) : (
            <Pressable
              style={[styles.btn, (!canSubmit || saving) && styles.btnDisabled]}
              onPress={handleCreate}
              disabled={!canSubmit || saving}
            >
              <Text style={styles.btnText}>{saving ? t.business.creating : t.business.createBtn}</Text>
              {!saving && <Feather name="check" size={18} color="#fff" />}
            </Pressable>
          )}

          {step > 0 && (
            <Pressable style={styles.backLink} onPress={() => setStep((s) => s - 1)}>
              <Text style={styles.backLinkText}>Back</Text>
            </Pressable>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required && <Text style={{ color: "#FF5A1F" }}> *</Text>}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 8,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  progressRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 8,
  },
  progressDot: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  scroll: { padding: 20, paddingBottom: 100 },
  stepContent: { gap: 20 },
  stepTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: DARK.text },
  stepSub: { fontSize: 14, fontFamily: "Inter_400Regular", color: DARK.muted, marginTop: -12 },
  field: { gap: 8 },
  fieldLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.text },
  input: {
    backgroundColor: DARK.inputBg,
    borderWidth: 1,
    borderColor: DARK.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: DARK.text,
  },
  textarea: { height: 100, paddingTop: 12 },
  chipRow: { flexDirection: "row", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: DARK.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.muted },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: DARK.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  categoryText: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.muted },
  footer: {
    padding: 20,
    paddingTop: 12,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: DARK.border,
    backgroundColor: DARK.bg,
  },
  btn: {
    backgroundColor: DARK.primary,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
  backLink: { alignItems: "center" },
  backLinkText: { fontSize: 14, fontFamily: "Inter_500Medium", color: DARK.muted },
});
