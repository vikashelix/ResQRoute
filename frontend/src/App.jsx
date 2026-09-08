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

const ambulanceIcon = L.divIcon({
  html: '🚑',
  className: 'ambulance-marker',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
})

const hospitalIcon = L.divIcon({
  html: '🏥',
  className: 'hospital-marker',
  iconSize: [40, 40],
  iconAnchor: [20, 20],
})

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
  const [routeStarted, setRouteStarted] = useState(false)
  const [route, setRoute] = useState(null)
  const [eta, setEta] = useState(null)
  const [distance, setDistance] = useState(null)

  const [startCoordinates, setStartCoordinates] = useState(null)
  const [hospitalCoordinates, setHospitalCoordinates] = useState(null)

  const [startLocation, setStartLocation] = useState('')
  const [hospitalLocation, setHospitalLocation] = useState('')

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

  const getRoute = async () => {
    if (!startLocation || !hospitalLocation) {
      alert('Please enter both locations')
      return
    }

    const start = await geocodeLocation(startLocation)
    const end = await geocodeLocation(hospitalLocation)

    setStartCoordinates(start)
    setHospitalCoordinates(end)

    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${start[1]},${start[0]};${end[1]},${end[0]}` +
      `?overview=full&geometries=geojson`

    const response = await fetch(url)
    const data = await response.json()

    if (data.routes.length > 0) {
      const coordinates = data.routes[0].geometry.coordinates

      const leafletCoordinates = coordinates.map(
        ([longitude, latitude]) => [latitude, longitude]
      )

      setRoute(leafletCoordinates)

      const durationMinutes = Math.round(
        data.routes[0].duration / 60
      )

      setEta(durationMinutes)

      const distanceKm = (
        data.routes[0].distance / 1000
      ).toFixed(1)

      setDistance(distanceKm)

      setRouteStarted(true)
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>🚑 ResQRoute</h1>
          <p>Emergency Vehicle Traffic Coordination System</p>
        </div>

        <div className="status">
          <span className="status-dot"></span>
          System Online
        </div>
      </header>

      <main className="dashboard">
        <section className="controls">
          <h2>Emergency Route</h2>

          <div className="input-group">
            <label>Ambulance Location</label>

            <input
              type="text"
              placeholder="Enter starting location"
              value={startLocation}
              onChange={(event) =>
                setStartLocation(event.target.value)
              }
            />
          </div>

          <div className="input-group">
            <label>Hospital Destination</label>

            <input
              type="text"
              placeholder="Enter hospital destination"
              value={hospitalLocation}
              onChange={(event) =>
                setHospitalLocation(event.target.value)
              }
            />
          </div>

          <button
            className="route-button"
            onClick={getRoute}
          >
            🚨 Start Emergency Route
          </button>

          <div className="info-cards">
            <div className="info-card">
              <span>🚦</span>
              <div>
                <small>Traffic</small>
                <strong>Normal</strong>
              </div>
            </div>

            <div className="info-card">
              <span>⏱️</span>
              <div>
                <small>ETA</small>
                <strong>
                  {eta !== null ? `${eta} min` : '-- min'}
                </strong>
              </div>
            </div>

            <div className="info-card">
              <span>📏</span>
              <div>
                <small>Distance</small>
                <strong>
                  {distance !== null ? `${distance} km` : '-- km'}
                </strong>
              </div>
            </div>

            <div className="info-card">
              <span>🛣️</span>
              <div>
                <small>Route</small>
                <strong>
                  {routeStarted ? 'Route Active' : 'Not started'}
                </strong>
              </div>
            </div>
          </div>
        </section>

        <section className="map-container">
          <MapContainer
            center={[12.9716, 77.5946]}
            zoom={12}
            className="map"
          >
            <FitRoute route={route} />

            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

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