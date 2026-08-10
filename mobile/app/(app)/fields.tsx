import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth, useUser } from "@clerk/expo";
import axios from "axios";
import * as Location from "expo-location";
import { SafeAreaView } from "react-native-safe-area-context";

const NODE_SERVER_URL =
  process.env.EXPO_PUBLIC_NODE_SERVER_URL ?? "http://192.168.31.143:3000";

type ViewMode = "list" | "add" | "farmInfo";

type WeatherForecastItem = {
  date?: string;
  condition?: string;
  highTempC?: number | null;
  lowTempC?: number | null;
};

type WeatherData = {
  locationLabel?: string;
  current?: {
    tempC?: number | null;
    condition?: string;
    humidity?: number | null;
    windKph?: number | null;
  };
  forecast?: WeatherForecastItem[];
};

type FieldDraft = {
  fieldName: string;
  area: string;
  crop: string;
  variety: string;
  sowingDate: string;
  expectedHarvestDate: string;
  growthStage: string;
  irrigationMethod: string;
  irrigationFrequency: string;
  waterSource: string;
  previousCrop: string;
  fertilizer: string;
  pesticides: string;
  diseaseHistory: string;
};

const irrigationOptions = [
  "Rain-fed",
  "Borewell",
  "Well",
  "Canal",
  "Drip",
  "Sprinkler",
];

const waterOptions = ["Low", "Medium", "High"];
const soilOptions = [
  "Black soil",
  "Red soil",
  "Sandy",
  "Loamy",
  "Clay",
  "Laterite",
  "I don't know",
];

const cropOptions = [
  "Rice",
  "Wheat",
  "Maize",
  "Tomato",
  "Chilli",
  "Cotton",
  "Groundnut",
  "Sugarcane",
  "Onion",
  "Potato",
  "Grapes",
  "Mango",
  "Other",
];

const growthStageOptions = [
  "Seedling",
  "Vegetative",
  "Flowering",
  "Fruit formation",
  "Maturity",
  "Other",
];

const createEmptyField = (): FieldDraft => ({
  fieldName: "",
  area: "",
  crop: "",
  variety: "",
  sowingDate: "",
  expectedHarvestDate: "",
  growthStage: "",
  irrigationMethod: "",
  irrigationFrequency: "",
  waterSource: "",
  previousCrop: "",
  fertilizer: "",
  pesticides: "",
  diseaseHistory: "",
});

