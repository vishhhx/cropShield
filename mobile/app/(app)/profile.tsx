import { useAuth, useUser } from "@clerk/expo";

// ─── Hermes-safe relative date helper ─────────────────────────────────────
function relativeDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = date instanceof Date ? date : new Date(date);
  const diffMs = Date.now() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
  return `${Math.floor(diffDays / 365)} years ago`;
}
import React, { useEffect, useRef } from "react";
import {
  Alert,
  Animated,
  Easing,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Dimensions,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

const { width } = Dimensions.get("window");

// ─── Info Row ──────────────────────────────────────────────────────────────
function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={16} color="#4caf50" />
      </View>
      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

// ─── Profile Screen ────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const { signOut } = useAuth();
  const { user, isLoaded } = useUser();
  const router = useRouter();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const avatarScale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(avatarScale, {
        toValue: 1,
        tension: 80,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleSignOut = () => {
    Alert.alert(
      "Sign Out",
      "Are you sure you want to sign out?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign Out",
          style: "destructive",
          onPress: async () => {
            await signOut();
            router.replace("/");
          },
        },
      ],
      { cancelable: true },
    );
  };

  if (!isLoaded || !user) {
    return (
      <View style={styles.loadingContainer}>
        <Ionicons name="leaf" size={40} color="#4caf50" />
      </View>
    );
  }

  // Derive display info
  const fullName = user.fullName || "CropShield User";
  const primaryEmail = user.primaryEmailAddress?.emailAddress ?? "—";
  const primaryPhone = user.primaryPhoneNumber?.phoneNumber ?? "—";
  const username = user.username ?? "—";
  const createdAt = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString("en-IN", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—";
  const lastSignInAt = relativeDate(user.lastSignInAt);

  const avatarUrl = user.imageUrl;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0a1a0f" />

      {/* BG blob */}
      <View style={styles.bgBlob} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header bar ── */}
        <Animated.View
          style={[
            styles.headerBar,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
          ]}
        >
          <Text style={styles.headerTitle}>My Profile</Text>
          <View style={styles.verifiedBadge}>
            <Ionicons name="shield-checkmark" size={13} color="#4caf50" />
            <Text style={styles.verifiedText}>Verified</Text>
          </View>
        </Animated.View>

        {/* ── Avatar card ── */}
        <Animated.View
          style={[
            styles.avatarCard,
            {
              opacity: fadeAnim,
              transform: [{ scale: avatarScale }, { translateY: slideAnim }],
            },
          ]}
        >
          {/* Glow ring behind avatar */}
          <View style={styles.avatarGlow} />

          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {fullName
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </Text>
            </View>
          )}

          <Text style={styles.userName}>{fullName}</Text>
          <Text style={styles.userEmail}>{primaryEmail}</Text>

          {/* Member pill */}
          <View style={styles.memberPill}>
            <Ionicons name="leaf" size={11} color="#4caf50" />
            <Text style={styles.memberPillText}>CropShield Member</Text>
          </View>
        </Animated.View>

        {/* ── Info section ── */}
        <Animated.View
          style={[
            styles.infoCard,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
          ]}
        >
          <Text style={styles.sectionLabel}>Account Details</Text>

          <InfoRow icon="mail-outline" label="Email" value={primaryEmail} />
          <View style={styles.divider} />
          <InfoRow icon="call-outline" label="Phone" value={primaryPhone} />
          <View style={styles.divider} />
          <InfoRow icon="at-outline" label="Username" value={username} />
          <View style={styles.divider} />
          <InfoRow
            icon="calendar-outline"
            label="Member Since"
            value={createdAt}
          />
          <View style={styles.divider} />
          <InfoRow
            icon="time-outline"
            label="Last Sign In"
            value={lastSignInAt}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.infoCard,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
          ]}
        >
          <Text style={styles.sectionLabel}>Field Profile</Text>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => router.push("/(app)/fields")}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle-outline" size={18} color="#4caf50" />
            <Text style={styles.actionButtonText}>Manage farm fields</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* ── Auth providers section ── */}
        {user.externalAccounts && user.externalAccounts.length > 0 && (
          <Animated.View
            style={[
              styles.infoCard,
              { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
            ]}
          >
            <Text style={styles.sectionLabel}>Connected Accounts</Text>
            {user.externalAccounts.map((acct, i) => (
              <View key={acct.id}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.infoRow}>
                  <View style={styles.infoIcon}>
                    <Ionicons name="link-outline" size={16} color="#4caf50" />
                  </View>
                  <View style={styles.infoText}>
                    <Text style={styles.infoLabel}>
                      {acct.provider.charAt(0).toUpperCase() +
                        acct.provider.slice(1)}
                    </Text>
                    <Text style={styles.infoValue}>
                      {acct.emailAddress ?? acct.username ?? "Connected"}
                    </Text>
                  </View>
                  <View style={styles.connectedBadge}>
                    <Text style={styles.connectedText}>✓</Text>
                  </View>
                </View>
              </View>
            ))}
          </Animated.View>
        )}

        {/* ── User ID (Clerk) ── */}
        <Animated.View
          style={[
            styles.infoCard,
            { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
          ]}
        >
          <Text style={styles.sectionLabel}>Clerk User ID</Text>
          <Text style={styles.userId} numberOfLines={1} ellipsizeMode="middle">
            {user.id}
          </Text>
        </Animated.View>

        {/* ── Sign Out ── */}
        <Animated.View style={{ opacity: fadeAnim }}>
          <TouchableOpacity
            style={styles.signOutBtn}
            onPress={handleSignOut}
            activeOpacity={0.8}
          >
            <Ionicons name="log-out-outline" size={18} color="#ef5350" />
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* ── App version footer ── */}
        <Text style={styles.footer}>CropShield v1.0.0 · Powered by Clerk</Text>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0a1a0f" },
  loadingContainer: {
    flex: 1,
    backgroundColor: "#0a1a0f",
    alignItems: "center",
    justifyContent: "center",
  },
  bgBlob: {
    position: "absolute",
    top: -100,
    right: -60,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "#0d2e18",
    opacity: 0.6,
  },
  scroll: { paddingHorizontal: 20, paddingTop: 60 },

  // Header bar
  headerBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  headerTitle: {
    color: "#e8f5e9",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(76,175,80,0.12)",
    borderWidth: 1,
    borderColor: "#2e7d32",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  verifiedText: { color: "#4caf50", fontSize: 11, fontWeight: "600" },

  // Avatar card
  avatarCard: {
    backgroundColor: "rgba(13,46,24,0.8)",
    borderWidth: 1,
    borderColor: "#1a3a1f",
    borderRadius: 24,
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  avatarGlow: {
    position: "absolute",
    top: 16,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#2e7d32",
    opacity: 0.2,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3,
    borderColor: "#4caf50",
    marginBottom: 14,
  },
  avatarFallback: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#1b5e20",
    borderWidth: 3,
    borderColor: "#4caf50",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  avatarInitials: {
    color: "#a5d6a7",
    fontSize: 30,
    fontWeight: "800",
  },
  userName: {
    color: "#e8f5e9",
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 4,
  },
  userEmail: {
    color: "#81c784",
    fontSize: 13,
    marginBottom: 14,
    opacity: 0.85,
  },
  memberPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(76,175,80,0.12)",
    borderWidth: 1,
    borderColor: "#2e7d32",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  memberPillText: { color: "#66bb6a", fontSize: 11, fontWeight: "600" },

  // Info card
  infoCard: {
    backgroundColor: "rgba(13,46,24,0.7)",
    borderWidth: 1,
    borderColor: "#1a3a1f",
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  sectionLabel: {
    color: "#66bb6a",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 14,
  },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "rgba(76,175,80,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  infoText: { flex: 1 },
  infoLabel: { color: "#66bb6a", fontSize: 11, marginBottom: 2 },
  infoValue: { color: "#c8e6c9", fontSize: 14, fontWeight: "600" },
  divider: { height: 1, backgroundColor: "#1a3a1f", marginVertical: 12 },

  // Connected badge
  connectedBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(76,175,80,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  connectedText: { color: "#4caf50", fontSize: 12, fontWeight: "700" },

  // Clerk user ID
  userId: {
    color: "#4a7c59",
    fontSize: 12,
    fontFamily: "monospace",
    letterSpacing: 0.5,
  },

  // Sign out
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(76,175,80,0.12)",
    borderWidth: 1,
    borderColor: "rgba(76,175,80,0.35)",
    borderRadius: 16,
    paddingVertical: 14,
  },
  actionButtonText: { color: "#4caf50", fontSize: 14, fontWeight: "700" },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(239,83,80,0.08)",
    borderWidth: 1,
    borderColor: "rgba(239,83,80,0.3)",
    borderRadius: 16,
    paddingVertical: 16,
    marginBottom: 14,
  },
  signOutText: { color: "#ef5350", fontSize: 15, fontWeight: "700" },

  // Footer
  footer: {
    color: "#2e7d32",
    fontSize: 11,
    textAlign: "center",
    opacity: 0.5,
    marginBottom: 8,
  },
});
