import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setBaseUrl } from "@workspace/api-client-react";
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TorchyProvider } from "@/context/TorchyContext";
import { ProfileProvider, useProfile } from "@/context/ProfileContext";
import { BusinessProvider, useBusiness } from "@/context/BusinessContext";
import { LocationProvider } from "@/context/LocationContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { AccountModeProvider, useAccountMode } from "@/context/AccountModeContext";
import { I18nProvider } from "@/context/I18nContext";
import { ONBOARDING_KEY } from "@/app/onboarding";
import { LANG_SELECTED_KEY } from "@/app/language-select";
import { TermsProvider } from "@/context/TermsContext";
import { useTermsAcceptance } from "@/context/TermsContext";
import { API_URL_SOURCE, BASE_URL } from "@/lib/api";
import Colors from "@/constants/colors";

console.info("[STARTUP] JS_RUNTIME_STARTED");

setBaseUrl(BASE_URL);

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function firstIncompleteStep(
  personalInfoCompleted: boolean | null,
  locationStepCompleted: boolean | null,
  notificationStepCompleted: boolean | null
): string {
  if (!personalInfoCompleted) return "/onboarding/personal-information";
  if (!locationStepCompleted) return "/onboarding/location";
  if (!notificationStepCompleted) return "/onboarding/notifications";
  return "/onboarding/personal-information";
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    user,
    authStatus,
    sessionError,
    isLoading: authLoading,
    retrySession,
  } = useAuth();
  const {
    onboardingCompleted,
    personalInfoCompleted,
    locationStepCompleted,
    notificationStepCompleted,
    isLoaded: profileLoaded,
    loadError: profileLoadError,
    retryProfile,
  } = useProfile();
  const { accountMode, isLoaded: modeLoaded, setAccountMode } = useAccountMode();
  const { business, isLoading: bizLoading } = useBusiness();
  const {
    termsAccepted,
    isLoaded: termsLoaded,
    loadError: termsLoadError,
    retryTerms,
  } = useTermsAcceptance();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (authLoading || authStatus === "initializing") return;
    if (authStatus === "recoverable-error" && !user) return;
    if (user && !profileLoaded) return;
    if (user && profileLoadError) return;
    if (user && !termsLoaded) return;
    if (user && termsLoadError) return;
    if (!modeLoaded) return;
    if (user?.role === "business" && accountMode === "business" && bizLoading) return;

    const inAuthGroup = segments[0] === "auth";
    const inOnboarding = segments[0] === "onboarding";
    const inConsumerTabs = segments[0] === "(tabs)";
    const inBusinessGroup = segments[0] === "business";
    const inTerms = segments[0] === "terms";
    const inCommunityGuidelines = segments[0] === "community-guidelines";

    if (authStatus === "unauthenticated" && !inAuthGroup && !inOnboarding) {
      router.replace("/auth/login" as any);
    } else if (user && inAuthGroup) {
      if (__DEV__) {
        console.log("[AUTH_GATE] LOGIN_NAVIGATION_STARTED", {
          apiUrl: BASE_URL,
          apiSource: API_URL_SOURCE,
        });
      }
      if (!onboardingCompleted) {
        const step = firstIncompleteStep(personalInfoCompleted, locationStepCompleted, notificationStepCompleted);
        router.replace(step as any);
      } else if (!termsAccepted) {
        router.replace("/terms" as any);
      } else if (user.role === "business" && accountMode === "business") {
        if (business) {
          router.replace("/business/dashboard" as any);
        } else {
          router.replace("/business/create-business" as any);
        }
      } else {
        router.replace("/" as any);
      }
    } else if (user && !onboardingCompleted && !inOnboarding) {
      const step = firstIncompleteStep(personalInfoCompleted, locationStepCompleted, notificationStepCompleted);
      router.replace(step as any);
    } else if (user && onboardingCompleted && !termsAccepted && !inTerms && !inCommunityGuidelines) {
      // Terms gate: logged-in + onboarded users must accept terms before proceeding
      router.replace("/terms" as any);
    } else if (user && user.role === "business" && inConsumerTabs && onboardingCompleted && accountMode === "business") {
      if (business) {
        router.replace("/business/dashboard" as any);
      } else {
        router.replace("/business/create-business" as any);
      }
    } else if (user && user.role === "customer" && inBusinessGroup) {
      router.replace("/" as any);
    }
  }, [user, authStatus, authLoading, profileLoaded, profileLoadError, termsLoaded, termsLoadError, onboardingCompleted, personalInfoCompleted, locationStepCompleted, notificationStepCompleted, segments, accountMode, modeLoaded, business, bizLoading, termsAccepted]);

  if (authStatus === "recoverable-error" && !user) {
    return (
      <RecoveryScreen
        message={sessionError ?? "We’re having trouble reconnecting. Check your connection and try again."}
        onRetry={retrySession}
      />
    );
  }

  if (user && profileLoadError) {
    return <RecoveryScreen message={profileLoadError} onRetry={retryProfile} />;
  }
  if (user && termsLoadError) {
    return <RecoveryScreen message={termsLoadError} onRetry={retryTerms} />;
  }

  return <>{children}</>;
}

