import { useEffect, useState, Fragment as ReactFragment } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Tooltip,
  Polyline,
  Circle,
  CircleMarker,
} from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './App.css'

// ============================================================
// LOCATION SEARCH
// ============================================================

function LocationSearch({
  value,
  onChange,
  onSelect,
  placeholder,
  type = 'location',
}) {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const query = value.trim()

    if (query.length < 3) {
      setResults([])
      return
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true)

        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(
            query
          )}`,
          {
            headers: {
              Accept: 'application/json',
            },
          }
        )

        if (!response.ok) {
          throw new Error('Location search failed')
        }

        const data = await response.json()

        const filteredResults =
          type === 'hospital'
            ? data.filter((item) => {
                const text = `${item.display_name} ${
                  item.type || ''
                } ${item.class || ''}`.toLowerCase()

                return (
                  text.includes('hospital') ||
                  text.includes('medical') ||
                  text.includes('clinic')
                )
              })
            : data

        setResults(filteredResults)
      } catch (error) {
        console.error('Location search failed:', error)
        setResults([])
      } finally {
        setLoading(false)
      }
    }, 500)

    return () => clearTimeout(timer)
  }, [value, type])

  return (
    <div className="location-search">
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />

      {loading && (
        <div className="search-loading">
          Searching...
        </div>
      )}

      {results.length > 0 && (
        <div className="search-results">
          {results.map((item) => (
            <button
              type="button"
              key={item.place_id}
              onClick={() => {
                onSelect([
                  Number(item.lat),
                  Number(item.lon),
                ])
                onChange(item.display_name)
                setResults([])
              }}
            >
              {item.display_name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================
// LEAFLET ICONS
// ============================================================

const startPinIcon = L.divIcon({
  className: '',
  html: `
    <div style="
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: #1976d2;
      border: 4px solid white;
      box-shadow: 0 3px 12px rgba(0,0,0,0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    ">
      🚑
    </div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
})

const hospitalIcon = L.divIcon({
  className: '',
  html: `
    <div style="
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: #d32f2f;
      border: 4px solid white;
      box-shadow: 0 3px 12px rgba(0,0,0,0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
    ">
      🏥
    </div>
  `,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
})

const movingAmbulanceIcon = L.divIcon({
  className: '',
  html: `
    <div style="
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: #00c853;
      border: 4px solid white;
      box-shadow: 0 3px 15px rgba(0,0,0,0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 21px;
    ">
      🚑
    </div>
  `,
  iconSize: [42, 42],
  iconAnchor: [21, 21],
})

// ============================================================
// CONSTANTS
// ============================================================

const SECTOR_LENGTH_METERS = 3000

// ============================================================
// DISTANCE HELPERS
// ============================================================

function distanceBetweenPoints(pointA, pointB) {
  if (!pointA || !pointB) {
    return 0
  }

  const lat1 = pointA[0]
  const lon1 = pointA[1]

  const lat2 = pointB[0]
  const lon2 = pointB[1]

  const R = 6371000

  const lat1Rad = (lat1 * Math.PI) / 180
  const lat2Rad = (lat2 * Math.PI) / 180

  const deltaLat =
    ((lat2 - lat1) * Math.PI) / 180

  const deltaLon =
    ((lon2 - lon1) * Math.PI) / 180

  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1Rad) *
      Math.cos(lat2Rad) *
      Math.sin(deltaLon / 2) ** 2

  const c =
    2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return R * c
}

function findRouteIndexAtDistance(
  routeCoordinates,
  targetDistance
) {
  if (
    !routeCoordinates ||
    routeCoordinates.length === 0
  ) {
    return 0
  }

  let accumulatedDistance = 0

  for (
    let index = 1;
    index < routeCoordinates.length;
    index++
  ) {
    accumulatedDistance += distanceBetweenPoints(
      routeCoordinates[index - 1],
      routeCoordinates[index]
    )

    if (accumulatedDistance >= targetDistance) {
      return index
    }
  }

  return routeCoordinates.length - 1
}

// ============================================================
// SECTOR CREATION
// ============================================================

function createSectors(
  routeCoordinates,
  trafficSamples = [],
  fallbackTrafficScore = 0
) {
  if (
    !routeCoordinates ||
    routeCoordinates.length < 2
  ) {
    return []
  }

  const sectors = []

  let currentStartIndex = 0
  let accumulatedDistance = 0
  let sectorId = 1

  for (
    let index = 1;
    index < routeCoordinates.length;
    index++
  ) {
    accumulatedDistance += distanceBetweenPoints(
      routeCoordinates[index - 1],
      routeCoordinates[index]
    )

    if (
      accumulatedDistance >=
        SECTOR_LENGTH_METERS ||
      index === routeCoordinates.length - 1
    ) {
      const startIndex = currentStartIndex
      const endIndex = index

      const samplesInSector =
        trafficSamples.filter(
          (sample) =>
            sample.routeIndex >= startIndex &&
            sample.routeIndex <= endIndex
        )

      let trafficScore = fallbackTrafficScore

      if (samplesInSector.length > 0) {
        trafficScore =
          samplesInSector.reduce(
            (sum, sample) =>
              sum + Number(sample.trafficScore || 0),
            0
          ) / samplesInSector.length
      }

      let status = 'clear'

      if (trafficScore >= 70) {
        status = 'critical'
      } else if (trafficScore >= 45) {
        status = 'congested'
      } else if (trafficScore >= 20) {
        status = 'slow'
      }

      sectors.push({
        id: sectorId,
        name: `Sector ${sectorId}`,
        startIndex,
        endIndex,
        trafficScore,
        status,
        distance:
          Math.min(
            accumulatedDistance,
            SECTOR_LENGTH_METERS
          ),
        alerted: false,
        clearing: false,
        cleared: false,
      })

      sectorId += 1

      currentStartIndex = index
      accumulatedDistance = 0
    }
  }

  return sectors
}

