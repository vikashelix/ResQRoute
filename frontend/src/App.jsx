import './App.css'
import { useState, useEffect } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'

// Ambulance marker
const ambulanceIcon = L.divIcon({
  html: '🚑',
  className: 'ambulance-marker',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
})

// Hospital marker
const hospitalIcon = L.divIcon({
  html: '🏥',
  className: 'hospital-marker',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
})

// Automatically fit the map to the route
function FitRoute({ route }) {
  const map = useMap()

  useEffect(() => {
    if (route) {
      map.fitBounds(route, {
        padding: [40, 40],
      })
    }
  }, [route, map])

  return null
}

function App() {
  // Route state
  const [routeStarted, setRouteStarted] = useState(false)
  const [route, setRoute] = useState(null)

  // Route information
  const [eta, setEta] = useState(null)
  const [distance, setDistance] = useState(null)

  // Location coordinates
  const [startCoordinates, setStartCoordinates] = useState(null)
  const [hospitalCoordinates, setHospitalCoordinates] = useState(null)

  // User input
  const [startLocation, setStartLocation] = useState('')
  const [hospitalLocation, setHospitalLocation] = useState('')

  // Traffic information
  const [trafficLevel, setTrafficLevel] = useState('Normal')

  // Store all alternative routes
  const [alternativeRoutes, setAlternativeRoutes] = useState([])

  // Store which route was selected
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(null)

  // Convert location name into coordinates
  const geocodeLocation = async (location) => {
    const url =
      `https://nominatim.openstreetmap.org/search` +
      `?q=${encodeURIComponent(location)}` +
      `&format=jsonv2` +
      `&limit=1` +
      `&countrycodes=in`

    const response = await fetch(url)
    const data = await response.json()

    if (data.length === 0) {
      throw new Error(`Location not found: ${location}`)
    }

    return [
      parseFloat(data[0].lat),
      parseFloat(data[0].lon),
    ]
  }

  // Find the best route between ambulance and hospital
  const getRoute = async () => {
    if (!startLocation || !hospitalLocation) {
      alert('Please enter both locations')
      return
    }

    try {
      // Convert starting location to coordinates
      const start = await geocodeLocation(startLocation)

      // Convert hospital location to coordinates
      const end = await geocodeLocation(hospitalLocation)

      // Save coordinates
      setStartCoordinates(start)
      setHospitalCoordinates(end)

      // Ask OSRM for alternative driving routes
      const url =
        `https://router.project-osrm.org/route/v1/driving/` +
        `${start[1]},${start[0]};${end[1]},${end[0]}` +
        `?overview=full&geometries=geojson&alternatives=true`

      const response = await fetch(url)
      const data = await response.json()

      if (data.routes.length > 0) {

        // --------------------------------
        // TRAFFIC MODEL
        // --------------------------------

        // These are temporary simulated
        // traffic conditions.
        //
        // Later we will replace this with
        // real/predicted traffic data.

        const trafficOptions = [
          {
            level: 'Low',
            multiplier: 0.9,
          },
          {
            level: 'Moderate',
            multiplier: 1.2,
          },
          {
            level: 'Heavy',
            multiplier: 1.6,
          },
        ]


        // --------------------------------
        // CONVERT OSRM ROUTES
        // --------------------------------

        const routes = data.routes.map((osrmRoute) => {

          const coordinates =
            osrmRoute.geometry.coordinates

          const leafletCoordinates =
            coordinates.map(
              ([longitude, latitude]) => [
                latitude,
                longitude,
              ]
            )


          // Randomly simulate traffic
          // for this route

          const traffic =
            trafficOptions[
              Math.floor(
                Math.random() *
                trafficOptions.length
              )
            ]


          // OSRM duration is in seconds.
          //
          // We adjust it according to
          // simulated traffic.

          const estimatedDuration =
            osrmRoute.duration *
            traffic.multiplier


          return {
            coordinates: leafletCoordinates,

            // Original OSRM distance
            distance: osrmRoute.distance,

            // Original OSRM duration
            duration: osrmRoute.duration,

            // Simulated traffic
            trafficLevel: traffic.level,

            // Traffic multiplier
            trafficMultiplier:
              traffic.multiplier,

            // Traffic-adjusted ETA
            estimatedDuration:
              estimatedDuration,
          }
        })


        // --------------------------------
        // SAVE ALL ROUTES
        // --------------------------------

        setAlternativeRoutes(routes)


        // --------------------------------
        // SELECT BEST ROUTE
        // --------------------------------

        // Start by assuming Route 1
        // is the best route.

        let bestRouteIndex = 0


        // Compare all other routes

        for (
          let i = 1;
          i < routes.length;
          i++
        ) {

          const currentRoute = routes[i]

          const bestRoute =
            routes[bestRouteIndex]


          // Primary objective:
          //
          // Choose the route with the
          // lowest traffic-adjusted ETA.

          if (
            currentRoute.estimatedDuration <
            bestRoute.estimatedDuration
          ) {

            bestRouteIndex = i

          }


          // Secondary objective:
          //
          // If travel times are exactly equal,
          // choose the shorter route.

          else if (
            currentRoute.estimatedDuration ===
              bestRoute.estimatedDuration &&
            currentRoute.distance <
              bestRoute.distance
          ) {

            bestRouteIndex = i

          }
        }


        // Get the selected route

        const bestRoute =
          routes[bestRouteIndex]


        // Save selected route index

        setSelectedRouteIndex(
          bestRouteIndex
        )


        // Display selected route

        setRoute(
          bestRoute.coordinates
        )


        // --------------------------------
        // CALCULATE TRAFFIC-AWARE ETA
        // --------------------------------

        const durationMinutes =
          Math.round(
            bestRoute.estimatedDuration / 60
          )

        setEta(durationMinutes)


        // --------------------------------
        // CALCULATE DISTANCE
        // --------------------------------

        const distanceKm =
          (
            bestRoute.distance / 1000
          ).toFixed(1)

        setDistance(distanceKm)


        // --------------------------------
        // DISPLAY SELECTED ROUTE TRAFFIC
        // --------------------------------

        setTrafficLevel(
          bestRoute.trafficLevel
        )


        // --------------------------------
        // MARK ROUTE AS ACTIVE
        // --------------------------------

        setRouteStarted(true)
      }

    } catch (error) {

      console.error(error)

      alert(
        'Could not find the route. Please check the locations and try again.'
      )
    }
  }


  return (
    <div className="app">

      {/* HEADER */}

      <header className="header">

        <div>

          <h1>
            🚑 ResQRoute
          </h1>

          <p>
            Emergency Vehicle Traffic Coordination System
          </p>

        </div>


        <div className="status">

          <span className="status-dot"></span>

          System Online

        </div>

      </header>


      {/* MAIN DASHBOARD */}

      <main className="dashboard">


        {/* LEFT CONTROL PANEL */}

        <section className="controls">

          <h2 className="emergency-route-title">
            Emergency Route
          </h2>


          {/* AMBULANCE LOCATION */}

          <div className="input-group">

            <label>
              Ambulance Location
            </label>

            <input
              type="text"
              placeholder="Enter starting location"
              value={startLocation}
              onChange={(event) =>
                setStartLocation(
                  event.target.value
                )
              }
            />

          </div>


          {/* HOSPITAL LOCATION */}

          <div className="input-group">

            <label>
              Hospital Destination
            </label>

            <input
              type="text"
              placeholder="Enter hospital destination"
              value={hospitalLocation}
              onChange={(event) =>
                setHospitalLocation(
                  event.target.value
                )
              }
            />

          </div>


          {/* ROUTE BUTTON */}

          <button
            className="route-button"
            onClick={getRoute}
          >
            🚨 Start Emergency Route
          </button>


          {/* INFORMATION CARDS */}

          <div className="info-cards">


            {/* TRAFFIC */}

            <div className="info-card">

              <span>
                🚦
              </span>

              <div>

                <small>
                  Traffic
                </small>

                <strong>
                  {trafficLevel}
                </strong>

              </div>

            </div>


            {/* ETA */}

            <div className="info-card">

              <span>
                ⏱️
              </span>

              <div>

                <small>
                  ETA
                </small>

                <strong>

                  {eta !== null
                    ? `${eta} min`
                    : '-- min'}

                </strong>

              </div>

            </div>


            {/* DISTANCE */}

            <div className="info-card">

              <span>
                📏
              </span>

              <div>

                <small>
                  Distance
                </small>

                <strong>

                  {distance !== null
                    ? `${distance} km`
                    : '-- km'}

                </strong>

              </div>

            </div>


            {/* ROUTE STATUS */}

            <div className="info-card">

              <span>
                🛣️
              </span>

              <div>

                <small>
                  Route
                </small>

                <strong>

                  {routeStarted
                    ? 'Route Active'
                    : 'Not started'}

                </strong>

              </div>

            </div>

          </div>


          {/* ROUTE ANALYSIS */}

          {alternativeRoutes.length > 0 && (

            <div className="route-comparison">

              <h2>
                🛣️ Route Analysis
              </h2>


              <p className="route-analysis-subtitle">
                ResQRoute compared traffic,
                travel time, and distance to
                select the optimal route.
              </p>


              {alternativeRoutes.map(
                (routeOption, index) => {

                  const routeDistance =
                    (
                      routeOption.distance / 1000
                    ).toFixed(1)


                  const routeDuration =
                    Math.round(
                      routeOption.estimatedDuration /
                      60
                    )


                  const isSelected =
                    index ===
                    selectedRouteIndex


                  return (

                    <div
                      key={index}
                      className={
                        isSelected
                          ? 'route-card selected-route'
                          : 'route-card'
                      }
                    >


                      {/* ROUTE HEADER */}

                      <div className="route-card-header">

                        <h3>
                          Route {index + 1}
                        </h3>


                        {isSelected && (

                          <span className="selected-badge">
                            ⭐ Selected
                          </span>

                        )}

                      </div>


                      {/* ROUTE DETAILS */}

                      <div className="route-details">

                        <span>
                          📏 {routeDistance} km
                        </span>


                        <span>
                          ⏱️ {routeDuration} min
                        </span>


                        <span>
                          🚦 {routeOption.trafficLevel}
                        </span>

                      </div>


                      {/* TRAFFIC EFFECT */}

                      <p className="traffic-effect">

                        Traffic adjustment:
                        {' '}
                        ×
                        {routeOption.trafficMultiplier}

                      </p>


                      {/* RECOMMENDED */}

                      {isSelected && (

                        <strong className="recommended-route">

                          🚑 Recommended for ambulance

                        </strong>

                      )}

                    </div>

                  )
                }
              )}

            </div>

          )}

        </section>


        {/* MAP */}

        <section className="map-container">

          <MapContainer
            center={[12.9716, 77.5946]}
            zoom={12}
            className="map"
          >

            {/* Automatically fit map to route */}

            <FitRoute route={route} />


            {/* OpenStreetMap */}

            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />


            {/* AMBULANCE MARKER */}

            {startCoordinates && (

              <Marker
                position={startCoordinates}
                icon={ambulanceIcon}
              >

                <Popup>
                  🚑 Ambulance Location
                </Popup>

              </Marker>

            )}


            {/* HOSPITAL MARKER */}

            {hospitalCoordinates && (

              <Marker
                position={hospitalCoordinates}
                icon={hospitalIcon}
              >

                <Popup>
                  🏥 Hospital Destination
                </Popup>

              </Marker>

            )}


            {/* SELECTED ROUTE */}

            {route && (

              <Polyline
                positions={route}
                color="red"
                weight={6}
              />

            )}

          </MapContainer>

        </section>

      </main>

    </div>
  )
}

export default App