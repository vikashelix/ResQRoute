const express = require("express");

const app = express();

const PORT = 3001;

const TOMTOM_API_KEY = process.env.TOMTOM_API_KEY;

app.get("/", (req, res) => {
  res.json({
    message: "ResQRoute backend is running",
  });
});

app.get("/api/traffic", async (req, res) => {
  const { lat, lon } = req.query;

  if (!lat || !lon) {
    return res.status(400).json({
      error: "Latitude and longitude are required",
    });
  }

  try {
    const url =
      `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json` +
      `?key=${TOMTOM_API_KEY}&point=${lat},${lon}`;

    const response = await fetch(url);

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        "TomTom error:",
        response.status,
        errorText
      );

      return res.status(response.status).json({
        error: "TomTom API request failed",
        status: response.status,
        details: errorText,
      });
    }

    const data = await response.json();

    res.json({
      currentSpeed: data.flowSegmentData.currentSpeed,
      freeFlowSpeed: data.flowSegmentData.freeFlowSpeed,
      currentTravelTime:
        data.flowSegmentData.currentTravelTime,
      freeFlowTravelTime:
        data.flowSegmentData.freeFlowTravelTime,
      confidence: data.flowSegmentData.confidence,
      roadClosure: data.flowSegmentData.roadClosure,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Server error while fetching traffic data",
    });
  }
});

app.listen(PORT, () => {
  console.log(
    `ResQRoute server running on http://localhost:${PORT}`
  );
});