// ============================================================
// JUNCTION CREATION
// ============================================================

function createJunctions(routeCoordinates) {
  if (
    !routeCoordinates ||
    routeCoordinates.length < 5
  ) {
    return []
  }

  const junctions = []

  const junctionCount = Math.min(
    4,
    Math.max(
      2,
      Math.floor(routeCoordinates.length / 35)
    )
  )

  for (let index = 1; index <= junctionCount; index++) {
    const ratio = index / (junctionCount + 1)

    const routeIndex = Math.floor(
      ratio * (routeCoordinates.length - 1)
    )

    const coordinate =
      routeCoordinates[routeIndex]

    if (coordinate) {
      junctions.push({
        id: index,
        name: `Junction ${index}`,
        position: coordinate,
        status: 'approaching',
        routeIndex,
      })
    }
  }

  return junctions
}

// ============================================================
// APP
// ============================================================

function App() {
  const [start, setStart] = useState('')
  const [destination, setDestination] = useState('')

  const [startCoordinates, setStartCoordinates] =
    useState(null)

  const [
    destinationCoordinates,
    setDestinationCoordinates,
  ] = useState(null)

  const [route, setRoute] = useState([])
  const [routes, setRoutes] = useState([])

  const [selectedRouteId, setSelectedRouteId] =
    useState(null)

  const [routeStarted, setRouteStarted] =
    useState(false)

  const [ambulancePosition, setAmbulancePosition] =
    useState(null)

  const [junctions, setJunctions] = useState([])
  const [sectors, setSectors] = useState([])

  const [
    hoveredDashboardSector,
    setHoveredDashboardSector,
  ] = useState(null)

  const [trafficLoading, setTrafficLoading] =
    useState(false)

  // ==========================================================
  // GEOCODING
  // ==========================================================

  const geocodeLocation = async (query) => {
    const trimmedQuery = query.trim()

    if (!trimmedQuery) {
      throw new Error(
        'Please enter a valid location.'
      )
    }

    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(
        trimmedQuery
      )}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    )

    if (!response.ok) {
      throw new Error(
        'Unable to search for the location.'
      )
    }

    const data = await response.json()

    if (!data || data.length === 0) {
      throw new Error(
        `Could not find location: ${trimmedQuery}`
      )
    }

    return [
      Number(data[0].lat),
      Number(data[0].lon),
    ]
  }

  // ==========================================================
  // ROUTE SAMPLING
  // ==========================================================

  const sampleRoutePoints = (
    coordinates,
    sampleCount = 8
  ) => {
    if (
      !coordinates ||
      coordinates.length === 0
    ) {
      return []
    }

    if (coordinates.length <= sampleCount) {
      return coordinates.map(
        (coordinate, index) => ({
          coordinate,
          routeIndex: index,
        })
      )
    }

    const samples = []

    for (
      let index = 0;
      index < sampleCount;
      index++
    ) {
      const ratio =
        index / (sampleCount - 1)

      const routeIndex = Math.min(
        coordinates.length - 1,
        Math.floor(
          ratio * (coordinates.length - 1)
        )
      )

      samples.push({
        coordinate: coordinates[routeIndex],
        routeIndex,
      })
    }

    return samples
  }

  // ==========================================================
  // TOMTOM TRAFFIC
  // ==========================================================

  const getTrafficForPoint = async (
    coordinate
  ) => {
    try {
      const response = await fetch(
        `/api/traffic?lat=${encodeURIComponent(
          coordinate[0]
        )}&lon=${encodeURIComponent(
          coordinate[1]
        )}`
      )

      if (!response.ok) {
        throw new Error(
          'Traffic request failed'
        )
      }

      const data = await response.json()

      const currentSpeed = Number(
        data.currentSpeed
      )

      const freeFlowSpeed = Number(
        data.freeFlowSpeed
      )

      if (
        !Number.isFinite(currentSpeed) ||
        !Number.isFinite(freeFlowSpeed) ||
        freeFlowSpeed <= 0
      ) {
        throw new Error(
          'Invalid traffic data'
        )
      }

      const congestionRatio =
        Math.max(
          0,
          Math.min(
            1,
            1 -
              currentSpeed /
                freeFlowSpeed
          )
        )

      const trafficScore =
        congestionRatio * 100

      return {
        ...data,
        trafficScore,
        trafficMultiplier:
          currentSpeed > 0
            ? freeFlowSpeed /
              currentSpeed
            : 1,
      }
    } catch (error) {
      console.error(
        'Traffic lookup failed:',
        error
      )

      return {
        currentSpeed: null,
        freeFlowSpeed: null,
        currentTravelTime: null,
        freeFlowTravelTime: null,
        confidence: null,
        roadClosure: false,
        trafficScore: 0,
        trafficMultiplier: 1,
        trafficAvailable: false,
      }
    }
  }

  // ==========================================================
  // ROUTE TRAFFIC
  // ==========================================================

  const getRouteTraffic = async (
    coordinates
  ) => {
    const samples = sampleRoutePoints(
      coordinates,
      8
    )

    const trafficSamples =
      await Promise.all(
        samples.map(async (sample) => {
          const traffic =
            await getTrafficForPoint(
              sample.coordinate
            )

          return {
            ...traffic,
            routeIndex:
              sample.routeIndex,
            coordinate:
              sample.coordinate,
          }
        })
      )

    const validSamples =
      trafficSamples.filter(
        (sample) =>
          sample.trafficAvailable &&
          Number.isFinite(
            sample.trafficScore
          )
      )

    const trafficScore =
      validSamples.length > 0
        ? validSamples.reduce(
            (sum, sample) =>
              sum + sample.trafficScore,
            0
          ) / validSamples.length
        : 0

    const trafficMultiplier =
      validSamples.length > 0
        ? validSamples.reduce(
            (sum, sample) =>
              sum +
              sample.trafficMultiplier,
            0
          ) / validSamples.length
        : 1

    const hasRoadClosure =
      trafficSamples.some(
        (sample) =>
          sample.roadClosure === true
      )

    return {
      trafficSamples,
      trafficScore,
      trafficMultiplier,
      hasRoadClosure,
    }
  }

  // ==========================================================
  // SECTOR TRAFFIC
  // ==========================================================

  const getSectorTraffic = async (
    coordinates
  ) => {
    const samples = sampleRoutePoints(
      coordinates,
      Math.min(12, coordinates.length)
    )

    const trafficSamples =
      await Promise.all(
        samples.map(async (sample) => {
          const traffic =
            await getTrafficForPoint(
              sample.coordinate
            )

          return {
            ...traffic,
            routeIndex:
              sample.routeIndex,
          }
        })
      )

    return createSectors(
      coordinates,
      trafficSamples,
      0
    )
  }

  // ==========================================================
  // TRAFFIC STATUS HELPERS
  // ==========================================================

  const getTrafficLabel = (score) => {
    if (score >= 70) {
      return 'Critical'
    }

    if (score >= 45) {
      return 'Congested'
    }

    if (score >= 20) {
      return 'Slow'
    }

    return 'Normal'
  }

  const getSectorColor = (status) => {
    if (status === 'critical') {
      return '#d50000'
    }

    if (status === 'congested') {
      return '#ff6d00'
    }

    if (status === 'slow') {
      return '#ffd600'
    }

    if (status === 'cleared') {
      return '#00c853'
    }

    return '#00c853'
  }

  const getSectorStatusText = (sector) => {
    if (sector.cleared) {
      return 'Cleared'
    }

    if (sector.clearing) {
      return 'Clearing'
    }

    if (sector.alerted) {
      return 'Alerted'
    }

    return getTrafficLabel(
      sector.trafficScore
    )
  }

  // ==========================================================
  // CALCULATE ROUTES
  // ==========================================================

  const getRoute = async () => {
    if (trafficLoading) {
      return
    }

    try {
      setTrafficLoading(true)

      setRouteStarted(false)
      setAmbulancePosition(null)
      setSectors([])
      setJunctions([])
      setRoutes([])
      setSelectedRouteId(null)

      let startPoint =
        startCoordinates

      let destinationPoint =
        destinationCoordinates

      if (!startPoint) {
        startPoint =
          await geocodeLocation(start)

        setStartCoordinates(
          startPoint
        )
      }

      if (!destinationPoint) {
        destinationPoint =
          await geocodeLocation(
            destination
          )

        setDestinationCoordinates(
          destinationPoint
        )
      }

      const response = await fetch(
        `/api/routes?startLat=${encodeURIComponent(
          startPoint[0]
        )}` +
          `&startLon=${encodeURIComponent(
            startPoint[1]
          )}` +
          `&destinationLat=${encodeURIComponent(
            destinationPoint[0]
          )}` +
          `&destinationLon=${encodeURIComponent(
            destinationPoint[1]
          )}`
      )

      if (!response.ok) {
        let errorMessage =
          'Route calculation failed.'

        try {
          const errorData =
            await response.json()

          if (errorData?.error) {
            errorMessage =
              errorData.error
          }
        } catch {
          // Ignore JSON parsing errors.
        }

        throw new Error(errorMessage)
      }

      const data =
        await response.json()

      if (
        !data.routes ||
        !Array.isArray(data.routes) ||
        data.routes.length === 0
      ) {
        throw new Error(
          'No route was found.'
        )
      }

      console.log(
        `Received ${data.routes.length} routes from backend`
      )

      // --------------------------------------------------------
      // PROCESS ALL TOMTOM ROUTES
      // --------------------------------------------------------

      const processedRoutes =
        await Promise.all(
          data.routes.map(
            async (
              tomTomRoute,
              index
            ) => {
              const coordinates =
                tomTomRoute.coordinates

              const traffic =
                await getRouteTraffic(
                  coordinates
                )

              const estimatedDuration =
                Number.isFinite(
                  tomTomRoute.travelTimeInSeconds
                )
                  ? tomTomRoute.travelTimeInSeconds
                  : traffic.trafficMultiplier *
                    tomTomRoute.duration

              return {
                id: index + 1,

                coordinates,

                distance:
                  tomTomRoute.distance,

                duration:
                  tomTomRoute.duration,

                estimatedDuration,

                trafficScore:
                  traffic.trafficScore,

                trafficSamples:
                  traffic.trafficSamples,

                hasRoadClosure:
                  traffic.hasRoadClosure ||
                  Boolean(
                    tomTomRoute.hasRoadClosure
                  ),
              }
            }
          )
        )

      // --------------------------------------------------------
      // SORT ROUTES BY ESTIMATED TIME
      // --------------------------------------------------------

      const rankedRoutes =
        processedRoutes
          .sort(
            (a, b) =>
              a.estimatedDuration -
                b.estimatedDuration ||
              a.distance -
                b.distance
          )
          .map(
            (
              routeItem,
              index
            ) => ({
              ...routeItem,
              rank: index,
            })
          )

      console.log(
        'Ranked routes:',
        rankedRoutes
      )

      setRoutes(rankedRoutes)

      // --------------------------------------------------------
      // SELECT BEST ROUTE INITIALLY
      // --------------------------------------------------------

      const bestRoute =
        rankedRoutes[0]

      setRoute(
        bestRoute.coordinates
      )

      setSelectedRouteId(
        bestRoute.id
      )

      const sectorTraffic =
        await getSectorTraffic(
          bestRoute.coordinates
        )

      setSectors(
        sectorTraffic
      )
    } catch (error) {
      console.error(
        'Route calculation failed:',
        error
      )

      alert(
        error.message ||
          'Unable to calculate route.'
      )
    } finally {
      setTrafficLoading(false)
    }
  }

  // ==========================================================
  // SELECT ALTERNATIVE ROUTE
  // ==========================================================

  const selectRoute = async (
    routeOption
  ) => {
    if (trafficLoading) {
      return
    }

    try {
      setTrafficLoading(true)

      setSelectedRouteId(
        routeOption.id
      )

      setRoute(
        routeOption.coordinates
      )

      setRouteStarted(false)
      setAmbulancePosition(null)
      setSectors([])

      const sectorTraffic =
        await getSectorTraffic(
          routeOption.coordinates
        )

      setSectors(
        sectorTraffic
      )
    } catch (error) {
      console.error(
        'Sector traffic analysis failed:',
        error
      )

      setSectors(
        createSectors(
          routeOption.coordinates,
          routeOption.trafficSamples,
          routeOption.trafficScore
        )
      )
    } finally {
      setTrafficLoading(false)
    }
  }

  // ==========================================================
  // JUNCTION GENERATION
  // ==========================================================

  useEffect(() => {
    if (
      route &&
      route.length > 1
    ) {
      setJunctions(
        createJunctions(route)
      )
    } else {
      setJunctions([])
    }
  }, [route])

  // ==========================================================
  // AMBULANCE SIMULATION
  // ==========================================================

  useEffect(() => {
    if (
      !routeStarted ||
      !route ||
      route.length < 2
    ) {
      return
    }

    let currentIndex = 0

    setAmbulancePosition(
      route[0]
    )

    const interval =
      setInterval(() => {
        currentIndex += 1

        if (
          currentIndex >=
          route.length
        ) {
          currentIndex =
            route.length - 1

          setAmbulancePosition(
            route[currentIndex]
          )

          clearInterval(interval)

          return
        }

        setAmbulancePosition(
          route[currentIndex]
        )
      }, 350)

    return () => {
      clearInterval(interval)
    }
  }, [
    routeStarted,
    route,
  ])

  // ==========================================================
  // SECTOR SIMULATION
  // ==========================================================

  useEffect(() => {
    if (
      !routeStarted ||
      sectors.length === 0
    ) {
      return
    }

    const interval =
      setInterval(() => {
        setSectors(
          (previousSectors) => {
            if (
              previousSectors.length ===
              0
            ) {
              return previousSectors
            }

            const next =
              previousSectors.map(
                (sector) => ({
                  ...sector,
                })
              )

            const currentIndex =
              next.findIndex(
                (sector) =>
                  !sector.cleared
              )

            if (
              currentIndex === -1
            ) {
              return next
            }

            const current =
              next[currentIndex]

            if (!current.alerted) {
              current.alerted = true
              return next
            }

            if (!current.clearing) {
              current.clearing = true
              return next
            }

            current.cleared = true
            current.clearing = false
            current.status = 'cleared'

            return next
          }
        )
      }, 2500)

    return () => {
      clearInterval(interval)
    }
  }, [
    routeStarted,
    sectors.length,
  ])

  // ==========================================================
  // JUNCTION SIMULATION
  // ==========================================================

  useEffect(() => {
    if (
      !routeStarted ||
      junctions.length === 0
    ) {
      return
    }

    const interval =
      setInterval(() => {
        setJunctions(
          (previousJunctions) => {
            const next =
              previousJunctions.map(
                (junction) => ({
                  ...junction,
                })
              )

            const currentIndex =
              next.findIndex(
                (junction) =>
                  junction.status !==
                  'cleared'
              )

            if (
              currentIndex === -1
            ) {
              return next
            }

            const current =
              next[currentIndex]

            if (
              current.status ===
              'approaching'
            ) {
              current.status =
                'alerted'
            } else if (
              current.status ===
              'alerted'
            ) {
              current.status =
                'clearing'
            } else if (
              current.status ===
              'clearing'
            ) {
              current.status =
                'cleared'
            }

            return next
          }
        )
      }, 3000)

    return () => {
      clearInterval(interval)
    }
  }, [
    routeStarted,
    junctions.length,
  ])

  // ==========================================================
  // JUNCTION HELPERS
  // ==========================================================

  const getJunctionColor = (
    status
  ) => {
    if (status === 'cleared') {
      return '#00c853'
    }

    if (status === 'clearing') {
      return '#ffd600'
    }

    if (status === 'alerted') {
      return '#ff6d00'
    }

    return '#1976d2'
  }

  const getJunctionStatusText = (
    status
  ) => {
    if (status === 'cleared') {
      return 'Cleared'
    }

    if (status === 'clearing') {
      return 'Clearing'
    }

    if (status === 'alerted') {
      return 'Alerted'
    }

    return 'Approaching'
  }

  const StatusCircle = ({
    color,
  }) => (
    <span
      style={{
        display: 'inline-block',
        width: '9px',
        height: '9px',
        borderRadius: '50%',
        background: color,
        marginRight: '7px',
      }}
    />
  )

  const junctionsCleared =
    junctions.length > 0 &&
    junctions.every(
      (junction) =>
        junction.status ===
        'cleared'
    )

  const sectorsCleared =
    sectors.length > 0 &&
    sectors.every(
      (sector) =>
        sector.cleared
    )

  // ==========================================================
  // ACTIVE / NEXT SECTORS
  // ==========================================================

  const activeSector =
    sectors.find(
      (sector) =>
        !sector.cleared
    )

  const nextSector =
    activeSector
      ? sectors[
          sectors.indexOf(
            activeSector
          ) + 1
        ]
      : null

  const followingSector =
    nextSector
      ? sectors[
          sectors.indexOf(
            nextSector
          ) + 1
        ]
      : null

  // ==========================================================
  // SELECTED ROUTE
  // ==========================================================

  const selectedRoute =
    routes.find(
      (routeOption) =>
        routeOption.id ===
        selectedRouteId
    )

  const etaMinutes =
    selectedRoute
      ? Math.max(
          1,
          Math.round(
            selectedRoute.estimatedDuration /
              60
          )
        )
      : null

  // ==========================================================
  // MAP CENTER
  // ==========================================================

  const mapCenter =
    startCoordinates ||
    destinationCoordinates ||
    [12.9716, 77.5946]

  // ==========================================================
  // START EMERGENCY ROUTE
  // ==========================================================

  const startEmergencyRoute =
    () => {
      if (
        !route ||
        route.length < 2
      ) {
        alert(
          'Please calculate a route first.'
        )
        return
      }

      setRouteStarted(true)

      setAmbulancePosition(
        route[0]
      )
    }

  // ==========================================================
  // RESET
  // ==========================================================

  const resetRoute = () => {
    setRoute([])
    setRoutes([])
    setSelectedRouteId(null)
    setRouteStarted(false)
    setAmbulancePosition(null)
    setJunctions([])
    setSectors([])
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="app">
      {/* ====================================================
          HEADER
      ==================================================== */}

      <header className="app-header">
        <div>
          <h1>
            🚑 ResQRoute
          </h1>

          <p>
            Emergency Vehicle Traffic
            Coordination System
          </p>
        </div>

        <div className="system-status">
          <span className="status-dot" />
          System Online
        </div>
      </header>

      {/* ====================================================
          ROUTE INPUT
      ==================================================== */}

      <section className="route-section">
        <div className="route-inputs">
          <div className="input-group">
            <label>
              Ambulance Location
            </label>

            <LocationSearch
              value={start}
              onChange={(value) => {
                setStart(value)
                setStartCoordinates(
                  null
                )
              }}
              onSelect={(
                coordinates
              ) => {
                setStartCoordinates(
                  coordinates
                )
              }}
              placeholder="Enter ambulance location"
            />
          </div>

          <div className="input-group">
            <label>
              Hospital Destination
            </label>

            <LocationSearch
              value={destination}
              onChange={(value) => {
                setDestination(
                  value
                )
                setDestinationCoordinates(
                  null
                )
              }}
              onSelect={(
                coordinates
              ) => {
                setDestinationCoordinates(
                  coordinates
                )
              }}
              placeholder="Enter hospital destination"
              type="hospital"
            />
          </div>

          <button
            className="emergency-button"
            onClick={
              getRoute
            }
            disabled={
              trafficLoading
            }
          >
            {trafficLoading
              ? '⏳ Calculating...'
              : '🚨 Calculate Emergency Route'}
          </button>
        </div>
      </section>

      {/* ====================================================
          STATUS CARDS
      ==================================================== */}

      <section className="status-cards">
        <div className="status-card">
          <span className="status-card-label">
            Traffic
          </span>

          <strong>
            {selectedRoute
              ? getTrafficLabel(
                  selectedRoute.trafficScore
                )
              : 'Normal'}
          </strong>
        </div>

        <div className="status-card">
          <span className="status-card-label">
            ETA
          </span>

          <strong>
            {etaMinutes
              ? `${etaMinutes} min`
              : '-- min'}
          </strong>
        </div>

        <div className="status-card">
          <span className="status-card-label">
            Route
          </span>

          <strong>
            {routeStarted
              ? 'Emergency Active'
              : routes.length > 0
              ? 'Ready'
              : 'Not started'}
          </strong>
        </div>

        <div className="status-card">
          <span className="status-card-label">
            Sectors
          </span>

          <strong>
            {sectors.length > 0
              ? `${sectors.length} × 3 km`
              : '--'}
          </strong>
        </div>
      </section>

      {/* ====================================================
          MAP
      ==================================================== */}

      <section className="map-section">
        <MapContainer
          center={mapCenter}
          zoom={13}
          scrollWheelZoom={true}
          style={{
            height: '600px',
            width: '100%',
          }}
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* ------------------------------------------------
              START MARKER
          ------------------------------------------------ */}

          {startCoordinates && (
            <Marker
              position={
                startCoordinates
              }
              icon={startPinIcon}
            >
              <Popup>
                <strong>
                  Ambulance Start
                </strong>
                <br />
                {start}
              </Popup>
            </Marker>
          )}

          {/* ------------------------------------------------
              DESTINATION MARKER
          ------------------------------------------------ */}

          {destinationCoordinates && (
            <Marker
              position={
                destinationCoordinates
              }
              icon={hospitalIcon}
            >
              <Popup>
                <strong>
                  Hospital Destination
                </strong>
                <br />
                {destination}
              </Popup>
            </Marker>
          )}

          {/* =================================================
              3 KM SECTOR VISUALIZATION
              ================================================= */}

          {sectors.map(
            (sector) => {
              const sectorColor =
                getSectorColor(
                  sector.cleared
                    ? 'cleared'
                    : sector.status
                )

              const segment =
                route.slice(
                  sector.startIndex,
                  Math.max(
                    sector.startIndex +
                      2,
                    sector.endIndex + 1
                  )
                )

              if (
                segment.length < 2
              ) {
                return null
              }

              const midpoint =
                segment[
                  Math.floor(
                    segment.length /
                      2
                  )
                ]

              return (
                <ReactFragment
                  key={`sector-${sector.id}`}
                >
                  {/* IMPORTANT:
                      Reduced width and opacity so
                      sectors do not cover route lines.
                  */}
                  <Polyline
                    positions={
                      segment
                    }
                    pathOptions={{
                      color:
                        sectorColor,
                      weight: 7,
                      opacity: 0.55,
                      interactive:
                        false,
                    }}
                  />

                  <CircleMarker
                    center={
                      midpoint
                    }
                    radius={12}
                    pathOptions={{
                      color:
                        sectorColor,
                      fillColor:
                        sectorColor,
                      fillOpacity: 0.95,
                      weight: 3,
                    }}
                  >
                    <Tooltip
                      direction="top"
                      offset={[
                        0,
                        -10,
                      ]}
                      permanent={
                        hoveredDashboardSector ===
                        sector.id
                      }
                    >
                      {`S${sector.id}`}
                    </Tooltip>

                    <Popup>
                      <strong>
                        Sector{' '}
                        {sector.id}
                      </strong>

                      <br />

                      Status:{' '}
                      {getSectorStatusText(
                        sector
                      )}

                      <br />

                      Traffic:{' '}
                      {Math.round(
                        sector.trafficScore
                      )}
                      %
                    </Popup>
                  </CircleMarker>
                </ReactFragment>
              )
            }
          )}

          {/* =================================================
              ROUTES

              IMPORTANT:
              Routes are intentionally rendered AFTER
              sector polylines so they remain visible.
              ================================================= */}

          {routes.map(
            (routeOption) => {
              let routeColor =
                '#f44336'

              // Route 1 = BLUE
              if (
                routeOption.rank === 0
              ) {
                routeColor =
                  '#2196f3'
              }

              // Route 2 = YELLOW
              else if (
                routeOption.rank === 1
              ) {
                routeColor =
                  '#ffd600'
              }

              // Route 3 = RED
              else if (
                routeOption.rank === 2
              ) {
                routeColor =
                  '#f44336'
              }

              const isSelected =
                routeOption.id ===
                selectedRouteId

              const isThirdRoute =
                routeOption.rank ===
                2

              return (
                <Polyline
                  key={
                    routeOption.id
                  }
                  positions={
                    routeOption.coordinates
                  }
                  pathOptions={{
                    color:
                      routeColor,

                    // Selected route is always
                    // visually strongest.
                    weight:
                      isSelected
                        ? 9
                        : 6,

                    opacity:
                      isSelected
                        ? 1
                        : 0.9,

                    // Third route is dashed so
                    // overlapping geometry remains
                    // distinguishable.
                    dashArray:
                      isThirdRoute
                        ? '12 8'
                        : undefined,

                    dashOffset:
                      isThirdRoute
                        ? '0'
                        : undefined,

                    lineCap:
                      'round',

                    lineJoin:
                      'round',
                  }}
                  eventHandlers={{
                    click: () =>
                      selectRoute(
                        routeOption
                      ),
                  }}
                />
              )
            }
          )}

          {/* ------------------------------------------------
              JUNCTIONS
          ------------------------------------------------ */}

          {junctions.map(
            (junction) => {
              const color =
                getJunctionColor(
                  junction.status
                )

              return (
                <CircleMarker
                  key={
                    `junction-${junction.id}`
                  }
                  center={
                    junction.position
                  }
                  radius={9}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: 1,
                    weight: 3,
                  }}
                >
                  <Popup>
                    <strong>
                      {junction.name}
                    </strong>

                    <br />

                    Status:{' '}
                    {getJunctionStatusText(
                      junction.status
                    )}
                  </Popup>

                  <Tooltip>
                    {junction.name}:{' '}
                    {getJunctionStatusText(
                      junction.status
                    )}
                  </Tooltip>
                </CircleMarker>
              )
            }
          )}

          {/* ------------------------------------------------
              AMBULANCE POSITION
          ------------------------------------------------ */}

          {ambulancePosition && (
            <>
              <Circle
                center={
                  ambulancePosition
                }
                radius={150}
                pathOptions={{
                  color:
                    '#00c853',
                  fillColor:
                    '#00c853',
                  fillOpacity: 0.12,
                  weight: 2,
                }}
              />

              <Marker
                position={
                  ambulancePosition
                }
                icon={
                  movingAmbulanceIcon
                }
              >
                <Popup>
                  <strong>
                    Emergency Ambulance
                  </strong>

                  <br />

                  Status:{' '}
                  {routeStarted
                    ? 'Emergency Route Active'
                    : 'Waiting'}
                </Popup>
              </Marker>
            </>
          )}
        </MapContainer>
      </section>

      {/* ====================================================
          ROUTE OPTIONS
      ==================================================== */}

      {routes.length > 0 && (
        <section className="routes-section">
          <div className="section-heading">
            <h2>
              Available Emergency Routes
            </h2>

            <p>
              TomTom calculated{' '}
              {routes.length}{' '}
              route
              {routes.length > 1
                ? 's'
                : ''}
              .
            </p>
          </div>

          <div className="route-cards">
            {routes.map(
              (routeOption) => {
                const isSelected =
                  routeOption.id ===
                  selectedRouteId

                let routeColor =
                  '#f44336'

                if (
                  routeOption.rank ===
                  0
                ) {
                  routeColor =
                    '#2196f3'
                } else if (
                  routeOption.rank ===
                  1
                ) {
                  routeColor =
                    '#ffd600'
                }

                return (
                  <button
                    type="button"
                    key={
                      routeOption.id
                    }
                    className={`route-card ${
                      isSelected
                        ? 'selected'
                        : ''
                    }`}
                    onClick={() =>
                      selectRoute(
                        routeOption
                      )
                    }
                  >
                    <div
                      className="route-card-header"
                    >
                      <span
                        style={{
                          display:
                            'inline-block',
                          width:
                            '14px',
                          height:
                            '14px',
                          borderRadius:
                            '50%',
                          background:
                            routeColor,
                          marginRight:
                            '8px',
                        }}
                      />

                      <strong>
                        Route{' '}
                        {routeOption.rank +
                          1}
                      </strong>

                      {isSelected && (
                        <span>
                          {' '}
                          ✓ Selected
                        </span>
                      )}
                    </div>

                    <div>
                      Distance:{' '}
                      {(
                        routeOption.distance /
                        1000
                      ).toFixed(1)}{' '}
                      km
                    </div>

                    <div>
                      ETA:{' '}
                      {Math.max(
                        1,
                        Math.round(
                          routeOption.estimatedDuration /
                            60
                        )
                      )}{' '}
                      min
                    </div>

                    <div>
                      Traffic:{' '}
                      {getTrafficLabel(
                        routeOption.trafficScore
                      )}
                    </div>

                    {routeOption.hasRoadClosure && (
                      <div>
                        ⚠️ Road closure
                        detected
                      </div>
                    )}
                  </button>
                )
              }
            )}
          </div>
        </section>
      )}

      {/* ====================================================
          SECTOR DASHBOARD
      ==================================================== */}

      {sectors.length > 0 && (
        <section className="sector-dashboard">
          <div className="section-heading">
            <h2>
              3 km Emergency Corridor
            </h2>

            <p>
              Traffic is monitored and
              coordinated sector by
              sector.
            </p>
          </div>

          <div className="sector-grid">
            {sectors.map(
              (sector) => {
                const color =
                  getSectorColor(
                    sector.cleared
                      ? 'cleared'
                      : sector.status
                  )

                return (
                  <div
                    key={
                      sector.id
                    }
                    className="sector-card"
                    onMouseEnter={() =>
                      setHoveredDashboardSector(
                        sector.id
                      )
                    }
                    onMouseLeave={() =>
                      setHoveredDashboardSector(
                        null
                      )
                    }
                    style={{
                      borderTop: `4px solid ${color}`,
                    }}
                  >
                    <div className="sector-card-header">
                      <strong>
                        Sector{' '}
                        {sector.id}
                      </strong>

                      <span
                        style={{
                          color,
                          fontWeight:
                            700,
                        }}
                      >
                        {getSectorStatusText(
                          sector
                        )}
                      </span>
                    </div>

                    <div>
                      Traffic:{' '}
                      {Math.round(
                        sector.trafficScore
                      )}
                      %
                    </div>

                    <div>
                      Length: 3 km
                    </div>

                    {sector.alerted && (
                      <div>
                        📢 Drivers
                        alerted
                      </div>
                    )}

                    {sector.clearing && (
                      <div>
                        🚗 Traffic
                        clearing
                      </div>
                    )}

                    {sector.cleared && (
                      <div>
                        ✅ Sector
                        cleared
                      </div>
                    )}
                  </div>
                )
              }
            )}
          </div>
        </section>
      )}

      {/* ====================================================
          JUNCTION DASHBOARD
      ==================================================== */}

      {junctions.length > 0 && (
        <section className="junction-dashboard">
          <div className="section-heading">
            <h2>
              Junction Coordination
            </h2>

            <p>
              Junctions along the
              emergency corridor are
              coordinated as the
              ambulance approaches.
            </p>
          </div>

          <div className="junction-grid">
            {junctions.map(
              (junction) => {
                const color =
                  getJunctionColor(
                    junction.status
                  )

                return (
                  <div
                    key={
                      junction.id
                    }
                    className="junction-card"
                  >
                    <strong>
                      {junction.name}
                    </strong>

                    <div
                      style={{
                        color,
                        marginTop:
                          '8px',
                      }}
                    >
                      <StatusCircle
                        color={color}
                      />

                      {getJunctionStatusText(
                        junction.status
                      )}
                    </div>
                  </div>
                )
              }
            )}
          </div>
        </section>
      )}

      {/* ====================================================
          EMERGENCY CONTROL
      ==================================================== */}

      {routes.length > 0 && (
        <section className="emergency-control">
          <div>
            <h2>
              Emergency Corridor
            </h2>

            <p>
              {routeStarted
                ? 'Emergency coordination is active. Traffic sectors and junctions are being cleared progressively.'
                : 'Start the emergency route to simulate ambulance movement and traffic coordination.'}
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            {!routeStarted && (
              <button
                className="emergency-button"
                onClick={
                  startEmergencyRoute
                }
              >
                🚨 Start Emergency
                Route
              </button>
            )}

            {routeStarted && (
              <div>
                {sectorsCleared &&
                junctionsCleared ? (
                  <strong>
                    ✅ Emergency Corridor
                    Cleared
                  </strong>
                ) : (
                  <strong>
                    🚑 Emergency Corridor
                    Active
                  </strong>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={
                resetRoute
              }
              className="reset-button"
            >
              Reset
            </button>
          </div>
        </section>
      )}

      {/* ====================================================
          CURRENT SECTOR STATUS
      ==================================================== */}

      {routeStarted &&
        activeSector && (
          <section className="active-sector-panel">
            <h3>
              Current Emergency
              Sector
            </h3>

            <div>
              <strong>
                Sector{' '}
                {activeSector.id}
              </strong>

              <span>
                {' '}
                —{' '}
                {getSectorStatusText(
                  activeSector
                )}
              </span>
            </div>

            {nextSector && (
              <div>
                Next:{' '}
                <strong>
                  Sector{' '}
                  {nextSector.id}
                </strong>
              </div>
            )}

            {followingSector && (
              <div>
                Following:{' '}
                <strong>
                  Sector{' '}
                  {
                    followingSector.id
                  }
                </strong>
              </div>
            )}
          </section>
        )}
    </div>
  )
}

export default App