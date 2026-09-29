import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import axios from "axios";
import { SafeAreaView } from "react-native-safe-area-context";

const NODE_SERVER_URL =
  process.env.EXPO_PUBLIC_NODE_SERVER_URL ?? "http://192.168.31.143:3000";
type Stage = "camera" | "review" | "analyzing" | "result";
type Field = {
  _id?: string;
  fieldName: string;
  crop?: string;
  area?: number;
  growthStage?: string;
};
type Diagnosis = {
  diagnosis_name: string;
  urgency: "monitor" | "act_soon" | "urgent";
  summary: string;
  why_it_happened: { cause: string; relevance: string }[];
  symptoms: string[];
  more_info: string;
  treatment_steps: {
    step: number;
    title: string;
    instruction: string;
    timing: string;
  }[];
  prevention: string[];
  when_to_get_help: string;
};
type NearbyResource = {
  name: string;
  address: string;
  category?: string;
  map_url?: string;
  distance_km?: number | null;
};
type AnalysisEvent = {
  type: string;
  label: string;
  detail?: string;
  progress?: number;
};
type SpeechSound = {
  unloadAsync: () => Promise<void>;
  pauseAsync: () => Promise<void>;
  playAsync: () => Promise<void>;
  getStatusAsync: () => Promise<{ isLoaded: boolean; isPlaying?: boolean }>;
  setOnPlaybackStatusUpdate: (
    callback: (status: { isLoaded: boolean; didJustFinish?: boolean }) => void,
  ) => void;
};
type ResultPayload = {
  prediction?: { predicted_class?: string; confidence?: number };
  weather?: {
    current?: {
      condition?: string;
      humidity?: number | null;
      tempC?: number | null;
    };
  };
  weather_error?: string | null;
  nearby_resources?: { vendors?: NearbyResource[]; error?: string | null };
  similar_photos?: { url: string; label?: string; source?: string }[];
  generated_image?: { url: string; source?: string };
  ai_analysis?:
    | (Diagnosis & {
        similar_photos?: { url: string; label?: string; source?: string }[];
        generated_image?: { url: string; source?: string };
        video_references?: {
          title: string;
          youtube_search_query?: string;
          url?: string;
          thumbnail_url?: string | null;
        }[];
      })
    | null;
  requestId?: string;
};
type SavedDiagnosis = {
  id: string;
  status: string;
  selectedCrop?: string;
  createdAt?: string;
  finalPrediction?: { predicted_class?: string; confidence?: number } | null;
  finalAnalysis?: Diagnosis | null;
};

