import { useAuth } from "@clerk/expo";
import { Redirect } from "expo-router";
import { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from "react-native";

// ─── Pulsing dot indicator ─────────────────────────────────────────────────
function PulsingDot({ delay }: { delay: number }) {
  const scale = useRef(new Animated.Value(0.4)).current;
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 1,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 0.4,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.3,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
      ])
    ).start();
  }, []);

  return (
    <Animated.View
      style={[styles.dot, { transform: [{ scale }], opacity }]}
    />
  );
}

// ─── Callback Handler Screen ───────────────────────────────────────────────
// Clerk's hosted auth redirects back to this route after sign-in/sign-up.
// The @clerk/expo SDK automatically processes the session from the URL.
// We just wait for isLoaded + check isSignedIn, then redirect declaratively.
export default function HostedAuthCallback() {
  const { isLoaded, isSignedIn } = useAuth();

  // Once Clerk finishes processing the callback token, redirect declaratively
  if (isLoaded && isSignedIn) {
    return <Redirect href="/(app)/home" />;
  }

  if (isLoaded && !isSignedIn) {
    // Auth failed or was cancelled — go back to welcome
    return <Redirect href="/" />;
  }

  // Still loading — show animated splash
  return (
    <View style={styles.container}>
      <View style={styles.logoWrap}>
        <Text style={styles.logoEmoji}>🛡️</Text>
        <Text style={styles.logoLeaf}>🌱</Text>
      </View>

      <Text style={styles.title}>
        <Text style={styles.crop}>Crop</Text>
        <Text style={styles.shield}>Shield</Text>
      </Text>

      <Text style={styles.subtitle}>Completing sign in…</Text>

      <View style={styles.dots}>
        <PulsingDot delay={0} />
        <PulsingDot delay={180} />
        <PulsingDot delay={360} />
      </View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0a1a0f",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  logoWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#1b5e20",
    borderWidth: 2,
    borderColor: "#4caf50",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    shadowColor: "#4caf50",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  logoEmoji: { fontSize: 36, lineHeight: 44 },
  logoLeaf: {
    fontSize: 18,
    position: "absolute",
    bottom: 8,
    right: 8,
  },
  title: { fontSize: 36, fontWeight: "900", letterSpacing: -0.5 },
  crop: { color: "#a5d6a7" },
  shield: { color: "#4caf50" },
  subtitle: {
    color: "#66bb6a",
    fontSize: 14,
    opacity: 0.75,
    marginTop: 4,
  },
  dots: {
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#4caf50",
  },
});
