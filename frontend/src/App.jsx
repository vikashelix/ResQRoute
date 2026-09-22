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

  // ========================================
  // SEARCH LOCATIONS
  // ========================================

  useEffect(() => {
    if (locationSelected) {
      return
    }

    if (value.trim().length < 3) {
      setSuggestions([])
      return
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true)

        // ======================================
        // NORMAL LOCATION SEARCH
        // ======================================

        const normalSearchUrl =
          `https://nominatim.openstreetmap.org/search` +
          `?q=${encodeURIComponent(value)}` +
          `&format=jsonv2` +
          `&limit=10` +
          `&countrycodes=in` +
          `&addressdetails=1`

        // ======================================
        // HOSPITAL SEARCH
        // ======================================

        if (hospitalSearch) {
          const hospitalQueries = [
            `${value} hospital`,
            `${value} hospital near`,
          ]

          const hospitalResponses =
            await Promise.all(
              hospitalQueries.map(
                async (query) => {
                  const url =
                    `https://nominatim.openstreetmap.org/search` +
                    `?q=${encodeURIComponent(query)}` +
                    `&format=jsonv2` +
                    `&limit=10` +
                    `&countrycodes=in` +
                    `&addressdetails=1`

                  const response =
                    await fetch(url)

                  if (!response.ok) {
                    throw new Error(
                      'Hospital search request failed'
                    )
                  }

                  return await response.json()
                }
              )
            )

          // ======================================
          // COMBINE HOSPITAL RESULTS
          // ======================================

          const hospitalData =
            hospitalResponses.flat()

          // ======================================
          // REMOVE DUPLICATES
          // ======================================

          const uniqueHospitals =
            hospitalData.filter(
              (item, index, array) =>
                index ===
                array.findIndex(
                  (other) =>
                    other.place_id ===
                    item.place_id
                )
            )

          // ======================================
          // VERIFY HOSPITAL / HEALTHCARE RESULT
          // ======================================

          const hospitalResults =
            uniqueHospitals.filter(
              (item) => {
                const type =
                  item.type?.toLowerCase() ||
                  ''

                const category =
                  item.category?.toLowerCase() ||
                  ''

                const name =
                  item.display_name?.toLowerCase() ||
                  ''

                return (
                  type === 'hospital' ||
                  type === 'clinic' ||
                  type === 'healthcare' ||
                  category === 'healthcare' ||
                  category === 'amenity' &&
                    (
                      name.includes(
                        'hospital'
                      ) ||
                      name.includes(
                        'clinic'
                      ) ||
                      name.includes(
                        'medical'
                      )
                    ) ||
                  name.includes(
                    'hospital'
                  )
                )
              }
            )

          // ======================================
          // SORT HOSPITAL RESULTS
          // ======================================

          hospitalResults.sort(
            (a, b) => {
              const aName =
                a.display_name?.toLowerCase() ||
                ''

              const bName =
                b.display_name?.toLowerCase() ||
                ''

              const searchText =
                value.toLowerCase()

              const aStarts =
                aName.startsWith(
                  searchText
                )

              const bStarts =
                bName.startsWith(
                  searchText
                )

              const aContains =
                aName.includes(
                  searchText
                )

              const bContains =
                bName.includes(
                  searchText
                )

              const aHospital =
                aName.includes(
                  'hospital'
                )

              const bHospital =
                bName.includes(
                  'hospital'
                )

              if (
                aStarts !==
                bStarts
              ) {
                return aStarts
                  ? -1
                  : 1
              }

              if (
                aContains !==
                bContains
              ) {
                return aContains
                  ? -1
                  : 1
              }

              if (
                aHospital !==
                bHospital
              ) {
                return aHospital
                  ? -1
                  : 1
              }

              return 0
            }
          )

          // ======================================
          // IF HOSPITALS FOUND
          // SHOW ONLY HOSPITAL RESULTS
          // ======================================

          if (
            hospitalResults.length > 0
          ) {
            setSuggestions(
              hospitalResults.slice(
                0,
                8
              )
            )

            return
          }

          // ======================================
          // FALLBACK TO NORMAL SEARCH
          // ======================================

          const normalResponse =
            await fetch(
              normalSearchUrl
            )

          if (!normalResponse.ok) {
            throw new Error(
              'Location search request failed'
            )
          }

          const normalData =
            await normalResponse.json()

          setSuggestions(
            normalData.slice(0, 5)
          )

          return
        }

        // ======================================
        // NORMAL AMBULANCE LOCATION SEARCH
        // ======================================

        const response =
          await fetch(
            normalSearchUrl
          )

        if (!response.ok) {
          throw new Error(
            'Location search request failed'
          )
        }

        const data =
          await response.json()

        setSuggestions(data)
      } catch (error) {
        console.error(
          'Location search failed:',
          error
        )

        setSuggestions([])
      } finally {
        setLoading(false)
      }
    }, 1000)

    return () => {
      clearTimeout(timer)
    }
  }, [
    value,
    locationSelected,
    hospitalSearch,
  ])

  // ========================================
  // INPUT CHANGE
  // ========================================

  const handleInputChange = (
    event
  ) => {
    setLocationSelected(false)
    setSuggestions([])

    onChange(
      event.target.value
    )
  }

  // ========================================
  // SELECT LOCATION
  // ========================================

  const selectLocation = (
    suggestion
  ) => {
    setLocationSelected(true)
    setSuggestions([])
    setLoading(false)

    onSelect({
      name:
        suggestion.display_name,
      coordinates: [
        parseFloat(
          suggestion.lat
        ),
        parseFloat(
          suggestion.lon
        ),
      ],
    })
  }

  // ========================================
  // CHECK WHETHER RESULT IS HOSPITAL
  // ========================================

  const isHospitalResult = (
    suggestion
  ) => {
    const type =
      suggestion.type?.toLowerCase() ||
      ''

    const category =
      suggestion.category?.toLowerCase() ||
      ''

    const name =
      suggestion.display_name?.toLowerCase() ||
      ''

    return (
      type === 'hospital' ||
      type === 'clinic' ||
      type === 'healthcare' ||
      category === 'healthcare' ||
      name.includes('hospital')
    )
  }

  return (
    <div className="location-search">

      <label>{label}</label>

      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={
          handleInputChange
        }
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
                key={
                  suggestion.place_id
                }
                className="suggestion"
                onClick={() =>
                  selectLocation(
                    suggestion
                  )
                }
              >

                <span className="suggestion-icon">
                  {hospitalSearch &&
                  isHospitalResult(
                    suggestion
                  )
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
// CREATE SIMULATED DRIVERS
// ========================================

function createDrivers(
  routeCoordinates
) {
  if (
    !routeCoordinates ||
    routeCoordinates.length === 0
  ) {
    return []
  }

  const driverPositions = [
    0.2,
    0.35,
    0.5,
    0.65,
  ]

  return driverPositions.map(
    (percentage, index) => {
      const routeIndex = Math.min(
        routeCoordinates.length - 1,
        Math.floor(
          routeCoordinates.length *
            percentage
        )
      )

      return {
        id: index + 1,
        routeIndex,
        position:
          routeCoordinates[
            routeIndex
          ],
        status:
          'approaching',
      }
    }
  )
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
      const routeIndex =
        Math.min(
          routeCoordinates.length -
            1,
          Math.floor(
            (routeCoordinates.length -
              1) *
              percentage
          )
        )

      return {
        id: index + 1,
        name: `Junction ${
          index + 1
        }`,
        position:
          routeCoordinates[
            routeIndex
          ],
        routeIndex,
        status:
          'upcoming',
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

  const [
    destination,
    setDestination,
  ] = useState('')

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

  const [
    routeStarted,
    setRouteStarted,
  ] = useState(false)

  const [
    ambulancePosition,
    setAmbulancePosition,
  ] = useState(null)

  const [
    junctions,
    setJunctions,
  ] = useState([])

  const [
    drivers,
    setDrivers,
  ] = useState([])

  const [
    trafficLoading,
    setTrafficLoading,
  ] = useState(false)

  // ========================================
  // GEOCODE LOCATION
  // ========================================

  const geocodeLocation =
    async (location) => {
      const url =
        `https://nominatim.openstreetmap.org/search` +
        `?q=${encodeURIComponent(
          location
        )}` +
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

      if (
        data.length === 0
      ) {
        throw new Error(
          `Could not find location: ${location}`
        )
      }

      return [
        parseFloat(
          data[0].lat
        ),
        parseFloat(
          data[0].lon
        ),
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
        i /
        (sampleCount + 1)

      const index =
        Math.round(
          progress *
            (routeCoordinates.length -
              1)
        )

      points.push(
        routeCoordinates[
          index
        ]
      )
    }

    return points
  }

  // ========================================
  // GET TRAFFIC FOR ONE POINT
  // ========================================

  const getTrafficForPoint =
    async (point) => {
      const [lat, lon] =
        point

      const response =
        await fetch(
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

  const getRouteTraffic =
    async (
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
              getTrafficForPoint(
                point
              )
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
            traffic.freeFlowSpeed >
              0
        )

      if (
        validResults.length ===
        0
      ) {
        throw new Error(
          'No valid live traffic data was returned'
        )
      }

      const averageSpeedRatio =
        validResults.reduce(
          (
            sum,
            traffic
          ) =>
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

      let averageTravelTimeRatio =
        1

      if (
        travelTimeRatios.length >
        0
      ) {
        averageTravelTimeRatio =
          travelTimeRatios.reduce(
            (
              sum,
              ratio
            ) =>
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
            traffic.roadClosure ===
            true
        )

      if (
        hasRoadClosure
      ) {
        trafficMultiplier =
          2
      }

      return {
        trafficScore,
        trafficMultiplier,
        hasRoadClosure,
      }
    }

  // ========================================
  // TRAFFIC LABEL
  // ========================================

  const getTrafficLabel =
    (score) => {
      if (score < 25) {
        return 'Low'
      }

      if (score < 50) {
        return 'Moderate'
      }

      if (score < 75) {
        return 'Heavy'
      }

      return 'Severe'
    }

  // ========================================
  // CALCULATE EMERGENCY ROUTE
  // ========================================

  const getRoute =
    async () => {
      if (
        trafficLoading
      ) {
        return
      }

      try {
        setTrafficLoading(
          true
        )

        setRouteStarted(
          false
        )

        setAmbulancePosition(
          null
        )

        setDrivers([])
        setJunctions([])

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

        if (
          !destinationPoint
        ) {
          destinationPoint =
            await geocodeLocation(
              destination
            )

          setDestinationCoordinates(
            destinationPoint
          )
        }

        // ======================================
        // OSRM ROUTING
        // ======================================

        const url =
          `https://router.project-osrm.org/route/v1/driving/` +
          `${startPoint[1]},${startPoint[0]};` +
          `${destinationPoint[1]},${destinationPoint[0]}` +
          `?overview=full&geometries=geojson&alternatives=true`

        const response =
          await fetch(url)

        if (!response.ok) {
          throw new Error(
            'Route calculation failed'
          )
        }

        const data =
          await response.json()

        if (
          data.code !== 'Ok' ||
          !data.routes ||
          data.routes.length ===
            0
        ) {
          throw new Error(
            'No route was found'
          )
        }

        // ======================================
        // PROCESS ROUTES + LIVE TRAFFIC
        // ======================================

        const processedRoutes =
          await Promise.all(
            data.routes.map(
              async (
                osrmRoute,
                index
              ) => {
                const coordinates =
                  osrmRoute.geometry.coordinates.map(
                    ([
                      longitude,
                      latitude,
                    ]) => [
                      latitude,
                      longitude,
                    ]
                  )

                const traffic =
                  await getRouteTraffic(
                    coordinates
                  )

                const estimatedDuration =
                  osrmRoute.duration *
                  traffic.trafficMultiplier

                return {
                  id:
                    index + 1,
                  coordinates,
                  distance:
                    osrmRoute.distance,
                  duration:
                    osrmRoute.duration,
                  estimatedDuration,
                  trafficScore:
                    traffic.trafficScore,
                  hasRoadClosure:
                    traffic.hasRoadClosure,
                }
              }
            )
          )

        // ======================================
        // RANK ROUTES
        // ======================================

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

        setRoutes(
          rankedRoutes
        )

        const bestRoute =
          rankedRoutes[0]

        setRoute(
          bestRoute.coordinates
        )

        setSelectedRouteId(
          bestRoute.id
        )

        setDrivers(
          createDrivers(
            bestRoute.coordinates
          )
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
        setTrafficLoading(
          false
        )
      }
    }

  // ========================================
  // SELECT ANOTHER ROUTE
  // ========================================

  const selectRoute =
    (routeOption) => {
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

      setDrivers(
        createDrivers(
          routeOption.coordinates
        )
      )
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

    const simulatedJunctions =
      createJunctions(route)

    setJunctions(
      simulatedJunctions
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
          length:
            totalPoints,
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
                  (route.length -
                    1)
              )
            )

          return route[
            routeIndex
          ]
        }
      )

    let currentIndex = 0

    setAmbulancePosition(
      sampledRoute[0]
    )

    const timer =
      setInterval(() => {
        currentIndex++

        // ======================================
        // AMBULANCE REACHED HOSPITAL
        // ======================================

        if (
          currentIndex >=
          sampledRoute.length
        ) {
          setAmbulancePosition(
            sampledRoute[
              sampledRoute.length -
                1
            ]
          )

          // ====================================
          // COMPLETE DRIVER SIMULATION
          // ====================================

          setDrivers(
            (
              currentDrivers
            ) =>
              currentDrivers.map(
                (driver) => ({
                  ...driver,
                  status:
                    'cleared',
                })
              )
          )

          // ====================================
          // COMPLETE JUNCTION SIMULATION
          // ====================================

          setJunctions(
            (
              currentJunctions
            ) =>
              currentJunctions.map(
                (junction) => ({
                  ...junction,
                  status:
                    'cleared',
                })
              )
          )

          clearInterval(
            timer
          )

          return
        }

        setAmbulancePosition(
          sampledRoute[
            currentIndex
          ]
        )
      }, 1000)

    return () => {
      clearInterval(
        timer
      )
    }
  }, [
    routeStarted,
    route,
  ])

  // ========================================
  // DRIVER STATE SIMULATION
  // ========================================

  useEffect(() => {
    if (
      !ambulancePosition ||
      route.length === 0
    ) {
      return
    }

    let closestIndex = 0

    let closestDistance =
      Infinity

    route.forEach(
      (
        point,
        index
      ) => {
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

          closestIndex =
            index
        }
      }
    )

    setDrivers(
      (currentDrivers) =>
        currentDrivers.map(
          (driver) => {
            if (
              driver.status ===
              'cleared'
            ) {
              return driver
            }

            const driverDistance =
              L.latLng(
                ambulancePosition
              ).distanceTo(
                L.latLng(
                  driver.position
                )
              )

            if (
              driver.status ===
                'approaching' &&
              closestIndex <
                driver.routeIndex &&
              driverDistance >
                500
            ) {
              return driver
            }

            if (
              driver.status ===
                'approaching' &&
              closestIndex <
                driver.routeIndex &&
              driverDistance <=
                500
            ) {
              return {
                ...driver,
                status:
                  'alerted',
              }
            }

            if (
              driver.status ===
                'alerted' &&
              closestIndex >=
                driver.routeIndex
            ) {
              return {
                ...driver,
                status:
                  'clearing',
              }
            }

            if (
              driver.status ===
                'clearing' &&
              closestIndex >
                driver.routeIndex &&
              driverDistance >
                500
            ) {
              return {
                ...driver,
                status:
                  'cleared',
              }
            }

            return driver
          }
        )
    )
  }, [
    ambulancePosition,
    route,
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

    let closestDistance =
      Infinity

    route.forEach(
      (
        point,
        index
      ) => {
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

          closestIndex =
            index
        }
      }
    )

    setJunctions(
      (
        currentJunctions
      ) =>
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
  // DRIVER COLORS
  // ========================================

  const getDriverColor =
    (status) => {
      if (
        status ===
        'approaching'
      ) {
        return '#1976d2'
      }

      if (
        status === 'alerted'
      ) {
        return '#fbc02d'
      }

      if (
        status === 'clearing'
      ) {
        return '#f57c00'
      }

      if (
        status === 'cleared'
      ) {
        return '#00c853'
      }

      return '#1976d2'
    }

  // ========================================
  // DRIVER STATUS TEXT
  // ========================================

  const getDriverStatusText =
    (status) => {
      if (
        status ===
        'approaching'
      ) {
        return 'Approaching'
      }

      if (
        status === 'alerted'
      ) {
        return 'Alerted'
      }

      if (
        status === 'clearing'
      ) {
        return 'Clearing'
      }

      if (
        status ===
        'cleared'
      ) {
        return 'Cleared'
      }

      return status
    }

  // ========================================
  // JUNCTION COLORS
  // ========================================

  const getJunctionColor =
    (status) => {
      if (
        status ===
        'upcoming'
      ) {
        return '#9e9e9e'
      }

      if (
        status ===
        'preparing'
      ) {
        return '#fbc02d'
      }

      if (
        status ===
        'clearing'
      ) {
        return '#f57c00'
      }

      if (
        status ===
        'cleared'
      ) {
        return '#00c853'
      }

      return '#9e9e9e'
    }

  // ========================================
  // JUNCTION STATUS TEXT
  // ========================================

  const getJunctionStatusText =
    (status) => {
      if (
        status ===
        'upcoming'
      ) {
        return 'Upcoming'
      }

      if (
        status ===
        'preparing'
      ) {
        return 'Preparing'
      }

      if (
        status ===
        'clearing'
      ) {
        return 'Clearing'
      }

      if (
        status ===
        'cleared'
      ) {
        return 'Cleared'
      }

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
        display:
          'inline-block',
        width: '9px',
        height: '9px',
        minWidth: '9px',
        borderRadius:
          '50%',
        backgroundColor:
          color,
        marginRight:
          '7px',
      }}
    ></span>
  )

  // ========================================
  // CLEARED JUNCTION COUNT
  // ========================================

  const junctionsCleared =
    junctions.filter(
      (junction) =>
        junction.status ===
        'cleared'
    ).length

  // ========================================
  // ALERTED DRIVER COUNT
  // ========================================

  const driversAlerted =
    drivers.filter(
      (driver) =>
        driver.status !==
        'approaching'
    ).length

  // ========================================
  // SELECTED ROUTE
  // ========================================

  const selectedRoute =
    routes.find(
      (routeItem) =>
        routeItem.id ===
        selectedRouteId
    )

  // ========================================
  // ETA
  // ========================================

  const etaMinutes =
    selectedRoute
      ? Math.max(
          1,
          Math.round(
            selectedRoute
              .estimatedDuration /
              60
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

  if (
    trafficLoading
  ) {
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
      'Emergency Route Prepared'

    emergencyAlertMessage =
      'The optimal emergency corridor is ready. Start the route to begin traffic coordination.'

    emergencyAlertColor =
      '#7b1fa2'
  }

  if (
    routeStarted &&
    driversAlerted === 0
  ) {
    emergencyAlertTitle =
      '🚑 Emergency Route Active'

    emergencyAlertMessage =
      'Ambulance is moving. Monitoring nearby drivers and upcoming junctions.'

    emergencyAlertColor =
      '#d32f2f'
  }

  if (
    routeStarted &&
    driversAlerted > 0 &&
    drivers.some(
      (driver) =>
        driver.status ===
        'alerted'
    )
  ) {
    emergencyAlertTitle =
      '📱 Drivers Alerted'

    emergencyAlertMessage =
      'Nearby drivers have been notified to prepare for the emergency corridor.'

    emergencyAlertColor =
      '#f9a825'
  }

  if (
    routeStarted &&
    drivers.some(
      (driver) =>
        driver.status ===
        'clearing'
    )
  ) {
    emergencyAlertTitle =
      '🚗 Traffic Clearing'

    emergencyAlertMessage =
      'Drivers are clearing the emergency corridor for the approaching ambulance.'

    emergencyAlertColor =
      '#ef6c00'
  }

  if (
    routeStarted &&
    drivers.length > 0 &&
    drivers.every(
      (driver) =>
        driver.status ===
        'cleared'
    )
  ) {
    emergencyAlertTitle =
      '✅ Corridor Cleared'

    emergencyAlertMessage =
      'All simulated drivers have cleared the emergency corridor.'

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
    )
  ) {
    emergencyAlertTitle =
      '🚦 Junctions Cleared'

    emergencyAlertMessage =
      'All simulated junctions have been coordinated for the ambulance.'

    emergencyAlertColor =
      '#00a152'
  }

  // ========================================
  // MAP CENTER
  // ========================================

  const mapCenter =
    startCoordinates ||
    [12.9716, 77.5946]

  // ========================================
  // UI
  // ========================================

  return (
    <div className="app">

      {/* ==================================
          HEADER
      ================================== */}

      <header className="header">

        <div>
          <h1>
            ResQRoute
          </h1>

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

      {/* ==================================
          LOCATION INPUT
      ================================== */}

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
            setStart(
              location.name
            )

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

        <button
          className="route-button"
          onClick={
            getRoute
          }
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

      {/* ==================================
          EMERGENCY CORRIDOR
      ================================== */}

      <section className="emergency-card">

        <h2>
          🚨 Emergency Corridor
        </h2>

        <p>
          Route status:{' '}
          <span>
            🟣{' '}
            {routeStarted
              ? 'Active'
              : 'Prepared'}
          </span>
        </p>

        <p>
          Traffic:{' '}
          <span>
            🟢 Live
          </span>
        </p>

        <p>
          ETA:{' '}
          {etaMinutes
            ? `${etaMinutes} min`
            : '-- min'}
        </p>

      </section>

      {/* ==================================
          EMERGENCY ALERT
      ================================== */}

      <section
        style={{
          width: '94%',
          maxWidth:
            '1200px',
          margin:
            '22px auto 0',
          padding: '20px',
          borderRadius:
            '12px',
          backgroundColor:
            '#ffffff',
          borderLeft:
            `6px solid ${emergencyAlertColor}`,
          boxShadow:
            '0 4px 12px rgba(0,0,0,0.08)',
        }}
      >

        <div
          style={{
            display:
              'flex',
            alignItems:
              'center',
            gap: '10px',
            marginBottom:
              '8px',
          }}
        >

          <span
            style={{
              width:
                '11px',
              height:
                '11px',
              minWidth:
                '11px',
              borderRadius:
                '50%',
              backgroundColor:
                emergencyAlertColor,
            }}
          ></span>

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
            lineHeight:
              1.6,
          }}
        >
          {
            emergencyAlertMessage
          }
        </p>

      </section>

      {/* ==================================
          ROUTE OPTIONS
      ================================== */}

      {routes.length >
        0 && (
        <section className="route-options">

          <h2>
            🛣️ Available Routes
          </h2>

          {routes.map(
            (
              routeOption
            ) => (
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
                    {
                      routeOption.rank +
                      1
                    }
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
                        routeOption
                          .estimatedDuration /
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
                    {
                      getTrafficLabel(
                        routeOption.trafficScore
                      )
                    }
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
                      ⚠️ Closure reported on route
                    </div>
                  )}

                </div>

              </div>
            )
          )}

        </section>
      )}

      {/* ==================================
          JUNCTION + DRIVER GRID
      ================================== */}

      <div
        style={{
          width: '94%',
          maxWidth:
            '1200px',
          margin:
            '22px auto 0',
          display:
            'grid',
          gridTemplateColumns:
            'repeat(2, minmax(0, 1fr))',
          gap: '22px',
        }}
      >

        {/* ==================================
            JUNCTION COORDINATION
        ================================== */}

        <section
          className="clearance-card"
          style={{
            width:
              '100%',
            maxWidth:
              'none',
            margin: 0,
          }}
        >

          <h2>
            🚦 Junction Coordination
          </h2>

          {junctions.length ===
          0 ? (
            <p>
              No junctions detected yet.
            </p>
          ) : (
            <>
              <h3>
                Junctions cleared:{' '}
                {
                  junctionsCleared
                }/
                {
                  junctions.length
                }
              </h3>

              {junctions.map(
                (
                  junction
                ) => (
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

                      {
                        getJunctionStatusText(
                          junction.status
                        )
                      }

                    </span>

                  </div>
                )
              )}
            </>
          )}

        </section>

        {/* ==================================
            DRIVER ALERTS
        ================================== */}

        <section
          className="driver-card"
          style={{
            width:
              '100%',
            maxWidth:
              'none',
            margin: 0,
          }}
        >

          <h2>
            📱 Driver Alerts
          </h2>

          <h3>
            Drivers alerted:{' '}
            {
              driversAlerted
            }/
            {
              drivers.length
            }
          </h3>

          {drivers.map(
            (
              driver
            ) => (
              <div
                key={
                  driver.id
                }
                className="driver-row"
              >

                <span>
                  🚗 Driver{' '}
                  {
                    driver.id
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
                      getDriverColor(
                        driver.status
                      ),
                  }}
                >

                  <StatusCircle
                    color={getDriverColor(
                      driver.status
                    )}
                  />

                  {
                    getDriverStatusText(
                      driver.status
                    )
                  }

                </span>

              </div>
            )
          )}

          {drivers.length ===
            0 && (
            <p>
              No drivers simulated yet.
            </p>
          )}

        </section>

      </div>

      {/* ==================================
          START ROUTE
      ================================== */}

      {route.length >
        0 && (
        <button
          className="start-route-button"
          onClick={() =>
            setRouteStarted(
              true
            )
          }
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

      {/* ==================================
          MAP
      ================================== */}

      <section className="map-section">

        <MapContainer
          center={
            mapCenter
          }
          zoom={13}
          scrollWheelZoom={
            true
          }
          style={{
            height:
              '600px',
            width:
              '100%',
          }}
        >

          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* START LOCATION */}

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
                🚑 Ambulance
                <br />
                Location
              </Popup>
            </Marker>
          )}

          {/* HOSPITAL */}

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

          {/* ROUTES */}

          {routes.map(
            (
              routeOption
            ) => {
              let routeColor =
                '#ff1744'

              if (
                routeOption.rank ===
                0
              ) {
                routeColor =
                  '#00c853'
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
                        : 0.65,
                  }}
                />
              )
            }
          )}

          {/* JUNCTIONS */}

          {junctions.map(
            (
              junction
            ) => (
              <Circle
                key={
                  `junction-${junction.id}`
                }
                center={
                  junction.position
                }
                radius={
                  60
                }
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

                  <span>
                    Status:{' '}
                  </span>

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
                    {
                      getJunctionStatusText(
                        junction.status
                      )
                    }
                  </span>

                  <br />

                  Traffic signal
                  coordination:

                  <br />

                  {
                    junction.status ===
                    'cleared'
                      ? '✅ Green corridor cleared'
                      : '⏳ Preparing for ambulance'
                  }

                </Popup>

              </Circle>
            )
          )}

          {/* SIMULATED DRIVERS */}

          {drivers.map(
            (
              driver
            ) => (
              <Circle
                key={
                  `driver-${driver.id}`
                }
                center={
                  driver.position
                }
                radius={
                  35
                }
                pathOptions={{
                  color:
                    getDriverColor(
                      driver.status
                    ),
                  fillColor:
                    getDriverColor(
                      driver.status
                    ),
                  fillOpacity:
                    0.6,
                }}
              >

                <Popup>

                  🚗 Driver{' '}
                  {
                    driver.id
                  }

                  <br />

                  Status:{' '}

                  <span
                    style={{
                      color:
                        getDriverColor(
                          driver.status
                        ),
                      fontWeight:
                        'bold',
                    }}
                  >
                    ●{' '}
                    {
                      getDriverStatusText(
                        driver.status
                      )
                    }
                  </span>

                </Popup>

              </Circle>
            )
          )}

          {/* EMERGENCY CORRIDOR */}

          {ambulancePosition && (
            <Circle
              center={
                ambulancePosition
              }
              radius={
                500
              }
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

          {/* MOVING AMBULANCE */}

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
                Emergency route
                active
              </Popup>
            </Marker>
          )}

        </MapContainer>

      </section>

    </div>
  )
}

export default App