function RootLayoutNav({ onboarded, langSelected }: { onboarded: boolean; langSelected: boolean; }) {
  const { user, authStatus, isLoading } = useAuth();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const routerReadyLogged = useRef(false);

  useEffect(() => {
    console.info("[STARTUP] ROUTER_INIT_STARTED");
  }, []);

  useEffect(() => {
    if (!rootNavigationState?.key || routerReadyLogged.current) return;
    routerReadyLogged.current = true;
    console.info("[STARTUP] ROUTER_INIT_SUCCESS");
    const frame = requestAnimationFrame(() => {
      console.info("[STARTUP] FIRST_SCREEN_RENDERED");
    });
    return () => cancelAnimationFrame(frame);
  }, [rootNavigationState?.key]);

  useEffect(() => {
    if (isLoading) return;
    if (user) return;
    if (authStatus !== "unauthenticated") return;
    if (!langSelected) {
      router.replace("/language-select" as any);
    } else if (!onboarded) {
      router.replace("/onboarding");
    }
  }, [onboarded, langSelected, user, authStatus, isLoading]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
        {/* Auth */}
        <Stack.Screen name="auth/login" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="auth/register" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="auth/forgot-password" options={{ headerShown: false, animation: "slide_from_right" }} />

        {/* Language selection (first launch) */}
        <Stack.Screen name="language-select" options={{ headerShown: false, animation: "fade" }} />

        {/* App intro onboarding */}
        <Stack.Screen name="onboarding" options={{ headerShown: false, animation: "fade" }} />

        {/* Profile setup onboarding */}
        <Stack.Screen name="onboarding/personal-information" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="onboarding/location" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="onboarding/notifications" options={{ headerShown: false, animation: "slide_from_right" }} />

        {/* Consumer */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="analysis" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="offers" options={{ headerShown: false }} />
        <Stack.Screen name="offer-details" options={{ headerShown: false }} />
        <Stack.Screen name="tracking" options={{ headerShown: false }} />
        <Stack.Screen name="review" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="chat" options={{ headerShown: false, animation: "slide_from_right" }} />

        {/* Business — nested layout; screens are registered in app/business/_layout.tsx */}
        <Stack.Screen name="business" options={{ headerShown: false }} />

        {/* Consumer profile sub-screens */}
        <Stack.Screen name="profile/personal-info" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/saved-addresses" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/payment-methods" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/notifications-settings" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/language-settings" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/appearance" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/help-support" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/privacy-security" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="profile/blocked-users" options={{ headerShown: false, animation: "slide_from_right" }} />

        {/* UGC safety — Terms, Community Guidelines, Admin */}
        <Stack.Screen name="terms" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="community-guidelines" options={{ headerShown: false, animation: "slide_from_right" }} />
        <Stack.Screen name="admin/moderation" options={{ headerShown: false, animation: "slide_from_right" }} />
      </Stack>
    </>
  );
}

function RecoveryScreen({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void | Promise<void>;
}) {
  const [retrying, setRetrying] = useState(false);
  const C = Colors.dark;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={[recoveryStyles.root, { backgroundColor: C.background }]}>
      <Text style={[recoveryStyles.title, { color: C.text }]}>Unable to load your account</Text>
      <Text style={[recoveryStyles.message, { color: C.mutedForeground }]}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        style={[recoveryStyles.button, { backgroundColor: C.primary }]}
        onPress={handleRetry}
        disabled={retrying}
      >
        {retrying ? (
          <ActivityIndicator color={C.primaryForeground} />
        ) : (
          <Text style={[recoveryStyles.buttonText, { color: C.primaryForeground }]}>Try again</Text>
        )}
      </Pressable>
    </View>
  );
}

const recoveryStyles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    marginBottom: 10,
    textAlign: "center",
  },
  message: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
    textAlign: "center",
  },
  button: {
    minWidth: 150,
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  buttonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [langSelected, setLangSelected] = useState<boolean | null>(null);

  useEffect(() => {
    console.info("[STARTUP] ROOT_LAYOUT_STARTED");
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [onboardVal, langVal] = await Promise.all([
          AsyncStorage.getItem(ONBOARDING_KEY),
          AsyncStorage.getItem(LANG_SELECTED_KEY),
        ]);
        setOnboarded(onboardVal === "true");
        setLangSelected(langVal === "true");
      } catch {
        setOnboarded(true);
        setLangSelected(true);
      }
    })();
  }, []);

  useEffect(() => {
    if ((fontsLoaded || fontError) && onboarded !== null && langSelected !== null) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError, onboarded, langSelected]);

  if ((!fontsLoaded && !fontError) || onboarded === null || langSelected === null) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <I18nProvider>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <TermsProvider>
                <ProfileProvider>
                  <AccountModeProvider>
                    <LocationProvider>
                      <TorchyProvider>
                        <NotificationProvider>
                          <BusinessProvider>
                            <GestureHandlerRootView style={{ flex: 1 }}>
                              <KeyboardProvider>
                                <AuthGate>
                                  <RootLayoutNav onboarded={onboarded ?? false} langSelected={langSelected ?? false} />
                                </AuthGate>
                              </KeyboardProvider>
                            </GestureHandlerRootView>
                          </BusinessProvider>
                        </NotificationProvider>
                      </TorchyProvider>
                    </LocationProvider>
                  </AccountModeProvider>
                </ProfileProvider>
              </TermsProvider>
            </AuthProvider>
          </QueryClientProvider>
        </I18nProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
