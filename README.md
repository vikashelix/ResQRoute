# ResQRoute — Emergency Traffic Coordination System

ResQRoute is an Emergency Vehicle Traffic Coordination System designed to help ambulances navigate through traffic while coordinating the traffic ahead of them.

The system combines emergency route planning, live traffic information, route segmentation, sector-based coordination, and driver alerts.

## Problem

Emergency vehicles can lose valuable time because of traffic congestion.

A navigation system can find a route from an ambulance to a hospital, but finding a route is only part of the problem. Traffic along that route also needs to respond to the approaching emergency vehicle.

ResQRoute explores a different approach: divide the emergency route into manageable sectors and coordinate traffic ahead of the ambulance.

## Solution

ResQRoute:

- Generates an emergency route between an ambulance and hospital.
- Monitors traffic conditions along the route.
- Divides the route into approximately 3 km sectors.
- Tracks the coordination status of each sector.
- Provides driver alert information for upcoming sectors.
- Displays the emergency corridor on an interactive map.

### Sector Status

- 🟢 **Cleared**
- 🟡 **Clearing**
- 🟠 **Alerted**
- 🔴 **Congested**
- ⚪ **Standby**

## How It Works

1. The user selects an ambulance location and hospital destination.
2. The backend requests route information from the TomTom Routing API.
3. The route is divided into approximately 3 km sectors.
4. Traffic information is obtained using the TomTom Traffic API.
5. The system monitors traffic conditions along the emergency corridor.
6. Each sector receives a coordination status.
7. Driver alert information is displayed for the relevant sector.
8. The dashboard displays the route, traffic conditions, sector states, and emergency coordination information.

## Tech Stack

### Frontend

- React
- Vite
- JavaScript
- Leaflet
- React-Leaflet
- OpenStreetMap

### Backend

- Node.js
- Express.js

### APIs

- TomTom Routing API
- TomTom Traffic API

### Development

- Git
- GitHub
- Visual Studio Code

## Project Structure

```text
ResQRoute/
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── server/
│   ├── server.js
│   ├── package.json
│   └── ...
│
├── README.md
└── ...
```

## Requirements

Before running ResQRoute locally, make sure you have:

* Node.js installed
* npm installed
* A TomTom API key
