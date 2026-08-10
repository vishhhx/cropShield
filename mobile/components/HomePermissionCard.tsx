import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ActionButton from "./ActionButton";

interface HomePermissionCardProps {
  onAllowCamera: () => void;
  onPickFromGallery: () => void;
}

export default function HomePermissionCard({
  onAllowCamera,
  onPickFromGallery,
}: HomePermissionCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.iconWrapper}>
        <Ionicons name="camera" size={48} color="#4caf50" />
      </View>
      <Text style={styles.title}>Camera Access</Text>
      <Text style={styles.body}>
        CropShield needs your camera to scan crop leaves for disease detection.
        Your photos are only uploaded when you press the scan button.
      </Text>
      <ActionButton
        iconName="camera"
        label="Allow Camera"
        onPress={onAllowCamera}
      />
      <ActionButton
        type="ghost"
        iconName="images-outline"
        label="Choose from Gallery"
        onPress={onPickFromGallery}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#c8e6c9",
    padding: 32,
    alignItems: "center",
    shadowColor: "#2e7d32",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  iconWrapper: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: "#e8f5e9",
    borderWidth: 2,
    borderColor: "#a5d6a7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: {
    color: "#1b2e1b",
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 14,
    letterSpacing: -0.3,
    textAlign: "center",
  },
  body: {
    color: "#3d6b41",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 28,
  },
});
