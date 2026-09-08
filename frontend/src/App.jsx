import './App.css'
import { useState } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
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

function App() {
  const [routeStarted, setRouteStarted] = useState(false)
  const [route, setRoute] = useState(null)
  const [eta, setEta] = useState(null)
  const [distance, setDistance] = useState(null)

  const getRoute = async () => {
    const start = [12.9716, 77.5946]
    const end = [12.9352, 77.6245]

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
            />
          </div>

          <div className="input-group">
            <label>Hospital Destination</label>
            <input
              type="text"
              placeholder="Enter hospital destination"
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
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <Marker
              position={[12.9716, 77.5946]}
              icon={ambulanceIcon}
            >
              <Popup>
                🚑 Ambulance Location
              </Popup>
            </Marker>

            <Marker
              position={[12.9352, 77.6245]}
              icon={hospitalIcon}
            >
              <Popup>
                🏥 Hospital Destination
              </Popup>
            </Marker>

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