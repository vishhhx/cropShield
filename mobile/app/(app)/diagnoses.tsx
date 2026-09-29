import { useAuth } from "@clerk/expo";
import axios from "axios";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

const NODE_SERVER_URL =
  process.env.EXPO_PUBLIC_NODE_SERVER_URL ?? "http://192.168.31.143:3000";

type SavedDiagnosis = {
  id: string;
  status: string;
  selectedCrop?: string;
  createdAt?: string;
  finalPrediction?: { predicted_class?: string; confidence?: number } | null;
  finalAnalysis?: {
    diagnosis_name?: string;
    summary?: string;
    urgency?: string;
    symptoms?: string[];
    treatment_steps?: { step: number; title: string; instruction: string }[];
    generated_image?: { url?: string };
  } | null;
};

export default function DiagnosesScreen() {
  const { userId } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<SavedDiagnosis[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const response = await axios.get(
        `${NODE_SERVER_URL}/api/diagnosis-sessions`,
        {
          headers: { "x-user-id": userId },
        },
      );
      setItems(response.data?.sessions ?? []);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR RECORDS</Text>
            <Text style={styles.title}>Saved diagnoses</Text>
          </View>
          <TouchableOpacity style={styles.refresh} onPress={() => void load()}>
            <Ionicons name="refresh-outline" size={20} color="#1b6b43" />
          </TouchableOpacity>
        </View>
        <Text style={styles.subtitle}>
          Open a saved scan to review its symptoms, treatment, and visual
          explanation.
        </Text>

        {loading ? (
          <ActivityIndicator color="#1b6b43" style={styles.loader} />
        ) : items.length ? (
          items.map((item) => {
            const analysis = item.finalAnalysis;
            return (
              <View key={item.id} style={styles.card}>
                <TouchableOpacity
                  style={styles.cardHeader}
                  onPress={() =>
                    router.push({
                      pathname: "/(app)/diagnoses/[id]",
                      params: { id: item.id },
                    })
                  }
                >
                  <View style={styles.iconBox}>
                    <Ionicons name="leaf" size={20} color="#1b6b43" />
                  </View>
                  <View style={styles.cardMain}>
                    <Text style={styles.diagnosisName}>
                      {analysis?.diagnosis_name ??
                        item.finalPrediction?.predicted_class ??
                        "Scan in progress"}
                    </Text>
                    <Text style={styles.meta}>
                      {item.selectedCrop || "Crop scan"} ·{" "}
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString()
                        : "Saved scan"}
                    </Text>
                  </View>
                  <View style={styles.statusBox}>
                    <Ionicons
                      name={
                        item.status === "complete"
                          ? "checkmark-circle"
                          : "time-outline"
                      }
                      size={21}
                      color={item.status === "complete" ? "#1b6b43" : "#a46b12"}
                    />
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color="#7a9682"
                    />
                  </View>
                </TouchableOpacity>
              </View>
            );
          })
        ) : (
          <View style={styles.empty}>
            <Ionicons name="leaf-outline" size={34} color="#8eab98" />
            <Text style={styles.emptyTitle}>No saved diagnoses yet</Text>
            <Text style={styles.body}>
              Completed scans will appear here automatically.
            </Text>
          </View>
        )}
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
  eyebrow: {
    color: "#6c8b76",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  title: { color: "#153d28", fontSize: 29, fontWeight: "900", marginTop: 5 },
  subtitle: {
    color: "#607b69",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 20,
  },
  refresh: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#e7f4e9",
    alignItems: "center",
    justifyContent: "center",
  },
  loader: { marginTop: 40 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#dcebdd",
    marginBottom: 12,
    overflow: "hidden",
  },
  cardHeader: {
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#e8f5ea",
    alignItems: "center",
    justifyContent: "center",
  },
  cardMain: { flex: 1 },
  diagnosisName: { color: "#153d28", fontSize: 16, fontWeight: "900" },
  meta: { color: "#6f8275", fontSize: 12, marginTop: 4 },
  statusBox: { alignItems: "center", gap: 5 },
  empty: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 32,
    marginTop: 14,
  },
  emptyTitle: {
    color: "#153d28",
    fontSize: 17,
    fontWeight: "900",
    marginTop: 10,
    marginBottom: 4,
  },
});
