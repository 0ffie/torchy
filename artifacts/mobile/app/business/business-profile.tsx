import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useBusiness } from "@/context/BusinessContext";
import { useAccountMode } from "@/context/AccountModeContext";
import BusinessBottomNav from "@/components/business/BusinessBottomNav";
import { useI18n } from "@/context/I18nContext";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  success: "#22C55E",
  danger: "#EF4444",
  inputBg: "#0F1C34",
};

export default function BusinessProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { business, updateBusiness } = useBusiness();
  const { setAccountMode } = useAccountMode();
  const { t } = useI18n();

  const [name, setName] = useState(business?.name ?? "");
  const [tagline, setTagline] = useState(business?.tagline ?? "");
  const [description, setDescription] = useState(business?.description ?? "");
  const [yearsExperience, setYearsExperience] = useState(
    business?.yearsExperience != null ? String(business.yearsExperience) : ""
  );
  const [website, setWebsite] = useState(business?.website ?? "");
  const [phone, setPhone] = useState(business?.phone ?? "");
  const [email, setEmail] = useState(business?.email ?? "");
  const [city, setCity] = useState(business?.city ?? "");
  const [country, setCountry] = useState(business?.country ?? "");
  const [radius, setRadius] = useState(String(business?.serviceRadiusKm ?? "10"));
  const [serviceArea, setServiceArea] = useState(business?.serviceArea ?? "");
  const [workingHours, setWorkingHours] = useState<Record<string, string>>(
    (business?.workingHours as Record<string, string>) ?? {}
  );
  const [isAvailable, setIsAvailable] = useState(business?.isAvailable ?? true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (business) {
      setName(business.name);
      setTagline(business.tagline ?? "");
      setDescription(business.description);
      setYearsExperience(business.yearsExperience != null ? String(business.yearsExperience) : "");
      setWebsite(business.website ?? "");
      setPhone(business.phone ?? "");
      setEmail(business.email ?? "");
      setCity(business.city ?? "");
      setCountry(business.country ?? "");
      setRadius(String(business.serviceRadiusKm));
      setServiceArea(business.serviceArea ?? "");
      setWorkingHours((business.workingHours as Record<string, string>) ?? {});
      setIsAvailable(business.isAvailable ?? true);
    }
  }, [business?.id]);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert(t.business.nameRequired, t.business.nameRequired);
      return;
    }
    setSaving(true);
    await updateBusiness({
      name: name.trim(),
      tagline: tagline.trim() || undefined,
      description: description.trim(),
      yearsExperience: yearsExperience ? Number(yearsExperience) : undefined,
      website: website.trim() || undefined,
      phone: phone.trim(),
      email: email.trim(),
      city: city.trim(),
      country: country.trim(),
      serviceRadiusKm: Number(radius) || 10,
      serviceArea: serviceArea.trim() || undefined,
      workingHours: Object.keys(workingHours).length > 0 ? workingHours : undefined,
      isAvailable,
    });
    setSaving(false);
    Alert.alert(t.business.profileSaved, t.business.profileSaved);
  };

  const verificationColor = {
    unverified: DARK.muted,
    pending: "#FFB020",
    verified: DARK.success,
  }[business?.verificationStatus ?? "unverified"];

  const verificationLabel = {
    unverified: t.business.unverified,
    pending: t.business.pendingReview,
    verified: t.business.verified,
  }[business?.verificationStatus ?? "unverified"];

  if (!business) {
    return (
      <View style={[styles.container, { paddingTop: insets.top, alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ color: DARK.muted, fontFamily: "Inter_400Regular" }}>{t.business.noBusiness}</Text>
        <Pressable onPress={() => router.replace("/business/dashboard")} style={{ marginTop: 16 }}>
          <Text style={{ color: DARK.primary, fontFamily: "Inter_500Medium" }}>{t.business.goToDashboard}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: DARK.bg }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t.business.profileTitle}</Text>
          <Pressable style={styles.bellBtn} onPress={() => router.push("/business/notifications")}>
            <Feather name="bell" size={20} color={DARK.text} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Availability + Verification */}
          <View style={styles.card}>
            <Row label={t.business.available}>
              <Switch
                value={isAvailable}
                onValueChange={setIsAvailable}
                trackColor={{ false: DARK.border, true: DARK.primary }}
                thumbColor="#fff"
              />
            </Row>
            <View style={styles.divider} />
            <Row label={t.business.verificationStatus}>
              <View style={styles.verifyTag}>
                <Feather
                  name={business.verificationStatus === "verified" ? "shield" : "shield-off"}
                  size={12}
                  color={verificationColor}
                />
                <Text style={[styles.verifyText, { color: verificationColor }]}>{verificationLabel}</Text>
              </View>
            </Row>
          </View>

          {/* Business Identity */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t.business.businessInfo}</Text>

            <Field label={t.business.businessName} required>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder={t.business.businessNamePlaceholder}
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

            <Field label={t.business.description}>
              <TextInput
                style={[styles.input, styles.textarea]}
                value={description}
                onChangeText={setDescription}
                placeholder={t.business.descriptionPlaceholder}
                placeholderTextColor={DARK.muted}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                maxLength={500}
              />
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

          {/* Contact */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t.business.contact}</Text>
            <Field label={t.business.phone}>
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
          </View>

          {/* Location */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t.business.locationRadius}</Text>
            <Field label={t.business.city}>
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
            <Field label={t.business.serviceRadius}>
              <TextInput
                style={styles.input}
                value={radius}
                onChangeText={setRadius}
                keyboardType="numeric"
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
          </View>

          {/* Working Hours */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Working Hours</Text>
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

          {/* Switch to Customer Mode */}
          <View style={styles.card}>
            <Pressable
              style={styles.switchModeRow}
              onPress={() => {
                Alert.alert(
                  t.business.switchToCustomerTitle,
                  t.business.switchConfirm,
                  [
                    { text: t.common.cancel, style: "cancel" },
                    { text: t.business.switchBtn, onPress: async () => { await setAccountMode("customer"); router.replace("/" as any); } },
                  ]
                );
              }}
            >
              <View style={styles.switchModeIcon}>
                <Feather name="repeat" size={18} color={DARK.primary} />
              </View>
              <Text style={styles.switchModeText}>{t.business.switchToCustomerTitle}</Text>
              <Feather name="chevron-right" size={16} color={DARK.muted} />
            </Pressable>
          </View>

          {/* Save */}
          <Pressable
            style={[styles.saveBtn, saving && { opacity: 0.6 }]}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={styles.saveBtnText}>{saving ? t.business.saving : t.business.saveChanges}</Text>
          </Pressable>

          <View style={{ height: 100 }} />
        </ScrollView>

        <BusinessBottomNav />
      </View>
    </KeyboardAvoidingView>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      {children}
    </View>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required && <Text style={{ color: DARK.primary }}> *</Text>}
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
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 10,
  },
  headerTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: DARK.text },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: DARK.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: DARK.border,
  },
  scroll: { padding: 16, gap: 14 },
  card: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 16,
    gap: 14,
  },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_700Bold", color: DARK.text },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowLabel: { fontSize: 14, fontFamily: "Inter_500Medium", color: DARK.text },
  divider: { height: 1, backgroundColor: DARK.border },
  verifyTag: { flexDirection: "row", alignItems: "center", gap: 6 },
  verifyText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.text },
  input: {
    backgroundColor: DARK.inputBg,
    borderWidth: 1,
    borderColor: DARK.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: DARK.text,
  },
  textarea: { height: 100, paddingTop: 11, textAlignVertical: "top" },
  switchModeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchModeIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: DARK.primary + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  switchModeText: { flex: 1, fontSize: 15, fontFamily: "Inter_600SemiBold", color: DARK.text },
  saveBtn: {
    backgroundColor: DARK.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  saveBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
  hourRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dayLabel: { width: 36, fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  hourInput: { flex: 1 },
});
