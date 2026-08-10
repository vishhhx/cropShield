import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export type PredictionEntry = {
  rank: number;
  class_index: number;
  class_name: string;
  score: number;
};

export type PredictionResult = {
  image_path: string;
  predicted_index: number;
  predicted_class: string;
  confidence: number;
  top_predictions: PredictionEntry[];
};

interface PredictionCardProps {
  prediction: PredictionResult;
}

export default function PredictionCard({ prediction }: PredictionCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.badge}>
          <Ionicons name="leaf" size={18} color="#ffffff" />
        </View>
        <Text style={styles.title}>Detected disease</Text>
      </View>

      <View style={styles.resultRow}>
        <Text style={styles.resultLabel}>Top result</Text>
        <Text style={styles.resultValue}>{prediction.predicted_class}</Text>
      </View>

      <View style={styles.resultRow}>
        <Text style={styles.resultLabel}>Confidence</Text>
        <Text style={styles.resultValue}>
          {(prediction.confidence * 100).toFixed(1)}%
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Top predictions</Text>
      {prediction.top_predictions.map((item) => (
        <View key={item.rank} style={styles.predictionRow}>
          <View style={styles.predictionRank}>
            <Text style={styles.rankText}>{item.rank}</Text>
          </View>
          <View style={styles.predictionMeta}>
            <Text style={styles.predictionName}>{item.class_name}</Text>
            <Text style={styles.predictionScore}>
              {(item.score * 100).toFixed(1)}%
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "#d8e8db",
    shadowColor: "#2e7d32",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#4caf50",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  title: {
    color: "#1b2e1b",
    fontSize: 18,
    fontWeight: "800",
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  resultLabel: {
    color: "#6a9f6d",
    fontSize: 13,
    fontWeight: "600",
  },
  resultValue: {
    color: "#1b2e1b",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "right",
    maxWidth: "70%",
  },
  sectionTitle: {
    marginTop: 18,
    marginBottom: 12,
    color: "#3d6b41",
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  predictionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#edf5ed",
  },
  predictionRank: {
    width: 30,
    height: 30,
    borderRadius: 16,
    backgroundColor: "#e8f5e9",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  rankText: {
    color: "#4caf50",
    fontWeight: "800",
  },
  predictionMeta: {
    flex: 1,
  },
  predictionName: {
    color: "#1b2e1b",
    fontSize: 14,
    fontWeight: "700",
  },
  predictionScore: {
    color: "#6a9f6d",
    fontSize: 12,
    marginTop: 2,
  },
});
