import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import Colors from "@/constants/colors";
import { useI18n } from "@/context/I18nContext";

interface Route {
  key: string;
  name: string;
}

interface TabBarProps {
  state: { routes: Route[]; index: number };
  navigation: { navigate: (name: string) => void };
}

const TAB_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  index: "home",
  jobs: "briefcase",
  "new-request": "plus",
  messages: "message-circle",
  profile: "user",
};

export function CustomTabBar({ state, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();

  const TAB_LABELS: Record<string, string> = {
    index: t.nav.home,
    jobs: t.nav.jobs,
    "new-request": "",
    messages: t.nav.messages,
    profile: t.nav.profile,
  };
  const isIOS = Platform.OS === "ios";

  const tabHeight = 60 + (insets.bottom > 0 ? insets.bottom : 16);

  return (
    <View style={[styles.container, { height: tabHeight }]}>
      {isIOS ? (
        <BlurView intensity={90} tint="light" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: Colors.light.card }]} />
      )}
      <View style={styles.topBorder} />
      <View style={[styles.inner, { paddingBottom: insets.bottom > 0 ? insets.bottom : 16 }]}>
        {state.routes.map((route, index) => {
          const icon = TAB_ICONS[route.name];
          const label = TAB_LABELS[route.name];
          if (icon === undefined) return null;
          const isActive = state.index === index;
          const isCenter = route.name === "new-request";

          if (isCenter) {
            return (
              <View key={route.key} style={styles.centerWrap}>
                <Pressable
                  onPress={() => navigation.navigate(route.name)}
                  style={({ pressed }) => [styles.centerBtn, { opacity: pressed ? 0.85 : 1 }]}
                >
                  <Feather name="plus" size={26} color="#fff" />
                </Pressable>
              </View>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={() => navigation.navigate(route.name)}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Feather
                name={icon}
                size={22}
                color={isActive ? Colors.light.primary : Colors.light.mutedForeground}
              />
              <Text style={[styles.label, { color: isActive ? Colors.light.primary : Colors.light.mutedForeground }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  topBorder: {
    height: 1,
    backgroundColor: Colors.light.border,
  },
  inner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    gap: 3,
  },
  label: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
  },
  centerWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    marginTop: -20,
  },
  centerBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
});
