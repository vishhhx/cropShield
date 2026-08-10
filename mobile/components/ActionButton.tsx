import React from "react";
import { Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

interface ActionButtonProps {
  iconName: IoniconName;
  label: string;
  type?: "primary" | "ghost";
  onPress: () => void;
  disabled?: boolean;
}

export default function ActionButton({
  iconName,
  label,
  type = "primary",
  onPress,
  disabled = false,
}: ActionButtonProps) {
  const buttonStyle = [
    styles.button,
    type === "ghost" ? styles.ghostButton : styles.primaryButton,
    disabled && styles.disabled,
  ];
  const textStyle = [
    styles.label,
    type === "ghost" ? styles.ghostLabel : styles.primaryLabel,
  ];

  return (
    <TouchableOpacity
      style={buttonStyle}
      onPress={onPress}
      activeOpacity={0.8}
      disabled={disabled}
    >
      <Ionicons
        name={iconName}
        size={18}
        color={type === "ghost" ? "#4caf50" : "#0a1a0f"}
        style={styles.icon}
      />
      <Text style={textStyle}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    minWidth: 160,
  },
  primaryButton: {
    backgroundColor: "#2e7d32",
  },
  ghostButton: {
    backgroundColor: "#e8f5e9",
    borderWidth: 1.5,
    borderColor: "#a5d6a7",
  },
  label: {
    fontSize: 15,
    fontWeight: "700",
  },
  primaryLabel: {
    color: "#ffffff",
  },
  ghostLabel: {
    color: "#2e7d32",
  },
  icon: {
    marginRight: 8,
  },
  disabled: {
    opacity: 0.65,
  },
});
