import { Stack, useRouter, useSegments } from "expo-router";
import React, { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { useBusiness } from "@/context/BusinessContext";

export default function BusinessLayout() {
  const { user, isLoading: authLoading } = useAuth();
  const { business, isLoading: bizLoading } = useBusiness();
  const router = useRouter();
  const segments = useSegments();

  const lastSegment = segments[segments.length - 1] as string | undefined;
  const onCreatePage = lastSegment === "create-business";

  useEffect(() => {
    if (authLoading) return;
    if (user?.role === "business" && bizLoading) return;

    if (!user) {
      router.replace("/auth/login" as any);
      return;
    }

    if (user.role !== "business") {
      router.replace("/" as any);
      return;
    }

    if (business && business.ownerId !== user.id.toString()) {
      router.replace("/" as any);
      return;
    }

    if (!business && !bizLoading && !onCreatePage) {
      router.replace("/business/create-business" as any);
    }
  }, [user, authLoading, business, bizLoading, onCreatePage]);

  if (authLoading || (user?.role === "business" && bizLoading && !business && !onCreatePage)) {
    return (
      <View style={{ flex: 1, backgroundColor: "#0B132B", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color="#FF5A1F" size="large" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="dashboard" options={{ animation: "slide_from_bottom" }} />
      <Stack.Screen name="create-business" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="jobs" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="earnings" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="business-profile" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="messages" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="requests" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="request-detail" options={{ animation: "slide_from_right" }} />
    </Stack>
  );
}
