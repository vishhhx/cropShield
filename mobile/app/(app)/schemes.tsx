import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { schemes } from "../../data/schemes";

export default function SchemesScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>FARMER SUPPORT</Text>
            <Text style={styles.title}>Government schemes</Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="newspaper-outline" size={21} color="#1b6b43" />
          </View>
        </View>
        <Text style={styles.subtitle}>
          Explore central schemes that can support your farm, crop protection,
          and income.
        </Text>

        <View style={styles.notice}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color="#8b641f"
          />
          <Text style={styles.noticeText}>
            Details and deadlines can change. Always confirm your eligibility on
            the official portal.
          </Text>
        </View>

        {schemes.map((scheme) => (
          <TouchableOpacity
            key={scheme.id}
            activeOpacity={0.86}
            style={styles.card}
            onPress={() =>
              router.push({
                pathname: "/(app)/schemes/[id]",
                params: { id: scheme.id },
              })
            }
          >
            <Image source={scheme.image} style={styles.cardImage} />
            <View style={styles.cardBody}>
              <View style={styles.cardTopline}>
                <Text style={styles.shortName}>{scheme.shortName}</Text>
                <Ionicons name="chevron-forward" size={18} color="#1b6b43" />
              </View>
              <Text style={styles.cardTitle}>{scheme.name}</Text>
              <Text style={styles.cardSummary} numberOfLines={2}>
                {scheme.summary}
              </Text>
              <View style={styles.benefitRow}>
                <Ionicons name="sparkles-outline" size={16} color="#1b6b43" />
                <Text style={styles.benefitText} numberOfLines={2}>
                  {scheme.benefit}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}

        <Text style={styles.sourceNote}>
          Information curated from official Government of India scheme portals.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f5faf5" },
  content: { padding: 20, paddingBottom: 40 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headingCopy: { flex: 1 },
  eyebrow: {
    color: "#6c8b76",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  title: { color: "#153d28", fontSize: 29, fontWeight: "900", marginTop: 5 },
  headerIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "#e7f4e9",
    alignItems: "center",
    justifyContent: "center",
  },
  subtitle: {
    color: "#607b69",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 16,
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "#fff8e6",
    borderColor: "#f0dfb4",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  noticeText: { flex: 1, color: "#765b2b", fontSize: 12, lineHeight: 18 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#dcebdd",
    marginBottom: 14,
    overflow: "hidden",
  },
  cardImage: { width: "100%", height: 132, backgroundColor: "#e7f4e9" },
  cardBody: { padding: 14 },
  cardTopline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  shortName: {
    color: "#1b6b43",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  cardTitle: {
    color: "#153d28",
    fontSize: 18,
    fontWeight: "900",
    marginTop: 5,
  },
  cardSummary: { color: "#607b69", fontSize: 13, lineHeight: 19, marginTop: 5 },
  benefitRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#edf3ed",
  },
  benefitText: { flex: 1, color: "#356848", fontSize: 12, lineHeight: 17 },
  sourceNote: {
    color: "#829489",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 4,
  },
});
