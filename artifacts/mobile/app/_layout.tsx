import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setBaseUrl } from "@workspace/api-client-react";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TorchyProvider } from "@/context/TorchyContext";
import { ProfileProvider } from "@/context/ProfileContext";
import { ONBOARDING_KEY } from "@/app/onboarding";

if (process.env.EXPO_PUBLIC_DOMAIN) {
  setBaseUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}`);
}

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootLayoutNav({ onboarded }: { onboarded: boolean }) {
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!onboarded) {
      router.replace("/onboarding");
    }
  }, [onboarded]);

  return (
    <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false, animation: "fade" }} />
      <Stack.Screen name="analysis" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="offers" options={{ headerShown: false }} />
      <Stack.Screen name="offer-details" options={{ headerShown: false }} />
      <Stack.Screen name="tracking" options={{ headerShown: false }} />
      <Stack.Screen name="review" options={{ headerShown: false }} />
      <Stack.Screen name="business/dashboard" options={{ headerShown: false, animation: "slide_from_bottom" }} />
      <Stack.Screen name="profile/personal-info" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/saved-addresses" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/payment-methods" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/notifications-settings" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/language-settings" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/appearance" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/help-support" options={{ headerShown: false, animation: "slide_from_right" }} />
      <Stack.Screen name="profile/privacy-security" options={{ headerShown: false, animation: "slide_from_right" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const val = await AsyncStorage.getItem(ONBOARDING_KEY);
        setOnboarded(val === "true");
      } catch {
        setOnboarded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if ((fontsLoaded || fontError) && onboarded !== null) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError, onboarded]);

  if ((!fontsLoaded && !fontError) || onboarded === null) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ProfileProvider>
            <TorchyProvider>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <KeyboardProvider>
                  <RootLayoutNav onboarded={onboarded} />
                </KeyboardProvider>
              </GestureHandlerRootView>
            </TorchyProvider>
          </ProfileProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
