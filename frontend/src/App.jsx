import {
  useEffect,
  useState,
  useRef,
  Fragment as ReactFragment,
} from 'react'

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Tooltip,
  Polyline,
  Circle,
  CircleMarker,
  Pane,
} from 'react-leaflet'

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './App.css'

// ========================================
// LOCATION SEARCH COMPONENT
// ========================================

function LocationSearch({
  label,
  placeholder,
  value,
  onChange,
  onSelect,
  hospitalSearch = false,
}) {
  const [suggestions, setSuggestions] = useState([])
  const [loading, setLoading] = useState(false)
  const [locationSelected, setLocationSelected] =
    useState(false)

  useEffect(() => {
    if (locationSelected) return

    const searchText = value.trim()

    if (searchText.length < 3) {
      setSuggestions([])
      setLoading(false)
      return
    }

    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        setLoading(true)

        const query = hospitalSearch
          ? `${searchText} hospital`
          : searchText

        const url =
          `https://nominatim.openstreetmap.org/search` +
          `?q=${encodeURIComponent(query)}` +
          `&format=jsonv2` +
          `&limit=${hospitalSearch ? 10 : 5}` +
          `&countrycodes=in` +
          `&addressdetails=1` +
          `&accept-language=en`

        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
          },
        })

        if (!response.ok) {
          throw new Error(
            `Location search request failed (${response.status})`
          )
        }

        const data = await response.json()

        let results = data

        if (hospitalSearch) {
          const hospitalResults = data.filter(
            (item) => {
              const type =
                item.type?.toLowerCase() || ''

              const category =
                item.category?.toLowerCase() || ''

              const name =
                item.display_name?.toLowerCase() || ''

              return (
                type === 'hospital' ||
                type === 'clinic' ||
                type === 'healthcare' ||
                category === 'healthcare' ||
                (category === 'amenity' &&
                  (name.includes('hospital') ||
                    name.includes('clinic') ||
                    name.includes('medical'))) ||
                name.includes('hospital')
              )
            }
          )

          results =
            hospitalResults.length > 0
              ? hospitalResults
              : data
        }

        setSuggestions(results)
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error(
            'Location search failed:',
            error
          )

          setSuggestions([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, 700)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [
    value,
    locationSelected,
    hospitalSearch,
  ])

  const handleInputChange = (event) => {
    setLocationSelected(false)
    setSuggestions([])
    onChange(event.target.value)
  }

  const selectLocation = (suggestion) => {
    setLocationSelected(true)
    setSuggestions([])
    setLoading(false)

    onSelect({
      name: suggestion.display_name,
      coordinates: [
        parseFloat(suggestion.lat),
        parseFloat(suggestion.lon),
      ],
    })
  }

  return (
    <div className="location-search">
      <label>{label}</label>

      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={handleInputChange}
        autoComplete="off"
      />

      {loading && (
        <div className="search-status">
          Searching...
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="suggestions">
          {suggestions.map(
            (suggestion) => (
              <button
                type="button"
                key={suggestion.place_id}
                className="suggestion"
                onClick={() =>
                  selectLocation(
                    suggestion
                  )
                }
              >
                <span className="suggestion-icon">
                  {hospitalSearch
                    ? '🏥'
                    : '📍'}
                </span>

                <span>
                  {
                    suggestion.display_name
                  }
                </span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}

// ========================================
// MAP ICONS
// ========================================

const startPinIcon = L.divIcon({
  className: '',
  html:
    '<div style="font-size:32px;">📍</div>',
  iconSize: [40, 40],
  iconAnchor: [20, 40],
})

const hospitalIcon = L.divIcon({
  className: '',
  html:
    '<div style="font-size:32px;">🏥</div>',
  iconSize: [40, 40],
  iconAnchor: [20, 40],
})

const movingAmbulanceIcon = L.divIcon({
  className: '',
  html:
    '<div style="font-size:32px;">🚑</div>',
  iconSize: [40, 40],
  iconAnchor: [20, 40],
})

// ========================================
// CREATE 3 KM TRAFFIC SECTORS
// ========================================

const SECTOR_LENGTH_METERS = 3000

function findRouteIndexAtDistance(
  cumulativeDistances,
  targetDistance
) {
  if (!cumulativeDistances.length) return 0

  let low = 0
  let high =
    cumulativeDistances.length - 1

  while (low < high) {
    const mid = Math.floor(
      (low + high) / 2
    )

    if (
      cumulativeDistances[mid] <
      targetDistance
    ) {
      low = mid + 1
    } else {
      high = mid
    }
  }

  return low
}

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

  const cumulativeDistances = [0]

  for (
    let i = 1;
    i < routeCoordinates.length;
    i++
  ) {
    const previous = L.latLng(
      routeCoordinates[i - 1]
    )

    const current = L.latLng(
      routeCoordinates[i]
    )

    const segmentDistance =
      previous.distanceTo(current)

    cumulativeDistances.push(
      cumulativeDistances[i - 1] +
      segmentDistance
    )
  }

  const totalDistance =
    cumulativeDistances[
    cumulativeDistances.length - 1
    ]

  const sectorCount = Math.ceil(
    totalDistance /
    SECTOR_LENGTH_METERS
  )

  const sectors = []

  for (
    let i = 0;
    i < sectorCount;
    i++
  ) {
    const startDistance =
      i * SECTOR_LENGTH_METERS

    const endDistance = Math.min(
      (i + 1) *
      SECTOR_LENGTH_METERS,
      totalDistance
    )

    const startIndex =
      findRouteIndexAtDistance(
        cumulativeDistances,
        startDistance
      )

    const endIndex =
      findRouteIndexAtDistance(
        cumulativeDistances,
        endDistance
      )

    const middleIndex = Math.min(
      routeCoordinates.length - 1,
      Math.max(
        startIndex,
        Math.floor(
          (startIndex + endIndex) /
          2
        )
      )
    )

    let trafficScore =
      fallbackTrafficScore

    let roadClosure = false

    if (trafficSamples.length > 0) {
      let closestSample =
        trafficSamples[0]

      let closestDistance = Infinity

      trafficSamples.forEach(
        (sample) => {
          const sampleDistance =
            L.latLng(
              routeCoordinates[
              middleIndex
              ]
            ).distanceTo(
              L.latLng(sample.point)
            )

          if (
            sampleDistance <
            closestDistance
          ) {
            closestDistance =
              sampleDistance

            closestSample =
              sample
          }
        }
      )

      if (
        Number.isFinite(
          closestSample.trafficScore
        )
      ) {
        trafficScore =
          closestSample.trafficScore
      }

      roadClosure =
        closestSample.roadClosure ===
        true
    }

    sectors.push({
      id: i + 1,
      name: `S${i + 1}`,
      startDistance,
      endDistance,
      startIndex,
      endIndex,
      position:
        routeCoordinates[
        middleIndex
        ],
      trafficScore,
      roadClosure,
      status: 'standby',
    })
  }

  return sectors
}

// ========================================
// CREATE SIMULATED JUNCTIONS
// ========================================

function createJunctions(
  routeCoordinates
) {
  if (
    !routeCoordinates ||
    routeCoordinates.length === 0
  ) {
    return []
  }

  const junctionPositions = [
    0.2,
    0.4,
    0.6,
    0.8,
  ]

  return junctionPositions.map(
    (percentage, index) => {
      const routeIndex = Math.min(
        routeCoordinates.length - 1,
        Math.floor(
          (routeCoordinates.length - 1) *
          percentage
        )
      )

      return {
        id: index + 1,
        name: `Junction ${index + 1
          }`,
        position:
          routeCoordinates[
          routeIndex
          ],
        routeIndex,
        status: 'upcoming',
      }
    }
  )
}

// ========================================
// MAIN APP
// ========================================

function App() {
  const [start, setStart] =
    useState('')

  const [destination, setDestination] =
    useState('')

  const [
    startCoordinates,
    setStartCoordinates,
  ] = useState(null)

  const [
    destinationCoordinates,
    setDestinationCoordinates,
  ] = useState(null)

  const [route, setRoute] =
    useState([])

  const [routes, setRoutes] =
    useState([])

  const [
    selectedRouteId,
    setSelectedRouteId,
  ] = useState(null)

  const [routeStarted, setRouteStarted] =
    useState(false)

  const [
    ambulancePosition,
    setAmbulancePosition,
  ] = useState(null)

  const [junctions, setJunctions] =
    useState([])

  const [sectors, setSectors] =
    useState([])

  const [
    hoveredDashboardSector,
    setHoveredDashboardSector,
  ] = useState(null)

  const [trafficLoading, setTrafficLoading] =
    useState(false)

  // ========================================
  // DRIVER NOTIFICATION STATE
  // ========================================

  const [
    driverNotification,
    setDriverNotification,
  ] = useState(null)

  const [
    notificationPermission,
    setNotificationPermission,
  ] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window
    ) {
      return Notification.permission
    }

    return 'unsupported'
  })

  const notifiedSectorRef =
    useRef(null)

  // ========================================
  // ENABLE DRIVER NOTIFICATIONS
  // ========================================

  const enableDriverNotifications =
    async () => {
      if (
        typeof window === 'undefined' ||
        !('Notification' in window)
      ) {
        setNotificationPermission(
          'unsupported'
        )

        return
      }

      try {
        const permission =
          await Notification.requestPermission()

        setNotificationPermission(
          permission
        )
      } catch (error) {
        console.error(
          'Notification permission request failed:',
          error
        )
      }
    }

  // ========================================
  // GET DRIVER ACTION BASED ON TRAFFIC
  // ========================================

  const getDriverAlertAction = (
    sector
  ) => {
    if (!sector) {
      return {
        level: 'normal',
        title: 'Keep corridor clear',
        message:
          'Please keep the emergency corridor clear and give way to the ambulance.',
        color: '#1976d2',
        icon: '🚑',
      }
    }

    // Road closure gets highest priority.
    if (sector.roadClosure) {
      return {
        level: 'critical',
        title: 'Avoid emergency corridor',
        message:
          'Road closure reported ahead. Avoid this emergency corridor and use an alternate route if available.',
        color: '#d32f2f',
        icon: '🚨',
      }
    }

    // Severe congestion.
    if (sector.trafficScore >= 75) {
      return {
        level: 'critical',
        title: 'Avoid emergency corridor',
        message:
          'Severe traffic detected ahead. If possible, use an alternate route and avoid entering this emergency corridor.',
        color: '#d32f2f',
        icon: '🔀',
      }
    }

    // Heavy traffic.
    if (sector.trafficScore >= 50) {
      return {
        level: 'warning',
        title: 'Prepare to give way',
        message:
          'Heavy traffic detected ahead. Please avoid entering the emergency corridor if possible and prepare to give way to the ambulance.',
        color: '#f57c00',
        icon: '⚠️',
      }
    }

    // Low / moderate traffic.
    return {
      level: 'normal',
      title: 'Keep corridor clear',
      message:
        'Emergency ambulance approaching. Please keep the corridor clear and give way to the ambulance.',
      color: '#1976d2',
      icon: '🚑',
    }
  }

  // ========================================
  // SEND DRIVER NOTIFICATION
  // ========================================

  const sendDriverNotification = (
    sector
  ) => {
    if (!sector) return

    const startKm = Math.round(
      sector.startDistance / 1000
    )

    const endKm = Math.round(
      sector.endDistance / 1000
    )

    const trafficStatus =
      getSectorTrafficStatus(
        sector.trafficScore
      )

    const driverAction =
      getDriverAlertAction(sector)

    const message =
      driverAction.message

    setDriverNotification({
      id: sector.id,
      sectorName: sector.name,
      range: `${startKm}–${endKm} km`,
      traffic: trafficStatus,
      trafficScore:
        sector.trafficScore,
      roadClosure:
        sector.roadClosure === true,
      actionTitle:
        driverAction.title,
      actionLevel:
        driverAction.level,
      actionIcon:
        driverAction.icon,
      actionColor:
        driverAction.color,
      message,
      time: new Date().toLocaleTimeString(),
    })

    // Browser/system notification.
    // This only runs when permission was
    // already granted by the user.
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission ===
      'granted'
    ) {
      try {
        new Notification(
          `${driverAction.icon} ResQRoute — Driver Alert`,
          {
            body:
              `${sector.name} (${startKm}–${endKm} km): ` +
              message,
            tag: `resqroute-sector-${sector.id}`,
          }
        )
      } catch (error) {
        console.error(
          'System notification failed:',
          error
        )
      }
    }
  }

  // ========================================
  // DRIVER NOTIFICATION WHEN NEXT SECTOR
  // BECOMES ALERTED
  // ========================================

  useEffect(() => {
    if (
      !routeStarted ||
      !sectors.length
    ) {
      return
    }

    const nextAlertedSector =
      sectors.find(
        (sector) =>
          sector.status ===
          'alerted'
      )

    if (!nextAlertedSector) {
      return
    }

    if (
      notifiedSectorRef.current ===
      nextAlertedSector.id
    ) {
      return
    }

    notifiedSectorRef.current =
      nextAlertedSector.id

    sendDriverNotification(
      nextAlertedSector
    )
  }, [
    routeStarted,
    sectors,
  ])

  // ========================================
  // GEOCODE LOCATION
  // ========================================

  const geocodeLocation = async (
    location
  ) => {
    const url =
      `https://nominatim.openstreetmap.org/search` +
      `?q=${encodeURIComponent(location)}` +
      `&format=jsonv2` +
      `&limit=1` +
      `&countrycodes=in`

    const response = await fetch(url)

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
  // SAMPLE ROUTE POINTS FOR TRAFFIC
  // ========================================

  const sampleRoutePoints = (
    routeCoordinates,
    sampleCount = 4
  ) => {
    if (
      !routeCoordinates ||
      routeCoordinates.length === 0
    ) {
      return []
    }

    const points = []

    for (
      let i = 1;
      i <= sampleCount;
      i++
    ) {
      const progress =
        i / (sampleCount + 1)

      const index = Math.round(
        progress *
        (routeCoordinates.length - 1)
      )

      points.push(
        routeCoordinates[index]
      )
    }

    return points
  }

  // ========================================
  // GET TRAFFIC FOR ONE POINT
  // ========================================

  const getTrafficForPoint =
    async (point) => {
      const [lat, lon] = point

      const response = await fetch(
        `/api/traffic?lat=${lat}&lon=${lon}`
      )

      if (!response.ok) {
        throw new Error(
          'Live traffic request failed'
        )
      }

      return await response.json()
    }

  // ========================================
  // GET LIVE TRAFFIC FOR ROUTE
  // ========================================

  const getRouteTraffic = async (
    routeCoordinates
  ) => {
    const trafficPoints =
      sampleRoutePoints(
        routeCoordinates,
        4
      )

    const trafficResults =
      await Promise.all(
        trafficPoints.map(
          (point) =>
            getTrafficForPoint(point)
        )
      )

    const validResults =
      trafficResults.filter(
        (traffic) =>
          Number.isFinite(
            traffic.currentSpeed
          ) &&
          Number.isFinite(
            traffic.freeFlowSpeed
          ) &&
          traffic.freeFlowSpeed > 0
      )

    if (validResults.length === 0) {
      throw new Error(
        'No valid live traffic data was returned'
      )
    }

    const averageSpeedRatio =
      validResults.reduce(
        (sum, traffic) =>
          sum +
          traffic.currentSpeed /
          traffic.freeFlowSpeed,
        0
      ) /
      validResults.length

    const travelTimeRatios =
      validResults
        .filter(
          (traffic) =>
            Number.isFinite(
              traffic.currentTravelTime
            ) &&
            Number.isFinite(
              traffic.freeFlowTravelTime
            ) &&
            traffic.freeFlowTravelTime >
            0
        )
        .map(
          (traffic) =>
            traffic.currentTravelTime /
            traffic.freeFlowTravelTime
        )

    let averageTravelTimeRatio = 1

    if (
      travelTimeRatios.length > 0
    ) {
      averageTravelTimeRatio =
        travelTimeRatios.reduce(
          (sum, ratio) =>
            sum + ratio,
          0
        ) /
        travelTimeRatios.length
    }

    const trafficScore =
      Math.max(
        0,
        Math.min(
          100,
          Math.round(
            (1 -
              averageSpeedRatio) *
            100
          )
        )
      )

    let trafficMultiplier =
      Math.max(
        1,
        Math.min(
          2,
          averageTravelTimeRatio
        )
      )

    const hasRoadClosure =
      validResults.some(
        (traffic) =>
          traffic.roadClosure === true
      )

    if (hasRoadClosure) {
      trafficMultiplier = 2
    }

    const trafficSamples =
      trafficResults.map(
        (traffic, index) => ({
          point:
            trafficPoints[index],

          trafficScore:
            Number.isFinite(
              traffic.currentSpeed
            ) &&
              Number.isFinite(
                traffic.freeFlowSpeed
              ) &&
              traffic.freeFlowSpeed > 0
              ? Math.max(
                0,
                Math.min(
                  100,
                  Math.round(
                    (1 -
                      traffic.currentSpeed /
                      traffic.freeFlowSpeed) *
                    100
                  )
                )
              )
              : trafficScore,

          currentSpeed:
            traffic.currentSpeed,

          freeFlowSpeed:
            traffic.freeFlowSpeed,

          roadClosure:
            traffic.roadClosure === true,
        })
      )

    return {
      trafficScore,
      trafficMultiplier,
      hasRoadClosure,
      trafficSamples,
    }
  }

  // ========================================
  // GET LIVE TRAFFIC FOR EACH 3 KM SECTOR
  // ========================================

  const getSectorTraffic = async (
    routeCoordinates
  ) => {
    const baseSectors =
      createSectors(
        routeCoordinates
      )

    if (baseSectors.length === 0) {
      return []
    }

    const sectorPoints =
      baseSectors.map(
        (sector) =>
          sector.position
      )

    const batchSize = 4
    const trafficResults = []

    for (
      let i = 0;
      i < sectorPoints.length;
      i += batchSize
    ) {
      const batch =
        sectorPoints.slice(
          i,
          i + batchSize
        )

      const batchResults =
        await Promise.all(
          batch.map(
            async (point) => {
              try {
                return await getTrafficForPoint(
                  point
                )
              } catch (error) {
                console.error(
                  'Sector traffic request failed:',
                  error
                )

                return null
              }
            }
          )
        )

      trafficResults.push(
        ...batchResults
      )
    }

    return baseSectors.map(
      (sector, index) => {
        const traffic =
          trafficResults[index]

        if (
          !traffic ||
          !Number.isFinite(
            traffic.currentSpeed
          ) ||
          !Number.isFinite(
            traffic.freeFlowSpeed
          ) ||
          traffic.freeFlowSpeed <= 0
        ) {
          return sector
        }

        const speedRatio =
          traffic.currentSpeed /
          traffic.freeFlowSpeed

        const trafficScore =
          Math.max(
            0,
            Math.min(
              100,
              Math.round(
                (1 - speedRatio) *
                100
              )
            )
          )

        return {
          ...sector,
          trafficScore,
          currentSpeed:
            traffic.currentSpeed,
          freeFlowSpeed:
            traffic.freeFlowSpeed,
          currentTravelTime:
            traffic.currentTravelTime,
          freeFlowTravelTime:
            traffic.freeFlowTravelTime,
          roadClosure:
            traffic.roadClosure === true,
        }
      }
    )
  }

  // ========================================
  // TRAFFIC LABEL
  // ========================================

  const getTrafficLabel = (
    score
  ) => {
    if (score < 25) return 'Low'
    if (score < 50) return 'Moderate'
    if (score < 75) return 'Heavy'
    return 'Severe'
  }

  // ========================================
  // SECTOR STATUS HELPERS
  // ========================================

  const getSectorColor = (
    status
  ) => {
    if (status === 'standby')
      return '#9e9e9e'

    if (status === 'alerted')
      return '#ff9800'

    if (status === 'clearing')
      return '#fbc02d'

    if (status === 'cleared')
      return '#00c853'

    if (status === 'congested')
      return '#d32f2f'

    return '#9e9e9e'
  }

  const getSectorStatusText = (
    status
  ) => {
    if (status === 'standby')
      return 'STANDBY'

    if (status === 'alerted')
      return 'ALERTED'

    if (status === 'clearing')
      return 'CLEARING'

    if (status === 'cleared')
      return 'CLEARED'

    if (status === 'congested')
      return 'CONGESTED'

    return status.toUpperCase()
  }

  const getSectorTrafficStatus = (
    score
  ) => {
    if (score >= 75)
      return 'Severe'

    if (score >= 50)
      return 'Heavy'

    if (score >= 25)
      return 'Moderate'

    return 'Low'
  }

  // ========================================
  // CALCULATE EMERGENCY ROUTE
  // ========================================

  const getRoute = async () => {
    if (trafficLoading) return

    try {
      setTrafficLoading(true)
      setRouteStarted(false)
      setAmbulancePosition(null)
      setSectors([])
      setJunctions([])
      setRoutes([])
      setSelectedRouteId(null)
      setDriverNotification(null)

      notifiedSectorRef.current =
        null

      let startPoint =
        startCoordinates

      let destinationPoint =
        destinationCoordinates

      if (!startPoint) {
        startPoint =
          await geocodeLocation(
            start
          )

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

      const response =
        await fetch(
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
        let message =
          'Route calculation failed'

        try {
          const errorData =
            await response.json()

          if (errorData.error) {
            message =
              errorData.error
          }
        } catch {
          // Keep default error.
        }

        throw new Error(message)
      }

      const data =
        await response.json()

      if (
        !data.routes ||
        !Array.isArray(
          data.routes
        ) ||
        data.routes.length === 0
      ) {
        throw new Error(
          'No route was found'
        )
      }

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

      const rankedRoutes =
        processedRoutes
          .sort(
            (a, b) =>
              a.estimatedDuration -
              b.estimatedDuration ||
              a.distance - b.distance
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

      setRoutes(rankedRoutes)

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

  // ========================================
  // SELECT ANOTHER ROUTE
  // ========================================

  const selectRoute = async (
    routeOption
  ) => {
    if (trafficLoading) return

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
      setDriverNotification(null)

      notifiedSectorRef.current =
        null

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

  // ========================================
  // CREATE JUNCTIONS WHEN ROUTE CHANGES
  // ========================================

  useEffect(() => {
    if (
      !route ||
      route.length === 0
    ) {
      setJunctions([])
      return
    }

    setJunctions(
      createJunctions(route)
    )
  }, [route])

  // ========================================
  // AMBULANCE MOVEMENT
  // ========================================

  useEffect(() => {
    if (
      !routeStarted ||
      !route ||
      route.length === 0
    ) {
      return
    }

    const totalPoints = 40

    const sampledRoute =
      Array.from(
        {
          length: totalPoints,
        },
        (_, index) => {
          const progress =
            index /
            (totalPoints - 1)

          const routeIndex =
            Math.min(
              route.length - 1,
              Math.floor(
                progress *
                (route.length - 1)
              )
            )

          return route[routeIndex]
        }
      )

    let currentIndex = 0

    setAmbulancePosition(
      sampledRoute[0]
    )

    const timer =
      setInterval(() => {
        currentIndex++

        if (
          currentIndex >=
          sampledRoute.length
        ) {
          setAmbulancePosition(
            sampledRoute[
            sampledRoute.length - 1
            ]
          )

          setSectors(
            (currentSectors) =>
              currentSectors.map(
                (sector) => ({
                  ...sector,
                  status:
                    'cleared',
                })
              )
          )

          setJunctions(
            (currentJunctions) =>
              currentJunctions.map(
                (junction) => ({
                  ...junction,
                  status:
                    'cleared',
                })
              )
          )

          clearInterval(timer)
          return
        }

        setAmbulancePosition(
          sampledRoute[
          currentIndex
          ]
        )
      }, 1000)

    return () =>
      clearInterval(timer)
  }, [routeStarted, route])

  // ========================================
  // SECTOR STATE SIMULATION
  // ========================================

  useEffect(() => {
    if (
      !route ||
      route.length === 0 ||
      !sectors.length
    ) {
      return
    }

    if (
      !routeStarted ||
      !ambulancePosition
    ) {
      setSectors(
        (currentSectors) =>
          currentSectors.map(
            (sector) => ({
              ...sector,
              status:
                'standby',
            })
          )
      )

      return
    }

    let closestIndex = 0
    let closestDistance = Infinity

    route.forEach(
      (point, index) => {
        const distance =
          Math.sqrt(
            Math.pow(
              point[0] -
              ambulancePosition[0],
              2
            ) +
            Math.pow(
              point[1] -
              ambulancePosition[1],
              2
            )
          )

        if (
          distance <
          closestDistance
        ) {
          closestDistance =
            distance

          closestIndex = index
        }
      }
    )

    let currentSectorIndex =
      sectors.findIndex(
        (sector) =>
          closestIndex >=
          sector.startIndex &&
          closestIndex <=
          sector.endIndex
      )

    if (
      currentSectorIndex < 0
    ) {
      currentSectorIndex =
        sectors.length - 1
    }

    setSectors(
      (currentSectors) =>
        currentSectors.map(
          (sector, index) => {
            if (
              index <
              currentSectorIndex
            ) {
              return {
                ...sector,
                status:
                  'cleared',
              }
            }

            if (
              index ===
              currentSectorIndex
            ) {
              if (
                sector.trafficScore >=
                75
              ) {
                return {
                  ...sector,
                  status:
                    'congested',
                }
              }

              return {
                ...sector,
                status:
                  'clearing',
              }
            }

            if (
              index ===
              currentSectorIndex + 1
            ) {
              return {
                ...sector,
                status:
                  'alerted',
              }
            }

            return {
              ...sector,
              status:
                'standby',
            }
          }
        )
    )
  }, [
    ambulancePosition,
    route,
    routeStarted,
    sectors.length,
  ])

  // ========================================
  // JUNCTION STATE SIMULATION
  // ========================================

  useEffect(() => {
    if (
      !ambulancePosition ||
      route.length === 0
    ) {
      return
    }

    let closestIndex = 0
    let closestDistance = Infinity

    route.forEach(
      (point, index) => {
        const distance =
          Math.sqrt(
            Math.pow(
              point[0] -
              ambulancePosition[0],
              2
            ) +
            Math.pow(
              point[1] -
              ambulancePosition[1],
              2
            )
          )

        if (
          distance <
          closestDistance
        ) {
          closestDistance =
            distance

          closestIndex = index
        }
      }
    )

    setJunctions(
      (currentJunctions) =>
        currentJunctions.map(
          (junction) => {
            if (
              junction.status ===
              'cleared'
            ) {
              return junction
            }

            if (
              closestIndex <
              junction.routeIndex -
              10
            ) {
              return {
                ...junction,
                status:
                  'upcoming',
              }
            }

            if (
              closestIndex >=
              junction.routeIndex -
              10 &&
              closestIndex <
              junction.routeIndex
            ) {
              return {
                ...junction,
                status:
                  'preparing',
              }
            }

            if (
              closestIndex >=
              junction.routeIndex &&
              closestIndex <
              junction.routeIndex +
              10
            ) {
              return {
                ...junction,
                status:
                  'clearing',
              }
            }

            if (
              closestIndex >=
              junction.routeIndex +
              10
            ) {
              return {
                ...junction,
                status:
                  'cleared',
              }
            }

            return junction
          }
        )
    )
  }, [
    ambulancePosition,
    route,
  ])

  // ========================================
  // JUNCTION COLORS / TEXT
  // ========================================

  const getJunctionColor = (
    status
  ) => {
    if (status === 'upcoming')
      return '#9e9e9e'

    if (status === 'preparing')
      return '#fbc02d'

    if (status === 'clearing')
      return '#f57c00'

    if (status === 'cleared')
      return '#00c853'

    return '#9e9e9e'
  }

  const getJunctionStatusText = (
    status
  ) => {
    if (status === 'upcoming')
      return 'Upcoming'

    if (status === 'preparing')
      return 'Preparing'

    if (status === 'clearing')
      return 'Clearing'

    if (status === 'cleared')
      return 'Cleared'

    return status
  }

  // ========================================
  // STATUS CIRCLE
  // ========================================

  const StatusCircle = ({
    color,
  }) => (
    <span
      style={{
        display: 'inline-block',
        width: '9px',
        height: '9px',
        minWidth: '9px',
        borderRadius: '50%',
        backgroundColor: color,
        marginRight: '7px',
      }}
    />
  )

  const junctionsCleared =
    junctions.filter(
      (junction) =>
        junction.status ===
        'cleared'
    ).length

  const sectorsCleared =
    sectors.filter(
      (sector) =>
        sector.status ===
        'cleared'
    ).length

  const activeSector =
    sectors.find(
      (sector) =>
        sector.status ===
        'clearing' ||
        sector.status ===
        'congested'
    )

  const nextSector =
    sectors.find(
      (sector) =>
        sector.status ===
        'alerted'
    )

  const followingSector =
    activeSector
      ? sectors[
      sectors.indexOf(
        activeSector
      ) + 2
      ]
      : sectors[1]

  // ========================================
  // SELECTED ROUTE / ETA
  // ========================================

  const selectedRoute =
    routes.find(
      (routeItem) =>
        routeItem.id ===
        selectedRouteId
    )

  const etaMinutes =
    selectedRoute
      ? Math.max(
        1,
        Math.round(
          selectedRoute
            .estimatedDuration / 60
        )
      )
      : null

  // ========================================
  // EMERGENCY ALERT SYSTEM
  // ========================================

  let emergencyAlertTitle =
    'System Ready'

  let emergencyAlertMessage =
    'Enter the ambulance and hospital locations, then calculate an emergency route.'

  let emergencyAlertColor =
    '#1976d2'

  if (trafficLoading) {
    emergencyAlertTitle =
      '🔄 Analyzing Live Traffic'

    emergencyAlertMessage =
      'ResQRoute is checking live traffic conditions along the candidate emergency routes.'

    emergencyAlertColor =
      '#1976d2'
  }

  if (
    route.length > 0 &&
    !routeStarted &&
    !trafficLoading
  ) {
    emergencyAlertTitle =
      'Emergency Corridor Prepared'

    emergencyAlertMessage =
      `${sectors.length} traffic sector${sectors.length === 1
        ? ''
        : 's'
      } created at 3 km intervals. Start the route to begin progressive traffic coordination.`

    emergencyAlertColor =
      '#7b1fa2'
  }

  if (
    routeStarted &&
    activeSector
  ) {
    emergencyAlertTitle =
      activeSector.status ===
        'congested'
        ? '🔴 Congested Sector — Coordination Active'
        : '🟡 Emergency Corridor Moving'

    emergencyAlertMessage =
      `${activeSector.name} is currently ${getSectorStatusText(
        activeSector.status
      ).toLowerCase()}. ${nextSector
        ? `${nextSector.name} has been alerted ahead of the ambulance.`
        : 'The ambulance is approaching the hospital.'
      }`

    emergencyAlertColor =
      activeSector.status ===
        'congested'
        ? '#d32f2f'
        : '#ef6c00'
  }

  if (
    routeStarted &&
    sectors.length > 0 &&
    sectors.every(
      (sector) =>
        sector.status ===
        'cleared'
    )
  ) {
    emergencyAlertTitle =
      '✅ Corridor Cleared'

    emergencyAlertMessage =
      'All traffic sectors have been cleared for the ambulance.'

    emergencyAlertColor =
      '#00a152'
  }

  if (
    routeStarted &&
    junctions.length > 0 &&
    junctions.every(
      (junction) =>
        junction.status ===
        'cleared'
    ) &&
    sectors.some(
      (sector) =>
        sector.status !==
        'cleared'
    )
  ) {
    emergencyAlertTitle =
      '🚦 Junctions Cleared'

    emergencyAlertMessage =
      'All simulated junctions have been coordinated while sector coordination continues.'

    emergencyAlertColor =
      '#00a152'
  }

  // ========================================
  // MAP CENTER
  // ========================================

  const mapCenter =
    startCoordinates || [
      12.9716,
      77.5946,
    ]

  // ========================================
  // UI
  // ========================================

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>ResQRoute</h1>

          <p>
            Emergency Vehicle
            Traffic Coordination
            System
          </p>
        </div>

        <div className="system-status">
          <span className="status-dot"></span>
          System Online
        </div>
      </header>

      <section className="control-panel">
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
            setStart(location.name)
            setStartCoordinates(
              location.coordinates
            )
          }}
        />

        <LocationSearch
          label="Hospital Destination"
          placeholder="Enter hospital name"
          hospitalSearch={true}
          value={destination}
          onChange={(value) => {
            setDestination(value)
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

        <button
          className="route-button"
          onClick={getRoute}
          disabled={
            !start ||
            !destination ||
            trafficLoading
          }
        >
          {trafficLoading
            ? '🔄 Analyzing Live Traffic...'
            : '🚨 Calculate Emergency Route'}
        </button>
      </section>

      <section className="emergency-card">
        <h2>
          🚨 Emergency Corridor
        </h2>

        <p>
          Route status:{' '}
          <span>
            {routeStarted
              ? '🟢 Active'
              : '🟣 Prepared'}
          </span>
        </p>

        <p>
          Traffic:{' '}
          <span>
            🟢 Live
          </span>
        </p>

        <p>
          Sectors:{' '}
          <span>
            {sectors.length ||
              '--'}
          </span>
        </p>

        <p>
          ETA:{' '}
          {etaMinutes
            ? `${etaMinutes} min`
            : '-- min'}
        </p>

        {/* DRIVER NOTIFICATION PERMISSION */}

        {route.length > 0 && (
          <div
            style={{
              marginTop: '15px',
              paddingTop: '14px',
              borderTop:
                '1px solid #e5e7eb',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems:
                  'center',
                justifyContent:
                  'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <strong>
                  📢 Driver Notifications
                </strong>

                <div
                  style={{
                    fontSize:
                      '13px',
                    color:
                      '#6b7280',
                    marginTop:
                      '4px',
                  }}
                >
                  {notificationPermission ===
                    'granted'
                    ? 'System notifications enabled'
                    : notificationPermission ===
                      'denied'
                      ? 'Browser notifications blocked'
                      : notificationPermission ===
                        'unsupported'
                        ? 'Browser notifications unavailable'
                        : 'Enable alerts for approaching traffic sectors'}
                </div>
              </div>

              {notificationPermission !==
                'granted' &&
                notificationPermission !==
                'unsupported' && (
                  <button
                    type="button"
                    onClick={
                      enableDriverNotifications
                    }
                    style={{
                      border: 'none',
                      borderRadius:
                        '8px',
                      padding:
                        '9px 13px',
                      backgroundColor:
                        '#1976d2',
                      color:
                        '#ffffff',
                      fontWeight:
                        'bold',
                      cursor:
                        'pointer',
                    }}
                  >
                    🔔 Enable
                  </button>
                )}
            </div>
          </div>
        )}
      </section>
{/* ========================================
    DRIVER NOTIFICATION CARD
    ======================================== */}

{driverNotification && (() => {
  const alertTraffic =
    driverNotification.traffic?.toLowerCase() || 'low'

  const alertColor =
    alertTraffic === 'severe'
      ? '#dc2626'
      : alertTraffic === 'heavy'
        ? '#ea580c'
        : alertTraffic === 'moderate'
          ? '#ca8a04'
          : '#16a34a'

  const alertBackground =
    alertTraffic === 'severe'
      ? '#fef2f2'
      : alertTraffic === 'heavy'
        ? '#fff7ed'
        : alertTraffic === 'moderate'
          ? '#fefce8'
          : '#f0fdf4'

  const alertBorder =
    alertTraffic === 'severe'
      ? '#fca5a5'
      : alertTraffic === 'heavy'
        ? '#fdba74'
        : alertTraffic === 'moderate'
          ? '#fde68a'
          : '#86efac'

  return (
    <section
      style={{
        width: '100%',
        maxWidth: '1500px',
        margin: '22px auto 0',
        padding: '18px 20px',
        borderRadius: '12px',
        background: `linear-gradient(135deg, ${alertBackground}, #ffffff)`,
        border: `2px solid ${alertBorder}`,
        borderLeft: `7px solid ${alertColor}`,
        boxShadow: `0 5px 16px ${alertColor}20`,
      }}
    >

      {/* DRIVER ALERT HEADER */}

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '15px',
          flexWrap: 'wrap',
        }}
      >
        <div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              marginBottom: '5px',
            }}
          >
            <span
              style={{
                width: '12px',
                height: '12px',
                minWidth: '12px',
                borderRadius: '50%',
                backgroundColor: alertColor,
                boxShadow: `0 0 0 5px ${alertColor}20`,
              }}
            />

            <h2
              style={{
                margin: 0,
                color: alertColor,
                fontSize: '20px',
              }}
            >
              🚑 Driver Alert Sent
            </h2>
          </div>

          <p
            style={{
              margin: '5px 0',
              color: '#374151',
              lineHeight: 1.5,
            }}
          >
            Drivers in{' '}
            <strong
              style={{
                color: alertColor,
              }}
            >
              {driverNotification.sectorName}
            </strong>{' '}
            have been notified.
          </p>

          <p
            style={{
              margin: '5px 0',
              color: '#4b5563',
            }}
          >
            Corridor:{' '}
            <strong>
              {driverNotification.range}
            </strong>
            {' • '}
            Traffic:{' '}
            <strong
              style={{
                color: alertColor,
              }}
            >
              {driverNotification.traffic}
            </strong>
            {' • '}
            Score:{' '}
            <strong
              style={{
                color: alertColor,
              }}
            >
              {driverNotification.trafficScore}/100
            </strong>
          </p>

          {/* ROAD CLOSURE */}

          {driverNotification.roadClosure && (
            <p
              style={{
                margin: '8px 0 0',
                padding: '7px 10px',
                display: 'inline-block',
                borderRadius: '7px',
                backgroundColor: '#fee2e2',
                border: '1px solid #fca5a5',
                color: '#b91c1c',
                fontWeight: 'bold',
              }}
            >
              ⚠️ Road closure reported in this sector.
            </p>
          )}

        </div>

        {/* SENT TIME */}

        <div
          style={{
            fontSize: '12px',
            color: '#6b7280',
            paddingTop: '4px',
          }}
        >
          Sent at {driverNotification.time}
        </div>
      </div>

      {/* DRIVER ACTION */}

      <div
        style={{
          marginTop: '13px',
          padding: '12px 14px',
          borderRadius: '9px',
          backgroundColor: '#ffffff',
          color: '#374151',
          fontSize: '14px',
          border: `1px solid ${alertBorder}`,
          boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            marginBottom: '4px',
          }}
        >
          <span
            style={{
              color: alertColor,
              fontSize: '16px',
            }}
          >
            🚦
          </span>

          <strong
            style={{
              color: alertColor,
            }}
          >
            Recommended driver action
          </strong>
        </div>

        <div>
          {driverNotification.actionTitle}
        </div>
      </div>

      {/* NOTIFICATION MESSAGE */}

      <div
        style={{
          marginTop: '9px',
          padding: '12px 14px',
          borderRadius: '9px',
          backgroundColor: '#ffffff',
          color: '#374151',
          fontSize: '14px',
          lineHeight: 1.5,
          border: '1px solid #e5e7eb',
        }}
      >
        <strong
          style={{
            color: alertColor,
          }}
        >
          🚨 Emergency ambulance approaching
        </strong>

        <div
          style={{
            marginTop: '4px',
          }}
        >
          {driverNotification.message}
        </div>
      </div>

      {/* TRAFFIC STATUS */}

      <div
        style={{
          marginTop: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '12px',
          fontWeight: '700',
          color: alertColor,
        }}
      >
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: alertColor,
          }}
        />

        LIVE TRAFFIC STATUS:{' '}
        {driverNotification.traffic?.toUpperCase()}
      </div>

    </section>
  )
})()}

      {/* ========================================
          EMERGENCY STATUS
          ======================================== */}

      <section
        style={{
          width: '100%',
          maxWidth:
            '1500px',
          margin:
            '22px auto 0',
          padding: '20px',
          borderRadius: '12px',
          backgroundColor:
            '#ffffff',
          borderLeft: `6px solid ${emergencyAlertColor}`,
          boxShadow:
            '0 4px 12px rgba(0,0,0,0.08)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems:
              'center',
            gap: '10px',
            marginBottom:
              '8px',
          }}
        >
          <span
            style={{
              width: '11px',
              height: '11px',
              minWidth: '11px',
              borderRadius:
                '50%',
              backgroundColor:
                emergencyAlertColor,
            }}
          />

          <h2
            style={{
              margin: 0,
              color:
                emergencyAlertColor,
              fontSize:
                '20px',
            }}
          >
            {
              emergencyAlertTitle
            }
          </h2>
        </div>

        <p
          style={{
            margin: 0,
            color:
              '#4b5563',
            lineHeight: 1.6,
          }}
        >
          {
            emergencyAlertMessage
          }
        </p>
      </section>

      {/* ========================================
          TRAFFIC SECTOR COORDINATION
          ======================================== */}

      {sectors.length >
        0 && (
          <section
            style={{
              width: '100%',
              maxWidth:
                '1500px',
              margin:
                '22px auto 0',
              padding: '20px',
              borderRadius:
                '12px',
              backgroundColor:
                '#ffffff',
              boxShadow:
                '0 4px 12px rgba(0,0,0,0.08)',
            }}
          >
            <div
              style={{
                display:
                  'flex',
                justifyContent:
                  'space-between',
                alignItems:
                  'center',
                gap: '12px',
                flexWrap:
                  'wrap',
                marginBottom:
                  '16px',
              }}
            >
              <div>
                <h2
                  style={{
                    margin: 0,
                    color:
                      '#000000',
                  }}
                >
                  🛣️ Traffic Sector
                  Coordination
                </h2>

                <p
                  style={{
                    margin:
                      '6px 0 0',
                    color:
                      '#6b7280',
                  }}
                >
                  Route divided into
                  3 km traffic
                  sectors
                </p>
              </div>

              <strong>
                {sectorsCleared}/
                {sectors.length}{' '}
                cleared
              </strong>
            </div>

            <div
              style={{
                display:
                  'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '12px',
              }}
            >
              {sectors.map(
                (sector) => {
                  const isCurrent =
                    activeSector &&
                    activeSector.id ===
                    sector.id

                  const isNext =
                    nextSector &&
                    nextSector.id ===
                    sector.id

                  const isHovered =
                    hoveredDashboardSector &&
                    hoveredDashboardSector.id ===
                    sector.id

                  return (
                    <div
                      key={
                        sector.id
                      }
                      style={{
                        position:
                          'relative',
                        minWidth: 0,
                      }}
                      onMouseEnter={() =>
                        setHoveredDashboardSector(
                          sector
                        )
                      }
                      onMouseLeave={() =>
                        setHoveredDashboardSector(
                          null
                        )
                      }
                    >
                      <div
                        style={{
                          padding:
                            '15px',
                          borderRadius:
                            '10px',
                          border: `2px solid ${getSectorColor(
                            sector.status
                          )}`,
                          backgroundColor:
                            isCurrent
                              ? '#fffde7'
                              : '#fafafa',
                          cursor:
                            'default',
                          transition:
                            'transform 0.15s ease, box-shadow 0.15s ease',
                          transform:
                            isHovered
                              ? 'translateY(-2px)'
                              : 'none',
                          boxShadow:
                            isHovered
                              ? '0 6px 16px rgba(0,0,0,0.12)'
                              : 'none',
                        }}
                      >
                        <div
                          style={{
                            display:
                              'flex',
                            justifyContent:
                              'space-between',
                            gap: '8px',
                          }}
                        >
                          <strong>
                            {
                              sector.name
                            }
                          </strong>

                          <span
                            style={{
                              color:
                                getSectorColor(
                                  sector.status
                                ),
                              fontWeight:
                                'bold',
                            }}
                          >
                            ●{' '}
                            {getSectorStatusText(
                              sector.status
                            )}
                          </span>
                        </div>

                        <p
                          style={{
                            margin:
                              '9px 0 5px',
                          }}
                        >
                          {Math.round(
                            sector.startDistance /
                            1000
                          )}
                          –
                          {Math.round(
                            sector.endDistance /
                            1000
                          )}{' '}
                          km
                        </p>

                        <p
                          style={{
                            margin:
                              '5px 0',
                          }}
                        >
                          Traffic:{' '}
                          <strong>
                            {getSectorTrafficStatus(
                              sector.trafficScore
                            )}
                          </strong>
                        </p>

                        <p
                          style={{
                            margin:
                              '8px 0 0',
                            color:
                              '#6b7280',
                            fontSize:
                              '13px',
                          }}
                        >
                          {isCurrent
                            ? 'CURRENT SECTOR'
                            : isNext
                              ? 'NEXT SECTOR — ALERT SENT'
                              : sector.status ===
                                'cleared'
                                ? 'CORRIDOR CLEARED'
                                : 'STANDBY'}
                        </p>
                      </div>

                      {isHovered && (
                        <div
                          style={{
                            position:
                              'absolute',
                            left: '50%',
                            top: 'calc(100% + 8px)',
                            transform:
                              'translateX(-50%)',
                            width:
                              'min(320px, calc(100vw - 40px))',
                            zIndex:
                              2000,
                            backgroundColor:
                              '#ffffff',
                            border:
                              '1px solid #d1d5db',
                            borderRadius:
                              '12px',
                            boxShadow:
                              '0 10px 28px rgba(0,0,0,0.18)',
                            padding:
                              '14px 16px',
                            color:
                              '#111827',
                            pointerEvents:
                              'none',
                          }}
                        >
                          <div
                            style={{
                              display:
                                'flex',
                              justifyContent:
                                'space-between',
                              alignItems:
                                'center',
                              gap: '10px',
                              marginBottom:
                                '10px',
                            }}
                          >
                            <strong
                              style={{
                                fontSize:
                                  '17px',
                              }}
                            >
                              {
                                sector.name
                              }
                            </strong>

                            <span
                              style={{
                                color:
                                  getSectorColor(
                                    sector.status
                                  ),
                                fontWeight:
                                  '700',
                              }}
                            >
                              ●{' '}
                              {getSectorStatusText(
                                sector.status
                              )}
                            </span>
                          </div>

                          <div
                            style={{
                              display:
                                'grid',
                              gap: '7px',
                              fontSize:
                                '14px',
                            }}
                          >
                            <div>
                              <strong>
                                Range:
                              </strong>{' '}
                              {Math.round(
                                sector.startDistance /
                                1000
                              )}
                              –
                              {Math.round(
                                sector.endDistance /
                                1000
                              )}{' '}
                              km
                            </div>

                            <div>
                              <strong>
                                Traffic:
                              </strong>{' '}
                              {getSectorTrafficStatus(
                                sector.trafficScore
                              )}
                            </div>

                            <div>
                              <strong>
                                Congestion
                                score:
                              </strong>{' '}
                              {
                                sector.trafficScore
                              }
                              /100
                            </div>

                            <div>
                              <strong>
                                Current
                                speed:
                              </strong>{' '}
                              {Number.isFinite(
                                sector.currentSpeed
                              )
                                ? `${sector.currentSpeed} km/h`
                                : 'Unavailable'}
                            </div>

                            <div>
                              <strong>
                                Free-flow
                                speed:
                              </strong>{' '}
                              {Number.isFinite(
                                sector.freeFlowSpeed
                              )
                                ? `${sector.freeFlowSpeed} km/h`
                                : 'Unavailable'}
                            </div>

                            <div>
                              <strong>
                                Road
                                closure:
                              </strong>{' '}
                              {sector.roadClosure
                                ? 'Yes'
                                : 'No'}
                            </div>

                            <div
                              style={{
                                marginTop:
                                  '4px',
                                paddingTop:
                                  '7px',
                                borderTop:
                                  '1px solid #e5e7eb',
                              }}
                            >
                              <strong>
                                Driver action:
                              </strong>{' '}
                              {
                                getDriverAlertAction(
                                  sector
                                ).title
                              }
                            </div>
                          </div>

                          <div
                            style={{
                              marginTop:
                                '10px',
                              paddingTop:
                                '9px',
                              borderTop:
                                '1px solid #e5e7eb',
                              color:
                                '#6b7280',
                              fontSize:
                                '12px',
                            }}
                          >
                            Live TomTom
                            sample at the
                            sector midpoint
                          </div>
                        </div>
                      )}
                    </div>
                  )
                }
              )}
            </div>
          </section>
        )}

      {/* ========================================
          AVAILABLE ROUTES
          ======================================== */}

      {routes.length >
        0 && (
          <section className="route-options">
            <h2>
              🛣️ Available Routes
            </h2>

            {routes.map(
              (routeOption) => (
                <div
                  key={
                    routeOption.id
                  }
                  className={
                    selectedRouteId ===
                      routeOption.id
                      ? 'route-option selected'
                      : 'route-option'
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
                      {routeOption.rank +
                        1}
                    </strong>

                    <p>
                      Distance:{' '}
                      {(
                        routeOption.distance /
                        1000
                      ).toFixed(
                        1
                      )}{' '}
                      km
                    </p>

                    <p>
                      ETA:{' '}
                      {Math.max(
                        1,
                        Math.round(
                          routeOption.estimatedDuration /
                          60
                        )
                      )}{' '}
                      min
                    </p>
                  </div>

                  <div>
                    <strong>
                      Traffic:{' '}
                      {
                        routeOption.trafficScore
                      }
                    </strong>

                    <div
                      style={{
                        marginTop:
                          '4px',
                      }}
                    >
                      —{' '}
                      {getTrafficLabel(
                        routeOption.trafficScore
                      )}
                    </div>

                    {routeOption.hasRoadClosure && (
                      <div
                        style={{
                          color:
                            '#d32f2f',
                          fontWeight:
                            'bold',
                          marginTop:
                            '5px',
                        }}
                      >
                        ⚠️ Closure reported
                        on sampled segment
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </section>
        )}

      {/* ========================================
          JUNCTION + CORRIDOR STATUS
          ======================================== */}

      <div
        style={{
          width: '100%',
          maxWidth:
            '1500px',
          margin:
            '22px auto 0',
          display:
            'grid',
          gridTemplateColumns:
            'repeat(2, minmax(0, 1fr))',
          gap: '22px',
        }}
      >
        <section
          className="clearance-card"
          style={{
            width: '100%',
            maxWidth: 'none',
            margin: 0,
          }}
        >
          <h2>
            🚦 Junction
            Coordination
          </h2>

          {junctions.length ===
            0 ? (
            <p>
              No junctions detected
              yet.
            </p>
          ) : (
            <>
              <h3>
                Junctions cleared:{' '}
                {junctionsCleared}/
                {junctions.length}
              </h3>

              {junctions.map(
                (junction) => (
                  <div
                    key={
                      junction.id
                    }
                    className="junction-row"
                  >
                    <span>
                      🚦{' '}
                      {
                        junction.name
                      }
                    </span>

                    <span
                      style={{
                        display:
                          'flex',
                        alignItems:
                          'center',
                        fontWeight:
                          'bold',
                        color:
                          getJunctionColor(
                            junction.status
                          ),
                      }}
                    >
                      <StatusCircle
                        color={getJunctionColor(
                          junction.status
                        )}
                      />

                      {getJunctionStatusText(
                        junction.status
                      )}
                    </span>
                  </div>
                )
              )}
            </>
          )}
        </section>

        <section
          className="clearance-card"
          style={{
            width: '100%',
            maxWidth: 'none',
            margin: 0,
          }}
        >
          <h2>
            📡 Corridor Status
          </h2>

          <h3>
            Current:{' '}
            {activeSector
              ? activeSector.name
              : routeStarted
                ? 'Hospital'
                : '—'}
          </h3>

          <p>
            Next sector:{' '}
            <strong>
              {nextSector
                ? nextSector.name
                : 'None'}
            </strong>
          </p>

          <p>
            Following:{' '}
            <strong>
              {followingSector
                ? followingSector.name
                : 'None'}
            </strong>
          </p>

          <p>
            Sector size:{' '}
            <strong>
              3 km
            </strong>
          </p>

          <p>
            Driver alerts:{' '}
            <strong>
              {driverNotification
                ? `S${driverNotification.id} notified`
                : 'Waiting'}
            </strong>
          </p>

          {driverNotification && (
            <p>
              Driver action:{' '}
              <strong
                style={{
                  color:
                    driverNotification.actionColor,
                }}
              >
                {
                  driverNotification.actionTitle
                }
              </strong>
            </p>
          )}
        </section>
      </div>

      {/* ========================================
          START EMERGENCY ROUTE
          ======================================== */}

      {route.length >
        0 && (
          <button
            className="start-route-button"
            onClick={() => {
              setDriverNotification(null)

              notifiedSectorRef.current =
                null

              setRouteStarted(true)
            }}
            disabled={
              routeStarted
            }
          >
            🚑{' '}
            {routeStarted
              ? 'Emergency Route Active'
              : 'Start Emergency Route'}
          </button>
        )}

      {/* ========================================
          MAP
          ======================================== */}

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
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* ========================================
              LOW Z-INDEX SECTOR PANE
              ======================================== */}

          <Pane
            name="sectorPane"
            style={{
              zIndex: 400,
            }}
          >
            {sectors.map(
              (sector) => {
                const sectorColor =
                  getSectorColor(
                    sector.status
                  )

                const segment =
                  route.slice(
                    sector.startIndex,
                    Math.max(
                      sector.startIndex + 2,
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
                    <Polyline
                      positions={
                        segment
                      }
                      pathOptions={{
                        color:
                          sectorColor,
                        weight: 11,
                        opacity:
                          0.85,
                        interactive:
                          false,
                      }}
                    />

                    <CircleMarker
                      center={
                        midpoint
                      }
                      radius={16}
                      pathOptions={{
                        color:
                          sectorColor,
                        weight: 2,
                        opacity:
                          0.9,
                        fillColor:
                          sectorColor,
                        fillOpacity:
                          0.12,
                      }}
                      eventHandlers={{
                        mouseover: (
                          event
                        ) =>
                          event.target.openTooltip(),

                        mouseout: (
                          event
                        ) =>
                          event.target.closeTooltip(),

                        click: (
                          event
                        ) =>
                          event.target.openPopup(),
                      }}
                    >
                      <Tooltip
                        direction="top"
                        opacity={0.95}
                      >
                        <strong>
                          {
                            sector.name
                          }
                        </strong>

                        <br />

                        {getSectorTrafficStatus(
                          sector.trafficScore
                        )}{' '}
                        traffic

                        <br />

                        {Math.round(
                          sector.startDistance /
                          1000
                        )}
                        –
                        {Math.round(
                          sector.endDistance /
                          1000
                        )}{' '}
                        km

                        <br />

                        Click for details
                      </Tooltip>

                      <Popup>
                        <strong>
                          {
                            sector.name
                          } —{' '}
                          {getSectorStatusText(
                            sector.status
                          )}
                        </strong>

                        <br />

                        Range:{' '}
                        {Math.round(
                          sector.startDistance /
                          1000
                        )}
                        –
                        {Math.round(
                          sector.endDistance /
                          1000
                        )}{' '}
                        km

                        <br />

                        Traffic:{' '}
                        <strong>
                          {getSectorTrafficStatus(
                            sector.trafficScore
                          )}
                        </strong>

                        <br />

                        Congestion score:{' '}
                        <strong>
                          {
                            sector.trafficScore
                          }
                          /100
                        </strong>

                        <br />

                        Current speed:{' '}
                        <strong>
                          {Number.isFinite(
                            sector.currentSpeed
                          )
                            ? `${sector.currentSpeed} km/h`
                            : 'Unavailable'}
                        </strong>

                        <br />

                        Free-flow speed:{' '}
                        <strong>
                          {Number.isFinite(
                            sector.freeFlowSpeed
                          )
                            ? `${sector.freeFlowSpeed} km/h`
                            : 'Unavailable'}
                        </strong>

                        <br />

                        Road closure:{' '}
                        <strong>
                          {sector.roadClosure
                            ? 'Yes'
                            : 'No'}
                        </strong>

                        <br />

                        <strong>
                          Driver action:{' '}
                        </strong>

                        {
                          getDriverAlertAction(
                            sector
                          ).title
                        }

                        <br />

                        <small>
                          Live TomTom
                          sample at the
                          sector
                          midpoint
                        </small>
                      </Popup>
                    </CircleMarker>
                  </ReactFragment>
                )
              }
            )}

            {/* JUNCTIONS */}

            {junctions.map(
              (junction) => (
                <Circle
                  key={`junction-${junction.id}`}
                  center={
                    junction.position
                  }
                  radius={60}
                  pathOptions={{
                    color:
                      getJunctionColor(
                        junction.status
                      ),
                    fillColor:
                      getJunctionColor(
                        junction.status
                      ),
                    fillOpacity:
                      0.35,
                  }}
                >
                  <Popup>
                    <strong>
                      🚦{' '}
                      {
                        junction.name
                      }
                    </strong>

                    <br />

                    Status:{' '}
                    <span
                      style={{
                        color:
                          getJunctionColor(
                            junction.status
                          ),
                        fontWeight:
                          'bold',
                      }}
                    >
                      ●{' '}
                      {getJunctionStatusText(
                        junction.status
                      )}
                    </span>

                    <br />

                    Traffic signal
                    coordination:

                    <br />

                    {junction.status ===
                      'cleared'
                      ? '✅ Green corridor cleared'
                      : '⏳ Preparing for ambulance'}
                  </Popup>
                </Circle>
              )
            )}

            {/* AMBULANCE CLEARANCE CIRCLE */}

            {ambulancePosition && (
              <Circle
                center={
                  ambulancePosition
                }
                radius={500}
                pathOptions={{
                  color:
                    '#2196f3',
                  fillColor:
                    '#2196f3',
                  fillOpacity:
                    0.08,
                  weight: 2,
                  dashArray:
                    '8 8',
                }}
              >
                <Popup>
                  🚨 Emergency
                  <br />
                  Clearance Corridor
                  <br />
                  Radius: 500 meters
                </Popup>
              </Circle>
            )}
          </Pane>

          {/* ========================================
              HIGH Z-INDEX ROUTE PANE
              ======================================== */}

          <Pane
            name="routePane"
            style={{
              zIndex: 650,
            }}
          >
            {routes.map(
              (routeOption) => {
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

                const isSelected =
                  routeOption.id ===
                  selectedRouteId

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
                      weight:
                        isSelected
                          ? 8
                          : 5,
                      opacity:
                        isSelected
                          ? 1
                          : 0.8,
                    }}
                  />
                )
              }
            )}
          </Pane>

          {/* ========================================
              MARKERS
              ======================================== */}

          {startCoordinates && (
            <Marker
              position={
                startCoordinates
              }
              icon={startPinIcon}
            >
              <Popup>
                🚑 Ambulance
                <br />
                Location
              </Popup>
            </Marker>
          )}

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
                🏥 Hospital
                <br />
                Destination
              </Popup>
            </Marker>
          )}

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
                Emergency route active
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </section>
    </div>
  )
}

export default App
