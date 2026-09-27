const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

const TOMTOM_API_KEY = process.env.TOMTOM_API_KEY;

console.log("=================================");
console.log("ResQRoute backend starting...");
console.log("TomTom API key loaded:", Boolean(TOMTOM_API_KEY));
console.log("=================================");

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get("/", (req, res) => {
  res.json({
    status: "ResQRoute backend running",
    port: PORT,
  });
});

// --------------------------------------------------
// ROUTE API
// --------------------------------------------------

app.get("/api/routes", async (req, res) => {
  console.log("\n========== ROUTE REQUEST ==========");
  console.log("Received query:", req.query);

  const startLat =
    req.query.startLat ??
    req.query.startLatitude;

  const startLon =
    req.query.startLon ??
    req.query.startLongitude;

  const destinationLat =
    req.query.destinationLat ??
    req.query.destinationLatitude ??
    req.query.endLat;

  const destinationLon =
    req.query.destinationLon ??
    req.query.destinationLongitude ??
    req.query.endLon;

  console.log("Parsed coordinates:");
  console.log({
    startLat,
    startLon,
    destinationLat,
    destinationLon,
  });

  if (
    startLat === undefined ||
    startLon === undefined ||
    destinationLat === undefined ||
    destinationLon === undefined ||
    startLat === "" ||
    startLon === "" ||
    destinationLat === "" ||
    destinationLon === ""
  ) {
    return res.status(400).json({
      error: "Start and destination coordinates are required",
      received: {
        startLat,
        startLon,
        destinationLat,
        destinationLon,
      },
    });
  }

  const startLatitude = Number(startLat);
  const startLongitude = Number(startLon);
  const destinationLatitude = Number(destinationLat);
  const destinationLongitude = Number(destinationLon);

  if (
    !Number.isFinite(startLatitude) ||
    !Number.isFinite(startLongitude) ||
    !Number.isFinite(destinationLatitude) ||
    !Number.isFinite(destinationLongitude)
  ) {
    return res.status(400).json({
      error: "Invalid coordinate values",
      received: {
        startLat,
        startLon,
        destinationLat,
        destinationLon,
      },
    });
  }

  if (
    startLatitude < -90 ||
    startLatitude > 90 ||
    destinationLatitude < -90 ||
    destinationLatitude > 90 ||
    startLongitude < -180 ||
    startLongitude > 180 ||
    destinationLongitude < -180 ||
    destinationLongitude > 180
  ) {
    return res.status(400).json({
      error:
        "Coordinates are outside valid latitude/longitude ranges",
    });
  }

  if (!TOMTOM_API_KEY) {
    return res.status(500).json({
      error:
        "TomTom API key is not loaded in the backend",
    });
  }

  try {
    const locations =
      `${startLatitude},${startLongitude}:` +
      `${destinationLatitude},${destinationLongitude}`;

    console.log("TomTom locations:", locations);

    const params = new URLSearchParams({
      key: TOMTOM_API_KEY,
      maxAlternatives: "2",
      alternativeType: "anyRoute",
      routeRepresentation: "polyline",
      traffic: "true",
      travelMode: "car",
      routeType: "fastest",
    });

    const url =
      `https://api.tomtom.com/routing/1/calculateRoute/` +
      `${locations}/json?${params.toString()}`;

    console.log("Requesting TomTom route...");

    const response = await fetch(url);

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        "TomTom request failed:",
        response.status,
        errorText
      );

      return res.status(response.status).json({
        error: "TomTom route calculation failed",
      });
    }

    const data = await response.json();

    if (
      !Array.isArray(data.routes) ||
      data.routes.length === 0
    ) {
      return res.status(404).json({
        error: "TomTom did not return a route",
      });
    }

    const routes = data.routes
      .map((route) => {
        const points = [];

        for (const leg of route.legs || []) {
          for (const point of leg.points || []) {
            const lat = Number(point.latitude);
            const lon = Number(point.longitude);

            if (
              Number.isFinite(lat) &&
              Number.isFinite(lon)
            ) {
              points.push([lat, lon]);
            }
          }
        }

        const coordinates = points.filter(
          (point, index) => {
            if (index === 0) {
              return true;
            }

            const previous =
              points[index - 1];

            return (
              point[0] !== previous[0] ||
              point[1] !== previous[1]
            );
          }
        );

        return {
          points: coordinates,

          coordinates,

          distance:
            route.summary?.lengthInMeters ?? 0,

          duration:
            route.summary?.travelTimeInSeconds ??
            route.summary
              ?.noTrafficTravelTimeInSeconds ??
            0,

          travelTimeInSeconds:
            route.summary
              ?.travelTimeInSeconds ?? 0,

          trafficDelayInSeconds:
            route.summary
              ?.trafficDelayInSeconds ?? 0,

          hasRoadClosure:
            Boolean(
              route.sections?.some(
                (section) =>
                  section.simpleCategory ===
                  "ROAD_CLOSURE"
              )
            ),
        };
      })
      .filter(
        (route) =>
          route.coordinates.length >= 2
      );

    if (routes.length === 0) {
      return res.status(404).json({
        error:
          "TomTom returned routes but no valid route geometry was found",
      });
    }

    console.log(
      `TomTom returned ${routes.length} route(s)`
    );

    res.json({
      routes,
    });

  } catch (error) {
    console.error(
      "Route calculation error:",
      error
    );

    res.status(500).json({
      error:
        "Server error while calculating routes",
    });
  }
});

