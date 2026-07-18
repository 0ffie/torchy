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

const CURRENCIES = ["QAR", "USD", "EUR", "AED", "SAR", "KWD", "BHD", "OMR"];

const DESC_MIN = 30;

export default function CreateBusinessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { createBusiness } = useBusiness();
  const { setAccountMode } = useAccountMode();
  const { t, isRTL } = useI18n();

  const [step, setStep] = useState(0);

  // Step 0 — identity & description
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [website, setWebsite] = useState("");

  // Step 1 — contact & location
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [serviceArea, setServiceArea] = useState("");
  const [currency, setCurrency] = useState("QAR");
  const [serviceRadius, setServiceRadius] = useState("10");
  const [workingHours, setWorkingHours] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);

  const canNext0 =
    name.trim().length >= 2 && description.trim().length >= DESC_MIN;

  const canSubmit =
    phone.trim().length >= 6 && city.trim().length >= 2 && Number(serviceRadius) > 0;

  const handleCreate = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await createBusiness({
        name: name.trim(),
        tagline: tagline.trim() || undefined,
        description: description.trim(),
        yearsExperience: yearsExperience ? Number(yearsExperience) : undefined,
        website: website.trim() || undefined,
        phone: phone.trim(),
        email: email.trim() || undefined,
        city: city.trim(),
        country: country.trim(),
        serviceArea: serviceArea.trim() || undefined,
        currency,
        serviceRadiusKm: Number(serviceRadius) || 10,
        workingHours: Object.keys(workingHours).length > 0 ? workingHours : undefined,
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
          <Pressable style={styles.backBtn} onPress={() => {
            if (step > 0) { setStep(s => s - 1); return; }
            if (router.canGoBack()) { router.back(); } else {
              void setAccountMode("customer");
              router.replace("/(tabs)/profile" as any);
            }
          }}>
            <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={20} color={DARK.text} />
          </Pressable>
          <Text style={styles.headerTitle}>{t.business.createTitle}</Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Progress — 2 steps */}
        <View style={styles.progressRow}>
          {[0, 1].map((i) => (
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
          {/* ── Step 0: Business Identity ──────────────────────────── */}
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

              <Field label="Tagline">
                <TextInput
                  style={styles.input}
                  value={tagline}
                  onChangeText={setTagline}
                  placeholder="e.g. Fast, reliable plumbing in Doha"
                  placeholderTextColor={DARK.muted}
                  maxLength={80}
                />
              </Field>

              <Field label={t.business.description} required>
                <TextInput
                  style={[styles.input, styles.textarea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Describe what your business does, your expertise, and the services you offer..."
                  placeholderTextColor={DARK.muted}
                  multiline
                  numberOfLines={5}
                  maxLength={500}
                  textAlignVertical="top"
                />
                <View style={styles.charRow}>
                  <Text
                    style={[
                      styles.charCount,
                      description.length < DESC_MIN && { color: "#FFB020" },
                    ]}
                  >
                    {description.length}/500{description.length < DESC_MIN ? ` (min ${DESC_MIN})` : ""}
                  </Text>
                </View>
              </Field>

              <Field label="Years of Experience">
                <TextInput
                  style={styles.input}
                  value={yearsExperience}
                  onChangeText={setYearsExperience}
                  placeholder="e.g. 5"
                  placeholderTextColor={DARK.muted}
                  keyboardType="numeric"
                  maxLength={2}
                />
              </Field>

              <Field label="Website">
                <TextInput
                  style={styles.input}
                  value={website}
                  onChangeText={setWebsite}
                  placeholder="https://yourbusiness.com"
                  placeholderTextColor={DARK.muted}
                  keyboardType="url"
                  autoCapitalize="none"
                />
              </Field>
            </View>
          )}

          {/* ── Step 1: Contact & Coverage ────────────────────────── */}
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

              <Field label="Service Area">
                <TextInput
                  style={styles.input}
                  value={serviceArea}
                  onChangeText={setServiceArea}
                  placeholder="e.g. Doha, Al Wakra, Al Rayyan"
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

              <Field label="Working Hours (optional)">
                <View style={styles.hoursGrid}>
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                    <View key={day} style={styles.hourRow}>
                      <Text style={styles.dayLabel}>{day}</Text>
                      <TextInput
                        style={[styles.input, styles.hourInput]}
                        value={workingHours[day] ?? ""}
                        onChangeText={(val) =>
                          setWorkingHours((prev) => ({ ...prev, [day]: val }))
                        }
                        placeholder="e.g. 9am–6pm or Closed"
                        placeholderTextColor={DARK.muted}
                      />
                    </View>
                  ))}
                </View>
              </Field>
            </View>
          )}
        </ScrollView>

        {/* Footer */}
        <View style={[styles.footer, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
          {step < 1 ? (
            <Pressable
              style={[styles.btn, !canNext0 && styles.btnDisabled]}
              onPress={() => setStep((s) => s + 1)}
              disabled={!canNext0}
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

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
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
  textarea: { height: 120, paddingTop: 12 },
  charRow: { alignItems: "flex-end" },
  charCount: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  chipRow: { flexDirection: "row", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: DARK.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.muted },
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
  hoursGrid: { gap: 8 },
  hourRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dayLabel: { width: 36, fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  hourInput: { flex: 1 },
});
