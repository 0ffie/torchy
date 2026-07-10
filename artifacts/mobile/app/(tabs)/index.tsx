import React, { useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useTorchy } from "@/context/TorchyContext";
import { ServiceCard } from "@/components/cards/ServiceCard";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { SERVICES, SUGGESTION_CHIPS } from "@/data/services";
import Colors from "@/constants/colors";

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { sendRequest, requests, isAnalyzing } = useTorchy();
  const [inputText, setInputText] = useState("My kitchen sink has been leaking since this morning and water is everywhere.");

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const handleSubmit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAnalyzing) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const rid = await sendRequest(trimmed);
    setInputText("");
    router.push({ pathname: "/analysis", params: { requestId: rid ?? "" } });
  };

  const recentRequests = requests.slice(0, 3);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: Colors.light.background }]}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <View style={styles.headerLeft}>
          <View style={[styles.logoIcon, { backgroundColor: Colors.light.primary }]}>
            <Feather name="zap" size={14} color="#fff" />
          </View>
          <View>
            <Text style={styles.greeting}>Hi, Nawaf 👋</Text>
            <Text style={styles.greetingSub}>Tell us. We'll handle the rest.</Text>
          </View>
        </View>
        <Pressable style={styles.bellBtn}>
          <Feather name="bell" size={20} color={Colors.light.navy} />
        </Pressable>
      </View>

      {/* Headline */}
      <View style={styles.headlineSection}>
        <Text style={styles.headline}>What can we help{"\n"}you with today?</Text>
        <Text style={styles.headlineSub}>
          Describe your problem naturally and we'll take care of the rest.
        </Text>
      </View>

      {/* AI request card */}
      <View style={styles.requestCard}>
        <TextInput
          style={styles.requestInput}
          value={inputText}
          onChangeText={setInputText}
          placeholder="Describe what happened…"
          placeholderTextColor={Colors.light.mutedForeground}
          multiline
          maxLength={500}
        />
        <View style={styles.requestActions}>
          <View style={styles.requestLeft}>
            <Pressable style={styles.iconBtn}>
              <Feather name="mic" size={18} color={Colors.light.mutedForeground} />
            </Pressable>
            <Pressable style={styles.iconBtn}>
              <Feather name="camera" size={18} color={Colors.light.mutedForeground} />
            </Pressable>
          </View>
          <Pressable
            onPress={() => handleSubmit(inputText)}
            disabled={!inputText.trim() || isAnalyzing}
            style={[styles.submitBtn, { backgroundColor: inputText.trim() && !isAnalyzing ? Colors.light.primary : Colors.light.border }]}
          >
            {isAnalyzing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Feather name="arrow-up" size={18} color="#fff" />
            )}
          </Pressable>
        </View>
      </View>

      {/* Suggestion chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
        {SUGGESTION_CHIPS.map((chip) => (
          <Pressable
            key={chip}
            onPress={() => handleSubmit(chip)}
            style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.8 : 1 }]}
          >
            <Text style={styles.chipText} numberOfLines={1}>{chip}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Popular services */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Popular services</Text>
          <Pressable>
            <Text style={[styles.seeAll, { color: Colors.light.primary }]}>See all</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.servicesRow}>
          {SERVICES.map((svc) => (
            <ServiceCard key={svc.id} service={svc} onPress={() => handleSubmit(`I need a ${svc.name.toLowerCase()} service`)} />
          ))}
        </ScrollView>
      </View>

      {/* Recent requests */}
      {recentRequests.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent requests</Text>
            <Pressable onPress={() => router.push("/(tabs)/jobs")}>
              <Text style={[styles.seeAll, { color: Colors.light.primary }]}>See all</Text>
            </Pressable>
          </View>
          <View style={styles.recentList}>
            {recentRequests.map((req) => (
              <View key={req.id} style={styles.recentCard}>
                <View style={styles.recentLeft}>
                  <View style={[styles.recentDot, { backgroundColor: Colors.light.primary + "20" }]}>
                    <Feather name="zap" size={14} color={Colors.light.primary} />
                  </View>
                  <View style={styles.recentInfo}>
                    <Text style={styles.recentTitle} numberOfLines={1}>{req.summary || req.userMessage}</Text>
                    <Text style={styles.recentService}>{req.serviceType}</Text>
                  </View>
                </View>
                <StatusBadge status={req.status} size="sm" />
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Sample recent requests when no real ones */}
      {recentRequests.length === 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sample requests</Text>
          <View style={styles.recentList}>
            {[
              { title: "Kitchen sink leaking", service: "Plumbing", status: "completed" },
              { title: "AC not cooling", service: "AC Repair", status: "receiving_offers" },
              { title: "Apartment cleaning", service: "Cleaning", status: "scheduled" },
            ].map((item, i) => (
              <View key={i} style={styles.recentCard}>
                <View style={styles.recentLeft}>
                  <View style={[styles.recentDot, { backgroundColor: Colors.light.primary + "20" }]}>
                    <Feather name="zap" size={14} color={Colors.light.primary} />
                  </View>
                  <View style={styles.recentInfo}>
                    <Text style={styles.recentTitle}>{item.title}</Text>
                    <Text style={styles.recentService}>{item.service}</Text>
                  </View>
                </View>
                <StatusBadge status={item.status} size="sm" />
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  greeting: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  greetingSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.light.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  headlineSection: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    gap: 8,
  },
  headline: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    lineHeight: 36,
  },
  headlineSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    lineHeight: 22,
  },
  requestCard: {
    marginHorizontal: 16,
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    gap: 12,
    shadowColor: Colors.light.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  requestInput: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    minHeight: 64,
    maxHeight: 120,
    lineHeight: 22,
  },
  requestActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  requestLeft: {
    flexDirection: "row",
    gap: 4,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.light.input,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  chipsScroll: {
    marginTop: 12,
  },
  chips: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 100,
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginRight: 8,
  },
  chipText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
  },
  section: {
    marginTop: 28,
    paddingHorizontal: 20,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  seeAll: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  servicesRow: {
    gap: 0,
  },
  recentList: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
  },
  recentCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  recentLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  recentDot: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  recentInfo: {
    flex: 1,
    gap: 2,
  },
  recentTitle: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  recentService: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
});