// --------------------------------------------------
// LIVE TRAFFIC API
// --------------------------------------------------

app.get("/api/traffic", async (req, res) => {
  console.log("\n========== TRAFFIC REQUEST ==========");
  console.log("Received query:", req.query);

  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);

  // -----------------------------------------------
  // VALIDATE COORDINATES
  // -----------------------------------------------

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon)
  ) {
    return res.status(400).json({
      error:
        "Valid latitude and longitude are required",
      received: {
        lat: req.query.lat,
        lon: req.query.lon,
      },
    });
  }

  if (
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return res.status(400).json({
      error:
        "Coordinates are outside valid latitude/longitude ranges",
    });
  }

  // -----------------------------------------------
  // CHECK API KEY
  // -----------------------------------------------

  if (!TOMTOM_API_KEY) {
    return res.status(500).json({
      error:
        "TomTom API key is not loaded in the backend",
    });
  }

  try {
    // ---------------------------------------------
    // TOMTOM TRAFFIC FLOW
    // ---------------------------------------------

    const params = new URLSearchParams({
      point: `${lat},${lon}`,
      unit: "KMPH",
      openLr: "false",
      key: TOMTOM_API_KEY,
    });

    const url =
      `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?` +
      params.toString();

    console.log(
      "Requesting TomTom live traffic..."
    );

    const response = await fetch(url);

    const responseText = await response.text();

    if (!response.ok) {
      console.error(
        "TomTom traffic request failed:",
        response.status,
        responseText
      );

      return res.status(response.status).json({
        error:
          "TomTom live traffic request failed",
        status: response.status,
        details: responseText,
      });
    }

    let data;

    try {
      data = JSON.parse(responseText);
    } catch (error) {
      console.error(
        "Could not parse TomTom traffic response:",
        responseText
      );

      return res.status(502).json({
        error:
          "TomTom returned an invalid traffic response",
      });
    }

    // ---------------------------------------------
    // EXTRACT FLOW SEGMENT DATA
    // ---------------------------------------------

    const flowSegmentData =
      data?.flowSegmentData;

    if (!flowSegmentData) {
      console.error(
        "TomTom traffic response did not contain flowSegmentData:",
        data
      );

      return res.status(502).json({
        error:
          "TomTom traffic response did not contain flowSegmentData",
        raw: data,
      });
    }

    const currentSpeed =
      Number(flowSegmentData.currentSpeed);

    const freeFlowSpeed =
      Number(flowSegmentData.freeFlowSpeed);

    const currentTravelTime =
      Number(flowSegmentData.currentTravelTime);

    const freeFlowTravelTime =
      Number(flowSegmentData.freeFlowTravelTime);

    // ---------------------------------------------
    // VALIDATE FLOW DATA
    // ---------------------------------------------

    if (
      !Number.isFinite(currentSpeed) ||
      !Number.isFinite(freeFlowSpeed) ||
      freeFlowSpeed <= 0
    ) {
      console.error(
        "Invalid traffic flow values:",
        flowSegmentData
      );

      return res.status(502).json({
        error:
          "TomTom returned invalid traffic flow values",
      });
    }

    // ---------------------------------------------
    // RETURN NORMALIZED RESPONSE
    // ---------------------------------------------

    const trafficData = {
      currentSpeed,

      freeFlowSpeed,

      currentTravelTime:
        Number.isFinite(currentTravelTime)
          ? currentTravelTime
          : null,

      freeFlowTravelTime:
        Number.isFinite(freeFlowTravelTime)
          ? freeFlowTravelTime
          : null,

      confidence:
        Number.isFinite(
          Number(flowSegmentData.confidence)
        )
          ? Number(flowSegmentData.confidence)
          : null,

      roadClosure:
        flowSegmentData.roadClosure === true,

      frc:
        flowSegmentData.frc ?? null,

      coordinates:
        flowSegmentData.coordinates ?? null,

      trafficAvailable: true,
    };

    console.log(
      "Live traffic:",
      {
        currentSpeed:
          trafficData.currentSpeed,
        freeFlowSpeed:
          trafficData.freeFlowSpeed,
        currentTravelTime:
          trafficData.currentTravelTime,
        freeFlowTravelTime:
          trafficData.freeFlowTravelTime,
        roadClosure:
          trafficData.roadClosure,
      }
    );

    res.json(trafficData);

  } catch (error) {
    console.error(
      "Live traffic error:",
      error
    );

    res.status(500).json({
      error:
        "Server error while requesting live traffic",
    });
  }
});

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

app.listen(PORT, () => {
  console.log(
    `ResQRoute backend running at http://localhost:${PORT}`
  );
});