export default function HomeScreen() {
  const { userId } = useAuth();
  const camera = useRef<CameraView>(null);
  const analysisSocketRef = useRef<WebSocket | null>(null);
  const speechSoundRef = useRef<SpeechSound | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [stage, setStage] = useState<Stage>("camera");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [selectedFieldIndex, setSelectedFieldIndex] = useState<number | null>(
    null,
  );
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [result, setResult] = useState<ResultPayload | null>(null);
  const [diagnosisSessionId, setDiagnosisSessionId] = useState<string | null>(
    null,
  );
  const [diagnosisSessionStatus, setDiagnosisSessionStatus] = useState<
    "collecting" | "needs_expert_review" | null
  >(null);
  const [analysisEvents, setAnalysisEvents] = useState<AnalysisEvent[]>([]);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [loadingMessage, setLoadingMessage] = useState("Preparing analysis");
  const [speakingLabel, setSpeakingLabel] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [savedDiagnoses, setSavedDiagnoses] = useState<SavedDiagnosis[]>([]);

  useEffect(() => {
    void Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    }).catch(() => {});

    return () => {
      analysisSocketRef.current?.close();
      void speechSoundRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  const loadSavedDiagnoses = useCallback(async () => {
    if (!userId) return;
    try {
      const response = await axios.get(
        `${NODE_SERVER_URL}/api/diagnosis-sessions`,
        {
          headers: { "x-user-id": userId },
        },
      );
      setSavedDiagnoses(response.data?.sessions ?? []);
    } catch {
      setSavedDiagnoses([]);
    }
  }, [userId]);

  useEffect(() => {
    if (stage === "camera" || stage === "result") void loadSavedDiagnoses();
  }, [stage, loadSavedDiagnoses]);

  const loadFields = useCallback(async () => {
    if (!userId) return;
    setFieldsLoading(true);
    try {
      const response = await axios.get(`${NODE_SERVER_URL}/api/field-profile`, {
        headers: { "x-user-id": userId },
        params: { userId },
      });
      const saved = response.data?.profile?.fields ?? [];
      setFields(saved);
      if (saved.length === 1) setSelectedFieldIndex(0);
    } catch {
      setFields([]);
    } finally {
      setFieldsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (stage === "review") void loadFields();
  }, [stage, loadFields]);

  const chooseImage = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.85,
    });
    if (!picked.canceled) {
      const uris = picked.assets.map((asset) => asset.uri);
      setPhotoUris(uris);
      setPhotoUri(uris[0] ?? null);
      setStage("review");
    }
  };
  const chooseMoreImages = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 0.85,
    });
    if (!picked.canceled) {
      const additions = picked.assets.map((asset) => asset.uri);
      setPhotoUris((current) => {
        const next = [...current, ...additions].slice(0, 5);
        setPhotoUri(next[0] ?? null);
        return next;
      });
    }
  };
  const addPhoto = () => {
    Alert.alert("Add another photo", "Choose how to add a different angle.", [
      { text: "Camera", onPress: () => setStage("camera") },
      { text: "Gallery", onPress: () => void chooseMoreImages() },
      { text: "Cancel", style: "cancel" },
    ]);
  };
  const capture = async () => {
    const photo = await camera.current?.takePictureAsync({ quality: 0.85 });
    if (photo?.uri) {
      setPhotoUris((current) => [...current, photo.uri]);
      setPhotoUri(photo.uri);
      setStage("review");
    }
  };
  const getCoordinates = async () => {
    try {
      const permissionResult =
        await Location.requestForegroundPermissionsAsync();
      if (permissionResult.status !== "granted") return null;
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return position.coords;
    } catch {
      return null;
    }
  };
  const analyze = async () => {
    if (!photoUris.length || !userId) return;
    if (photoUris.length < 2) {
      Alert.alert(
        "Add another angle",
        "Please upload at least two clear photos from different angles before starting the diagnosis.",
      );
      return;
    }
    if (diagnosisSessionStatus === "needs_expert_review") {
      Alert.alert(
        "Expert review needed",
        "Three guided photo attempts were not enough for a reliable result. This scan has been saved for expert review.",
      );
      return;
    }
    setStage("analyzing");
    setAnalysisEvents([
      {
        type: "upload_received",
        label: "Upload received",
        detail: "Reading the leaf photo and preparing the guide.",
        progress: 5,
      },
    ]);
    setAnalysisProgress(5);
    setLoadingMessage("Reading the uploaded leaf image");
    try {
      const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const wsBase = NODE_SERVER_URL.replace(/^http/, "ws");
      const socket = new WebSocket(
        `${wsBase}/ws?requestId=${encodeURIComponent(requestId)}`,
      );
      analysisSocketRef.current = socket;

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as AnalysisEvent;
          const next = {
            type: payload.type ?? "event",
            label: payload.label ?? "Update",
            detail: payload.detail,
            progress: payload.progress,
          };
          setAnalysisEvents((current) => {
            const key = `${next.type}:${next.label}:${next.detail ?? ""}`;
            const filtered = current.filter(
              (item) =>
                `${item.type}:${item.label}:${item.detail ?? ""}` !== key,
            );
            return [...filtered, next].slice(-8);
          });
          if (typeof next.progress === "number")
            setAnalysisProgress(next.progress);
          setLoadingMessage(next.detail || next.label);
        } catch {
          // Ignore malformed websocket messages.
        }
      };

      socket.onerror = () => {
        setLoadingMessage("Live progress is unavailable, continuing the scan.");
      };

      const coords = await getCoordinates();
      let sessionId = diagnosisSessionId;
      let response: any = null;
      for (let index = 0; index < photoUris.length; index += 1) {
        const currentUri = photoUris[index];
        const filename = currentUri.split("/").pop() ?? `leaf-${index + 1}.jpg`;
        const form = new FormData();
        form.append("file", {
          uri:
            Platform.OS === "ios"
              ? currentUri.replace("file://", "")
              : currentUri,
          name: filename,
          type: filename.toLowerCase().endsWith(".png")
            ? "image/png"
            : "image/jpeg",
        } as unknown as Blob);
        form.append("userId", userId);
        form.append("top_k", "3");
        form.append("requestId", requestId);
        form.append(
          "collectingBatch",
          index < photoUris.length - 1 ? "true" : "false",
        );
        if (sessionId) form.append("diagnosisSessionId", sessionId);
        if (selectedFieldIndex !== null)
          form.append("selectedFieldIndex", String(selectedFieldIndex));
        if (coords) {
          form.append("lat", String(coords.latitude));
          form.append("lon", String(coords.longitude));
        }
        setLoadingMessage(
          `Checking leaf photo ${index + 1} of ${photoUris.length}`,
        );
        response = await axios.post(
          `${NODE_SERVER_URL}/api/upload/predict`,
          form,
          { headers: { "x-user-id": userId }, timeout: 90_000 },
        );
        sessionId = response.data?.session?.id ?? sessionId;
        setDiagnosisSessionId(sessionId);
        if (response.data?.status !== "more_photos_needed") {
          break;
        }
      }
      analysisSocketRef.current?.close();
      analysisSocketRef.current = null;
      setAnalysisProgress(100);
      setLoadingMessage("Analysis complete");
      setResult(response.data);
      setDiagnosisSessionId(response.data?.session?.id ?? sessionId);
      setDiagnosisSessionStatus(response.data?.session?.status ?? "complete");
      setStage("result");
      if (response.data?.status === "more_photos_needed") {
        Alert.alert(
          "Upload another leaf photo",
          response.data.message ?? "Please select at least two clear angles.",
        );
        setStage("review");
      }
    } catch (error: any) {
      analysisSocketRef.current?.close();
      analysisSocketRef.current = null;
      const session = error?.response?.data?.session;
      if (session?.id) setDiagnosisSessionId(session.id);
      if (session?.status) setDiagnosisSessionStatus(session.status);
      const responseStatus = error?.response?.data?.status;
      const serverError = error?.response?.data?.error;
      const serverDetail = error?.response?.data?.detail;
      Alert.alert(
        responseStatus === "needs_expert_review"
          ? "Expert review needed"
          : responseStatus === "confirm_field_crop"
            ? "Check the selected field"
            : responseStatus === "needs_another_leaf_photo"
              ? "Take another leaf photo"
              : responseStatus === "retake_photo" ||
                  responseStatus === "retake_leaf_photo"
                ? "Retake this photo"
                : "Analysis unavailable",
        [serverError, serverDetail].filter(Boolean).join("\n\n") ||
          "Please check your connection and try again.",
      );
      setStage("review");
    }
  };
  const reset = () => {
    analysisSocketRef.current?.close();
    analysisSocketRef.current = null;
    void speechSoundRef.current?.unloadAsync().catch(() => {});
    speechSoundRef.current = null;
    setSpeakingLabel(null);
    setPhotoUri(null);
    setPhotoUris([]);
    setResult(null);
    setDiagnosisSessionId(null);
    setDiagnosisSessionStatus(null);
    setSelectedFieldIndex(null);
    setStage("camera");
  };
  const retakePhoto = () => {
    if (diagnosisSessionStatus === "needs_expert_review") {
      reset();
      return;
    }
    analysisSocketRef.current?.close();
    analysisSocketRef.current = null;
    setPhotoUri(null);
    setPhotoUris([]);
    setStage("camera");
  };

  const speakText = useCallback(
    async (text: string, label: string) => {
      if (!text || !userId) return;
      if (speakingLabel === label && speechSoundRef.current) {
        const status = await speechSoundRef.current.getStatusAsync();
        if (status.isLoaded && status.isPlaying) {
          await speechSoundRef.current.pauseAsync();
          setSpeechPaused(true);
        } else if (status.isLoaded) {
          await speechSoundRef.current.playAsync();
          setSpeechPaused(false);
        }
        return;
      }
      setSpeakingLabel(label);
      setSpeechPaused(false);
      try {
        await speechSoundRef.current?.unloadAsync().catch(() => {});
        const response = await axios.post(
          `${NODE_SERVER_URL}/api/tts`,
          { text, voice: "alloy" },
          { headers: { "x-user-id": userId } },
        );
        const audioUrl = `${NODE_SERVER_URL}${response.data?.audio_url}`;
        const { sound } = await Audio.Sound.createAsync(
          { uri: audioUrl },
          { shouldPlay: true },
        );
        speechSoundRef.current = sound as unknown as SpeechSound;
        sound.setOnPlaybackStatusUpdate(
          (status: { isLoaded: boolean; didJustFinish?: boolean }) => {
            if (status.isLoaded && status.didJustFinish) {
              void sound.unloadAsync().catch(() => {});
              if (speechSoundRef.current === sound) {
                speechSoundRef.current = null;
              }
              setSpeakingLabel(null);
              setSpeechPaused(false);
            }
          },
        );
      } catch (error: any) {
        Alert.alert(
          "Speech unavailable",
          error?.response?.data?.error ?? "Could not generate spoken guidance.",
        );
        setSpeakingLabel(null);
        setSpeechPaused(false);
      }
    },
    [speakingLabel, userId],
  );

  if (!permission?.granted)
    return (
      <SafeAreaView style={styles.permission}>
        <Ionicons name="camera-outline" size={54} color="#1b6b43" />
        <Text style={styles.permissionTitle}>Let CropShield see the leaf</Text>
        <Text style={styles.muted}>
          Camera access helps identify crop problems quickly.
        </Text>
        <TouchableOpacity style={styles.primary} onPress={requestPermission}>
          <Text style={styles.primaryText}>Allow camera</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={chooseImage}>
          <Text style={styles.link}>Choose from gallery instead</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );

  if (stage === "camera")
    return (
      <View style={styles.cameraRoot}>
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
        />
        <SafeAreaView style={styles.cameraContent}>
          <View style={styles.cameraTop}>
            <View>
              <Text style={styles.brand}>CropShield</Text>
              <Text style={styles.cameraSub}>Leaf health check</Text>
            </View>
            <TouchableOpacity style={styles.gallery} onPress={chooseImage}>
              <Ionicons name="images-outline" size={23} color="#fff" />
            </TouchableOpacity>
          </View>
          <View style={styles.guide}>
            <View style={styles.guideCorners} />
            <Text style={styles.guideText}>Fit one crop leaf in the frame</Text>
          </View>
          <View style={styles.captureBar}>
            <Text style={styles.captureHint}>
              Crop leaf only • good light • sharp focus
            </Text>
            <TouchableOpacity style={styles.shutter} onPress={capture}>
              <View style={styles.shutterCore} />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );

  if (stage === "analyzing")
    return (
      <SafeAreaView style={styles.loading}>
        <View style={styles.loadingLeaf}>
          <Ionicons name="leaf" size={54} color="#fff" />
        </View>
        <Text style={styles.loadingTitle}>Checking your crop</Text>
        <Text style={styles.loadingCopy}>{loadingMessage}</Text>
        <View style={styles.loadingTrack}>
          <View
            style={[
              styles.loadingFill,
              { width: `${Math.max(8, analysisProgress)}%` },
            ]}
          />
        </View>
        <View style={styles.progress}>
          {analysisEvents.length ? (
            analysisEvents.map((event, index) => (
              <Progress
                key={`${event.type}-${index}`}
                icon={progressIconForEvent(event.type)}
                text={event.detail || event.label}
                active={index === analysisEvents.length - 1}
              />
            ))
          ) : (
            <>
              <Progress icon="image" text="Reading the leaf photo" />
              <Progress icon="map" text="Adding your field context" />
              <Progress icon="partly-sunny" text="Checking weather risk" />
              <Progress
                icon="sparkles"
                text="Preparing a treatment plan"
                active
              />
            </>
          )}
        </View>
      </SafeAreaView>
    );

  if (stage === "result")
    return (
      <ResultFlowScreen
        result={result}
        photoUri={photoUri!}
        onReset={reset}
        onSpeak={speakText}
        speakingLabel={speakingLabel}
        speechPaused={speechPaused}
      />
    );

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.review}>
        <Text style={styles.eyebrow}>STEP 1 OF 2</Text>
        <Text style={styles.title}>Where did you find it?</Text>
        <Text style={styles.muted}>
          Selecting a field lets the diagnosis account for the crop, growth
          stage, and farm history.
        </Text>
        <Image source={{ uri: photoUri! }} style={styles.preview} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.photoStrip}
        >
          {photoUris.map((uri, index) => (
            <TouchableOpacity
              key={`${uri}-${index}`}
              onPress={() => setPhotoUri(uri)}
            >
              <Image source={{ uri }} style={styles.photoThumbnail} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.addPhoto} onPress={addPhoto}>
            <Ionicons name="add" size={25} color="#1b6b43" />
            <Text style={styles.addPhotoText}>Add angles</Text>
          </TouchableOpacity>
        </ScrollView>
        <Text style={styles.photoCount}>
          {photoUris.length} of 2 minimum photos selected
        </Text>
        <View style={styles.photoRule}>
          <Ionicons name="leaf" size={22} color="#1b6b43" />
          <View style={styles.photoRuleCopy}>
            <Text style={styles.photoRuleTitle}>Crop leaf photos only</Text>
            <Text style={styles.photoRuleText}>
              We check that the image shows a clear crop leaf before starting
              disease analysis. Photos of animals, sky, tools, or unclear
              subjects will be asked to retake.
            </Text>
          </View>
        </View>
        <Text style={styles.sectionTitle}>Choose field</Text>
        {fieldsLoading ? (
          <ActivityIndicator color="#1b6b43" />
        ) : fields.length ? (
          fields.map((field, index) => (
            <TouchableOpacity
              key={field._id ?? index}
              style={[
                styles.fieldCard,
                selectedFieldIndex === index && styles.fieldSelected,
              ]}
              onPress={() => setSelectedFieldIndex(index)}
            >
              <View style={styles.fieldIcon}>
                <Ionicons name="leaf" size={19} color="#1b6b43" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldName}>{field.fieldName}</Text>
                <Text style={styles.fieldMeta}>
                  {[
                    field.crop,
                    field.growthStage,
                    field.area ? `${field.area} acres` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Farm field"}
                </Text>
              </View>
              <Ionicons
                name={
                  selectedFieldIndex === index
                    ? "checkmark-circle"
                    : "ellipse-outline"
                }
                size={24}
                color={selectedFieldIndex === index ? "#1b6b43" : "#b5c7ba"}
              />
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.empty}>
            <Ionicons name="map-outline" size={24} color="#6f8275" />
            <Text style={styles.muted}>
              No saved fields yet. We can still analyze the photo.
            </Text>
          </View>
        )}
        <TouchableOpacity style={styles.primary} onPress={analyze}>
          <Ionicons name="sparkles" size={18} color="#fff" />
          <Text style={styles.primaryText}>Start diagnosis</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondary} onPress={retakePhoto}>
          <Text style={styles.secondaryText}>Retake photo</Text>
        </TouchableOpacity>
        {savedDiagnoses.length ? (
          <View style={styles.savedSection}>
            <Text style={styles.sectionTitle}>Saved diagnoses</Text>
            {savedDiagnoses.slice(0, 5).map((saved) => (
              <View key={saved.id} style={styles.savedCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoTitle}>
                    {saved.finalAnalysis?.diagnosis_name ??
                      saved.finalPrediction?.predicted_class ??
                      "Diagnosis in progress"}
                  </Text>
                  <Text style={styles.infoCopy}>
                    {saved.selectedCrop || "Crop scan"} · {saved.status}
                  </Text>
                  {saved.createdAt ? (
                    <Text style={styles.referenceMeta}>
                      {new Date(saved.createdAt).toLocaleDateString()}
                    </Text>
                  ) : null}
                </View>
                <Ionicons
                  name={
                    saved.status === "complete"
                      ? "checkmark-circle"
                      : "time-outline"
                  }
                  size={22}
                  color={saved.status === "complete" ? "#1b6b43" : "#9a6b15"}
                />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Progress({
  icon,
  text,
  active = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
  active?: boolean;
}) {
  return (
    <View style={styles.progressRow}>
      <Ionicons name={icon} size={18} color={active ? "#1b6b43" : "#8da496"} />
      <Text style={styles.progressText}>{text}</Text>
      {active && <ActivityIndicator size="small" color="#1b6b43" />}
    </View>
  );
}

function progressIconForEvent(type: string): keyof typeof Ionicons.glyphMap {
  if (type.includes("upload")) return "cloud-upload-outline";
  if (type.includes("classif") || type.includes("prediction"))
    return "leaf-outline";
  if (type.includes("field")) return "map-outline";
  if (type.includes("weather")) return "partly-sunny-outline";
  if (type.includes("nearby")) return "location-outline";
  if (type.includes("reference")) return "images-outline";
  if (type.includes("analysis")) return "sparkles-outline";
  return "ellipse-outline";
}

function buildStepNarration(
  stepIndex: number,
  result: ResultPayload | null,
): string {
  const ai = result?.ai_analysis ?? null;
  const weather = result?.weather?.current;
  const nearbyResources = result?.nearby_resources?.vendors ?? [];
  const videos = ai?.video_references ?? [];

  if (stepIndex === 0) {
    return [
      ai?.diagnosis_name
        ? `Diagnosis: ${ai.diagnosis_name}.`
        : "Diagnosis is ready.",
      ai?.summary,
      weather
        ? `Weather is ${weather.condition ?? "available"}${weather.humidity != null ? ` with ${weather.humidity}% humidity` : ""}.`
        : result?.weather_error || "Weather data was not available.",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (stepIndex === 1) {
    return [
      "Possible causes and symptoms.",
      ai?.why_it_happened
        ?.map((item) => `${item.cause}. ${item.relevance}`)
        .join(" "),
      ai?.symptoms?.length
        ? `Symptoms to watch: ${ai.symptoms.join("; ")}.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (stepIndex === 2) {
    return [
      "Treatment actions.",
      ai?.treatment_steps
        ?.map(
          (item) =>
            `${item.step}. ${item.title}. ${item.instruction}. ${item.timing}.`,
        )
        .join(" "),
      ai?.when_to_get_help,
      ai?.prevention?.length ? `Prevention: ${ai.prevention.join("; ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (stepIndex === 3) {
    return [
      "Reference media.",
      result?.similar_photos?.length
        ? `${result.similar_photos.length} reference photos are available.`
        : "No reference photos were returned.",
      videos.length
        ? `Video suggestions include ${videos.map((video) => video.title).join(", ")}.`
        : "No video references were returned.",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return [
    "Nearby help.",
    nearbyResources.length
      ? `${nearbyResources.length} nearby resources were found. ${nearbyResources.map((resource) => `${resource.name}${resource.distance_km != null ? ` about ${resource.distance_km} kilometers away` : ""}`).join(" ")}`
      : result?.nearby_resources?.error ||
        "No nearby resources were available.",
  ]
    .filter(Boolean)
    .join(" ");
}

function ResultFlowScreen({
  result,
  photoUri,
  onReset,
  onSpeak,
  speakingLabel,
  speechPaused,
}: {
  result: ResultPayload | null;
  photoUri: string;
  onReset: () => void;
  onSpeak: (text: string, label: string) => Promise<void>;
  speakingLabel: string | null;
  speechPaused: boolean;
}) {
  const ai = result?.ai_analysis ?? null;
  const prediction = result?.prediction;
  const weather = result?.weather?.current;
  const photos = ai?.similar_photos ?? result?.similar_photos ?? [];
  const videos = ai?.video_references ?? [];
  const nearbyResources = result?.nearby_resources?.vendors ?? [];
  const [stepIndex, setStepIndex] = useState(0);

  const steps = useMemo(
    () => [
      { key: "overview", label: "Diagnosis + weather", title: "Start here" },
      {
        key: "causes",
        label: "Causes + symptoms",
        title: "Why it may be happening",
      },
      {
        key: "treatment",
        label: "Treatment actions",
        title: "What to do next",
      },
      { key: "media", label: "Photos + videos", title: "See examples" },
      { key: "help", label: "Nearby help", title: "Get local support" },
    ],
    [],
  );

  const currentStep = steps[stepIndex];
  const canGoBack = stepIndex > 0;
  const canGoNext = stepIndex < steps.length - 1;
  const narration = useMemo(
    () => buildStepNarration(stepIndex, result),
    [stepIndex, result],
  );

  const goBack = () => setStepIndex((value) => Math.max(0, value - 1));
  const goNext = () =>
    setStepIndex((value) => Math.min(steps.length - 1, value + 1));

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.flow}>
        <View style={styles.resultHero}>
          <Image source={{ uri: photoUri }} style={styles.thumb} />
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>DIAGNOSIS READY</Text>
            <Text style={styles.diagnosis}>
              {ai?.diagnosis_name ??
                prediction?.predicted_class ??
                "Leaf issue detected"}
            </Text>
            <Text style={styles.confidence}>
              {Math.round((prediction?.confidence ?? 0) * 100)}% visual match
            </Text>
          </View>
          <View
            style={[styles.urgency, ai?.urgency === "urgent" && styles.urgent]}
          >
            <Text style={styles.urgencyText}>
              {ai?.urgency?.replace("_", " ") ?? "review"}
            </Text>
          </View>
        </View>

        <View style={styles.stepperCard}>
          <Text style={styles.stepperLabel}>
            STEP {stepIndex + 1} OF {steps.length}
          </Text>
          <Text style={styles.stepperTitle}>{currentStep.title}</Text>
          <Text style={styles.stepperCopy}>{currentStep.label}</Text>
          <View style={styles.stepDots}>
            {steps.map((step, index) => (
              <View
                key={step.key}
                style={[
                  styles.stepDot,
                  index === stepIndex && styles.stepDotActive,
                  index < stepIndex && styles.stepDotDone,
                ]}
              />
            ))}
          </View>
        </View>

        {stepIndex === 0 && (
          <View style={styles.sectionCard}>
            <SectionHeading
              icon="partly-sunny-outline"
              title="Diagnosis + weather"
              onSpeak={() => onSpeak(narration, currentStep.title)}
              speaking={speakingLabel === currentStep.title && !speechPaused}
              paused={speakingLabel === currentStep.title && speechPaused}
            />
            <Text style={styles.summary}>
              {ai?.summary ??
                "The classifier finished, but the AI explanation is unavailable on the server right now."}
            </Text>
            {weather ? (
              <View style={styles.weatherCard}>
                <Ionicons name="partly-sunny" size={29} color="#d98d16" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoTitle}>Live field weather</Text>
                  <Text style={styles.infoCopy}>
                    {weather.condition ?? "Current conditions"}
                    {weather.humidity != null
                      ? ` · ${weather.humidity}% humidity`
                      : ""}
                  </Text>
                </View>
                <Text style={styles.weatherTemp}>
                  {weather.tempC != null
                    ? `${Math.round(weather.tempC)}°`
                    : "—"}
                </Text>
              </View>
            ) : (
              <View style={styles.weatherUnavailable}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={20}
                  color="#8b5d16"
                />
                <Text style={styles.weatherUnavailableText}>
                  {result?.weather_error ??
                    "Live weather was not available. Allow location permission and try again."}
                </Text>
              </View>
            )}
          </View>
        )}

        {stepIndex === 1 && (
          <View style={styles.sectionCard}>
            <SectionHeading
              icon="alert-circle-outline"
              title="Causes + symptoms"
              onSpeak={() => onSpeak(narration, currentStep.title)}
              speaking={speakingLabel === currentStep.title && !speechPaused}
              paused={speakingLabel === currentStep.title && speechPaused}
            />
            {ai ? (
              <>
                {ai.why_it_happened.map((item, index) => (
                  <View key={`${item.cause}-${index}`} style={styles.infoItem}>
                    <Text style={styles.infoTitle}>{item.cause}</Text>
                    <Text style={styles.infoCopy}>{item.relevance}</Text>
                  </View>
                ))}
                <View style={styles.spacer} />
                {ai.symptoms.map((item, index) => (
                  <Text key={`${item}-${index}`} style={styles.bullet}>
                    • {item}
                  </Text>
                ))}
              </>
            ) : (
              <Text style={styles.infoCopy}>
                No AI explanation was returned for this scan.
              </Text>
            )}
          </View>
        )}

        {stepIndex === 2 && (
          <View style={styles.sectionCard}>
            <SectionHeading
              icon="medkit-outline"
              title="Treatment actions"
              onSpeak={() => onSpeak(narration, currentStep.title)}
              speaking={speakingLabel === currentStep.title && !speechPaused}
              paused={speakingLabel === currentStep.title && speechPaused}
            />
            {ai ? (
              <>
                {ai.treatment_steps.map((item) => (
                  <View key={item.step} style={styles.stepRow}>
                    <View style={styles.stepNo}>
                      <Text style={styles.stepNoText}>{item.step}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.infoTitle}>{item.title}</Text>
                      <Text style={styles.infoCopy}>{item.instruction}</Text>
                      <Text style={styles.timing}>{item.timing}</Text>
                    </View>
                  </View>
                ))}
                <View style={styles.help}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={20}
                    color="#9a5b08"
                  />
                  <Text style={styles.helpText}>{ai.when_to_get_help}</Text>
                </View>
                <Text style={styles.sectionSubhead}>Prevent next time</Text>
                {ai.prevention.map((item, index) => (
                  <Text key={`${item}-${index}`} style={styles.bullet}>
                    • {item}
                  </Text>
                ))}
              </>
            ) : (
              <Text style={styles.infoCopy}>
                Treatment guidance is unavailable for this scan.
              </Text>
            )}
          </View>
        )}

        {stepIndex === 3 && (
          <View style={styles.sectionCard}>
            <SectionHeading
              icon="images-outline"
              title="Reference photos + videos"
              onSpeak={() => onSpeak(narration, currentStep.title)}
              speaking={speakingLabel === currentStep.title && !speechPaused}
              paused={speakingLabel === currentStep.title && speechPaused}
            />
            <Text style={styles.infoCopy}>
              Use these visuals to compare the disease pattern with your leaf.
            </Text>
            {ai?.generated_image?.url ? (
              <View style={styles.generatedImageCard}>
                <Text style={styles.sectionSubhead}>
                  OpenAI symptom explanation
                </Text>
                <Image
                  source={{ uri: ai.generated_image.url }}
                  style={styles.generatedImage}
                />
                <Text style={styles.referenceMeta}>
                  Educational illustration generated from the confirmed result
                </Text>
              </View>
            ) : null}
            <Text style={styles.sectionSubhead}>Similar reference photos</Text>
            {photos.length ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalRow}
              >
                {photos.map((photo, index) => (
                  <TouchableOpacity
                    key={`${photo.url}-${index}`}
                    style={styles.mediaCard}
                    onPress={() => Linking.openURL(photo.url)}
                  >
                    <Image
                      source={{ uri: photo.url }}
                      style={styles.reference}
                    />
                    <Text style={styles.referenceLabel}>
                      {photo.label ?? "View example"}
                    </Text>
                    <Text style={styles.referenceMeta}>
                      {photo.source ?? "Reference collection"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.infoCopy}>
                No matching reference photos available.
              </Text>
            )}

            <Text style={styles.sectionSubhead}>Learning videos</Text>
            {videos.length ? (
              videos.map((video, index) => (
                <TouchableOpacity
                  key={`${video.title}-${index}`}
                  style={styles.videoCard}
                  onPress={() => video.url && Linking.openURL(video.url)}
                >
                  {video.thumbnail_url ? (
                    <Image
                      source={{ uri: video.thumbnail_url }}
                      style={styles.videoThumb}
                    />
                  ) : (
                    <View style={styles.videoThumbFallback}>
                      <Ionicons
                        name="play-circle-outline"
                        size={30}
                        color="#1b6b43"
                      />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoTitle}>{video.title}</Text>
                    <Text style={styles.infoCopy}>
                      {video.youtube_search_query ?? "Open the video reference"}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            ) : (
              <Text style={styles.infoCopy}>
                No video references were returned for this scan.
              </Text>
            )}
          </View>
        )}

        {stepIndex === 4 && (
          <View style={styles.sectionCard}>
            <SectionHeading
              icon="location-outline"
              title="Nearby help"
              onSpeak={() => onSpeak(narration, currentStep.title)}
              speaking={speakingLabel === currentStep.title && !speechPaused}
              paused={speakingLabel === currentStep.title && speechPaused}
            />
            {nearbyResources.length ? (
              nearbyResources.map((resource, index) => (
                <TouchableOpacity
                  key={`${resource.name}-${index}`}
                  style={styles.helpCard}
                  onPress={() =>
                    resource.map_url && Linking.openURL(resource.map_url)
                  }
                >
                  <View style={styles.helpBadge}>
                    <Ionicons name="leaf" size={16} color="#1b6b43" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.infoTitle}>{resource.name}</Text>
                    <Text style={styles.infoCopy}>{resource.address}</Text>
                    <Text style={styles.referenceMeta}>
                      {[
                        resource.category,
                        resource.distance_km != null
                          ? `${resource.distance_km} km away`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Agriculture resource"}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            ) : (
              <View style={styles.notice}>
                <Ionicons
                  name="information-circle-outline"
                  size={24}
                  color="#1b6b43"
                />
                <Text style={styles.infoCopy}>
                  {result?.nearby_resources?.error ??
                    "Nearby help could not be loaded for this scan."}
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.navigationBar}>
          <TouchableOpacity
            style={[styles.navButton, !canGoBack && styles.navButtonDisabled]}
            onPress={goBack}
            disabled={!canGoBack}
          >
            <Ionicons
              name="chevron-back"
              size={18}
              color={canGoBack ? "#1b6b43" : "#95ab9c"}
            />
            <Text
              style={[
                styles.navButtonText,
                !canGoBack && styles.navButtonTextDisabled,
              ]}
            >
              Back
            </Text>
          </TouchableOpacity>

          {canGoNext ? (
            <TouchableOpacity style={styles.primary} onPress={goNext}>
              <Text style={styles.primaryText}>Continue</Text>
              <Ionicons name="chevron-forward" size={18} color="#fff" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.primary} onPress={onReset}>
              <Ionicons name="camera" size={18} color="#fff" />
              <Text style={styles.primaryText}>Scan another leaf</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionHeading({
  icon,
  title,
  onSpeak,
  speaking = false,
  paused = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  onSpeak?: () => void;
  speaking?: boolean;
  paused?: boolean;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleWrap}>
        <Ionicons name={icon} size={20} color="#1b6b43" />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {onSpeak ? (
        <TouchableOpacity style={styles.speakButton} onPress={onSpeak}>
          <Ionicons
            name={speaking ? "volume-high" : paused ? "play" : "mic-outline"}
            size={16}
            color="#1b6b43"
          />
          <Text style={styles.speakButtonText}>
            {speaking ? "Pause" : paused ? "Resume" : "Speak"}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f5faf5" },
  permission: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
    gap: 16,
    backgroundColor: "#f5faf5",
  },
  permissionTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#153d28",
    textAlign: "center",
  },
  muted: { fontSize: 14, lineHeight: 21, color: "#6f8275" },
  link: { color: "#1b6b43", fontWeight: "700", padding: 10 },
  primary: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: "#1b6b43",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 9,
    paddingHorizontal: 22,
    marginTop: 20,
  },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  secondary: { alignItems: "center", padding: 16 },
  secondaryText: { color: "#1b6b43", fontWeight: "800" },
  cameraRoot: { flex: 1, backgroundColor: "#000" },
  cameraContent: { flex: 1, justifyContent: "space-between", padding: 20 },
  cameraTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: { color: "#fff", fontSize: 24, fontWeight: "900" },
  cameraSub: { color: "#d8ecdc", fontSize: 13 },
  gallery: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(0,0,0,.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  guide: { alignItems: "center" },
  guideCorners: {
    width: 250,
    height: 250,
    borderWidth: 3,
    borderColor: "#a9e8b9",
    borderRadius: 24,
  },
  guideText: {
    color: "#fff",
    fontWeight: "700",
    marginTop: 14,
    textShadowColor: "#000",
    textShadowRadius: 4,
  },
  captureBar: { alignItems: "center", gap: 16 },
  captureHint: { color: "#e6f3e8", fontSize: 13 },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 5,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterCore: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#f8fff8",
  },
  review: { padding: 22, paddingBottom: 44 },
  flow: { padding: 18, paddingBottom: 42 },
  eyebrow: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.4,
    color: "#38855b",
    textTransform: "uppercase",
  },
  title: {
    fontSize: 29,
    fontWeight: "900",
    color: "#153d28",
    marginTop: 6,
    marginBottom: 8,
  },
  preview: { width: "100%", height: 210, borderRadius: 20, marginVertical: 22 },
  photoRule: {
    backgroundColor: "#e9f7ec",
    borderRadius: 16,
    padding: 14,
    marginTop: -8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#cce8d2",
    flexDirection: "row",
    gap: 11,
  },
  photoRuleCopy: { flex: 1 },
  photoRuleTitle: { fontSize: 14, fontWeight: "900", color: "#153d28" },
  photoRuleText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#487154",
    marginTop: 3,
  },
  photoStrip: { gap: 10, paddingVertical: 10 },
  photoThumbnail: {
    width: 72,
    height: 58,
    borderRadius: 10,
    backgroundColor: "#e3ebe4",
  },
  addPhoto: {
    width: 92,
    height: 58,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#b9d8c0",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoText: { fontSize: 11, fontWeight: "800", color: "#1b6b43" },
  photoCount: { fontSize: 12, color: "#6f8275", marginBottom: 12 },
  savedSection: { marginTop: 24, gap: 10 },
  savedCard: {
    backgroundColor: "#f5faf5",
    borderRadius: 14,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#dcebdd",
  },
  sectionTitle: { fontSize: 18, fontWeight: "900", color: "#153d28" },
  sectionSubhead: {
    fontSize: 15,
    fontWeight: "900",
    color: "#153d28",
    marginTop: 14,
    marginBottom: 10,
  },
  fieldCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#e1ece2",
  },
  fieldSelected: { borderColor: "#1b6b43", backgroundColor: "#effaf1" },
  fieldIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e0f3e5",
  },
  fieldName: { fontSize: 16, fontWeight: "800", color: "#153d28" },
  fieldMeta: { fontSize: 13, color: "#6f8275", marginTop: 2 },
  empty: {
    padding: 18,
    marginTop: 10,
    backgroundColor: "#fff",
    borderRadius: 16,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 30,
    backgroundColor: "#f5faf5",
  },
  loadingLeaf: {
    width: 106,
    height: 106,
    borderRadius: 53,
    backgroundColor: "#1b6b43",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  loadingTitle: { fontSize: 27, fontWeight: "900", color: "#153d28" },
  loadingCopy: {
    textAlign: "center",
    color: "#6f8275",
    marginTop: 8,
    lineHeight: 21,
  },
  loadingTrack: {
    width: "100%",
    height: 8,
    borderRadius: 999,
    backgroundColor: "#dce9de",
    marginTop: 14,
    overflow: "hidden",
  },
  loadingFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#1b6b43",
  },
  progress: {
    width: "100%",
    marginTop: 30,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    gap: 17,
  },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  progressText: { flex: 1, color: "#325542", fontWeight: "600" },
  resultHero: {
    backgroundColor: "#153d28",
    borderRadius: 22,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  thumb: { width: 72, height: 72, borderRadius: 14 },
  diagnosis: { fontSize: 20, fontWeight: "900", color: "#fff", marginTop: 2 },
  confidence: { color: "#c9e6d0", fontSize: 12, marginTop: 3 },
  urgency: {
    backgroundColor: "#e4f5e8",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignSelf: "flex-start",
  },
  urgent: { backgroundColor: "#ffdda5" },
  urgencyText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#28573a",
    textTransform: "uppercase",
  },
  stepperCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
  },
  stepperLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
    color: "#38855b",
    textTransform: "uppercase",
  },
  stepperTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#153d28",
    marginTop: 4,
  },
  stepperCopy: { fontSize: 14, color: "#6f8275", marginTop: 4 },
  stepDots: { flexDirection: "row", gap: 8, marginTop: 14 },
  stepDot: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: "#dbe8dd",
  },
  stepDotActive: { backgroundColor: "#1b6b43" },
  stepDotDone: { backgroundColor: "#8fbc9b" },
  sectionCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
  },
  weatherCard: {
    backgroundColor: "#fff7e8",
    borderRadius: 18,
    padding: 15,
    marginTop: 12,
    marginBottom: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  weatherTemp: { fontSize: 28, fontWeight: "900", color: "#a96709" },
  weatherUnavailable: {
    backgroundColor: "#fff3da",
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  weatherUnavailableText: {
    flex: 1,
    color: "#70470b",
    lineHeight: 20,
    fontSize: 14,
  },
  summary: {
    fontSize: 16,
    lineHeight: 24,
    color: "#315440",
    marginVertical: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    paddingRight: 12,
  },
  speakButton: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#edf7ef",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  speakButtonText: { fontSize: 12, fontWeight: "800", color: "#1b6b43" },
  infoItem: {
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#edf2ed",
  },
  infoTitle: { fontSize: 15, fontWeight: "800", color: "#153d28" },
  infoCopy: { fontSize: 14, lineHeight: 20, color: "#557061", marginTop: 3 },
  bullet: { fontSize: 14, lineHeight: 22, color: "#395947", marginBottom: 3 },
  stepRow: {
    flexDirection: "row",
    gap: 11,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#edf2ed",
  },
  stepNo: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#1b6b43",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNoText: { color: "#fff", fontWeight: "900" },
  timing: { fontSize: 12, fontWeight: "800", color: "#398257", marginTop: 5 },
  help: {
    backgroundColor: "#fff3da",
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  helpText: { flex: 1, color: "#70470b", lineHeight: 20, fontSize: 14 },
  notice: {
    backgroundColor: "#e8f5eb",
    borderRadius: 16,
    padding: 15,
    flexDirection: "row",
    gap: 10,
    marginVertical: 18,
  },
  generatedImageCard: {
    backgroundColor: "#f5faf5",
    borderRadius: 16,
    padding: 12,
    marginTop: 8,
  },
  generatedImage: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: "#e3ebe4",
  },
  horizontalRow: { gap: 12 },
  mediaCard: { width: 150 },
  reference: {
    width: 150,
    height: 108,
    borderRadius: 12,
    backgroundColor: "#e3ebe4",
  },
  referenceLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1b6b43",
    marginTop: 5,
  },
  referenceMeta: { fontSize: 11, color: "#6f8275", marginTop: 2 },
  videoCard: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: "#f5faf5",
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  videoThumb: {
    width: 108,
    height: 72,
    borderRadius: 12,
    backgroundColor: "#e0f3e5",
  },
  videoThumbFallback: {
    width: 108,
    height: 72,
    borderRadius: 12,
    backgroundColor: "#e0f3e5",
    alignItems: "center",
    justifyContent: "center",
  },
  helpCard: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: "#f5faf5",
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
  },
  helpBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#e0f3e5",
    alignItems: "center",
    justifyContent: "center",
  },
  distanceBadge: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#edf7ef",
  },
  distanceBadgeText: { fontSize: 11, fontWeight: "800", color: "#1b6b43" },
  navigationBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 16,
    marginBottom: 12,
  },
  navButton: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#d9e6db",
  },
  navButtonDisabled: { opacity: 0.65 },
  navButtonText: { fontSize: 16, fontWeight: "800", color: "#1b6b43" },
  navButtonTextDisabled: { color: "#95ab9c" },
  spacer: { height: 10 },
});
