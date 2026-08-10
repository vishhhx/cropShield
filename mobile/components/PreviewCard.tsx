import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import ActionButton from "./ActionButton";

type PreviewCardProps = {
  photoUri: string;
  onUpload: () => void;
  onRetake: () => void;
};

export default function PreviewCard({
  photoUri,
  onUpload,
  onRetake,
}: PreviewCardProps) {
  return (
    <View style={styles.container}>
      <Image
        source={{ uri: photoUri }}
        style={styles.image}
        resizeMode="cover"
      />
      <View style={styles.overlay}>
        <Text style={styles.title}>Ready to scan?</Text>
        <Text style={styles.subtitle}>
          Upload this photo to detect plant diseases instantly.
        </Text>
        <ActionButton
          iconName="cloud-upload-outline"
          label="Upload & Detect"
          onPress={onUpload}
        />
        <ActionButton
          type="ghost"
          iconName="camera-reverse-outline"
          label="Retake Photo"
          onPress={onRetake}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  image: {
    ...StyleSheet.absoluteFillObject,
  },
  overlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(247,253,247,0.98)",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1.5,
    borderTopColor: "#c8e6c9",
    padding: 28,
    alignItems: "center",
  },
  title: {
    color: "#1b2e1b",
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 8,
  },
  subtitle: {
    color: "#3d6b41",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
});
