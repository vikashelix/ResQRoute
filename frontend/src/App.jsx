import { useEffect, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  Circle,
} from 'react-leaflet'

import L from 'leaflet'

import 'leaflet/dist/leaflet.css'
import './App.css'

import LocationSearch from './LocationSearch'

// ========================================
// CUSTOM MAP ICONS
// ========================================

// Ambulance starting location pin
const startPinIcon = L.divIcon({
  className: 'custom-map-icon',
  html: `
    <div
      style="
        font-size: 30px;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
      "
    >
      📍
    </div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20],
})

// Hospital icon
const hospitalIcon = L.divIcon({
  className: 'custom-map-icon',
  html: `
    <div
      style="
        font-size: 32px;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
      "
    >
      🏥
    </div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20],
})

// Moving ambulance icon
const movingAmbulanceIcon = L.divIcon({
  className: 'custom-map-icon moving-ambulance',
  html: `
    <div
      style="
        font-size: 36px;
        width: 48px;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        filter: drop-shadow(0 2px 4px rgba(0,0,0,0.4));
      "
    >
      🚑
    </div>
  `,
  iconSize: [48, 48],
  iconAnchor: [24, 24],
  popupAnchor: [0, -24],
})

function App() {

  // ========================================
  // LOCATION STATE
  // ========================================

  const [start, setStart] = useState('')
  const [destination, setDestination] = useState('')

  const [startCoordinates, setStartCoordinates] =
    useState(null)

  const [destinationCoordinates, setDestinationCoordinates] =
    useState(null)

  // ========================================
  // ROUTE STATE
  // ========================================

  const [route, setRoute] = useState([])
  const [routes, setRoutes] = useState([])

  const [selectedRouteId, setSelectedRouteId] =
    useState(null)

  const [routeStarted, setRouteStarted] =
    useState(false)

  // ========================================
  // AMBULANCE GPS STATE
  // ========================================

  const [ambulancePosition, setAmbulancePosition] =
    useState(null)

  // ========================================
  // JUNCTION / DRIVER STATE
  // ========================================

  const [junctions, setJunctions] = useState([])

  const [drivers, setDrivers] = useState([])

  // ========================================
  // GEOCODING
  // ========================================

  const geocodeLocation = async (location) => {

    const url =
      `https://nominatim.openstreetmap.org/search` +
      `?q=${encodeURIComponent(location)}` +
      `&format=jsonv2` +
      `&limit=1` +
      `&countrycodes=in`

    const response =
      await fetch(url)

    if (!response.ok) {

      throw new Error(
        'Location search failed'
      )
    }

    const data =
      await response.json()

    if (data.length === 0) {

      throw new Error(
        `Could not find location: ${location}`
      )
    }

    return [
      parseFloat(data[0].lat),
      parseFloat(data[0].lon),
    ]
  }

  // ========================================
  // GET ROUTE
  // ========================================

  const getRoute = async () => {

    try {

      setRouteStarted(false)

      setAmbulancePosition(null)

      setRoutes([])

      setRoute([])

      // Clear previous drivers
      setDrivers([])

      // ------------------------------------
      // START LOCATION
      // ------------------------------------

      let startCoords =
        startCoordinates

      if (!startCoords) {

        startCoords =
          await geocodeLocation(start)
      }

      // ------------------------------------
      // DESTINATION
      // ------------------------------------

      let destinationCoords =
        destinationCoordinates

      if (!destinationCoords) {

        destinationCoords =
          await geocodeLocation(
            destination
          )
      }

      setStartCoordinates(
        startCoords
      )

      setDestinationCoordinates(
        destinationCoords
      )

      // ------------------------------------
      // OSRM ROUTING
      // ------------------------------------

      const url =
        `https://router.project-osrm.org/route/v1/driving/` +
        `${startCoords[1]},${startCoords[0]};` +
        `${destinationCoords[1]},${destinationCoords[0]}` +
        `?overview=full&geometries=geojson&alternatives=true`

      const response =
        await fetch(url)

      if (!response.ok) {

        throw new Error(
          'Routing request failed'
        )
      }

      const data =
        await response.json()

      if (
        !data.routes ||
        data.routes.length === 0
      ) {

        throw new Error(
          'No route found'
        )
      }

      // ------------------------------------
      // PROCESS ROUTES
      // ------------------------------------

      const processedRoutes =
        data.routes.map(
          (osrmRoute, index) => {

            const routeCoordinates =
              osrmRoute.geometry.coordinates.map(
                ([longitude, latitude]) => [
                  latitude,
                  longitude,
                ]
              )

            // --------------------------------
            // AVERAGE ROUTE SPEED
            // --------------------------------

            const routeSpeed =
              osrmRoute.distance /
              osrmRoute.duration

            // --------------------------------
            // TRAFFIC SCORE
            // --------------------------------

            let trafficScore

            if (routeSpeed >= 14) {

              trafficScore =
                Math.max(
                  10,
                  Math.round(
                    50 -
                    (routeSpeed - 14) * 4
                  )
                )

            } else if (routeSpeed >= 8) {

              trafficScore =
                Math.round(
                  50 +
                  (14 - routeSpeed) * 3.33
                )

            } else {

              trafficScore =
                Math.min(
                  100,
                  Math.round(
                    70 +
                    (8 - routeSpeed) * 5
                  )
                )
            }

            // --------------------------------
            // TRAFFIC MULTIPLIER
            // --------------------------------

            let trafficMultiplier

            if (trafficScore < 40) {

              trafficMultiplier = 1.6

            } else if (
              trafficScore < 70
            ) {

              trafficMultiplier = 1.2

            } else {

              trafficMultiplier = 0.9
            }

            // --------------------------------
            // ESTIMATED DURATION
            // --------------------------------

            const estimatedDuration =
              Math.max(
                1,
                Math.round(
                  (osrmRoute.duration *
                    trafficMultiplier) /
                    60
                )
              )

            return {
              id: index,

              coordinates:
                routeCoordinates,

              distance:
                osrmRoute.distance,

              duration:
                osrmRoute.duration,

              estimatedDuration,

              trafficScore,
            }
          }
        )

      // ------------------------------------
      // RANK ROUTES
      // ------------------------------------

      const rankedRoutes =
        processedRoutes
          .sort((a, b) => {

            if (
              a.estimatedDuration !==
              b.estimatedDuration
            ) {

              return (
                a.estimatedDuration -
                b.estimatedDuration
              )
            }

            return (
              a.distance -
              b.distance
            )
          })
          .map(
            (routeOption, index) => ({
              ...routeOption,
              rank: index,
            })
          )

      setRoutes(
        rankedRoutes
      )

      // ------------------------------------
      // SELECT BEST ROUTE
      // ------------------------------------

      if (
        rankedRoutes.length > 0
      ) {

        setSelectedRouteId(
          rankedRoutes[0].id
        )

        setRoute(
          rankedRoutes[0].coordinates
        )

        // ----------------------------------
        // SIMULATED DRIVER POSITIONS
        // ----------------------------------

        const routeCoordinates =
          rankedRoutes[0].coordinates

        const driverPositions = [
          routeCoordinates[
            Math.floor(
              routeCoordinates.length * 0.2
            )
          ],

          routeCoordinates[
            Math.floor(
              routeCoordinates.length * 0.35
            )
          ],

          routeCoordinates[
            Math.floor(
              routeCoordinates.length * 0.5
            )
          ],

          routeCoordinates[
            Math.floor(
              routeCoordinates.length * 0.65
            )
          ],
        ]

        const simulatedDrivers =
          driverPositions.map(
            (position, index) => ({
              id: index + 1,
              position,
              status: 'approaching',
            })
          )

        setDrivers(
          simulatedDrivers
        )
      }

    } catch (error) {

      console.error(
        'Route calculation failed:',
        error
      )

      alert(
        error.message
      )
    }
  }

  // ========================================
  // SELECT ROUTE
  // ========================================

  const selectRoute = (
    routeOption
  ) => {

    setSelectedRouteId(
      routeOption.id
    )

    setRoute(
      routeOption.coordinates
    )

    setRouteStarted(
      false
    )

    setAmbulancePosition(
      null
    )
  }

  // ========================================
  // SIMULATE AMBULANCE GPS MOVEMENT
  // ========================================

  useEffect(() => {

    if (
      !routeStarted ||
      !route ||
      route.length === 0
    ) {

      return
    }

    let currentIndex = 0

    // Start at beginning
    setAmbulancePosition(
      route[0]
    )

    const movementTimer =
      setInterval(() => {

        currentIndex++

        // --------------------------------
        // DESTINATION REACHED
        // --------------------------------

        if (
          currentIndex >=
          route.length
        ) {

          clearInterval(
            movementTimer
          )

          return
        }

        // --------------------------------
        // UPDATE GPS POSITION
        // --------------------------------

        setAmbulancePosition(
          route[currentIndex]
        )

      }, 1000)

    // ------------------------------------
    // CLEANUP
    // ------------------------------------

    return () => {

      clearInterval(
        movementTimer
      )
    }

  }, [
    route,
    routeStarted,
  ])

  // ========================================
  // AUTOMATIC DRIVER ALERT DETECTION
  // ========================================

  useEffect(() => {

    if (
      !ambulancePosition ||
      drivers.length === 0
    ) {

      return
    }

    setDrivers(
      (currentDrivers) =>
        currentDrivers.map(
          (driver) => {

            const distance =
              L.latLng(
                ambulancePosition
              ).distanceTo(
                L.latLng(
                  driver.position
                )
              )

            // --------------------------------
            // DRIVER ENTERS 500 METRE
            // EMERGENCY CORRIDOR
            // --------------------------------

            if (
              distance <= 500
            ) {

              return {
                ...driver,
                status: 'alerted',
              }
            }

            return driver
          }
        )
    )

  }, [
    ambulancePosition,
  ])

  // ========================================
  // MAP CENTER
  // ========================================

  const mapCenter =
    startCoordinates ||
    [12.9716, 77.5946]

  // ========================================
  // ROUTE COLORS
  // ========================================

  const getRouteColor = (
    routeOption
  ) => {

    if (
      routeOption.rank === 0
    ) {

      return '#00c853'
    }

    if (
      routeOption.rank === 1
    ) {

      return '#ffd600'
    }

    return '#ff1744'
  }

  // ========================================
  // START EMERGENCY ROUTE
  // ========================================

  const startEmergencyRoute = () => {

    if (
      !route ||
      route.length === 0
    ) {

      return
    }

    setRouteStarted(
      true
    )
  }

  // ========================================
  // DRIVER ALERT COUNT
  // ========================================

  const driversAlerted =
    drivers.filter(
      (driver) =>
        driver.status === 'alerted'
    ).length

  // ========================================
  // USER INTERFACE
  // ========================================

  return (

    <div className="app">

      {/* ================================== */}
      {/* HEADER */}
      {/* ================================== */}

      <header className="header">

        <div>

          <h1>
            🚑 ResQRoute
          </h1>

          <p>
            Emergency Vehicle Traffic
            Coordination System
          </p>

        </div>

      </header>

      {/* ================================== */}
      {/* DASHBOARD */}
      {/* ================================== */}

      <div className="dashboard">

        {/* ================================= */}
        {/* SIDEBAR */}
        {/* ================================= */}

        <aside className="sidebar">

          <h2>
            Emergency Route
          </h2>

          {/* START LOCATION */}

          <LocationSearch
            label="Ambulance Location"
            placeholder="Enter ambulance location"
            value={start}
            onChange={(value) => {

              setStart(value)

              setStartCoordinates(
                null
              )
            }}
            onSelect={(location) => {

              setStart(
                location.name
              )

              setStartCoordinates(
                location.coordinates
              )
            }}
          />

          {/* DESTINATION */}

          <LocationSearch
            label="Destination Hospital"
            placeholder="Enter hospital destination"
            value={destination}
            onChange={(value) => {

              setDestination(
                value
              )

              setDestinationCoordinates(
                null
              )
            }}
            onSelect={(location) => {

              setDestination(
                location.name
              )

              setDestinationCoordinates(
                location.coordinates
              )
            }}
          />

          {/* CALCULATE ROUTE */}

          <button
            className="route-button"
            onClick={
              getRoute
            }
          >
            Calculate Emergency Route
          </button>

          {/* START ROUTE */}

          {route.length > 0 && (

            <button
              className="start-button"
              onClick={
                startEmergencyRoute
              }
            >
              🚑 Start Emergency Route
            </button>

          )}

          {/* ================================= */}
          {/* ROUTE OPTIONS */}
          {/* ================================= */}

          {routes.length > 0 && (

            <div className="route-options">

              <h3>
                Available Routes
              </h3>

              {routes.map(
                (routeOption) => (

                  <button
                    key={
                      routeOption.id
                    }
                    className={
                      selectedRouteId ===
                      routeOption.id
                        ? 'route-card selected'
                        : 'route-card'
                    }
                    onClick={() =>
                      selectRoute(
                        routeOption
                      )
                    }
                  >

                    <div>
                      <strong>
                        Route{' '}
                        {routeOption.rank + 1}
                      </strong>
                    </div>

                    <div>
                      ⏱️ ETA:{' '}
                      {
                        routeOption
                          .estimatedDuration
                      } min
                    </div>

                    <div>
                      📊 Traffic Score:{' '}
                      {
                        routeOption
                          .trafficScore
                      }
                      /100
                    </div>

                    <div>
                      📏 Distance:{' '}
                      {(
                        routeOption.distance /
                        1000
                      ).toFixed(2)}
                      km
                    </div>

                  </button>

                )
              )}

            </div>

          )}

          {/* ================================= */}
          {/* EMERGENCY CORRIDOR */}
          {/* ================================= */}

          <div className="corridor-panel">

            <h3>
              🚨 Emergency Corridor
            </h3>

            <p>
              Route status:{' '}
              {routeStarted
                ? '🟢 Active'
                : '⚪ Prepared'}
            </p>

            <p>
              Traffic:{' '}
              {routes.length > 0
                ? '🟡 Simulated'
                : '⚪ Unknown'}
            </p>

            {routes.length > 0 && (

              <p>
                ETA:{' '}
                {
                  routes.find(
                    (r) =>
                      r.id ===
                      selectedRouteId
                  )?.estimatedDuration
                } min
              </p>

            )}

          </div>

          {/* ================================= */}
          {/* CLEARANCE STATUS */}
          {/* ================================= */}

          <div className="clearance-panel">

            <h3>
              Clearance Status
            </h3>

            {junctions.map(
              (junction) => (

                <div
                  key={
                    junction.id
                  }
                  className="junction"
                >

                  <span>
                    {junction.status ===
                    'notified'
                      ? '🟢'
                      : '🟡'}
                  </span>

                  <span>
                    {junction.name}
                  </span>

                  <span>
                    {junction.status}
                  </span>

                </div>

              )
            )}

          </div>

          {/* ================================= */}
          {/* DRIVER ALERTS */}
          {/* ================================= */}

          <div className="driver-alerts">

            <h3>
              📱 Driver Alerts
            </h3>

            <p>
              Drivers alerted:{' '}
              <strong>
                {driversAlerted}
              </strong>
              {' / '}
              {drivers.length}
            </p>

          </div>

        </aside>

        {/* ================================= */}
        {/* MAP */}
        {/* ================================= */}

        <main className="map-container">

          <MapContainer
            center={mapCenter}
            zoom={13}
            style={{
              height: '100%',
              width: '100%',
            }}
          >

            {/* ============================= */}
            {/* OPENSTREETMAP */}
            {/* ============================= */}

            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* ============================= */}
            {/* AMBULANCE STARTING LOCATION */}
            {/* ============================= */}

            {startCoordinates && (

              <Marker
                position={
                  startCoordinates
                }
                icon={
                  startPinIcon
                }
              >

                <Popup>
                  📍 Ambulance Starting Location
                </Popup>

              </Marker>

            )}

            {/* ============================= */}
            {/* HOSPITAL */}
            {/* ============================= */}

            {destinationCoordinates && (

              <Marker
                position={
                  destinationCoordinates
                }
                icon={
                  hospitalIcon
                }
              >

                <Popup>
                  🏥 Destination Hospital
                </Popup>

              </Marker>

            )}

            {/* ============================= */}
            {/* ROUTES */}
            {/* ============================= */}

            {routes.map(
              (routeOption) => (

                <Polyline
                  key={
                    routeOption.id
                  }
                  positions={
                    routeOption.coordinates
                  }
                  pathOptions={{
                    color:
                      getRouteColor(
                        routeOption
                      ),

                    weight:
                      selectedRouteId ===
                      routeOption.id
                        ? 8
                        : 5,

                    opacity:
                      selectedRouteId ===
                      routeOption.id
                        ? 1
                        : 0.65,
                  }}
                />

              )
            )}

            {/* ============================= */}
            {/* SIMULATED DRIVERS */}
            {/* ============================= */}

            {drivers.map(
              (driver) => (

                <Circle
                  key={
                    driver.id
                  }
                  center={
                    driver.position
                  }
                  radius={40}
                  pathOptions={{
                    color:
                      driver.status === 'alerted'
                        ? 'green'
                        : 'blue',

                    fillColor:
                      driver.status === 'alerted'
                        ? 'green'
                        : 'blue',

                    fillOpacity: 0.6,
                  }}
                >

                  <Popup>

                    🚗 Driver {driver.id}

                    <br />

                    Status:{' '}

                    {driver.status === 'alerted'
                      ? '🟢 Alerted'
                      : '🔵 Approaching'}

                  </Popup>

                </Circle>

              )
            )}

            {/* ============================= */}
            {/* MOVING AMBULANCE */}
            {/* ============================= */}

            {ambulancePosition && (

              <Marker
                position={
                  ambulancePosition
                }
                icon={
                  movingAmbulanceIcon
                }
              >

                <Popup>

                  🚑 Ambulance

                  <br />

                  Live simulated GPS

                </Popup>

              </Marker>

            )}

            {/* ============================= */}
            {/* EMERGENCY CORRIDOR */}
            {/* ============================= */}

            {ambulancePosition && (

              <Circle
                center={
                  ambulancePosition
                }
                radius={500}
                pathOptions={{
                  color: 'red',
                  fillColor: 'red',
                  fillOpacity: 0.15,
                }}
              />

            )}

          </MapContainer>

        </main>

      </div>

    </div>
  )
}

export default App
