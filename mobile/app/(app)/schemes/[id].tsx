import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import {
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getScheme } from "../../../data/schemes";

export default function SchemeDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = getScheme(id);

  if (!scheme) {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.missing}>
          <Ionicons name="document-text-outline" size={36} color="#8eab98" />
          <Text style={styles.missingTitle}>Scheme not found</Text>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backButtonText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#153d28" />
          <Text style={styles.backText}>Schemes</Text>
        </TouchableOpacity>

        <Image source={scheme.image} style={styles.heroImage} />
        <Text style={styles.eyebrow}>{scheme.shortName}</Text>
        <Text style={styles.title}>{scheme.name}</Text>
        <Text style={styles.ministry}>{scheme.ministry}</Text>
        <Text style={styles.summary}>{scheme.summary}</Text>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>WHAT IT OFFERS</Text>
          <View style={styles.highlight}>
            <Ionicons name="leaf-outline" size={22} color="#1b6b43" />
            <Text style={styles.highlightText}>{scheme.benefit}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>WHO CAN APPLY</Text>
          <Text style={styles.body}>{scheme.eligibility}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>HOW TO START</Text>
          {scheme.steps.map((step, index) => (
            <View key={step} style={styles.stepRow}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => void Linking.openURL(scheme.sourceUrl)}
        >
          <Text style={styles.primaryButtonText}>{scheme.sourceLabel}</Text>
          <Ionicons name="open-outline" size={18} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.disclaimer}>
          CropShield does not process applications. Use the official portal for
          the latest rules, deadlines, and support contacts.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f5faf5" },
  content: { padding: 20, paddingBottom: 40 },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  backText: { color: "#153d28", fontSize: 15, fontWeight: "800" },
  heroImage: {
    width: "100%",
    height: 190,
    borderRadius: 18,
    backgroundColor: "#e7f4e9",
    marginBottom: 20,
  },
  eyebrow: {
    color: "#1b6b43",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  title: {
    color: "#153d28",
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900",
    marginTop: 5,
  },
  ministry: { color: "#809388", fontSize: 12, lineHeight: 18, marginTop: 7 },
  summary: { color: "#607b69", fontSize: 15, lineHeight: 23, marginTop: 14 },
  section: { marginTop: 26 },
  sectionLabel: {
    color: "#6c8b76",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  highlight: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#e7f4e9",
    borderRadius: 15,
    padding: 14,
  },
  highlightText: {
    flex: 1,
    color: "#245c3b",
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "700",
  },
  body: { color: "#607b69", fontSize: 14, lineHeight: 22 },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 12,
  },
  stepNumber: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: "#d9eedc",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: { color: "#1b6b43", fontSize: 12, fontWeight: "900" },
  stepText: {
    flex: 1,
    color: "#607b69",
    fontSize: 14,
    lineHeight: 21,
    paddingTop: 1,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "#2e7d32",
    borderRadius: 14,
    paddingVertical: 15,
    marginTop: 28,
  },
  primaryButtonText: { color: "#fff", fontSize: 14, fontWeight: "900" },
  disclaimer: {
    color: "#829489",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 12,
  },
  missing: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  missingTitle: {
    color: "#153d28",
    fontSize: 19,
    fontWeight: "900",
    marginTop: 10,
  },
  backButton: {
    backgroundColor: "#2e7d32",
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 18,
  },
  backButtonText: { color: "#fff", fontWeight: "800" },
});
