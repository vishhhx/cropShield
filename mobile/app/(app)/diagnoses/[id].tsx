import { useAuth } from "@clerk/expo";
import axios from "axios";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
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

type Session = {
  status: string;
  selectedCrop?: string;
  createdAt?: string;
  finalPrediction?: { predicted_class?: string; confidence?: number } | null;
  finalAnalysis?: {
    diagnosis_name?: string;
    urgency?: string;
    summary?: string;
    symptoms?: string[];
    why_it_happened?: { cause: string; relevance: string }[];
    treatment_steps?: {
      step: number;
      title: string;
      instruction: string;
      timing?: string;
    }[];
    prevention?: string[];
    when_to_get_help?: string;
    generated_image?: { url?: string };
  } | null;
};

export default function SavedDiagnosisDetail() {
  const { userId } = useAuth();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId || !id) return;
    void axios
      .get(`${NODE_SERVER_URL}/api/diagnosis-sessions/${id}`, {
        headers: { "x-user-id": userId },
      })
      .then((response) => setSession(response.data?.session ?? null))
      .finally(() => setLoading(false));
  }, [id, userId]);

  const analysis = session?.finalAnalysis;
  const prediction = session?.finalPrediction;

  return (
    <SafeAreaView style={styles.page}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topbar}>
          <TouchableOpacity style={styles.back} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color="#153d28" />
          </TouchableOpacity>
          <Text style={styles.topbarTitle}>Saved diagnosis</Text>
          <View style={styles.backPlaceholder} />
        </View>

        {loading ? (
          <ActivityIndicator color="#1b6b43" style={styles.loader} />
        ) : session ? (
          <>
            <View style={styles.hero}>
              <View style={styles.heroIcon}>
                <Ionicons name="leaf" size={25} color="#fff" />
              </View>
              <View style={styles.heroCopy}>
                <Text style={styles.eyebrow}>DIAGNOSIS READY</Text>
                <Text style={styles.title}>
                  {analysis?.diagnosis_name ??
                    prediction?.predicted_class ??
                    "Saved scan"}
                </Text>
                <Text style={styles.meta}>
                  {session.selectedCrop || "Crop scan"}
                  {prediction?.confidence != null
                    ? ` · ${Math.round(prediction.confidence * 100)}% visual match`
                    : ""}
                </Text>
              </View>
              <Ionicons name="checkmark-circle" size={24} color="#1b6b43" />
            </View>

            {analysis?.generated_image?.url ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Marked photo</Text>
                <Image
                  source={{ uri: analysis.generated_image.url }}
                  style={styles.generatedImage}
                />
                <Text style={styles.caption}>
                  Symptoms marked on the uploaded leaf photo.
                </Text>
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Summary</Text>
              <Text style={styles.body}>
                {analysis?.summary ?? "No summary was saved."}
              </Text>
            </View>

            {analysis?.why_it_happened?.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Why it may be happening</Text>
                {analysis.why_it_happened.map((item) => (
                  <View key={item.cause} style={styles.item}>
                    <Text style={styles.itemTitle}>{item.cause}</Text>
                    <Text style={styles.body}>{item.relevance}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {analysis?.symptoms?.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Symptoms</Text>
                {analysis.symptoms.map((symptom) => (
                  <Text key={symptom} style={styles.bullet}>
                    • {symptom}
                  </Text>
                ))}
              </View>
            ) : null}

            {analysis?.treatment_steps?.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Treatment actions</Text>
                {analysis.treatment_steps.map((step) => (
                  <View key={step.step} style={styles.item}>
                    <Text style={styles.itemTitle}>
                      {step.step}. {step.title}
                    </Text>
                    <Text style={styles.body}>{step.instruction}</Text>
                    {step.timing ? (
                      <Text style={styles.timing}>{step.timing}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}

            {analysis?.prevention?.length ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Prevention</Text>
                {analysis.prevention.map((item) => (
                  <Text key={item} style={styles.bullet}>
                    • {item}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.body}>
              This saved diagnosis could not be loaded.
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
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#e7f4e9",
    alignItems: "center",
    justifyContent: "center",
  },
  backPlaceholder: { width: 40 },
  topbarTitle: { color: "#153d28", fontSize: 17, fontWeight: "900" },
  loader: { marginTop: 40 },
  hero: {
    backgroundColor: "#fff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#dcebdd",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: "#1b6b43",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: { flex: 1 },
  eyebrow: {
    color: "#6c8b76",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
  },
  title: { color: "#153d28", fontSize: 21, fontWeight: "900", marginTop: 3 },
  meta: { color: "#6f8275", fontSize: 12, marginTop: 4 },
  section: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#dcebdd",
    padding: 16,
    marginBottom: 12,
  },
  sectionTitle: {
    color: "#153d28",
    fontSize: 17,
    fontWeight: "900",
    marginBottom: 10,
  },
  generatedImage: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: "#e3ebe4",
  },
  caption: { color: "#6f8275", fontSize: 12, marginTop: 7 },
  body: { color: "#536d5c", fontSize: 14, lineHeight: 21 },
  item: {
    borderTopWidth: 1,
    borderTopColor: "#e5efe6",
    paddingTop: 10,
    marginTop: 10,
  },
  itemTitle: {
    color: "#1b6b43",
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 3,
  },
  bullet: { color: "#536d5c", fontSize: 14, lineHeight: 22 },
  timing: { color: "#398257", fontSize: 12, fontWeight: "800", marginTop: 5 },
  empty: { backgroundColor: "#fff", borderRadius: 16, padding: 25 },
});