export default function FieldsScreen() {
  const router = useRouter();
  const { userId } = useAuth();
  const { user } = useUser();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(10)).current;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<ViewMode>("list");
  const [currentStep, setCurrentStep] = useState(1);
  const [farmLocation, setFarmLocation] = useState("");
  const [totalFarmArea, setTotalFarmArea] = useState("");
  const [numberOfFields, setNumberOfFields] = useState("");
  const [irrigationAvailability, setIrrigationAvailability] = useState<
    string[]
  >([]);
  const [waterAvailability, setWaterAvailability] = useState("");
  const [soilType, setSoilType] = useState("");
  const [hasSoilReport, setHasSoilReport] = useState(false);
  const [soilPh, setSoilPh] = useState("");
  const [soilNitrogen, setSoilNitrogen] = useState("");
  const [soilPhosphorus, setSoilPhosphorus] = useState("");
  const [soilPotassium, setSoilPotassium] = useState("");
  const [soilOrganicCarbon, setSoilOrganicCarbon] = useState("");
  const [soilEc, setSoilEc] = useState("");
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [draftField, setDraftField] = useState<FieldDraft>(createEmptyField());
  const [customCropText, setCustomCropText] = useState("");
  const [customGrowthStageText, setCustomGrowthStageText] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [showSowingPicker, setShowSowingPicker] = useState(false);
  const [showHarvestPicker, setShowHarvestPicker] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      if (!userId) {
        setLoading(false);
        return;
      }

      try {
        const response = await axios.get(
          `${NODE_SERVER_URL}/api/field-profile`,
          {
            headers: { "x-user-id": userId },
          },
        );

        const profile = response.data?.profile;
        if (profile) {
          setFarmLocation(profile.farmLocation || "");
          setTotalFarmArea(profile.totalFarmArea?.toString() || "");
          setNumberOfFields(profile.numberOfFields?.toString() || "");
          setIrrigationAvailability(profile.irrigationAvailability || []);
          setWaterAvailability(profile.waterAvailability || "");
          setSoilType(profile.soilType || "");
          setHasSoilReport(Boolean(profile.soilTest?.hasReport));
          setSoilPh(profile.soilTest?.ph || "");
          setSoilNitrogen(profile.soilTest?.nitrogen || "");
          setSoilPhosphorus(profile.soilTest?.phosphorus || "");
          setSoilPotassium(profile.soilTest?.potassium || "");
          setSoilOrganicCarbon(profile.soilTest?.organicCarbon || "");
          setSoilEc(profile.soilTest?.electricalConductivity || "");
          setFields(
            profile.fields?.length
              ? profile.fields.map((field: FieldDraft) => ({
                  ...createEmptyField(),
                  ...field,
                  area: field.area?.toString() || "",
                }))
              : [],
          );
        }
      } catch (error) {
        console.log("Failed to load profile", error);
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [userId]);

  useEffect(() => {
    fadeAnim.setValue(0);
    slideAnim.setValue(10);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [view, currentStep, fadeAnim, slideAnim]);

  const fieldCount = useMemo(() => fields.filter(Boolean).length, [fields]);

  const formatDateForStorage = (date: Date) => {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const parseDateValue = (value?: string) => {
    if (!value) return new Date();
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  };

  const formatDateLabel = (value?: string) => {
    if (!value) return "";
    const parsed = parseDateValue(value);
    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const fetchWeatherForecast = async () => {
    if (!userId) {
      return;
    }

    setWeatherLoading(true);
    setWeatherError(null);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        throw new Error("Location permission was not granted.");
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Lowest,
      });

      const response = await axios.get(
        `${NODE_SERVER_URL}/api/weather/forecast`,
        {
          headers: { "x-user-id": userId },
          params: {
            lat: currentLocation.coords.latitude,
            lon: currentLocation.coords.longitude,
            locationName: farmLocation.trim() || "Current location",
          },
        },
      );

      if (response.data?.success) {
        setWeatherData(response.data.weather);
      } else {
        throw new Error(response.data?.error || "Weather lookup failed.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to fetch weather.";
      setWeatherError(message);
      setWeatherData(null);
    } finally {
      setWeatherLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      void fetchWeatherForecast();
    }
  }, [userId]);

  const updateDateField = (
    field: "sowingDate" | "expectedHarvestDate",
    date: Date,
  ) => {
    const value = formatDateForStorage(date);
    setDraftField((current) => ({ ...current, [field]: value }));
  };

  const persistProfile = async (nextFields: FieldDraft[] = fields) => {
    if (!userId) {
      return false;
    }

    setSaving(true);
    try {
      await axios.post(
        `${NODE_SERVER_URL}/api/field-profile`,
        {
          userId,
          farmLocation,
          totalFarmArea: Number(totalFarmArea) || 0,
          numberOfFields: Number(numberOfFields) || 0,
          irrigationAvailability,
          waterAvailability,
          soilType,
          soilTest: {
            hasReport: hasSoilReport,
            ph: soilPh,
            nitrogen: soilNitrogen,
            phosphorus: soilPhosphorus,
            potassium: soilPotassium,
            organicCarbon: soilOrganicCarbon,
            electricalConductivity: soilEc,
          },
          fields: nextFields.map((field) => ({
            ...field,
            area: Number(field.area) || 0,
          })),
        },
        { headers: { "x-user-id": userId } },
      );
      return true;
    } catch (error) {
      console.log("Failed to save profile", error);
      Alert.alert("Save failed", "Please try again in a moment.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openAddFlow = (field?: FieldDraft, index?: number) => {
    setEditingIndex(index ?? null);
    setDraftField(
      field
        ? {
            ...createEmptyField(),
            ...field,
            area: field.area?.toString() || "",
          }
        : createEmptyField(),
    );
    setCustomCropText(
      field?.crop && !cropOptions.includes(field.crop) ? field.crop : "",
    );
    setCustomGrowthStageText(
      field?.growthStage && !growthStageOptions.includes(field.growthStage)
        ? field.growthStage
        : "",
    );
    setCurrentStep(1);
    setView("add");
  };

  const resetDraft = () => {
    setDraftField(createEmptyField());
    setCustomCropText("");
    setCustomGrowthStageText("");
    setEditingIndex(null);
    setCurrentStep(1);
  };

  const handleSaveField = async () => {
    const cropValue =
      draftField.crop === "Other"
        ? customCropText.trim()
        : draftField.crop.trim();
    const growthStageValue =
      draftField.growthStage === "Other"
        ? customGrowthStageText.trim()
        : draftField.growthStage.trim();

    if (!draftField.fieldName.trim()) {
      Alert.alert(
        "Field name required",
        "Please add a field name before saving.",
      );
      return;
    }

    const nextField: FieldDraft = {
      ...draftField,
      fieldName: draftField.fieldName.trim(),
      area: draftField.area.trim(),
      crop: cropValue,
      variety: draftField.variety.trim(),
      sowingDate: draftField.sowingDate.trim(),
      expectedHarvestDate: draftField.expectedHarvestDate.trim(),
      growthStage: growthStageValue,
      irrigationMethod: draftField.irrigationMethod.trim(),
      irrigationFrequency: draftField.irrigationFrequency.trim(),
      waterSource: draftField.waterSource.trim(),
      previousCrop: draftField.previousCrop.trim(),
      fertilizer: draftField.fertilizer.trim(),
      pesticides: draftField.pesticides.trim(),
      diseaseHistory: draftField.diseaseHistory.trim(),
    };

    const nextFields =
      editingIndex !== null
        ? fields.map((field, index) =>
            index === editingIndex ? nextField : field,
          )
        : [...fields, nextField];

    setFields(nextFields);
    const saved = await persistProfile(nextFields);
    if (saved) {
      resetDraft();
      setView("list");
    }
  };

  const handleDeleteField = async (index: number) => {
    const nextFields = fields.filter((_, fieldIndex) => fieldIndex !== index);
    setFields(nextFields);
    await persistProfile(nextFields);
  };

  const handleSaveFarmInfo = async () => {
    if (!farmLocation.trim() || !totalFarmArea || !numberOfFields) {
      Alert.alert(
        "Farm info missing",
        "Please add your farm location, total area, and number of fields.",
      );
      return;
    }

    const saved = await persistProfile(fields);
    if (saved) {
      setView("list");
    }
  };

  const handleNextStep = () => {
    if (currentStep === 1 && !draftField.fieldName.trim()) {
      Alert.alert(
        "Field name required",
        "Please enter a field name before continuing.",
      );
      return;
    }
    if (currentStep === 1 && !draftField.area.trim()) {
      Alert.alert("Area required", "Please add the field area in acres.");
      return;
    }
    if (currentStep < 4) {
      setCurrentStep((step) => step + 1);
    }
  };

  const handleBackStep = () => {
    if (currentStep > 1) {
      setCurrentStep((step) => step - 1);
    } else {
      setView("list");
      resetDraft();
    }
  };

  const toggleIrrigationOption = (value: string) => {
    setIrrigationAvailability((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const renderHeader = (title: string, subtitle?: string) => (
    <View style={styles.navbar}>
      <TouchableOpacity
        style={styles.navIcon}
        onPress={() => {
          if (view === "list") {
            setView("list");
          } else {
            setView("list");
            resetDraft();
          }
        }}
      >
        <Ionicons
          name={view === "list" ? "menu-outline" : "arrow-back"}
          size={20}
          color="#1b2e1b"
        />
      </TouchableOpacity>

      <View style={{ flex: 1, alignItems: "center" }}>
        <Text style={styles.navTitle}>{title}</Text>
        {subtitle ? <Text style={styles.navSubtitle}>{subtitle}</Text> : null}
      </View>

      <TouchableOpacity
        style={styles.navIcon}
        onPress={() => router.push("/(app)/profile")}
      >
        {user?.imageUrl ? (
          <Image source={{ uri: user.imageUrl }} style={styles.avatar} />
        ) : (
          <Ionicons name="person-circle-outline" size={22} color="#1b2e1b" />
        )}
      </TouchableOpacity>
    </View>
  );

  const renderListView = () => (
    <Animated.View
      style={[
        styles.screenContent,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {renderHeader(
        "My Fields",
        `${fieldCount} saved field${fieldCount === 1 ? "" : "s"}`,
      )}

      <View style={styles.heroCard}>
        <View style={styles.heroBadge}>
          <Ionicons name="leaf" size={16} color="#2e7d32" />
          <Text style={styles.heroBadgeText}>Premium farm planner</Text>
        </View>
        <Text style={styles.heroTitle}>
          Track every field with crop, timing, and care details.
        </Text>
        <View style={styles.heroActions}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => setView("farmInfo")}
          >
            <Ionicons name="settings-outline" size={16} color="#fff" />
            <Text style={styles.primaryButtonText}>Farm Info</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.weatherCard}>
        <View style={styles.weatherHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.weatherTitle}>Live weather</Text>
            <Text style={styles.weatherSubtitle}>
              {weatherData?.locationLabel || "Using your current location"}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.weatherRefreshButton}
            onPress={() => void fetchWeatherForecast()}
            disabled={weatherLoading}
          >
            {weatherLoading ? (
              <ActivityIndicator size="small" color="#2e7d32" />
            ) : (
              <Ionicons name="refresh-outline" size={16} color="#2e7d32" />
            )}
          </TouchableOpacity>
        </View>

        {weatherError ? (
          <Text style={styles.weatherError}>{weatherError}</Text>
        ) : weatherData?.current ? (
          <View>
            <View style={styles.weatherCurrentRow}>
              <Text style={styles.weatherTemp}>
                {weatherData.current.tempC != null
                  ? `${Math.round(weatherData.current.tempC)}°C`
                  : "—"}
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.weatherCondition}>
                  {weatherData.current.condition || "Forecast ready"}
                </Text>
                <Text style={styles.weatherMeta}>
                  {weatherData.current.humidity != null
                    ? `Humidity ${weatherData.current.humidity}%`
                    : ""}
                  {weatherData.current.humidity != null &&
                  weatherData.current.windKph != null
                    ? " • "
                    : ""}
                  {weatherData.current.windKph != null
                    ? `Wind ${weatherData.current.windKph} km/h`
                    : ""}
                </Text>
              </View>
            </View>

            {weatherData.forecast && weatherData.forecast.length > 0 ? (
              <View style={styles.forecastRow}>
                {weatherData.forecast.slice(0, 3).map((item, index) => {
                  const label = item.date
                    ? new Date(item.date).toLocaleDateString("en-IN", {
                        weekday: "short",
                      })
                    : `Day ${index + 1}`;

                  return (
                    <View
                      key={`${item.date || index}`}
                      style={styles.forecastChip}
                    >
                      <Text style={styles.forecastDay}>{label}</Text>
                      <Text style={styles.forecastCondition}>
                        {item.condition || "Forecast"}
                      </Text>
                      <Text style={styles.forecastTemp}>
                        {item.highTempC != null
                          ? `${Math.round(item.highTempC)}°`
                          : "—"}
                        {" / "}
                        {item.lowTempC != null
                          ? `${Math.round(item.lowTempC)}°`
                          : "—"}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={styles.weatherEmpty}>
            Allow location access to see current weather and a 3-day outlook.
          </Text>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Saved fields</Text>
        <Text style={styles.sectionHint}>Tap a card to edit</Text>
      </View>

      {fields.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="sparkles-outline" size={28} color="#4caf50" />
          <Text style={styles.emptyTitle}>No fields yet</Text>
          <Text style={styles.emptyText}>
            Start with your first field and let CropShield grow with your farm.
          </Text>
        </View>
      ) : (
        fields.map((field, index) => (
          <View
            key={`${field.fieldName || "field"}-${index}`}
            style={styles.fieldCard}
          >
            <View style={styles.fieldCardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldName}>
                  {field.fieldName || `Field ${index + 1}`}
                </Text>
                <Text style={styles.fieldMeta}>
                  {field.crop || "Crop not set"}
                </Text>
              </View>
              <View style={styles.areaPill}>
                <Text style={styles.areaPillText}>
                  {field.area ? `${field.area} ac` : "Area"}
                </Text>
              </View>
            </View>

            <View style={styles.fieldChipsRow}>
              <View style={styles.growthChip}>
                <Text style={styles.growthChipText}>
                  {field.growthStage || "Stage"}
                </Text>
              </View>
              <View style={styles.infoChip}>
                <Text style={styles.infoChipText}>
                  {field.irrigationMethod || "Irrigation"}
                </Text>
              </View>
            </View>

            <View style={styles.fieldActions}>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => openAddFlow(field, index)}
              >
                <Ionicons name="create-outline" size={16} color="#2e7d32" />
                <Text style={styles.secondaryButtonText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dangerButton}
                onPress={() => handleDeleteField(index)}
              >
                <Ionicons name="trash-outline" size={16} color="#ef5350" />
                <Text style={styles.dangerButtonText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      <TouchableOpacity style={styles.fab} onPress={() => openAddFlow()}>
        <Ionicons name="add" size={26} color="#fff" />
      </TouchableOpacity>
    </Animated.View>
  );

  const renderFarmInfoView = () => (
    <Animated.View
      style={[
        styles.screenContent,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {renderHeader("Farm Info", "Global farm settings")}
      <ScrollView
        contentContainerStyle={styles.formScroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Farm overview</Text>
          <TextInput
            style={styles.input}
            placeholder="Farm location"
            placeholderTextColor="#7aa17b"
            value={farmLocation}
            onChangeText={setFarmLocation}
          />
          <TextInput
            style={styles.input}
            placeholder="Total farm area (acres)"
            placeholderTextColor="#7aa17b"
            keyboardType="numeric"
            value={totalFarmArea}
            onChangeText={setTotalFarmArea}
          />
          <TextInput
            style={styles.input}
            placeholder="Number of fields"
            placeholderTextColor="#7aa17b"
            keyboardType="numeric"
            value={numberOfFields}
            onChangeText={setNumberOfFields}
          />

          <Text style={styles.label}>Irrigation availability</Text>
          <View style={styles.optionGrid}>
            {irrigationOptions.map((option) => {
              const active = irrigationAvailability.includes(option);
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => toggleIrrigationOption(option)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      active && styles.optionTextActive,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Water availability</Text>
          <View style={styles.optionGrid}>
            {waterOptions.map((option) => {
              const active = waterAvailability === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => setWaterAvailability(option)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      active && styles.optionTextActive,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Soil type</Text>
          <View style={styles.optionGrid}>
            {soilOptions.map((option) => {
              const active = soilType === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() => setSoilType(option)}
                >
                  <Text
                    style={[
                      styles.optionText,
                      active && styles.optionTextActive,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[
              styles.optionChip,
              hasSoilReport && styles.optionChipActive,
            ]}
            onPress={() => setHasSoilReport((value) => !value)}
          >
            <Text
              style={[
                styles.optionText,
                hasSoilReport && styles.optionTextActive,
              ]}
            >
              {hasSoilReport ? "Yes, I have a report" : "No report yet"}
            </Text>
          </TouchableOpacity>

          {hasSoilReport ? (
            <View style={{ marginTop: 8 }}>
              <TextInput
                style={styles.input}
                placeholder="pH"
                value={soilPh}
                onChangeText={setSoilPh}
              />
              <TextInput
                style={styles.input}
                placeholder="Nitrogen (N)"
                value={soilNitrogen}
                onChangeText={setSoilNitrogen}
              />
              <TextInput
                style={styles.input}
                placeholder="Phosphorus (P)"
                value={soilPhosphorus}
                onChangeText={setSoilPhosphorus}
              />
              <TextInput
                style={styles.input}
                placeholder="Potassium (K)"
                value={soilPotassium}
                onChangeText={setSoilPotassium}
              />
              <TextInput
                style={styles.input}
                placeholder="Organic carbon"
                value={soilOrganicCarbon}
                onChangeText={setSoilOrganicCarbon}
              />
              <TextInput
                style={styles.input}
                placeholder="Electrical conductivity (EC)"
                value={soilEc}
                onChangeText={setSoilEc}
              />
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSaveFarmInfo}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Save farm info</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </Animated.View>
  );

  const renderAddView = () => (
    <Animated.View
      style={[
        styles.screenContent,
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
      ]}
    >
      {renderHeader("Add Field", `Step ${currentStep} of 4`)}

      <View style={styles.progressWrap}>
        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              { width: `${(currentStep / 4) * 100}%` },
            ]}
          />
        </View>
      </View>

      <View style={styles.formCard}>
        {currentStep === 1 ? (
          <View>
            <Text style={styles.formTitle}>Field basics</Text>
            <TextInput
              style={styles.input}
              placeholder="Field name"
              placeholderTextColor="#7aa17b"
              value={draftField.fieldName}
              onChangeText={(value) =>
                setDraftField((current) => ({ ...current, fieldName: value }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Area (acres)"
              placeholderTextColor="#7aa17b"
              keyboardType="numeric"
              value={draftField.area}
              onChangeText={(value) =>
                setDraftField((current) => ({ ...current, area: value }))
              }
            />
          </View>
        ) : null}

        {currentStep === 2 ? (
          <View>
            <Text style={styles.formTitle}>Crop details</Text>
            <Text style={styles.label}>Choose a crop</Text>
            <View style={styles.optionGrid}>
              {cropOptions.map((option) => {
                const active = draftField.crop === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.optionChip,
                      active && styles.optionChipActive,
                    ]}
                    onPress={() => {
                      setDraftField((current) => ({
                        ...current,
                        crop: option,
                      }));
                      if (option !== "Other") {
                        setCustomCropText("");
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        active && styles.optionTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {draftField.crop === "Other" ? (
              <TextInput
                style={styles.input}
                placeholder="Type your crop"
                placeholderTextColor="#7aa17b"
                value={customCropText}
                onChangeText={setCustomCropText}
              />
            ) : null}
            <TextInput
              style={styles.input}
              placeholder="Variety / seed"
              placeholderTextColor="#7aa17b"
              value={draftField.variety}
              onChangeText={(value) =>
                setDraftField((current) => ({ ...current, variety: value }))
              }
            />
          </View>
        ) : null}

        {currentStep === 3 ? (
          <View>
            <Text style={styles.formTitle}>Growth & timeline</Text>
            <Text style={styles.label}>Growth stage</Text>
            <View style={styles.optionGrid}>
              {growthStageOptions.map((option) => {
                const active = draftField.growthStage === option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.optionChip,
                      active && styles.optionChipActive,
                    ]}
                    onPress={() => {
                      setDraftField((current) => ({
                        ...current,
                        growthStage: option,
                      }));
                      if (option !== "Other") {
                        setCustomGrowthStageText("");
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        active && styles.optionTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {draftField.growthStage === "Other" ? (
              <TextInput
                style={styles.input}
                placeholder="Type your growth stage"
                placeholderTextColor="#7aa17b"
                value={customGrowthStageText}
                onChangeText={setCustomGrowthStageText}
              />
            ) : null}
            <Text style={styles.label}>Sowing date</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setShowSowingPicker(true)}
            >
              <Text
                style={[
                  styles.inputText,
                  !draftField.sowingDate && styles.inputPlaceholder,
                ]}
              >
                {draftField.sowingDate
                  ? formatDateLabel(draftField.sowingDate)
                  : "Pick sowing date"}
              </Text>
            </TouchableOpacity>
            {showSowingPicker ? (
              <DateTimePicker
                value={parseDateValue(draftField.sowingDate)}
                mode="date"
                display={Platform.OS === "ios" ? "inline" : "default"}
                onChange={(_: unknown, selectedDate?: Date) => {
                  setShowSowingPicker(false);
                  if (selectedDate) {
                    updateDateField("sowingDate", selectedDate);
                  }
                }}
              />
            ) : null}

            <Text style={styles.label}>Expected harvest date</Text>
            <TouchableOpacity
              style={styles.input}
              onPress={() => setShowHarvestPicker(true)}
            >
              <Text
                style={[
                  styles.inputText,
                  !draftField.expectedHarvestDate && styles.inputPlaceholder,
                ]}
              >
                {draftField.expectedHarvestDate
                  ? formatDateLabel(draftField.expectedHarvestDate)
                  : "Pick harvest date"}
              </Text>
            </TouchableOpacity>
            {showHarvestPicker ? (
              <DateTimePicker
                value={parseDateValue(draftField.expectedHarvestDate)}
                mode="date"
                display={Platform.OS === "ios" ? "inline" : "default"}
                onChange={(_: unknown, selectedDate?: Date) => {
                  setShowHarvestPicker(false);
                  if (selectedDate) {
                    updateDateField("expectedHarvestDate", selectedDate);
                  }
                }}
              />
            ) : null}
          </View>
        ) : null}

        {currentStep === 4 ? (
          <View>
            <Text style={styles.formTitle}>Care details</Text>
            <TextInput
              style={styles.input}
              placeholder="Irrigation method"
              placeholderTextColor="#7aa17b"
              value={draftField.irrigationMethod}
              onChangeText={(value) =>
                setDraftField((current) => ({
                  ...current,
                  irrigationMethod: value,
                }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Irrigation frequency"
              placeholderTextColor="#7aa17b"
              value={draftField.irrigationFrequency}
              onChangeText={(value) =>
                setDraftField((current) => ({
                  ...current,
                  irrigationFrequency: value,
                }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Water source"
              placeholderTextColor="#7aa17b"
              value={draftField.waterSource}
              onChangeText={(value) =>
                setDraftField((current) => ({ ...current, waterSource: value }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Previous crop"
              placeholderTextColor="#7aa17b"
              value={draftField.previousCrop}
              onChangeText={(value) =>
                setDraftField((current) => ({
                  ...current,
                  previousCrop: value,
                }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Fertilizer used"
              placeholderTextColor="#7aa17b"
              value={draftField.fertilizer}
              onChangeText={(value) =>
                setDraftField((current) => ({ ...current, fertilizer: value }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Pesticides / fungicides"
              placeholderTextColor="#7aa17b"
              value={draftField.pesticides}
              onChangeText={(value) =>
                setDraftField((current) => ({ ...current, pesticides: value }))
              }
            />
            <TextInput
              style={styles.input}
              placeholder="Disease / pest history"
              placeholderTextColor="#7aa17b"
              value={draftField.diseaseHistory}
              onChangeText={(value) =>
                setDraftField((current) => ({
                  ...current,
                  diseaseHistory: value,
                }))
              }
            />
          </View>
        ) : null}
      </View>

      <View style={styles.wizardActions}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={handleBackStep}
        >
          <Ionicons name="chevron-back" size={16} color="#2e7d32" />
          <Text style={styles.secondaryButtonText}>
            {currentStep === 1 ? "Cancel" : "Back"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={currentStep === 4 ? handleSaveField : handleNextStep}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>
              {currentStep === 4 ? "Save Field" : "Next"}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </Animated.View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4caf50" />
        <Text style={styles.loadingText}>Loading your field profile…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <StatusBar barStyle="dark-content" backgroundColor="#f7fdf7" />
      {view === "list" ? renderListView() : null}
      {view === "farmInfo" ? renderFarmInfoView() : null}
      {view === "add" ? renderAddView() : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f7fdf7" },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f7fdf7",
  },
  loadingText: { marginTop: 12, color: "#3d6b41", fontSize: 14 },
  screenContent: { flex: 1, paddingHorizontal: 16, paddingBottom: 24 },
  navbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    paddingBottom: 10,
  },
  navIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#c8e6c9",
    alignItems: "center",
    justifyContent: "center",
  },
  navTitle: { color: "#1b2e1b", fontSize: 18, fontWeight: "800" },
  navSubtitle: { color: "#6a9f6d", fontSize: 11, marginTop: 1 },
  avatar: { width: 32, height: 32, borderRadius: 16 },
  heroCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#c8e6c9",
    marginTop: 10,
    marginBottom: 18,
    shadowColor: "#2e7d32",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: "#e8f5e9",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  heroBadgeText: { color: "#2e7d32", fontSize: 11, fontWeight: "700" },
  heroTitle: {
    color: "#1b2e1b",
    fontSize: 18,
    fontWeight: "700",
    marginTop: 10,
    lineHeight: 24,
  },
  heroActions: { flexDirection: "row", marginTop: 14 },
  weatherCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: "#c8e6c9",
    marginBottom: 16,
  },
  weatherHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  weatherTitle: {
    color: "#1b2e1b",
    fontSize: 14,
    fontWeight: "700",
  },
  weatherSubtitle: {
    color: "#6a9f6d",
    fontSize: 12,
    marginTop: 2,
  },
  weatherRefreshButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#e8f5e9",
    alignItems: "center",
    justifyContent: "center",
  },
  weatherCurrentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  weatherTemp: {
    color: "#2e7d32",
    fontSize: 24,
    fontWeight: "800",
  },
  weatherCondition: {
    color: "#1b2e1b",
    fontSize: 13,
    fontWeight: "700",
  },
  weatherMeta: {
    color: "#6a9f6d",
    fontSize: 12,
    marginTop: 3,
  },
  weatherError: {
    color: "#ef5350",
    fontSize: 12,
    marginTop: 4,
  },
  weatherEmpty: {
    color: "#6a9f6d",
    fontSize: 12,
    marginTop: 4,
  },
  forecastRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  forecastChip: {
    flex: 1,
    minWidth: 96,
    backgroundColor: "#f7fdf7",
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: "#dceadc",
  },
  forecastDay: {
    color: "#2e7d32",
    fontSize: 11,
    fontWeight: "700",
  },
  forecastCondition: {
    color: "#1b2e1b",
    fontSize: 12,
    marginTop: 4,
    fontWeight: "600",
  },
  forecastTemp: {
    color: "#6a9f6d",
    fontSize: 11,
    marginTop: 4,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#2e7d32",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 999,
  },
  primaryButtonText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: { color: "#1b2e1b", fontSize: 16, fontWeight: "700" },
  sectionHint: { color: "#6a9f6d", fontSize: 12 },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "#c8e6c9",
    alignItems: "center",
  },
  emptyTitle: {
    color: "#1b2e1b",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 10,
  },
  emptyText: {
    color: "#3d6b41",
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  fieldCard: {
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: "#c8e6c9",
    marginBottom: 12,
    shadowColor: "#2e7d32",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  fieldCardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  fieldName: { color: "#1b2e1b", fontSize: 15, fontWeight: "700" },
  fieldMeta: { color: "#3d6b41", fontSize: 12, marginTop: 4 },
  areaPill: {
    backgroundColor: "#e8f5e9",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  areaPillText: { color: "#2e7d32", fontSize: 11, fontWeight: "700" },
  fieldChipsRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  growthChip: {
    backgroundColor: "#e8f5e9",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  growthChipText: { color: "#2e7d32", fontSize: 11, fontWeight: "700" },
  infoChip: {
    backgroundColor: "#f7fdf7",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  infoChipText: { color: "#6a9f6d", fontSize: 11, fontWeight: "700" },
  fieldActions: { flexDirection: "row", marginTop: 12, gap: 8 },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#f2f8f2",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
  },
  secondaryButtonText: { color: "#2e7d32", fontSize: 12, fontWeight: "700" },
  dangerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#fff5f5",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
  },
  dangerButtonText: { color: "#ef5350", fontSize: 12, fontWeight: "700" },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#2e7d32",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2e7d32",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  formScroll: { paddingBottom: 24 },
  formCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: "#c8e6c9",
    marginTop: 12,
    marginBottom: 12,
  },
  formTitle: {
    color: "#1b2e1b",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 10,
  },
  input: {
    backgroundColor: "#f7fdf7",
    borderColor: "#c8e6c9",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    justifyContent: "center",
  },
  inputText: {
    color: "#1b2e1b",
    fontSize: 14,
  },
  inputPlaceholder: {
    color: "#7aa17b",
  },
  label: {
    color: "#2e7d32",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 8,
    marginBottom: 8,
  },
  optionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#f2f8f2",
    borderWidth: 1,
    borderColor: "#dceadc",
    marginBottom: 8,
  },
  optionChipActive: { backgroundColor: "#2e7d32", borderColor: "#2e7d32" },
  optionText: { color: "#3d6b41", fontSize: 12, fontWeight: "600" },
  optionTextActive: { color: "#fff" },
  progressWrap: { marginTop: 8, marginBottom: 10 },
  progressBar: {
    height: 8,
    backgroundColor: "#e8f5e9",
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: { height: 8, backgroundColor: "#2e7d32", borderRadius: 999 },
  wizardActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    gap: 10,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#2e7d32",
    borderRadius: 16,
    paddingVertical: 14,
    marginBottom: 8,
  },
  saveButtonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
