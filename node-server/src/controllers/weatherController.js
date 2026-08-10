import dotenv from "dotenv";
import fetch from "node-fetch";

dotenv.config();

const normalizeWeatherPayload = (payload, lat, lon) => {
  const current = payload?.currentConditions || payload?.current || payload;

  const normalizeTemperature = (value) => {
    if (typeof value === "number") return value;
    if (typeof value === "object" && value !== null) {
      return value.degrees ?? value.celsius ?? value.value ?? null;
    }
    return null;
  };

  const buildForecastItem = (item) => {
    const high = normalizeTemperature(
      item?.temperatureMax?.degrees ??
        item?.temperatureMax?.celsius ??
        item?.highTemperature?.degrees ??
        item?.highTemperature?.celsius ??
        item?.highTemp ??
        item?.tempMax,
    );
    const low = normalizeTemperature(
      item?.temperatureMin?.degrees ??
        item?.temperatureMin?.celsius ??
        item?.lowTemperature?.degrees ??
        item?.lowTemperature?.celsius ??
        item?.lowTemp ??
        item?.tempMin,
    );
    const condition =
      item?.condition?.description?.text ||
      item?.condition?.description ||
      item?.condition?.text ||
      item?.weatherCondition?.description ||
      item?.summary ||
      "Forecast";

    return {
      date:
        item?.date?.localDate ||
        item?.date ||
        item?.day ||
        item?.startTime ||
        null,
      condition,
      highTempC: high,
      lowTempC: low,
    };
  };

  const history = current?.currentConditionsHistory || {};
  const forecast = [];

  if (current) {
    forecast.push({
      date: current?.currentTime || null,
      condition:
        current?.weatherCondition?.description?.text ||
        current?.weatherCondition?.description ||
        current?.weatherCondition?.text ||
        current?.summary ||
        "Current conditions",
      highTempC: normalizeTemperature(
        history?.maxTemperature?.degrees ??
          history?.maxTemperature?.celsius ??
          current?.temperature?.degrees ??
          current?.temperature?.celsius ??
          current?.temperature,
      ),
      lowTempC: normalizeTemperature(
        history?.minTemperature?.degrees ??
          history?.minTemperature?.celsius ??
          current?.temperature?.degrees ??
          current?.temperature?.celsius ??
          current?.temperature,
      ),
    });
  }

  return {
    location: {
      lat,
      lon,
    },
    current: current
      ? {
          tempC: normalizeTemperature(
            current?.temperature?.degrees ??
              current?.temperature?.celsius ??
              current?.tempC ??
              current?.temperature,
          ),
          feelsLikeC: normalizeTemperature(
            current?.feelsLikeTemperature?.degrees ??
              current?.feelsLikeTemperature?.celsius ??
              current?.feelsLike?.degrees ??
              current?.feelsLike?.celsius ??
              null,
          ),
          condition:
            current?.weatherCondition?.description?.text ||
            current?.weatherCondition?.description ||
            current?.weatherCondition?.text ||
            current?.condition?.description?.text ||
            current?.condition?.description ||
            current?.condition?.text ||
            current?.summary ||
            "Clear",
          humidity:
            current?.relativeHumidity ??
            current?.humidity?.percent ??
            current?.humidity ??
            null,
          windKph:
            current?.wind?.speed?.value ??
            current?.wind?.speed ??
            current?.windSpeed ??
            null,
          cloudCover: current?.cloudCover ?? null,
          uvIndex: current?.uvIndex ?? null,
          precipitationChance:
            current?.precipitation?.probability?.percent ?? null,
        }
      : null,
    forecast,
  };
};

export const getWeatherForecast = async (req, res) => {
  try {
    const lat = req.query.lat ?? req.body?.lat;
    const lon = req.query.lon ?? req.body?.lon;

    if (!lat || !lon) {
      return res.status(400).json({
        success: false,
        error: "Latitude and longitude are required.",
      });
    }

    const apiKey =
      process.env.GOOGLE_WEATHER_API || process.env.GOOGLE_WEATHER_API_KEY;
    if (!apiKey) {
      console.error("Google Weather API key is not configured.");
      return res.status(503).json({
        success: false,
        error: "Google Weather API key is not configured.",
      });
    }

    const weatherUrl = new URL(
      "https://weather.googleapis.com/v1/currentConditions:lookup",
    );
    weatherUrl.searchParams.set("key", apiKey);
    weatherUrl.searchParams.set("location.latitude", String(Number(lat)));
    weatherUrl.searchParams.set("location.longitude", String(Number(lon)));
    weatherUrl.searchParams.set("unitsSystem", "METRIC");
    weatherUrl.searchParams.set("languageCode", "en");

    console.log(`Fetching Google Weather for lat: ${lat}, lon: ${lon}`);
    let response;
    try {
      response = await fetch(weatherUrl.toString(), { method: "GET" });
    } catch (error) {
      console.error("Google Weather network error:", error);
      return res.status(502).json({
        success: false,
        error: "Could not reach the Google Weather service.",
      });
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const providerMessage =
        payload?.error?.message || "Google Weather API request failed.";
      console.error(`Google Weather API ${response.status}: ${providerMessage}`);
      // Preserve provider statuses such as 403 (API disabled, billing, or key
      // restriction) so the client does not misleadingly report a 502.
      return res.status(response.status).json({
        success: false,
        error: providerMessage,
        providerStatus: response.status,
      });
    }

    const weather = normalizeWeatherPayload(payload, Number(lat), Number(lon));
    return res.status(200).json({
      success: true,
      weather,
      locationLabel: req.query.locationName || "Current location",
    });
  } catch (error) {
    console.error("Error fetching weather forecast:", error);
    return res.status(500).json({
      success: false,
      error: error.message || "Unable to fetch weather forecast.",
    });
  }
};
