import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
  Dimensions,
  StatusBar,
} from "react-native";
import { useAuth } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { Redirect } from "expo-router";

const { width, height } = Dimensions.get("window");

// ─── Floating Leaf Particle ────────────────────────────────────────────────
function LeafParticle({
  delay,
  startX,
  size,
  opacity,
}: {
  delay: number;
  startX: number;
  size: number;
  opacity: number;
}) {
  const translateY = useRef(new Animated.Value(-60)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const rotate = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animate = () => {
      translateY.setValue(-60);
      translateX.setValue(0);
      rotate.setValue(0);
      fadeAnim.setValue(0);

      Animated.parallel([
        Animated.sequence([
          Animated.timing(fadeAnim, {
            toValue: opacity,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(fadeAnim, {
            toValue: 0,
            duration: 800,
            delay: 3400,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(translateY, {
          toValue: height + 60,
          duration: 5000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(translateX, {
          toValue: Math.sin(startX) * 60,
          duration: 5000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(rotate, {
          toValue: 1,
          duration: 5000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]).start(() => animate());
    };

    const timer = setTimeout(animate, delay);
    return () => clearTimeout(timer);
  }, []);

  const spin = rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <Animated.View
      style={[
        styles.leaf,
        {
          left: startX,
          width: size,
          height: size,
          opacity: fadeAnim,
          transform: [{ translateY }, { translateX }, { rotate: spin }],
        },
      ]}
    >
      <Text style={{ fontSize: size, lineHeight: size + 4 }}>🌿</Text>
    </Animated.View>
  );
}

// ─── Pulsing Shield Icon ───────────────────────────────────────────────────
function ShieldIcon() {
  const pulse = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulse, {
            toValue: 1.08,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(glow, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulse, {
            toValue: 1,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(glow, {
            toValue: 0,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ).start();
  }, []);

  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={styles.shieldWrapper}>
      {/* Glow ring */}
      <Animated.View
        style={[
          styles.glowRing,
          { opacity: glowOpacity, transform: [{ scale: pulse }] },
        ]}
      />
      {/* Shield body */}
      <Animated.View
        style={[styles.shieldOuter, { transform: [{ scale: pulse }] }]}
      >
        <View style={styles.shieldInner}>
          <Text style={styles.shieldEmoji}>🛡️</Text>
          <Text style={styles.shieldLeaf}>🌱</Text>
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Main Screen ───────────────────────────────────────────────────────────
export default function WelcomeScreen() {
  const { isLoaded, isSignedIn } = useAuth();
  const { startHostedAuth } = useHostedAuth();

  // Entrance animations
  const fadeIn = useRef(new Animated.Value(0)).current;
  const slideUp = useRef(new Animated.Value(40)).current;
  const btnSlide = useRef(new Animated.Value(60)).current;
  const btnFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(fadeIn, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(slideUp, {
          toValue: 0,
          duration: 900,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(btnFade, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(btnSlide, {
          toValue: 0,
          duration: 600,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, []);

  const handleAuth = async (mode: "sign-in" | "sign-up") => {
    try {
      await startHostedAuth({ mode });
    } catch (error) {
      console.error("Auth error:", error);
    }
  };

  // If already signed in, go straight to the app (declarative — no router.replace)
  if (isLoaded && isSignedIn) {
    return <Redirect href="/(app)/home" />;
  }

  if (!isLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  // ─── Leaf particles config ────────────────────────────────────────────
  const leaves = [
    { delay: 0, startX: width * 0.05, size: 18, opacity: 0.55 },
    { delay: 700, startX: width * 0.2, size: 14, opacity: 0.4 },
    { delay: 1400, startX: width * 0.4, size: 22, opacity: 0.6 },
    { delay: 2100, startX: width * 0.6, size: 16, opacity: 0.45 },
    { delay: 2800, startX: width * 0.75, size: 20, opacity: 0.5 },
    { delay: 400, startX: width * 0.88, size: 13, opacity: 0.35 },
    { delay: 1100, startX: width * 0.52, size: 17, opacity: 0.5 },
  ];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#f6fbf7" />

      {/* Background gradient layers */}
      <View style={styles.bgLayer1} />
      <View style={styles.bgLayer2} />
      <View style={styles.bgLayer3} />

      {/* Floating leaf particles */}
      {leaves.map((l, i) => (
        <LeafParticle key={i} {...l} />
      ))}

      {/* Grid pattern overlay */}
      <View style={styles.gridOverlay} pointerEvents="none" />

      {/* ── Main content ── */}
      <View style={styles.content}>
        {/* Shield + Leaf logo */}
        <Animated.View
          style={{ opacity: fadeIn, transform: [{ translateY: slideUp }] }}
        >
          <ShieldIcon />
        </Animated.View>

        {/* App name */}
        <Animated.View
          style={[
            styles.titleBlock,
            { opacity: fadeIn, transform: [{ translateY: slideUp }] },
          ]}
        >
          <Text style={styles.appName}>
            <Text style={styles.cropText}>Crop</Text>
            <Text style={styles.shieldText}>Shield</Text>
          </Text>
          <View style={styles.taglineRow}>
            <View style={styles.taglineLine} />
            <Text style={styles.tagline}>Crop Disease Detection</Text>
            <View style={styles.taglineLine} />
          </View>
          <Text style={styles.description}>
            AI-powered plant health monitoring.{"\n"}Detect diseases early,
            protect your harvest.
          </Text>
        </Animated.View>

        {/* ── Feature pills ── */}
        <Animated.View
          style={[
            styles.pillsRow,
            { opacity: btnFade, transform: [{ translateY: btnSlide }] },
          ]}
        >
          {["🔬 AI Analysis", "🌾 50+ Crops", "⚡ Instant Results"].map((p) => (
            <View key={p} style={styles.pill}>
              <Text style={styles.pillText}>{p}</Text>
            </View>
          ))}
        </Animated.View>

        {/* ── Auth buttons ── */}
        <Animated.View
          style={[
            styles.btnContainer,
            { opacity: btnFade, transform: [{ translateY: btnSlide }] },
          ]}
        >
          {/* Sign In */}
          <Pressable
            style={({ pressed }) => [
              styles.btnPrimary,
              pressed && styles.btnPressed,
            ]}
            onPress={() => handleAuth("sign-in")}
          >
            <Text style={styles.btnPrimaryText}>Sign In</Text>
          </Pressable>

          {/* Sign Up */}
          <Pressable
            style={({ pressed }) => [
              styles.btnSecondary,
              pressed && styles.btnSecondaryPressed,
            ]}
            onPress={() => handleAuth("sign-up")}
          >
            <Text style={styles.btnSecondaryText}>Create Account</Text>
          </Pressable>

          <Text style={styles.termsText}>
            By continuing, you agree to our Terms & Privacy Policy
          </Text>
        </Animated.View>
      </View>

      {/* Bottom decoration */}
      <View style={styles.bottomDecor}>
        <Text style={styles.bottomDecorText}>🌿 Powered by CropShield AI</Text>
      </View>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#f6fbf7",
    overflow: "hidden",
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: "#f6fbf7",
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Background ──
  bgLayer1: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#f6fbf7",
  },
  bgLayer2: {
    position: "absolute",
    top: -height * 0.15,
    left: -width * 0.2,
    width: width * 1.4,
    height: height * 0.6,
    borderRadius: width * 0.7,
    backgroundColor: "#e8f5e9",
    opacity: 0.9,
  },
  bgLayer3: {
    position: "absolute",
    bottom: -height * 0.1,
    right: -width * 0.15,
    width: width * 1.1,
    height: height * 0.5,
    borderRadius: width * 0.55,
    backgroundColor: "#dceddf",
    opacity: 0.45,
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.04,
    // subtle horizontal lines via border
    borderTopWidth: 0,
  },

  // ── Leaf particles ──
  leaf: {
    position: "absolute",
    top: 0,
    zIndex: 1,
  },

  // ── Shield icon ──
  shieldWrapper: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  glowRing: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#2e7d32",
    opacity: 0.3,
  },
  shieldOuter: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "#e8f5e9",
    borderWidth: 2,
    borderColor: "#2e7d32",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2e7d32",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 12,
  },
  shieldInner: {
    alignItems: "center",
    justifyContent: "center",
  },
  shieldEmoji: {
    fontSize: 36,
    lineHeight: 44,
    marginBottom: -8,
  },
  shieldLeaf: {
    fontSize: 20,
    lineHeight: 24,
    position: "absolute",
    bottom: -6,
    right: -6,
  },

  // ── Title block ──
  titleBlock: {
    alignItems: "center",
    marginTop: 20,
    paddingHorizontal: 24,
  },
  appName: {
    fontSize: 52,
    fontWeight: "900",
    letterSpacing: -1,
    marginBottom: 12,
  },
  cropText: {
    color: "#173f2a",
  },
  shieldText: {
    color: "#2e7d32",
  },
  taglineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  taglineLine: {
    height: 1,
    width: 32,
    backgroundColor: "#9bc7a5",
  },
  tagline: {
    color: "#56816a",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  description: {
    color: "#527061",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 24,
    opacity: 0.85,
  },

  // ── Feature pills ──
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
    marginTop: 28,
    marginBottom: 4,
  },
  pill: {
    backgroundColor: "#e8f5e9",
    borderWidth: 1,
    borderColor: "#c6e2cc",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pillText: {
    color: "#356848",
    fontSize: 12,
    fontWeight: "600",
  },

  // ── Buttons ──
  btnContainer: {
    width: "100%",
    paddingHorizontal: 28,
    marginTop: 32,
    gap: 14,
    alignItems: "center",
  },
  btnPrimary: {
    width: "100%",
    backgroundColor: "#2e7d32",
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
    shadowColor: "#2e7d32",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: "#2e7d32",
  },
  btnPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.9,
  },
  btnPrimaryText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  btnSecondary: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#b7d5bf",
  },
  btnSecondaryPressed: {
    backgroundColor: "#e8f5e9",
    transform: [{ scale: 0.97 }],
  },
  btnSecondaryText: {
    color: "#2e7d32",
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  termsText: {
    color: "#6d8c7a",
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
    opacity: 0.75,
  },

  // ── Bottom decoration ──
  bottomDecor: {
    position: "absolute",
    bottom: 28,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  bottomDecorText: {
    color: "#56816a",
    fontSize: 12,
    letterSpacing: 0.5,
    opacity: 0.6,
  },

  // ── Content wrapper ──
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 60,
    zIndex: 2,
  },
});
