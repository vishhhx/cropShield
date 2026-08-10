import fetch from "node-fetch";

const PLACE_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const deltaLat = toRad(lat2 - lat1);
  const deltaLon = toRad(lon2 - lon1);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(deltaLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Finds real, location-based crop-care resources. This uses the Google Places
 * API rather than scraping search/map pages, whose results are unreliable and
 * whose terms generally prohibit automated scraping.
 */
export async function findNearbyCropResources({
  lat,
  lon,
  farmLocation,
  crop,
  issue,
}) {
  const apiKey =
    process.env.GOOGLE_PLACES_API_KEY ||
    process.env.GOOGLE_WEATHER_API ||
    process.env.GOOGLE_WEATHER_API_KEY;

  if (!apiKey || lat == null || lon == null) {
    return {
      vendors: [],
      error: "Location or Google Places API key is unavailable.",
    };
  }

  const focus = [crop, issue].filter(Boolean).join(" ");
  const query = `agriculture consultant, crop doctor, plant clinic, and pesticide shop ${focus ? `for ${focus}` : ""} near ${farmLocation || `${lat}, ${lon}`}`;
  try {
    const response = await fetch(PLACE_SEARCH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.displayName,places.formattedAddress,places.location,places.primaryType",
      },
      body: JSON.stringify({
        textQuery: query,
        maxResultCount: 8,
        locationBias: {
          circle: {
            center: { latitude: Number(lat), longitude: Number(lon) },
            radius: 8000,
          },
        },
        languageCode: "en",
      }),
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        vendors: [],
        error: payload?.error?.message || "Nearby resource search failed.",
        providerStatus: response.status,
      };
    }

    const vendors = (payload.places || [])
      .map((place) => {
        const placeLat = place.location?.latitude;
        const placeLon = place.location?.longitude;
        const distance_km =
          placeLat != null && placeLon != null
            ? Number(
                haversineKm(
                  Number(lat),
                  Number(lon),
                  Number(placeLat),
                  Number(placeLon),
                ).toFixed(1),
              )
            : null;
        const name = place.displayName?.text || "Agricultural resource";
        const address = place.formattedAddress || "Address unavailable";
        return {
          name,
          address,
          category: place.primaryType || "agriculture resource",
          distance_km,
          map_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}`)}`,
        };
      })
      .sort(
        (left, right) =>
          (left.distance_km ?? 9999) - (right.distance_km ?? 9999),
      );
    return { vendors, error: null };
  } catch (error) {
    return {
      vendors: [],
      error: "Could not reach the nearby resource service.",
    };
  }
}
