const state = { servers: [], active: 'overview', authorizedServers: new Set(), user: 'Aleksander Głuszkowski' };
let clockTimer;
let fleetTimer;
let selectedTruck = 'AG-001';
let fleetFilter = 'all';
let fleetSearch = '';
let fleetMap;
let fleetRouteLayer;
let fleetRouteLine;
let fleetRouteTruckId;
let fleetClusterLayer;
let fleetClusterReady = false;
let fleetVisibleTruckIds = new Set();
let fleetAssignments = {};
let fleetDispatchLoadError = '';
let fleetRoutePlanning = false;
let geocodeLastRequestedAt = 0;
let geocodeQueue = Promise.resolve();
const fleetMarkers = new Map();
const fleetTrucks = createFleet();
const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value).replace(/[&<>'"]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
let loginConfigured = true;

async function request(url, options) {
  if (!window.agiOfflineApi) throw new Error('Tryb lokalny nie został załadowany. Odśwież aplikację.');
  return window.agiOfflineApi.request(url, options);
}

function timeNow() { return new Date().toLocaleTimeString('pl-PL', { hour12: false }); }
function formatNumber(value) { return new Intl.NumberFormat('pl-PL').format(value); }

function stopFleetSimulation() {
  clearInterval(fleetTimer);
  fleetTimer = undefined;
  if (fleetMap) {
    fleetMap.remove();
    fleetMap = undefined;
    fleetMarkers.clear();
    fleetRouteLayer = undefined;
    fleetRouteLine = undefined;
    fleetRouteTruckId = undefined;
    fleetClusterLayer = undefined;
    fleetClusterReady = false;
    fleetVisibleTruckIds.clear();
  }
}

function createFleet() {
  const cities = [
    ['Katowice', 'PL', 19.02, 50.26], ['Rotterdam', 'NL', 4.48, 51.92], ['Hamburg', 'DE', 9.99, 53.55],
    ['Antwerpia', 'BE', 4.40, 51.22], ['Duisburg', 'DE', 6.76, 51.43], ['Paryż', 'FR', 2.35, 48.86],
    ['Lyon', 'FR', 4.84, 45.76], ['Mediolan', 'IT', 9.19, 45.46], ['Praga', 'CZ', 14.42, 50.08],
    ['Wiedeń', 'AT', 16.37, 48.21], ['Warszawa', 'PL', 21.01, 52.23], ['Budapeszt', 'HU', 19.04, 47.50],
    ['Berlin', 'DE', 13.40, 52.52], ['Monachium', 'DE', 11.58, 48.14], ['Frankfurt', 'DE', 8.68, 50.11],
    ['Barcelona', 'ES', 2.17, 41.39], ['Madryt', 'ES', -3.70, 40.42], ['Sztokholm', 'SE', 18.06, 59.33],
    ['Kopenhaga', 'DK', 12.57, 55.68], ['Oslo', 'NO', 10.75, 59.91], ['Bukareszt', 'RO', 26.10, 44.43],
    ['Bratysława', 'SK', 17.11, 48.15], ['Zagrzeb', 'HR', 15.98, 45.81], ['Belgrad', 'RS', 20.45, 44.80],
    ['Göteborg', 'SE', 11.97, 57.71], ['Gdańsk', 'PL', 18.65, 54.35], ['Poznań', 'PL', 16.93, 52.41],
    ['Szczecin', 'PL', 14.55, 53.43], ['Bolonia', 'IT', 11.34, 44.49], ['Marsylia', 'FR', 5.37, 43.30],
    ['Lille', 'FR', 3.06, 50.63], ['Luksemburg', 'LU', 6.13, 49.61], ['Tallinn', 'EE', 24.75, 59.44],
    ['Wilno', 'LT', 25.28, 54.69], ['Brno', 'CZ', 16.61, 49.20], ['Łódź', 'PL', 19.46, 51.76]
  ];
  const cargo = ['Kręgi stalowe S235', 'Blachy gorącowalcowane', 'Profile HEB 300', 'Pręty zbrojeniowe B500B', 'Belki konstrukcyjne IPE', 'Blachy nierdzewne 304'];
  const models = ['Volvo FH 500', 'Mercedes-Benz Actros 1848', 'MAN TGX 18.520', 'Scania R 500', 'DAF XG 480'];
  const customers = ['ArcelorMittal Distribution', 'Budimex Stal', 'thyssenkrupp Materials', 'Ruukki Construction', 'Stalprofil S.A.', 'Nordic Steel Works'];
  return Array.from({ length: 230 }, (_, index) => {
    const origin = cities[(index * 7 + 1) % cities.length];
    let destination = cities[(index * 13 + 9) % cities.length];
    if (origin === destination) destination = cities[(index * 13 + 10) % cities.length];
    const progress = ((index * 37 + 19) % 87 + 7) / 100;
    const moving = index % 13 !== 0;
    const startTime = new Date();
    startTime.setHours(6 + (index % 12), (index * 11) % 60, 0, 0);
    const eta = new Date(startTime.getTime() + (5 + index % 17) * 60 * 60 * 1000);
    const delivery = new Date();
    delivery.setDate(delivery.getDate() + 1 + (index % 3));
    delivery.setHours(7 + index % 11, (index * 17) % 60, 0, 0);
    const routeLat = origin[3] + (destination[3] - origin[3]) * progress;
    const routeLon = origin[2] + (destination[2] - origin[2]) * progress;
    const offsetLat = ((index * 17) % 11 - 5) * 0.045;
    const offsetLon = ((index * 23) % 13 - 6) * 0.055;
    return {
      id: `AG-${String(index + 1).padStart(3, '0')}`,
      model: models[index % models.length],
      origin,
      destination,
      progress,
      simulationProgress: progress,
      moving,
      speed: moving ? 58 + (index * 19) % 37 : 0,
      simulationMoving: moving,
      simulationSpeed: moving ? 58 + (index * 19) % 37 : 0,
      cargo: cargo[index % cargo.length],
      tonnes: 18 + (index * 7) % 11,
      customer: customers[index % customers.length],
      eta: eta.toISOString(),
      delivery: delivery.toISOString(),
      simulationOrigin: origin,
      simulationDestination: destination,
      position: [routeLon + offsetLon, routeLat + offsetLat],
      simulationPosition: [routeLon + offsetLon, routeLat + offsetLat]
    };
  });
}

function truckPosition(truck) { return `${truck.position[1].toFixed(2)}°N, ${truck.position[0].toFixed(2)}°E`; }
function dateTimeLabel(value) { return new Date(value).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
function distanceLabel(meters) { return `${formatNumber(Math.round(meters / 100) / 10)} km`; }
function assignmentRouteLabel(assignment) {
  return [assignment.origin, ...assignment.waypoints, assignment.destination].map(location => location.address).join(' → ');
}
function durationLabel(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

function decodeRoutePolyline(encoded) {
  const points = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      if (index >= encoded.length || shift > 30) throw new Error('Niepoprawna geometria trasy.');
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new Error('Niepoprawna geometria trasy.');
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    latitude += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      if (index >= encoded.length || shift > 30) throw new Error('Niepoprawna geometria trasy.');
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) throw new Error('Niepoprawna geometria trasy.');
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    longitude += result & 1 ? ~(result >> 1) : result >> 1;
    points.push([latitude / 1e5, longitude / 1e5]);
    if (points.length > 20000) throw new Error('Trasa zawiera za dużo punktów.');
  }
  if (points.length < 2) throw new Error('Usługa nie zwróciła pełnej trasy drogowej.');
  return points;
}

function encodeRoutePolyline(points) {
  let previousLatitude = 0;
  let previousLongitude = 0;
  let result = '';
  const encodeValue = value => {
    let number = value < 0 ? ~(value << 1) : value << 1;
    while (number >= 0x20) {
      result += String.fromCharCode((0x20 | (number & 0x1f)) + 63);
      number >>= 5;
    }
    result += String.fromCharCode(number + 63);
  };
  for (const [latitude, longitude] of points) {
    const scaledLatitude = Math.round(latitude * 1e5);
    const scaledLongitude = Math.round(longitude * 1e5);
    encodeValue(scaledLatitude - previousLatitude);
    encodeValue(scaledLongitude - previousLongitude);
    previousLatitude = scaledLatitude;
    previousLongitude = scaledLongitude;
  }
  return result;
}

function getAssignmentPath(assignment) {
  if (!assignment.path) {
    assignment.path = decodeRoutePolyline(assignment.routePolyline);
    assignment.pathDistances = [0];
    for (let index = 1; index < assignment.path.length; index += 1) {
      assignment.pathDistances.push(
        assignment.pathDistances[index - 1] + L.latLng(assignment.path[index - 1]).distanceTo(assignment.path[index])
      );
    }
  }
  return assignment.path;
}

function routeProgressMeters(assignment, now = Date.now()) {
  if (assignment.status !== 'running' || !Number.isFinite(assignment.startedAt)) return assignment.progressMeters || 0;
  const elapsedSeconds = Math.max(0, (now - assignment.startedAt) / 1000);
  return Math.min(assignment.distanceMeters, (assignment.progressMeters || 0) + elapsedSeconds * assignment.speedKmh / 3.6);
}

function positionAlongRoute(assignment, progressMeters) {
  const points = getAssignmentPath(assignment);
  const distances = assignment.pathDistances;
  const pathLength = distances[distances.length - 1];
  if (!pathLength) return points[0];
  const target = Math.max(0, Math.min(pathLength, progressMeters / assignment.distanceMeters * pathLength));
  let index = 1;
  while (index < distances.length - 1 && distances[index] < target) index += 1;
  const segmentLength = distances[index] - distances[index - 1];
  const ratio = segmentLength ? (target - distances[index - 1]) / segmentLength : 0;
  return [
    points[index - 1][0] + (points[index][0] - points[index - 1][0]) * ratio,
    points[index - 1][1] + (points[index][1] - points[index - 1][1]) * ratio
  ];
}

function encodeSampledRoute(encodedPolyline) {
  const points = decodeRoutePolyline(encodedPolyline);
  const maxPoints = 450;
  if (points.length <= maxPoints) return encodedPolyline;
  const sampled = Array.from({ length: maxPoints }, (_, index) => points[Math.round(index * (points.length - 1) / (maxPoints - 1))]);
  return encodeRoutePolyline(sampled);
}

function geocodeAddress(address) {
  const offlineLocation = resolveOfflineLocation(address);
  if (!navigator.onLine) {
    return offlineLocation
      ? Promise.resolve(offlineLocation)
      : Promise.reject(new Error('Brak Internetu. W trybie offline podaj nazwę miasta z lokalnej listy, np. Warszawa, Katowice, Berlin lub Praga.'));
  }
  const result = geocodeQueue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - geocodeLastRequestedAt));
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    geocodeLastRequestedAt = Date.now();
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({ q: address, format: 'jsonv2', limit: '1', 'accept-language': 'pl' });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    } catch (error) {
      if (offlineLocation) return offlineLocation;
      if (error.name === 'AbortError') throw new Error('Geokoder OSM przekroczył limit czasu. Spróbuj ponownie.');
      throw new Error('Nie można połączyć się z geokoderem OSM. W trybie offline użyj miasta z lokalnej listy.');
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) {
      if (offlineLocation) return offlineLocation;
      throw new Error(`Geokoder OSM zwrócił błąd HTTP ${response.status}.`);
    }
    const results = await response.json();
    if (!Array.isArray(results) || !results.length) {
      if (offlineLocation) return offlineLocation;
      throw new Error(`Nie znaleziono adresu: ${address}`);
    }
    const match = results[0];
    const lat = Number(match.lat);
    const lon = Number(match.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error(`Nie udało się ustalić współrzędnych: ${address}`);
    return { address: address.trim(), lat, lon, displayName: match.display_name };
  });
  geocodeQueue = result.catch(() => undefined);
  return result;
}

function resolveOfflineLocation(address) {
  const normalized = normalizeFleetSearch(address);
  const cities = [
    { name: 'Warszawa', lat: 52.2297, lon: 21.0122, aliases: ['warszawa', 'warsaw'] },
    { name: 'Katowice', lat: 50.2649, lon: 19.0238, aliases: ['katowice'] },
    { name: 'Kraków', lat: 50.0647, lon: 19.945, aliases: ['krakow', 'cracow'] },
    { name: 'Wrocław', lat: 51.1079, lon: 17.0385, aliases: ['wroclaw'] },
    { name: 'Poznań', lat: 52.4064, lon: 16.9252, aliases: ['poznan'] },
    { name: 'Gdańsk', lat: 54.352, lon: 18.6466, aliases: ['gdansk'] },
    { name: 'Szczecin', lat: 53.4285, lon: 14.5528, aliases: ['szczecin'] },
    { name: 'Łódź', lat: 51.7592, lon: 19.456, aliases: ['lodz'] },
    { name: 'Berlin', lat: 52.52, lon: 13.405, aliases: ['berlin'] },
    { name: 'Hamburg', lat: 53.5511, lon: 9.9937, aliases: ['hamburg'] },
    { name: 'Monachium', lat: 48.1351, lon: 11.582, aliases: ['monachium', 'munich', 'muenchen'] },
    { name: 'Rotterdam', lat: 51.9244, lon: 4.4777, aliases: ['rotterdam'] },
    { name: 'Amsterdam', lat: 52.3676, lon: 4.9041, aliases: ['amsterdam'] },
    { name: 'Antwerpia', lat: 51.2194, lon: 4.4025, aliases: ['antwerpia', 'antwerp'] },
    { name: 'Praga', lat: 50.0755, lon: 14.4378, aliases: ['praga', 'praha', 'prague'] },
    { name: 'Wiedeń', lat: 48.2082, lon: 16.3738, aliases: ['wieden', 'vienna', 'wien'] },
    { name: 'Budapeszt', lat: 47.4979, lon: 19.0402, aliases: ['budapeszt', 'budapest'] },
    { name: 'Bratysława', lat: 48.1486, lon: 17.1077, aliases: ['bratyslawa', 'bratislava'] },
    { name: 'Mediolan', lat: 45.4642, lon: 9.19, aliases: ['mediolan', 'milan', 'milano'] },
    { name: 'Rzym', lat: 41.9028, lon: 12.4964, aliases: ['rzym', 'rome', 'roma'] },
    { name: 'Lyon', lat: 45.764, lon: 4.8357, aliases: ['lyon'] },
    { name: 'Paryż', lat: 48.8566, lon: 2.3522, aliases: ['paryz', 'paris'] },
    { name: 'Kopenhaga', lat: 55.6761, lon: 12.5683, aliases: ['kopenhaga', 'copenhagen'] },
    { name: 'Oslo', lat: 59.9139, lon: 10.7522, aliases: ['oslo'] },
    { name: 'Sztokholm', lat: 59.3293, lon: 18.0686, aliases: ['sztokholm', 'stockholm'] },
    { name: 'Bukareszt', lat: 44.4268, lon: 26.1025, aliases: ['bukareszt', 'bucharest'] },
    { name: 'Zagrzeb', lat: 45.815, lon: 15.9819, aliases: ['zagrzeb', 'zagreb'] }
  ];
  const city = cities.find(item => item.aliases.some(alias => normalized.includes(alias)));
  return city ? { address: address.trim(), lat: city.lat, lon: city.lon, displayName: `${city.name} · lokalna baza miast` } : null;
}

function approximateOfflineRoute(locations) {
  const points = locations.map(location => [location.lat, location.lon]);
  const distanceMeters = Math.max(1, points.slice(1).reduce((total, point, index) => {
    const [lat1, lon1] = points[index];
    const [lat2, lon2] = point;
    const radians = value => value * Math.PI / 180;
    const latitudeDelta = radians(lat2 - lat1);
    const longitudeDelta = radians(lon2 - lon1);
    const a = Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(longitudeDelta / 2) ** 2;
    return total + 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }, 0) * 1.28);
  return {
    geometry: encodeRoutePolyline(points),
    distance: distanceMeters,
    duration: Math.max(1, distanceMeters / (65 * 1000 / 3600))
  };
}

function normalizeFleetSearch(value) {
  return value.toLocaleLowerCase('pl-PL').replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function renderFleetDetails() {
  const truck = fleetTrucks.find(item => item.id === selectedTruck);
  if (!truck) return;
  const assignment = fleetAssignments[truck.id];
  const progress = assignment ? routeProgressMeters(assignment) : 0;
  const routeStatus = assignment
    ? (progress >= assignment.distanceMeters ? 'completed' : assignment.status)
    : null;
  $('#fleet-selected-name').textContent = truck.id;
  $('#fleet-selected-model').textContent = truck.model;
  $('#fleet-selected-state').textContent = assignment
    ? ({ planned: 'Zaplanowana', running: 'W trasie', paused: 'Pauza', completed: 'Dostarczono' }[routeStatus])
    : (truck.moving ? 'W trasie' : 'Postój / załadunek');
  $('#fleet-selected-state').className = `fleet-status-pill ${routeStatus === 'running' || (!assignment && truck.moving) ? 'moving' : 'parked'}`;
  $('#fleet-selected-speed').textContent = assignment
    ? `${assignment.speedKmh} km/h${routeStatus === 'paused' ? ' · pauza' : ''}`
    : (truck.moving ? `${truck.speed} km/h` : '0 km/h');
  $('#fleet-selected-position').textContent = truckPosition(truck);
  $('#fleet-selected-route').textContent = assignment
    ? assignmentRouteLabel(assignment)
    : `${truck.origin[0]} → ${truck.destination[0]}`;
  $('#fleet-selected-cargo').textContent = `${truck.cargo} · ${truck.tonnes} t`;
  $('#fleet-selected-customer').textContent = truck.customer;
  $('#fleet-selected-eta').textContent = assignment
    ? (routeStatus === 'completed' ? 'Dostawa zakończona' : (routeStatus === 'running'
      ? dateTimeLabel(new Date(Date.now() + (assignment.distanceMeters - progress) / (assignment.speedKmh / 3.6)))
      : durationLabel((assignment.distanceMeters - progress) / (assignment.speedKmh / 3.6))))
    : dateTimeLabel(truck.eta);
  document.querySelectorAll('[data-fleet-truck]').forEach(item => {
    item.classList.toggle('selected', item.dataset.fleetTruck === truck.id);
    item.setAttribute('aria-pressed', String(item.dataset.fleetTruck === truck.id));
  });
  fleetMarkers.forEach((entry, id) => {
    const selected = id === truck.id;
    const color = entry.moving ? '#54d88b' : '#f4c777';
    entry.marker.setStyle({
      radius: selected ? 8 : 4.5,
      color: selected ? '#edf4f0' : color,
      fillColor: color,
      weight: selected ? 2 : 1,
      fillOpacity: selected ? 1 : 0.86
    });
  });
  updateSelectedFleetRoute(truck);
  renderDispatcherForm();
  const selectedMarker = fleetMarkers.get(truck.id);
  if (selectedMarker && fleetMap && fleetMap.hasLayer(selectedMarker.marker)) selectedMarker.marker.bringToFront();
}

function updateSelectedFleetRoute(truck) {
  if (!fleetMap) return;
  const assignment = fleetAssignments[truck.id];
  const routeKey = assignment ? `${truck.id}:${assignment.updatedAt}` : `${truck.id}:simulation`;
  const origin = assignment ? [assignment.origin.lat, assignment.origin.lon] : [truck.origin[3], truck.origin[2]];
  const destination = assignment ? [assignment.destination.lat, assignment.destination.lon] : [truck.destination[3], truck.destination[2]];
  const routePoints = assignment
    ? getAssignmentPath(assignment)
    : [origin, [truck.position[1], truck.position[0]], destination];
  if (fleetRouteTruckId !== routeKey) {
    if (fleetRouteLayer) fleetMap.removeLayer(fleetRouteLayer);
    fleetRouteLine = L.polyline(routePoints, {
      className: 'fleet-route-line',
      color: '#3478d4',
      weight: 4,
      opacity: 0.82,
      dashArray: assignment ? null : '8 8',
      interactive: false
    });
    const originMarker = L.circleMarker(origin, {
      radius: 6,
      color: '#ffffff',
      fillColor: '#3478d4',
      fillOpacity: 1,
      weight: 2
    }).bindTooltip(`Początek: ${escapeHtml(assignment ? assignment.origin.address : truck.origin[0])}`);
    const destinationMarker = L.circleMarker(destination, {
      radius: 6,
      color: '#ffffff',
      fillColor: '#e8794a',
      fillOpacity: 1,
      weight: 2
    }).bindTooltip(`Cel: ${escapeHtml(assignment ? assignment.destination.address : truck.destination[0])}`);
    const routeLayers = [fleetRouteLine, originMarker];
    if (assignment) {
      assignment.waypoints.forEach((waypoint, index) => {
        routeLayers.push(L.circleMarker([waypoint.lat, waypoint.lon], {
          radius: 5, color: '#fff', fillColor: '#a66de0', fillOpacity: 1, weight: 2
        }).bindTooltip(`Przystanek ${index + 1}: ${escapeHtml(waypoint.address)}`));
      });
    }
    routeLayers.push(destinationMarker);
    fleetRouteLayer = L.layerGroup(routeLayers).addTo(fleetMap);
    fleetRouteTruckId = routeKey;
  } else {
    fleetRouteLine.setLatLngs(routePoints);
  }
}

function selectFleetTruck(id, focusMap = false) {
  if (fleetRoutePlanning && id !== selectedTruck) return;
  const truck = fleetTrucks.find(item => item.id === id);
  if (!truck) return;
  selectedTruck = truck.id;
  if (focusMap && fleetMap) {
    fleetMap.flyTo([truck.position[1], truck.position[0]], Math.max(fleetMap.getZoom(), 7), { duration: 0.55 });
  }
  renderDispatcherForm();
  renderFleetDetails();
}

function getFilteredFleetTrucks() {
  const search = normalizeFleetSearch(fleetSearch.trim());
  return fleetTrucks.filter(truck => {
    const matchesStatus = fleetFilter === 'all' || (fleetFilter === 'moving' ? truck.moving : !truck.moving);
    const searchable = normalizeFleetSearch([
      truck.id, truck.model, truck.origin[0], truck.destination[0], truck.customer, truck.cargo
    ].join(' '));
    return matchesStatus && searchable.includes(search);
  });
}

function renderFleetTruckList() {
  const filteredTrucks = getFilteredFleetTrucks();
  $('#fleet-truck-list').innerHTML = filteredTrucks.length
    ? filteredTrucks.map(truck => `
      <button class="fleet-truck-row ${truck.id === selectedTruck ? 'selected' : ''}" type="button" data-fleet-truck="${truck.id}" aria-pressed="${truck.id === selectedTruck}">
        <i class="fleet-state-dot ${truck.moving ? 'moving' : 'parked'}"></i>
        <span><strong>${truck.id} · ${escapeHtml(truck.origin[0])} → ${escapeHtml(truck.destination[0])}</strong><small>${escapeHtml(truck.model)} · ${truck.tonnes} t · <span data-fleet-position="${truck.id}">${truckPosition(truck)}</span></small></span>
        <span class="fleet-truck-speed">${truck.moving ? `${truck.speed} km/h` : 'POSTÓJ'}</span>
      </button>`).join('')
    : '<p class="fleet-empty">Brak pojazdów spełniających kryteria.</p>';
  $('#fleet-result-count').textContent = `${formatNumber(filteredTrucks.length)} pojazdów`;
  document.querySelectorAll('[data-fleet-truck]').forEach(button => { button.disabled = fleetRoutePlanning; });
  fleetVisibleTruckIds = new Set(filteredTrucks.map(truck => truck.id));
  if (fleetMap) {
    renderFleetClusters();
    if (fleetRouteLayer && fleetRouteTruckId) {
      if (fleetVisibleTruckIds.has(fleetRouteTruckId) && !fleetMap.hasLayer(fleetRouteLayer)) fleetRouteLayer.addTo(fleetMap);
      else if (!fleetVisibleTruckIds.has(fleetRouteTruckId) && fleetMap.hasLayer(fleetRouteLayer)) fleetMap.removeLayer(fleetRouteLayer);
    }
  }
  document.querySelectorAll('[data-fleet-filter]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.fleetFilter === fleetFilter));
  });
}

function renderDeliverySchedule() {
  const body = $('#delivery-schedule-body');
  if (!body) return;
  const assigned = fleetTrucks.filter(truck => fleetAssignments[truck.id]).sort((a, b) => {
    return fleetAssignments[b.id].updatedAt.localeCompare(fleetAssignments[a.id].updatedAt);
  });
  const unassigned = fleetTrucks.filter(truck => !fleetAssignments[truck.id]).sort((a, b) => a.delivery.localeCompare(b.delivery));
  const schedule = [...assigned, ...unassigned].slice(0, 12);
  body.innerHTML = schedule.map(truck => {
    const assignment = fleetAssignments[truck.id];
    const progress = assignment ? routeProgressMeters(assignment) : 0;
    const routeStatus = assignment
      ? (progress >= assignment.distanceMeters ? 'completed' : assignment.status)
      : null;
    const eta = !assignment
      ? dateTimeLabel(truck.delivery)
      : (routeStatus === 'completed'
        ? 'Dostawa zakończona'
        : (routeStatus === 'running'
          ? dateTimeLabel(new Date(Date.now() + (assignment.distanceMeters - progress) / (assignment.speedKmh / 3.6)))
          : `po starcie · ${durationLabel((assignment.distanceMeters - progress) / (assignment.speedKmh / 3.6))}`));
    const route = assignment
      ? assignmentRouteLabel(assignment)
      : `${truck.origin[0]} → ${truck.destination[0]}`;
    const status = assignment
      ? ({ planned: 'ZAPLANOWANO', running: 'W TRANSPORCIE', paused: 'WSTRZYMANO', completed: 'DOSTARCZONO' }[routeStatus])
      : (truck.moving ? 'W TRANSPORCIE' : 'PLANOWANE');
    const statusClass = routeStatus === 'running' || (!assignment && truck.moving) ? 'status-ok' : 'status-review';
    return `<tr><td>${escapeHtml(eta)}</td><td>${escapeHtml(route)}</td><td>${escapeHtml(truck.customer)}</td><td>${escapeHtml(truck.cargo)}</td><td>${truck.tonnes} t</td><td class="${statusClass}">${status}</td></tr>`;
  }).join('');
}

function updateFleetMetrics() {
  const moving = fleetTrucks.filter(truck => truck.moving).length;
  const parked = fleetTrucks.length - moving;
  const tonnes = fleetTrucks.reduce((sum, truck) => sum + truck.tonnes, 0);
  const coils = fleetTrucks.filter(truck => truck.cargo.startsWith('Kręgi')).length;
  const profiles = fleetTrucks.filter(truck => truck.cargo.startsWith('Profile')).length;
  const deliveries = fleetTrucks.filter(truck => new Date(truck.delivery).getTime() <= Date.now() + 72 * 60 * 60 * 1000).length;
  const metricMoving = $('#metric-moving');
  if (metricMoving) metricMoving.textContent = formatNumber(moving);
  const metricDeliveries = $('#metric-deliveries');
  if (metricDeliveries) metricDeliveries.textContent = formatNumber(deliveries);
  const metricTonnage = $('#metric-tonnage');
  if (metricTonnage) metricTonnage.textContent = `${formatNumber(tonnes)} t`;
  const metricCoils = $('#metric-coils');
  if (metricCoils) metricCoils.textContent = coils;
  const metricProfiles = $('#metric-profiles');
  if (metricProfiles) metricProfiles.textContent = profiles;
  const movingCount = $('#fleet-moving-count');
  const totalCount = $('#fleet-total-count');
  if (movingCount) movingCount.textContent = formatNumber(moving);
  if (totalCount) totalCount.textContent = fleetTrucks.length;
  const parkedCount = $('#fleet-parked-count');
  if (parkedCount) parkedCount.textContent = formatNumber(parked);
  const fleetMovingMetric = $('#fleet-moving-metric');
  if (fleetMovingMetric) fleetMovingMetric.textContent = formatNumber(moving);
  const fleetDeliveryMetric = $('#fleet-delivery-metric');
  if (fleetDeliveryMetric) fleetDeliveryMetric.textContent = formatNumber(deliveries);
}

function renderDispatcherForm() {
  const form = $('#fleet-dispatch-form');
  if (!form) return;
  const truck = fleetTrucks.find(item => item.id === selectedTruck);
  const assignment = fleetAssignments[selectedTruck];
  if (!truck) return;
  if (form.dataset.loadedTruck !== truck.id) {
    form.dataset.loadedTruck = truck.id;
    $('#fleet-route-origin').value = assignment?.origin.address || '';
    $('#fleet-route-stops').value = assignment?.waypoints.map(item => item.address).join('\n') || '';
    $('#fleet-route-destination').value = assignment?.destination.address || '';
    $('#fleet-route-speed').value = assignment?.speedKmh || (truck.simulationSpeed || 80);
  }
  const statusElement = $('#fleet-dispatch-status');
  const planButton = $('#fleet-route-plan');
  const startButton = $('#fleet-route-start');
  const pauseButton = $('#fleet-route-pause');
  const clearButton = $('#fleet-route-clear');
  const routeStatus = assignment
    ? (routeProgressMeters(assignment) >= assignment.distanceMeters ? 'completed' : assignment.status)
    : null;
  if (!assignment) {
    statusElement.textContent = fleetDispatchLoadError || 'Brak własnego zlecenia. Pojazd porusza się po trasie demonstracyjnej.';
  } else {
    const remaining = Math.max(0, assignment.distanceMeters - routeProgressMeters(assignment));
    const labels = { planned: 'Trasa zaplanowana', running: 'Pojazd jedzie', paused: 'Pojazd wstrzymany', completed: 'Trasa zakończona' };
    statusElement.textContent = `${labels[routeStatus]} · ${distanceLabel(assignment.distanceMeters)} · pozostało ${distanceLabel(remaining)} · ok. ${durationLabel(remaining / (assignment.speedKmh / 3.6))}`;
  }
  statusElement.classList.toggle('dispatch-error', Boolean(fleetDispatchLoadError));
  planButton.disabled = Boolean(fleetDispatchLoadError) || fleetRoutePlanning;
  startButton.disabled = fleetRoutePlanning || !assignment || routeStatus === 'running' || routeStatus === 'completed';
  pauseButton.disabled = fleetRoutePlanning || !assignment || routeStatus !== 'running';
  clearButton.disabled = fleetRoutePlanning || !assignment;
  form.querySelectorAll('input, textarea').forEach(input => { input.disabled = fleetRoutePlanning; });
}

async function planFleetRoute(event) {
  event.preventDefault();
  const truckId = selectedTruck;
  const submitButton = $('#fleet-route-plan');
  const status = $('#fleet-dispatch-status');
  const originAddress = $('#fleet-route-origin').value.trim();
  const destinationAddress = $('#fleet-route-destination').value.trim();
  const waypointAddresses = $('#fleet-route-stops').value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  const speedKmh = Number($('#fleet-route-speed').value);
  if (!originAddress || !destinationAddress) {
    status.textContent = 'Wpisz adres startu i adres celu.';
    status.classList.add('dispatch-error');
    return;
  }
  if (waypointAddresses.length > 5) {
    status.textContent = 'Możesz dodać maksymalnie 5 przystanków pośrednich.';
    status.classList.add('dispatch-error');
    return;
  }
  if ([originAddress, destinationAddress, ...waypointAddresses].some(address => address.length > 200)) {
    status.textContent = 'Każdy adres może mieć maksymalnie 200 znaków.';
    status.classList.add('dispatch-error');
    return;
  }
  if (!Number.isFinite(speedKmh) || speedKmh < 30 || speedKmh > 100) {
    status.textContent = 'Ustaw prędkość symulacji w zakresie 30–100 km/h.';
    status.classList.add('dispatch-error');
    return;
  }
  const previousAssignment = fleetAssignments[truckId];
  if (previousAssignment?.status === 'running' && !window.confirm(`Pojazd ${truckId} jest w ruchu. Zastąpić bieżącą trasę nowym planem?`)) return;
  fleetRoutePlanning = true;
  submitButton.disabled = true;
  renderFleetTruckList();
  renderDispatcherForm();
  status.classList.remove('dispatch-error');
  try {
    const addresses = [originAddress, ...waypointAddresses, destinationAddress];
    const locations = [];
    for (let index = 0; index < addresses.length; index += 1) {
      status.textContent = `Wyszukiwanie adresu ${index + 1} z ${addresses.length}…`;
      locations.push(await geocodeAddress(addresses[index]));
    }
    let route;
    let approximate = !navigator.onLine;
    if (!approximate) {
      status.textContent = 'Wyznaczanie drogi…';
      const coordinates = locations.map(location => `${location.lon},${location.lat}`).join(';');
      const routeUrl = new URL(`https://router.project-osrm.org/route/v1/driving/${coordinates}`);
      routeUrl.search = new URLSearchParams({ overview: 'full', geometries: 'polyline', steps: 'false' });
      const routeController = new AbortController();
      const routeTimeout = setTimeout(() => routeController.abort(), 20000);
      let routeResponse;
      try {
        routeResponse = await fetch(routeUrl, { headers: { Accept: 'application/json' }, signal: routeController.signal });
        if (!routeResponse.ok) throw new Error(`Serwis tras OSM zwrócił błąd HTTP ${routeResponse.status}.`);
        const routeData = await routeResponse.json();
        route = routeData.code === 'Ok' && routeData.routes?.[0];
        if (!route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) {
          throw new Error('Nie znaleziono przejezdnej drogi dla podanych punktów.');
        }
      } catch {
        approximate = true;
      } finally {
        clearTimeout(routeTimeout);
      }
    }
    if (approximate) {
      route = approximateOfflineRoute(locations);
    }
    const assignmentResponse = await request(`/api/fleet/dispatch/${truckId}`, {
      method: 'PUT',
      body: JSON.stringify({
        origin: locations[0],
        waypoints: locations.slice(1, -1),
        destination: locations[locations.length - 1],
        routePolyline: encodeSampledRoute(route.geometry),
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        speedKmh
      })
    });
    assignmentResponse.assignment.path = undefined;
    assignmentResponse.assignment.pathDistances = undefined;
    fleetAssignments[truckId] = assignmentResponse.assignment;
    const truck = fleetTrucks.find(item => item.id === truckId);
    truck.position = [locations[0].lon, locations[0].lat];
    truck.origin = [locations[0].address, '', locations[0].lon, locations[0].lat];
    truck.destination = [locations[locations.length - 1].address, '', locations[locations.length - 1].lon, locations[locations.length - 1].lat];
    truck.moving = false;
    truck.speed = 0;
    if (fleetRouteLayer && fleetMap) fleetMap.removeLayer(fleetRouteLayer);
    fleetRouteLayer = undefined;
    fleetRouteLine = undefined;
    fleetRouteTruckId = undefined;
    renderFleetDetails();
    renderFleetTruckList();
    const path = getAssignmentPath(fleetAssignments[truckId]);
    if (fleetMap) fleetMap.fitBounds(L.latLngBounds(path), { padding: [45, 45], maxZoom: 12 });
    status.classList.remove('dispatch-error');
    status.textContent = approximate
      ? `Zapisano trasę orientacyjną offline ${distanceLabel(route.distance)} · ok. ${durationLabel(route.duration)}.`
      : `Zapisano trasę ${distanceLabel(route.distance)} · szacowany czas ${durationLabel(route.duration)}.`;
    renderDispatcherForm();
  } catch (error) {
    status.textContent = error.message || 'Nie udało się zaplanować trasy.';
    status.classList.add('dispatch-error');
  } finally {
    fleetRoutePlanning = false;
    renderFleetTruckList();
    renderDispatcherForm();
  }
}

async function controlFleetRoute(action) {
  const truckId = selectedTruck;
  const assignment = fleetAssignments[truckId];
  if (!assignment) return;
  const body = { action };
  if (action === 'pause') body.progressMeters = routeProgressMeters(assignment);
  try {
    const response = await request(`/api/fleet/dispatch/${truckId}/control`, {
      method: 'POST',
      body: JSON.stringify(body)
    });
    fleetAssignments[truckId] = response.assignment;
    renderFleetTruckList();
    updateFleetMap();
    renderDispatcherForm();
  } catch (error) {
    const status = $('#fleet-dispatch-status');
    status.textContent = error.message;
    status.classList.add('dispatch-error');
  }
}

async function clearFleetRoute() {
  const truckId = selectedTruck;
  if (!fleetAssignments[truckId]) return;
  if (!window.confirm(`Usunąć zaplanowaną trasę pojazdu ${truckId}?`)) return;
  try {
    await request(`/api/fleet/dispatch/${truckId}`, { method: 'DELETE' });
    delete fleetAssignments[truckId];
    const truck = fleetTrucks.find(item => item.id === truckId);
    truck.origin = truck.simulationOrigin;
    truck.destination = truck.simulationDestination;
    truck.position = [...truck.simulationPosition];
    truck.progress = truck.simulationProgress;
    truck.moving = truck.simulationMoving;
    truck.speed = truck.simulationSpeed;
    fleetRouteTruckId = undefined;
    if (fleetRouteLayer && fleetMap) fleetMap.removeLayer(fleetRouteLayer);
    fleetRouteLayer = undefined;
    fleetRouteLine = undefined;
    renderFleetTruckList();
    updateFleetMap();
    renderDispatcherForm();
    $('#fleet-dispatch-status').classList.remove('dispatch-error');
  } catch (error) {
    $('#fleet-dispatch-status').textContent = error.message;
    $('#fleet-dispatch-status').classList.add('dispatch-error');
  }
}

function updateFleetMap() {
  for (const truck of fleetTrucks) {
    const assignment = fleetAssignments[truck.id];
    if (assignment) {
      const progress = routeProgressMeters(assignment);
      if (assignment.status === 'running' && progress >= assignment.distanceMeters) {
        assignment.status = 'completed';
        assignment.progressMeters = assignment.distanceMeters;
        assignment.startedAt = null;
      }
      const routePosition = positionAlongRoute(assignment, progress);
      truck.position = [routePosition[1], routePosition[0]];
      truck.moving = assignment.status === 'running';
      truck.speed = truck.moving ? assignment.speedKmh : 0;
      truck.origin = [assignment.origin.address, '', assignment.origin.lon, assignment.origin.lat];
      truck.destination = [assignment.destination.address, '', assignment.destination.lon, assignment.destination.lat];
      truck.dispatchStatus = assignment.status;
      const entry = fleetMarkers.get(truck.id);
      if (entry && entry.moving !== truck.moving) {
        entry.moving = truck.moving;
        const color = truck.moving ? '#54d88b' : '#f4c777';
        entry.marker.setStyle({ color, fillColor: color });
      }
      continue;
    }
    truck.dispatchStatus = null;
    truck.origin = truck.simulationOrigin;
    truck.destination = truck.simulationDestination;
    truck.moving = truck.simulationMoving;
    truck.speed = truck.simulationSpeed;
    if (!truck.moving) continue;
    truck.progress += 0.00006 + (truck.speed / 1000000);
    if (truck.progress > 0.97) truck.progress = 0.04;
    const longitude = truck.origin[2] + (truck.destination[2] - truck.origin[2]) * truck.progress;
    const latitude = truck.origin[3] + (truck.destination[3] - truck.origin[3]) * truck.progress;
    truck.position = [longitude + ((Number(truck.id.slice(-3)) * 23) % 13 - 6) * 0.055, latitude + ((Number(truck.id.slice(-3)) * 17) % 11 - 5) * 0.045];
  }
  for (const truck of fleetTrucks) {
    const fleetMarker = fleetMarkers.get(truck.id);
    if (fleetMarker) fleetMarker.marker.setLatLng([truck.position[1], truck.position[0]]);
    if (fleetMarker && fleetMarker.moving !== truck.moving) {
      fleetMarker.moving = truck.moving;
      const color = truck.moving ? '#54d88b' : '#f4c777';
      fleetMarker.marker.setStyle({ color, fillColor: color });
    }
    const position = document.querySelector(`[data-fleet-position="${truck.id}"]`);
    if (position) position.textContent = truckPosition(truck);
  }
  renderFleetClusters();
  const updated = $('#fleet-last-update');
  if (updated) updated.textContent = timeNow();
  updateFleetMetrics();
  renderDeliverySchedule();
  renderFleetDetails();
}

function renderFleetClusters() {
  if (!fleetMap || !fleetClusterLayer || !fleetClusterReady) return;
  fleetClusterLayer.clearLayers();
  const shouldCluster = fleetMap.getZoom() < 6;
  const visibleMarkers = [...fleetMarkers.entries()].filter(([id]) => fleetVisibleTruckIds.has(id));
  fleetMarkers.forEach(({ marker }, id) => {
    if (!fleetVisibleTruckIds.has(id) || shouldCluster) {
      if (fleetMap.hasLayer(marker)) fleetMap.removeLayer(marker);
    } else if (!fleetMap.hasLayer(marker)) {
      marker.addTo(fleetMap);
    }
  });
  if (!shouldCluster) return;

  const cellSize = 48;
  const buckets = new Map();
  for (const [id, { marker }] of visibleMarkers) {
    const point = fleetMap.latLngToContainerPoint(marker.getLatLng());
    const key = `${Math.floor(point.x / cellSize)}:${Math.floor(point.y / cellSize)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ id, marker, point });
  }
  for (const group of buckets.values()) {
    if (group.length === 1) {
      group[0].marker.addTo(fleetMap);
      continue;
    }
    const centerPoint = L.point(
      group.reduce((sum, item) => sum + item.point.x, 0) / group.length,
      group.reduce((sum, item) => sum + item.point.y, 0) / group.length
    );
    const diameter = Math.min(54, 34 + Math.floor(Math.sqrt(group.length) * 2));
    const icon = L.divIcon({
      className: 'fleet-cluster-icon',
      html: `<span>${group.length}</span>`,
      iconSize: [diameter, diameter],
      iconAnchor: [diameter / 2, diameter / 2]
    });
    const cluster = L.marker(fleetMap.containerPointToLatLng(centerPoint), {
      icon,
      title: `${formatNumber(group.length)} pojazdów. Kliknij, aby powiększyć.`,
      alt: `${formatNumber(group.length)} pojazdów`,
      riseOnHover: true
    });
    const bounds = L.latLngBounds(group.map(item => item.marker.getLatLng()));
    cluster.on('click', () => {
      fleetMap.fitBounds(bounds, {
        maxZoom: Math.min(fleetMap.getZoom() + 2, 8),
        padding: [48, 48]
      });
    });
    fleetClusterLayer.addLayer(cluster);
  }
}

function initializeFleetMap() {
  const message = $('#fleet-map-message');
  if (!window.L) {
    message.textContent = 'Biblioteka mapy nie załadowała się. Odśwież stronę i spróbuj ponownie.';
    message.classList.remove('hidden');
    console.error('Leaflet could not be loaded from /leaflet.js.');
    return;
  }

  fleetMap = L.map('fleet-map', {
    zoomControl: false,
    minZoom: 3,
    maxZoom: 19,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
    scrollWheelZoom: true,
    doubleClickZoom: true,
    touchZoom: true,
    keyboard: true
  });
  fleetVisibleTruckIds = new Set(fleetTrucks.map(truck => truck.id));
  fleetClusterLayer = L.layerGroup().addTo(fleetMap);
  const europeBounds = L.latLngBounds([35, -12], [71, 33]);
  const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
  });
  let offlineOverlay;
  const showOfflineMap = () => {
    if (fleetMap.hasLayer(tileLayer)) fleetMap.removeLayer(tileLayer);
    if (!offlineOverlay) offlineOverlay = L.imageOverlay('/offline-map.svg', europeBounds).addTo(fleetMap);
    message.textContent = 'Podkład orientacyjny offline. Pozycje pojazdów i przebieg tras są symulowane.';
    message.classList.remove('hidden');
  };
  const showOnlineMap = () => {
    if (offlineOverlay && fleetMap.hasLayer(offlineOverlay)) fleetMap.removeLayer(offlineOverlay);
    offlineOverlay = undefined;
    if (!fleetMap.hasLayer(tileLayer)) tileLayer.addTo(fleetMap);
    message.classList.add('hidden');
  };
  tileLayer.on('tileerror', showOfflineMap);
  if (navigator.onLine) showOnlineMap();
  else showOfflineMap();
  const onNetworkChange = () => navigator.onLine ? showOnlineMap() : showOfflineMap();
  window.addEventListener('online', onNetworkChange);
  window.addEventListener('offline', onNetworkChange);
  fleetMap.on('unload', () => {
    window.removeEventListener('online', onNetworkChange);
    window.removeEventListener('offline', onNetworkChange);
  });
  L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(fleetMap);
  fleetTrucks.forEach(truck => {
    const color = truck.moving ? '#54d88b' : '#f4c777';
    const marker = L.circleMarker([truck.position[1], truck.position[0]], {
      className: 'fleet-truck-marker',
      radius: 4.5,
      color,
      fillColor: color,
      weight: 1,
      fillOpacity: 0.86
    }).addTo(fleetMap);
    marker.bindTooltip(
      `<strong>${truck.id}</strong><br>${escapeHtml(truck.origin[0])} → ${escapeHtml(truck.destination[0])}<br>${truck.moving ? `${truck.speed} km/h` : 'Postój'} · ${truck.tonnes} t`,
      { direction: 'top', sticky: true, opacity: 0.96 }
    );
    marker.on('click', () => selectFleetTruck(truck.id));
    fleetMarkers.set(truck.id, { marker, moving: truck.moving });
  });
  fleetMap.fitBounds(europeBounds, { padding: [18, 18] });
  fleetMap.on('moveend zoomend', renderFleetClusters);
  fleetMap.whenReady(() => {
    if (!fleetMap) return;
    fleetClusterReady = true;
    fleetMap.invalidateSize();
    renderFleetClusters();
  });
  L.DomEvent.disableClickPropagation($('.fleet-map-tools'));
  $('#fleet-zoom-in').addEventListener('click', () => fleetMap.zoomIn());
  $('#fleet-zoom-out').addEventListener('click', () => fleetMap.zoomOut());
  $('#fleet-map-home').addEventListener('click', () => fleetMap.fitBounds(europeBounds, { padding: [18, 18] }));
}

async function renderFleetTracker() {
  try {
    const data = await request('/api/fleet/dispatch');
    fleetAssignments = data.assignments || {};
    fleetDispatchLoadError = '';
  } catch (error) {
    fleetAssignments = {};
    fleetDispatchLoadError = error.message || 'Nie udało się wczytać zapisanych tras.';
  }
  const tracker = document.createElement('section');
  tracker.className = 'panel fleet-tracker';
  tracker.innerHTML = `
    <div class="fleet-heading">
      <div>
        <span class="panel-kicker">TRANSPORT / EUROPA</span>
        <h2>Mapa floty ciężarowej</h2>
      </div>
    </div>
    <div class="fleet-summary"><strong id="fleet-moving-count">0</strong><span>z <b id="fleet-total-count">230</b> ciężarówek w trasie</span><span class="fleet-updated"><i class="live-pulse"></i> Ostatnia aktualizacja <b id="fleet-last-update">--:--:--</b> · dane symulowane</span></div>
    <div class="fleet-kpis" aria-label="Podsumowanie floty">
      <div><span class="fleet-kpi-icon moving-icon">&#8599;</span><span><small>W TRASIE</small><strong id="fleet-moving-metric">--</strong></span></div>
      <div><span class="fleet-kpi-icon parked-icon">&#9632;</span><span><small>POSTÓJ</small><strong id="fleet-parked-count">--</strong></span></div>
      <div><span class="fleet-kpi-icon delivery-icon">&#9670;</span><span><small>DOSTAWY · 72H</small><strong id="fleet-delivery-metric">--</strong></span></div>
    </div>
    <div class="fleet-layout">
      <div class="fleet-map-wrap">
        <div class="fleet-map-heading"><span class="panel-kicker">PODGLĄD OPERACYJNY</span><span class="simulation-badge"><i></i> POZYCJE SYMULOWANE</span></div>
        <div class="fleet-map-shell">
          <div id="fleet-map" class="fleet-map" role="application" aria-label="Interaktywna mapa floty. Powiększaj kółkiem myszy, przesuwaj mapę przeciąganiem."></div>
          <div class="fleet-map-tools" role="group" aria-label="Sterowanie mapą">
            <button id="fleet-zoom-in" type="button" aria-label="Powiększ mapę" title="Powiększ">+</button>
            <button id="fleet-zoom-out" type="button" aria-label="Pomniejsz mapę" title="Pomniejsz">−</button>
            <button id="fleet-map-home" type="button" aria-label="Pokaż całą Europę" title="Pokaż całą Europę">&#8982;</button>
          </div>
          <p id="fleet-map-message" class="fleet-map-message hidden" role="status" aria-live="polite"></p>
        </div>
        <div class="fleet-map-legend"><span><i class="moving-dot"></i> W trasie</span><span><i class="parked-dot"></i> Postój / załadunek</span><span><i class="route-start-dot"></i> Start</span><span><i class="route-stop-dot"></i> Przystanek</span><span><i class="route-end-dot"></i> Cel</span><span>Kliknij skupisko, aby przybliżyć</span></div>
      </div>
      <aside class="fleet-sidebar">
        <div class="fleet-list-heading"><span>POJAZDY FLOTY</span><span id="fleet-result-count">230 pojazdów</span></div>
        <label class="fleet-search-label" for="fleet-search">Szukaj pojazdu</label>
        <input id="fleet-search" class="fleet-search" type="search" value="${escapeHtml(fleetSearch)}" placeholder="ID, model, trasa, odbiorca…" autocomplete="off">
        <div class="fleet-filters" role="group" aria-label="Filtruj pojazdy">
          <button type="button" data-fleet-filter="all" aria-pressed="true">Wszystkie</button>
          <button type="button" data-fleet-filter="moving" aria-pressed="false">W trasie</button>
          <button type="button" data-fleet-filter="parked" aria-pressed="false">Postój</button>
        </div>
        <div id="fleet-truck-list" class="fleet-truck-list"></div>
        <div class="fleet-selected">
          <span class="panel-kicker">WYBRANY POJAZD</span>
          <div class="fleet-selected-title"><strong id="fleet-selected-name"></strong><span id="fleet-selected-state" class="fleet-status-pill"></span></div>
          <span id="fleet-selected-model"></span>
          <div class="fleet-detail-row"><span>Prędkość</span><b id="fleet-selected-speed"></b></div>
          <div class="fleet-detail-row"><span>Pozycja</span><b id="fleet-selected-position"></b></div>
          <div class="fleet-detail-row"><span>Trasa</span><b id="fleet-selected-route"></b></div>
          <div class="fleet-detail-row"><span>ETA</span><b id="fleet-selected-eta"></b></div>
          <div class="fleet-detail-row"><span>Ładunek</span><b id="fleet-selected-cargo"></b></div>
          <div class="fleet-detail-row"><span>Odbiorca</span><b id="fleet-selected-customer"></b></div>
          <form id="fleet-dispatch-form" class="fleet-dispatch-form">
            <span class="panel-kicker">PLANOWANIE PRZEJAZDU</span>
            <label for="fleet-route-origin">Adres startu</label>
            <input id="fleet-route-origin" type="text" maxlength="200" required placeholder="Ulica, miasto, kraj" autocomplete="street-address">
            <label for="fleet-route-stops">Przystanki pośrednie (jeden adres w wierszu, maks. 5)</label>
            <textarea id="fleet-route-stops" rows="3" maxlength="1000" placeholder="Opcjonalne adresy dostaw / załadunków"></textarea>
            <label for="fleet-route-destination">Adres celu</label>
            <input id="fleet-route-destination" type="text" maxlength="200" required placeholder="Ulica, miasto, kraj" autocomplete="street-address">
            <label for="fleet-route-speed">Prędkość symulacji (km/h)</label>
            <input id="fleet-route-speed" type="number" min="30" max="100" step="1" value="80" required>
            <div class="fleet-dispatch-actions">
              <button id="fleet-route-plan" class="fleet-dispatch-primary" type="submit">Wyznacz i zapisz</button>
              <button id="fleet-route-start" type="button" disabled>Start / wznów</button>
              <button id="fleet-route-pause" type="button" disabled>Pauza</button>
              <button id="fleet-route-clear" type="button" disabled>Usuń trasę</button>
            </div>
            <p id="fleet-dispatch-status" role="status" aria-live="polite"></p>
            <p class="fleet-dispatch-notice">Online aplikacja korzysta z OpenStreetMap i OSRM; offline obsługuje lokalną listę miast i trasę orientacyjną w linii prostej. Trasy nie sprawdzają ograniczeń dla ciężarówek (wysokości, masy, zakazów ani opłat). Pojazdy i transakcje są danymi demonstracyjnymi.</p>
          </form>
        </div>
      </aside>
    </div>
    <section class="delivery-schedule">
      <div class="fleet-list-heading"><span>HARMONOGRAM DOSTAW</span><span>NAJBLIŻSZE TRANSPORTY</span></div>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>ETA / PLAN</th><th>TRASA / ZLECENIE</th><th>ODBIORCA</th><th>ŁADUNEK</th><th>MASA</th><th>STATUS</th></tr></thead><tbody id="delivery-schedule-body"></tbody></table></div>
    </section>`;
  $('#server-panel').appendChild(tracker);

  initializeFleetMap();
  renderFleetTruckList();
  renderDispatcherForm();
  const trackerPanel = $('#server-panel');
  trackerPanel.querySelector('#fleet-dispatch-form').addEventListener('submit', planFleetRoute);
  trackerPanel.querySelector('#fleet-route-start').addEventListener('click', () => controlFleetRoute('start'));
  trackerPanel.querySelector('#fleet-route-pause').addEventListener('click', () => controlFleetRoute('pause'));
  trackerPanel.querySelector('#fleet-route-clear').addEventListener('click', clearFleetRoute);
  trackerPanel.querySelector('#fleet-search').addEventListener('input', event => {
    fleetSearch = event.currentTarget.value;
    renderFleetTruckList();
  });
  trackerPanel.querySelectorAll('[data-fleet-filter]').forEach(button => button.addEventListener('click', () => {
    fleetFilter = button.dataset.fleetFilter;
    renderFleetTruckList();
  }));
  trackerPanel.addEventListener('click', event => {
    const target = event.target.closest('[data-fleet-truck]');
    if (!target) return;
    selectFleetTruck(target.dataset.fleetTruck, true);
    updateFleetMap();
  });
  renderDeliverySchedule();
  updateFleetMap();
  fleetTimer = setInterval(updateFleetMap, 3000);
}

async function boot() {
  try {
    const session = await request('/api/session');
    state.authorizedServers = new Set(session.authorizedServers || []);
    state.user = session.user;
    await showDashboard();
  } catch { await showLogin(); }
}

async function showLogin() {
  stopFleetSimulation();
  clearInterval(clockTimer);
  clockTimer = undefined;
  state.authorizedServers.clear();
  state.servers = [];
  $('#login-view').classList.remove('hidden');
  $('#dashboard-view').classList.add('hidden');
  try {
    const status = await request('/api/auth/status');
    loginConfigured = status.configured;
    $('#login-guidance').textContent = loginConfigured
      ? 'Zaloguj się hasłem zapisanym lokalnie na tym urządzeniu.'
      : 'Pierwsze uruchomienie: wpisz hasło, które zostanie zapisane wyłącznie na tym urządzeniu.';
    $('#login-submit-label').textContent = loginConfigured ? 'Zaloguj się ' : 'Utwórz dostęp ';
    $('#password').autocomplete = loginConfigured ? 'current-password' : 'new-password';
  } catch (error) {
    $('#login-error').textContent = error.message || 'Nie można sprawdzić lokalnego profilu.';
  }
}

async function showDashboard(preserveView = false) {
  const data = await request('/api/servers');
  $('#login-view').classList.add('hidden');
  $('#dashboard-view').classList.remove('hidden');
  state.servers = data.servers;
  $('#operator-name').textContent = state.user === 'opol8999' ? 'Aleksander Głuszkowski' : state.user;
  $('#network-status').textContent = 'dane lokalne';
  $('#last-sync').textContent = timeNow();
  if (!clockTimer) clockTimer = setInterval(updateCurrentTime, 1000);
  renderNavigation();
  if (preserveView && state.active !== 'overview') openServer(state.active);
  else renderOverview();
}

function updateCurrentTime() {
  const clock = $('#server-current-time');
  if (clock) clock.textContent = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
}

function renderNavigation() {
  const nav = $('#server-nav');
  nav.innerHTML = state.servers.map(server => `<button class="nav-item" type="button" data-server="${escapeHtml(server.number)}"><span class="nav-icon">&#9632;</span> ${escapeHtml(server.name)} <span class="nav-count">OK</span></button>`).join('');
  nav.querySelectorAll('[data-server]').forEach(button => button.addEventListener('click', () => openServer(button.dataset.server)));
  $('.nav-item[data-view="overview"]').addEventListener('click', renderOverview);
}

function renderOverview() {
  stopFleetSimulation();
  state.active = 'overview';
  $('#overview-panel').classList.remove('hidden');
  $('#server-panel').classList.add('hidden');
  $('#page-title').textContent = 'Centrum operacyjne';
  $('#current-zone').textContent = 'OPERACJE';
  document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === 'overview'));
  $('#zone-list').innerHTML = state.servers.map(server => `<div class="zone-row" data-server="${escapeHtml(server.number)}" tabindex="0" role="button"><span class="zone-number">${escapeHtml(server.number)}</span><span class="zone-name"><strong>${escapeHtml(server.name)}</strong><small>${escapeHtml(server.category)}</small></span><span class="zone-status ${server.status === 'DEGRADED' ? 'warn' : ''}">${server.status === 'DEGRADED' ? 'UWAGA' : 'AKTYWNY'}</span></div>`).join('');
  $('#zone-list').querySelectorAll('[data-server]').forEach(row => row.addEventListener('click', () => openServer(row.dataset.server)));
  const events = state.servers.flatMap(server => server.events.slice(0, 2).map(event => ({ ...event, server: server.number }))).slice(0, 8);
  $('#event-list').innerHTML = events.map(event => `<div class="event-row"><span class="event-time">${escapeHtml(event.time)}</span><span><strong><i class="event-dot ${event.tone === 'amber' ? 'amber' : ''}"></i>${escapeHtml(event.label)} / ${escapeHtml(event.server)}</strong><small>${escapeHtml(event.detail)}</small></span></div>`).join('');
  updateFleetMetrics();
}

async function openServer(number) {
  stopFleetSimulation();
  let server = state.servers.find(item => item.number === number);
  if (!server) {
    try {
      const data = await request(`/api/servers/${number}`);
      server = data.server;
      state.servers = state.servers.map(item => item.number === number ? server : item);
    } catch (requestError) {
      if (requestError.message === 'Unauthorized') {
        showLogin();
        return;
      }
      return;
    }
  }
  if (!server) return;
  state.active = number;
  document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.server === number));
  $('#overview-panel').classList.add('hidden');
  $('#server-panel').classList.remove('hidden');
  $('#current-zone').textContent = `OBSZAR ${number}`;
  $('#page-title').textContent = server.name;
  $('#server-panel').innerHTML = `<div class="server-detail-header"><div><button class="back-link" id="back-overview" type="button">&larr; DO PANELU</button><h1>${escapeHtml(server.name)}</h1><span class="server-subtitle">${escapeHtml(server.category)} &middot; ${escapeHtml(server.keyId)}</span></div><span class="server-badge">&#9670; ${server.status === 'DEGRADED' ? 'UWAGA' : 'AKTYWNY'}</span></div>`;
  if (number === '01') {
    const ledger = document.createElement('article');
    ledger.id = 'purchase-ledger';
    ledger.className = 'panel purchase-ledger';
    ledger.innerHTML = `
      <div class="panel-heading"><div><span class="panel-kicker">HANDEL STALĄ / REJESTR OD 2001 ROKU</span><h2>Historia wyrobów, zamówień i transakcji</h2></div><span class="panel-meta" data-ledger-count>Ładowanie...</span></div>
      <div class="ledger-toolbar">
        <label><span>Szukaj nazwę, gatunek, transakcję lub kategorię</span><input type="search" data-ledger-search placeholder="np. HEB, S355, AG-TX-000..."></label>
        <label><span>Data od</span><input type="date" data-ledger-date-from min="2001-01-01"></label>
        <label><span>Data do</span><input type="date" data-ledger-date-to></label>
      </div>
      <div class="table-scroll"><table class="data-table"><thead><tr><th>NR TRANSAKCJI</th><th>WYROBY STALOWE</th><th>GATUNEK</th><th>KATEGORIA</th><th>WARTOŚĆ NETTO</th><th>ILOŚĆ / MASA</th><th>DATA DOSTAWY</th><th>AKTA</th></tr></thead><tbody data-ledger-body><tr><td colspan="8">Ładowanie rejestru...</td></tr></tbody></table></div>
      <div class="ledger-controls"><button type="button" class="outline-button" data-ledger-prev>&larr; Poprzednia</button><button type="button" class="outline-button" data-ledger-next>Następna &rarr;</button></div>`;
    $('#server-panel').appendChild(ledger);
    renderPurchaseLedger();
    let ledgerSearchTimer;
    ['data-ledger-search', 'data-ledger-date-from', 'data-ledger-date-to'].forEach(attribute => {
      const control = ledger.querySelector(`[${attribute}]`);
      if (!control) return;
      control.addEventListener(attribute === 'data-ledger-search' ? 'input' : 'change', () => {
        clearTimeout(ledgerSearchTimer);
        ledgerSearchTimer = setTimeout(() => renderPurchaseLedger(1), 300);
      });
    });
    ledger.addEventListener('click', event => {
      const button = event.target.closest('[data-purchase-open]');
      const row = event.target.closest('[data-purchase-row]');
      const transactionId = button?.dataset.purchaseOpen || row?.dataset.purchaseRow;
      if (transactionId) openPurchaseDetail(transactionId);
    });
  }
  if (number >= '02' && number <= '07') renderDomainPanel(number);
  if (number === '08') await renderFleetTracker();
  const backLink = $('#back-overview');
  if (backLink) backLink.addEventListener('click', renderOverview);

const transportProjects = [
  {
    id: 'TR-0301', project: 'Rozbudowa terminalu Maasvlakte', site: 'Rotterdam, Niderlandy', route: 'Katowice → Rotterdam', scene: 'terminal',
    description: 'Dostawa profili konstrukcyjnych do rozbudowy hali przeładunkowej i suwnic bramowych.',
    cargo: 'Profile HEB · S355J2', quantity: '24 t', truck: 'Volvo FH 500 · AG-041', driver: 'Marek Zieliński',
    date: '11.12.2026', eta: '12:40', documents: [
      ['CMR-0301-26', 'List przewozowy CMR'], ['LZ-0301-26', 'Lista załadunkowa'], ['KP-0301-26', 'Karta projektu']
    ]
  },
  {
    id: 'TR-0302', project: 'Węzeł logistyczny Warszawa Zachód', site: 'Warszawa, Polska', route: 'Hamburg → Warszawa', scene: 'warehouse',
    description: 'Stal zbrojeniowa dla konstrukcji fundamentów i ramp nowego centrum logistycznego.',
    cargo: 'Pręty zbrojeniowe · B500B', quantity: '28 t', truck: 'Scania R 500 · AG-087', driver: 'Paweł Kamiński',
    date: '11.12.2026', eta: '14:15', documents: [
      ['CMR-0302-26', 'List przewozowy CMR'], ['LZ-0302-26', 'Lista załadunkowa'], ['KP-0302-26', 'Karta projektu']
    ]
  },
  {
    id: 'TR-0303', project: 'Modernizacja obiektu przemysłowego', site: 'Mediolan, Włochy', route: 'Praga → Mediolan', scene: 'industrial',
    description: 'Blachy konstrukcyjne dla modernizacji linii produkcyjnej i wzmocnienia stropów.',
    cargo: 'Blacha S235 · 8 mm', quantity: '22 t', truck: 'MAN TGX 18.520 · AG-106', driver: 'Jan Nowak',
    date: '11.12.2026', eta: '16:30', documents: [
      ['CMR-0303-26', 'List przewozowy CMR'], ['LZ-0303-26', 'Lista załadunkowa'], ['KP-0303-26', 'Karta projektu']
    ]
  },
  {
    id: 'TR-0304', project: 'Centrum usług technicznych Lyon', site: 'Lyon, Francja', route: 'Antwerpia → Lyon', scene: 'city',
    description: 'Kręgi stalowe dla wykonania elementów nośnych i obudowy nowego centrum usług.',
    cargo: 'Kręgi stalowe · S235JR', quantity: '26 t', truck: 'Mercedes-Benz Actros 1848 · AG-132', driver: 'Tomasz Wójcik',
    date: '11.12.2026', eta: '17:05', documents: [
      ['CMR-0304-26', 'List przewozowy CMR'], ['LZ-0304-26', 'Lista załadunkowa'], ['KP-0304-26', 'Karta projektu']
    ]
  },
  {
    id: 'TR-0305', project: 'Przebudowa mostu nad Dunajem', site: 'Budapeszt, Węgry', route: 'Szczecin → Budapeszt', scene: 'bridge',
    description: 'Belki konstrukcyjne do przebudowy przęsła mostowego i wzmocnienia przyczółków.',
    cargo: 'Belki IPE · S355JR', quantity: '20 t', truck: 'DAF XG 480 · AG-159', driver: 'Piotr Lewandowski',
    date: '11.12.2026', eta: '18:20', documents: [
      ['CMR-0305-26', 'List przewozowy CMR'], ['LZ-0305-26', 'Lista załadunkowa'], ['KP-0305-26', 'Karta projektu']
    ]
  }
];

function createTransportProjectIllustration(project) {
  const scenes = {
    terminal: '<path d="M92 227V105h166v122M125 105V64h100v41M92 136h166M286 227V83h189v144M309 111h142M310 143h141M310 175h141"/><path d="M515 227V124h160v103M545 124V80h102v44M515 160h160"/><path d="M110 90h172M140 90V48h22v42M260 90V48h22v42"/>',
    warehouse: '<path d="M90 227V123l154-70 154 70v104H90ZM130 227v-76h87v76M262 145h96v48h-96z"/><path d="M430 227V106h212v121M459 134h154M459 165h154M459 196h154"/><path d="M113 120h262"/>',
    industrial: '<path d="M93 227V122l112 52v-52l114 52v-77h200v130H93Z"/><path d="M351 97V53h38v44M410 97V37h32v60M468 97V60h24M128 199h42v28h-42M218 199h42v28h-42M376 131h45v40h-45M447 131h45v40h-45M518 131h45v40h-45"/>',
    city: '<path d="M91 227V129h82v98M193 227V80h111v147M327 227V112h91v115M441 227V62h127v165M589 227V126h83v101"/><path d="M217 106h22M260 106h22M217 136h22M260 136h22M217 166h22M260 166h22M463 90h25M514 90h25M463 121h25M514 121h25M463 152h25M514 152h25"/>',
    bridge: '<path d="M82 187h598M110 186V84h42v102M614 186V84h42v102M131 85h504M131 85l92 102M223 85l92 102M315 85l92 102M407 85l92 102M499 85l92 102M591 85l44 46"/><path d="M89 210h585"/>'
  };
  const scene = scenes[project.scene] || scenes.industrial;
  const sceneId = project.id.replace(/[^A-Za-z0-9_-]/g, '-');
  return `<svg class="transport-project-illustration" viewBox="0 0 760 280" role="img" aria-label="Generowana wizualizacja projektu ${escapeHtml(project.project)}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="transport-sky-${sceneId}" x2="0" y2="1"><stop stop-color="#213c31"/><stop offset="1" stop-color="#101a17"/></linearGradient><linearGradient id="transport-ground-${sceneId}" x2="0" y2="1"><stop stop-color="#263a30"/><stop offset="1" stop-color="#121b17"/></linearGradient></defs><rect width="760" height="280" fill="url(#transport-sky-${sceneId})"/><circle cx="610" cy="58" r="26" fill="#b9d1a1" opacity=".18"/><path d="M0 204 115 148l93 37 97-68 113 72 109-65 108 54 125-38v72H0Z" fill="#283c31" opacity=".8"/><path d="M0 220h760v60H0Z" fill="url(#transport-ground-${sceneId})"/><g fill="#20362b" stroke="#688875" stroke-width="2" stroke-linejoin="round">${scene}</g><g stroke="#91b49b" stroke-width="2" fill="none" opacity=".72">${scene}</g><path d="M0 238h760" stroke="#8ba48d" stroke-width="2" stroke-dasharray="14 12" opacity=".55"/><g transform="translate(480 203)"><path d="M0 8h86l23 18v22H0Z" fill="#a9f4c6"/><path d="M89 17h27l16 18v13H89Z" fill="#54d88b"/><path d="M95 21h17l10 11H95Z" fill="#183127"/><circle cx="25" cy="50" r="10" fill="#101613" stroke="#c7d7ca" stroke-width="3"/><circle cx="106" cy="50" r="10" fill="#101613" stroke="#c7d7ca" stroke-width="3"/><path d="M8 16h67" stroke="#387952" stroke-width="3"/></g><text x="24" y="34" fill="#c4e6d0" font-family="Arial,sans-serif" font-size="12" letter-spacing="2">WIZUALIZACJA PROJEKTU · ${escapeHtml(project.id)}</text></svg>`;
}

function renderDomainPanel(number) {
  const domains = {
    '02': {
      kicker: 'BAZA KONTRAHENTÓW', title: 'Klienci i dostawcy',
      metrics: [['AKTYWNIE', '18', 'kontrahentów'], ['PROFILOWANI', '6', 'grup branżowych'], ['DO WERYFIKACJI', '2', 'dokumentów']],
      headers: ['ID', 'NAZWA', 'ROLA', 'KATEGORIA', 'STATUS'],
      rows: [
        ['CL-002-0001', 'Baltic Construction Group', 'Klient', 'Budownictwo', 'AKTYWNY'],
        ['CL-002-0002', 'NordWerk Industrie', 'Klient', 'Metalurgia', 'AKTYWNY'],
        ['CL-002-0003', 'EuroBuild Materials', 'Dostawca', 'Materiały', 'AKTYWNY'],
        ['CL-002-0004', 'Alpine Metal Works', 'Klient', 'Przemysł', 'AKTYWNY'],
        ['CL-002-0005', 'Danube Infrastructure', 'Klient', 'Infrastruktura', 'WERYFIKACJA'],
        ['CL-002-0006', 'Silesia Steel Trade', 'Dostawca', 'Stal', 'AKTYWNY']
      ]
    },
    '03': {
      kicker: 'PLAN TRANSPORTU', title: 'Zlecenia i dostawy',
      metrics: [['ZLECENIA', '24', 'w bieżącym planie'], ['DO ZAŁADUNKU', '7', 'przesyłek'], ['OPÓŹNIENIA', '2', 'do pilnego działania']],
      headers: ['ZLECENIE', 'TRASA', 'ŁADUNEK', 'MASA', 'ETA', 'STATUS'],
      rows: [
        ['TR-0301', 'Katowice → Rotterdam', 'Profile HEB', '24 t', '12:40', 'ZAPLANOWANE'],
        ['TR-0302', 'Hamburg → Warszawa', 'Pręty B500B', '28 t', '14:15', 'W REALIZACJI'],
        ['TR-0303', 'Praga → Mediolan', 'Blacha S235', '22 t', '16:30', 'W REALIZACJI'],
        ['TR-0304', 'Antwerpia → Lyon', 'Kręgi stalowe', '26 t', '17:05', 'DO ZAŁADUNKU'],
        ['TR-0305', 'Szczecin → Budapeszt', 'Belki IPE', '20 t', '18:20', 'OPÓŹNIONE']
      ]
    },
    '04': {
      kicker: 'DOKUMENTACJA DOSTAW', title: 'Historia dokumentów i transakcji',
      metrics: [['DOKUMENTY', '48', 'w bieżącej serii'], ['ZATWIERDZONO', '43', 'pełna zgodność'], ['DO KONTROLI', '5', 'wymaga przeglądu']],
      headers: ['DOKUMENT', 'DATA', 'ZLECENIE', 'TYP', 'KWOTA / ŁADUNEK', 'STATUS'],
      rows: [
        ['FV-2026-0048', '10.12.2026', 'TR-0301', 'Faktura VAT', '206 027 PLN', 'ZATWIERDZONA'],
        ['SW-2026-0047', '09.12.2026', 'TR-0302', 'Świadectwo 3.1', '28 t · B500B', 'ZATWIERDZONY'],
        ['LP-2026-0046', '09.12.2026', 'TR-0303', 'Lista pakunkowa', '22 t · S235', 'ZATWIERDZONA'],
        ['CM-2026-0045', '08.12.2026', 'TR-0304', 'Certyfikat materiału', '26 t · S235JR', 'ZATWIERDZONY'],
        ['DZ-2026-0044', '08.12.2026', 'TR-0305', 'Deklaracja zgodności', '20 t · IPE', 'DO KONTROLI']
      ]
    },
    '05': {
      kicker: 'STANY MAGAZYNOWE', title: 'Asortyment i rezerwy',
      metrics: [['JEDNOSTKI', '12', 'grup towarowych'], ['ZAPAS', '5291 t', 'razem'], ['NISKIE STANY', '3', 'pozycji']],
      headers: ['MIEJSCE', 'PRODUKT', 'GATUNEK', 'ZAPAS', 'MINIMUM', 'STATUS'],
      rows: [
        ['Katowice A1', 'Kręgi stalowe', 'S235JR', '420 t', '300 t', 'WYSTARCZAJĄCY'],
        ['Katowice B3', 'Profile HEB', 'S355J2', '760 t', '250 t', 'WYSTARCZAJĄCY'],
        ['Rotterdam R2', 'Blacha 8 mm', 'S355JR', '180 t', '200 t', 'NISKI STAN'],
        ['Hamburg H1', 'Pręty zbrojeniowe', 'B500B', '310 t', '180 t', 'WYSTARCZAJĄCY'],
        ['Warszawa W4', 'Rury konstrukcyjne', 'P235GH', '95 t', '120 t', 'NISKI STAN']
      ]
    },
    '06': {
      kicker: 'KONTROLA JAKOŚCI', title: 'Badania i zgodność',
      metrics: [['BADANIA', '36', 'w bieżącym cyklu'], ['ZGODNE', '31', 'partii'], ['W OCZEKIWANIU', '5', 'wyników']],
      headers: ['BADANIE', 'PARTIA', 'PARAMETR', 'LABORATORIUM', 'DATA', 'STATUS'],
      rows: [
        ['QA-0601', 'BATCH-235-A', 'Granica plastyczności', 'Katowice LAB', '10.12', 'ZGODNE'],
        ['QA-0602', 'BATCH-355-B', 'UDT materiału', 'Katowice LAB', '10.12', 'ZGODNE'],
        ['QA-0603', 'BATCH-B500-C', 'Pręty zbrojeniowe', 'Warszawa LAB', '10.12', 'W BADANIU'],
        ['QA-0604', 'BATCH-304-D', 'Skład chemiczny', 'Gdańsk LAB', '09.12', 'ZGODNE'],
        ['QA-0605', 'BATCH-P235-E', 'Twardość rur', 'Hamburg LAB', '09.12', 'W BADANIU']
      ]
    },
    '07': {
      kicker: 'CENTRUM OPERACYJNE', title: 'KPI i działania bieżące',
      metrics: [['OBSZARY', '8', 'operacyjne'], ['PRIORYTETY', '4', 'do zamknięcia'], ['WYKONANIE', '92%', 'planu bieżącego']],
      headers: ['PRIORYTET', 'OBSZAR', 'DZIAŁANIE', 'WŁAŚCICIEL', 'TERMIN', 'STATUS'],
      rows: [
        ['P1', 'Transport', 'Potwierdzenie dostaw 72H', 'Logistyka', '11.12', 'AKTYWNE'],
        ['P1', 'Magazyny', 'Uzupełnienie niskich stanów', 'Zakupy', '11.12', 'AKTYWNE'],
        ['P2', 'Jakość', 'Zakończenie badań B500B', 'Laboratorium', '12.12', 'W TOKU'],
        ['P2', 'Dokumenty', 'Archiwizacja świadectw', 'Back office', '12.12', 'W TOKU'],
        ['P3', 'Kontrahenci', 'Aktualizacja profili', 'Sprzedaż', '15.12', 'PLANOWANE']
      ]
    }
  };
  const domain = domains[number];
  if (!domain) return;
  const panel = document.createElement('section');
  panel.className = 'domain-workspace';
  panel.innerHTML = `
    <div class="server-grid">${domain.metrics.map(([label, value, note]) => `<div class="server-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></div>`).join('')}</div>
    ${number === '03' ? `<section class="transport-projects"><div class="transport-section-heading"><div><span class="panel-kicker">PROJEKTY I DOSTAWY</span><h2>Akta bieżących transportów</h2></div><span class="transport-demo-label">WIZUALIZACJE I DOKUMENTY DEMONSTRACYJNE</span></div><div class="transport-project-grid">${transportProjects.map((project, index) => `<article class="transport-project-card"><div class="transport-project-art">${createTransportProjectIllustration(project)}<span class="transport-art-label">WIZUALIZACJA GENEROWANA</span></div><div class="transport-project-copy"><div class="transport-project-topline"><span>${escapeHtml(project.id)}</span><span>${escapeHtml(project.quantity)}</span></div><h3>${escapeHtml(project.project)}</h3><p>${escapeHtml(project.description)}</p><div class="transport-project-route"><strong>${escapeHtml(domain.rows[index][1])}</strong><small>${escapeHtml(project.site)} · ETA ${escapeHtml(project.eta)}</small></div><button type="button" class="outline-button" data-transport-project="${index}">Szczegóły i dokumenty →</button></div></article>`).join('')}</div></section>` : ''}
    <article class="panel">
      <div class="panel-heading"><div><span class="panel-kicker">${escapeHtml(domain.kicker)}</span><h2>${escapeHtml(domain.title)}</h2></div><span class="panel-meta" data-domain-count>${domain.rows.length} pozycji</span></div>
      <div class="domain-toolbar">
        <label><span>Szukaj</span><input type="search" data-domain-search placeholder="Numer, nazwa, trasa, status…"></label>
        <label><span>Zakres / status</span><select data-domain-filter><option value="">Wszystkie</option></select></label>
      </div>
      <div class="table-scroll"><table class="data-table"><thead><tr>${domain.headers.map(header => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody data-domain-body></tbody></table></div>
      <div class="domain-record-detail hidden" data-domain-detail><span class="panel-kicker">SZCZEGÓŁ WYBRANEGO REKORDU</span><div data-domain-detail-content></div></div>
    </article>`;
  $('#server-panel').appendChild(panel);
  const statuses = [...new Set(domain.rows.map(row => row[row.length - 1]))].sort();
  const filter = panel.querySelector('[data-domain-filter]');
  statuses.forEach(status => filter.add(new Option(status, status)));
  const search = panel.querySelector('[data-domain-search]');
  const body = panel.querySelector('[data-domain-body]');
  const detail = panel.querySelector('[data-domain-detail]');
  const detailContent = panel.querySelector('[data-domain-detail-content]');
  panel.addEventListener('click', event => {
    const documentButton = event.target.closest('[data-transport-document]');
    if (documentButton) {
      const project = transportProjects[Number(documentButton.dataset.transportProject)];
      const documentIndex = Number(documentButton.dataset.transportDocument);
      if (project && project.documents[documentIndex]) openTransportDocumentPreview(project, project.documents[documentIndex]);
      return;
    }
    const projectButton = event.target.closest('[data-transport-project]');
    if (projectButton) {
      showTransportProjectDetail(detail, detailContent, transportProjects[Number(projectButton.dataset.transportProject)]);
    }
  });
  const renderRows = () => {
    const term = normalizeFleetSearch(search.value.trim());
    const status = filter.value;
    const filtered = domain.rows.filter(row => (!status || row[row.length - 1] === status) && normalizeFleetSearch(row.join(' ')).includes(term));
    panel.querySelector('[data-domain-count]').textContent = `${filtered.length} pozycji`;
    body.innerHTML = filtered.map(row => {
      const rowIndex = domain.rows.indexOf(row);
      return `<tr data-domain-row="${rowIndex}" tabindex="0"><td><strong>${escapeHtml(row[0])}</strong><button type="button" class="domain-row-action" data-domain-open="${rowIndex}">${number === '04' ? 'Podgląd' : 'Szczegóły'} →</button></td>${row.slice(1).map((value, valueIndex) => `<td class="${valueIndex === row.length - 2 ? 'status-ok' : ''}">${escapeHtml(value)}</td>`).join('')}</tr>`;
    }).join('');
  };
  renderRows();
  search.addEventListener('input', renderRows);
  filter.addEventListener('change', renderRows);
  body.addEventListener('click', event => {
    const button = event.target.closest('[data-domain-open]');
    if (number === '04' && button) {
      openDocumentPreview(domain.rows[Number(button.dataset.domainOpen)]);
      return;
    }
    const rowElement = event.target.closest('[data-domain-row]');
    const rowIndex = Number(button?.dataset.domainOpen ?? rowElement?.dataset.domainRow);
    if (!Number.isInteger(rowIndex) || !domain.rows[rowIndex]) return;
    const row = domain.rows[rowIndex];
    if (number === '03') {
      showTransportProjectDetail(detail, detailContent, transportProjects[rowIndex]);
      return;
    }
    detail.classList.remove('hidden');
    if (number === '04') {
      detailContent.innerHTML = `<div class="document-detail-grid">${row.map((value, index) => `<div><span>${escapeHtml(domain.headers[index])}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}<div><span>AKCJA</span><strong><button type="button" class="outline-button" data-preview-document="${rowIndex}">Otwórz pełny podgląd</button></strong></div></div>`;
    } else {
      detailContent.innerHTML = `<div class="document-detail-grid">${row.map((value, index) => `<div><span>${escapeHtml(domain.headers[index])}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}<div><span>ZASTRASOWANIE</span><strong>Aktywne i dostępne do operacji</strong></div></div>`;
    }
    detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  detailContent?.addEventListener('click', event => {
    const button = event.target.closest('[data-preview-document]');
    if (!button) return;
    openDocumentPreview(domain.rows[Number(button.dataset.previewDocument)], number);
  });
}

function showTransportProjectDetail(detail, detailContent, project) {
  if (!project) return;
  detail.classList.remove('hidden');
  detailContent.innerHTML = `<div class="transport-detail-layout"><div class="transport-detail-art">${createTransportProjectIllustration(project)}<span class="transport-art-label">WIZUALIZACJA GENEROWANA — NIE JEST ZDJĘCIEM Z REALIZACJI</span></div><div class="transport-detail-info"><div class="transport-detail-heading"><span class="panel-kicker">${escapeHtml(project.id)} · AKTA ZLECENIA</span><h3>${escapeHtml(project.project)}</h3><p>${escapeHtml(project.description)}</p></div><div class="transport-detail-facts"><div><span>TRASA</span><strong>${escapeHtml(project.route || '')}</strong></div><div><span>MIEJSCE DOSTAWY</span><strong>${escapeHtml(project.site)}</strong></div><div><span>ŁADUNEK</span><strong>${escapeHtml(project.cargo)}</strong></div><div><span>MASA / ETA</span><strong>${escapeHtml(project.quantity)} · ${escapeHtml(project.eta)}</strong></div><div><span>POJAZD / KIEROWCA</span><strong>${escapeHtml(project.truck)} · ${escapeHtml(project.driver)}</strong></div><div><span>DATA PLANOWANA</span><strong>${escapeHtml(project.date)}</strong></div></div><div class="transport-documents"><span class="panel-kicker">GENEROWANE DOKUMENTY — PODGLĄD / DRUK</span><div>${project.documents.map(([docNumber, type], index) => `<button type="button" class="outline-button" data-transport-document="${index}" data-transport-project="${transportProjects.indexOf(project)}"><span>${escapeHtml(type)}</span><small>${escapeHtml(docNumber)}</small></button>`).join('')}</div></div><p class="transport-demo-note">Dane i dokumenty w tej zakładce są przykładowe, generowane lokalnie i nie stanowią rzeczywistych dokumentów przewozowych.</p></div></div>`;
  detail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function createTransportDocumentHtml(project, documentRecord) {
  const [documentNumber, type] = documentRecord;
  const route = project.route || '';
  const isProjectCard = type === 'Karta projektu';
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${escapeHtml(documentNumber)}</title><style>
    *{box-sizing:border-box}body{margin:0;background:#edf2ef;color:#17201d;font:13px Arial,sans-serif}.page{max-width:210mm;min-height:297mm;margin:auto;padding:16mm;background:#fff}.brand{display:flex;justify-content:space-between;border-bottom:3px solid #1e6e48;padding-bottom:12px}.brand h1{margin:0;color:#1e6e48}.brand span{color:#68746f;font-size:10px;text-align:right}.title{display:flex;justify-content:space-between;gap:12px;margin:22px 0}.title h2{margin:4px 0}.badge{padding:7px 10px;border:1px solid #85a18f;white-space:nowrap}.facts{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.fact{border:1px solid #d5ded8;padding:11px}.fact span{display:block;color:#718078;font-size:10px;margin-bottom:5px}.fact strong{font-size:12px}.description{margin:18px 0;padding:13px;border-left:3px solid #1e6e48;background:#f2f6f3;line-height:1.6}.art{margin-top:16px;border:1px solid #d5ded8}.art svg{display:block;width:100%;height:auto}.label{margin-top:18px;color:#718078;font-size:10px;letter-spacing:.08em}.footer{margin-top:24px;padding-top:10px;border-top:1px solid #dfe5e1;color:#718078;font-size:9px;display:flex;justify-content:space-between}@media print{body{background:#fff}.page{max-width:none;padding:12mm}}
  </style></head><body><main class="page"><div class="brand"><h1>ACCURATE GROUP</h1><span>TRANSPORT EUROPEJSKI<br>DOKUMENT DEMONSTRACYJNY</span></div><div class="title"><div><span style="color:#718078;font-size:10px">${isProjectCard ? 'KARTA PROJEKTU' : 'DOKUMENT PRZEWOZOWY'}</span><h2>${escapeHtml(type)} · ${escapeHtml(documentNumber)}</h2></div><span class="badge">PRZYKŁAD / DO WERYFIKACJI</span></div><div class="facts"><div class="fact"><span>ZLECENIE</span><strong>${escapeHtml(project.id)}</strong></div><div class="fact"><span>PROJEKT</span><strong>${escapeHtml(project.project)}</strong></div><div class="fact"><span>TRASA</span><strong>${escapeHtml(route)}</strong></div><div class="fact"><span>MIEJSCE DOSTAWY</span><strong>${escapeHtml(project.site)}</strong></div><div class="fact"><span>ŁADUNEK</span><strong>${escapeHtml(project.cargo)}</strong></div><div class="fact"><span>MASA / TERMIN</span><strong>${escapeHtml(project.quantity)} · ${escapeHtml(project.date)} ${escapeHtml(project.eta)}</strong></div><div class="fact"><span>POJAZD</span><strong>${escapeHtml(project.truck)}</strong></div><div class="fact"><span>KIEROWCA</span><strong>${escapeHtml(project.driver)}</strong></div></div><p class="description">${escapeHtml(project.description)}</p><div class="art">${createTransportProjectIllustration(project)}</div><div class="label">WIZUALIZACJA GENEROWANA — NIE JEST ZDJĘCIEM Z REALIZACJI</div><div class="footer"><span>Dokument wygenerowany lokalnie / dane demonstracyjne</span><span>${escapeHtml(documentNumber)} · ${escapeHtml(project.date)}</span></div></main></body></html>`;
}

function openTransportDocumentPreview(project, documentRecord) {
  const frame = $('#document-preview-frame');
  const modal = $('#document-preview-modal');
  const [documentNumber, type] = documentRecord;
  const html = createTransportDocumentHtml(project, documentRecord);
  activeDocumentPreview = { row: [documentNumber, project.date, project.id, type, project.cargo, 'DEMONSTRACYJNY'], html };
  $('#document-preview-title').textContent = `${documentNumber} · ${type}`;
  frame.srcdoc = html;
  modal.classList.remove('hidden');
}

let activeDocumentPreview = null;

function createDocumentHtml(row) {
  const [documentNumber, date, order, type, amount, status] = row;
  const customer = type.includes('Faktura')
    ? 'Baltic Construction Group'
    : 'Accurate Group / dział dokumentacji';
  const items = type.includes('Faktura')
    ? `<tr><td>1</td><td>Wyroby stalowe dla zlecenia ${escapeHtml(order)}</td><td>1 szt.</td><td>${escapeHtml(amount)}</td></tr>`
    : `<tr><td>1</td><td>${escapeHtml(type)}</td><td>${escapeHtml(order)}</td><td>Wersja zatwierdzona</td></tr>`;
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${escapeHtml(documentNumber)}</title><style>
    *{box-sizing:border-box}body{margin:0;background:#eef2ef;color:#17201d;font-family:Arial,sans-serif;font-size:13px}.page{width:210mm;min-height:297mm;margin:auto;padding:18mm;background:#fff}.brand{display:flex;justify-content:space-between;border-bottom:3px solid #1e6e48;padding-bottom:12px}.brand h1{margin:0;color:#1e6e48;font-size:24px}.brand span{font-size:11px;color:#66736e}.document-title{display:flex;justify-content:space-between;align-items:start;margin:22px 0}.document-title h2{margin:0;font-size:18px}.badge{border:1px solid #7c927e;padding:7px 10px;border-radius:3px;font-size:11px}.meta{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-bottom:24px}.meta div{border:1px solid #dce4df;padding:10px}.meta span{display:block;color:#718078;font-size:10px;margin-bottom:5px}.meta strong{font-size:12px}table{width:100%;border-collapse:collapse;margin:14px 0}th{background:#edf4f0;text-align:left;font-size:10px;padding:9px;border-bottom:1px solid #bfcac3}td{padding:10px;border-bottom:1px solid #dfe5e1}.total{text-align:right;margin-top:22px;font-size:16px}.total strong{color:#1e6e48}.footer{position:absolute;left:18mm;right:18mm;bottom:15mm;border-top:1px solid #dfe5e1;padding-top:9px;color:#718078;font-size:9px;display:flex;justify-content:space-between}@media print{body{background:#fff}.page{width:auto;min-height:267mm;padding:12mm}}
  </style></head><body><main class="page"><div class="brand"><h1>ACCURATE GROUP</h1><span>EUROPEAN STEEL LOGISTICS<br>AGI APP / DOKUMENTACJA</span></div><div class="document-title"><div><span style="color:#718078;font-size:10px">DOKUMENT OPERACYJNY</span><h2>${escapeHtml(type)} · ${escapeHtml(documentNumber)}</h2></div><span class="badge">${escapeHtml(status)}</span></div><section class="meta"><div><span>DATA DOKUMENTU</span><strong>${escapeHtml(date)}</strong></div><div><span>ZLECENIE</span><strong>${escapeHtml(order)}</strong></div><div><span>ADRESAT / ODBIORCA</span><strong>${escapeHtml(customer)}</strong></div><div><span>KWOTA / ŁADUNEK</span><strong>${escapeHtml(amount)}</strong></div></section><table><thead><tr><th>LP.</th><th>OPIS</th><th>ILOŚĆ / ZLECENIE</th><th>WARTOŚĆ / PARAMETR</th></tr></thead><tbody>${items}</tbody></table><div class="total">Status rozliczenia: <strong>${escapeHtml(status)}</strong></div><div class="footer"><span>Dokument wygenerowany przez AGI App</span><span>${escapeHtml(documentNumber)} · ${escapeHtml(date)}</span></div></main></body></html>`;
}

function openDocumentPreview(row) {
  const frame = $('#document-preview-frame');
  const modal = $('#document-preview-modal');
  const title = $('#document-preview-title');
  activeDocumentPreview = { row, html: createDocumentHtml(row) };
  title.textContent = `${row[0]} · ${row[3]}`;
  frame.srcdoc = activeDocumentPreview.html;
  modal.classList.remove('hidden');
}

async function openPurchaseDetail(transactionId) {
  const modal = $('#document-preview-modal');
  const frame = $('#document-preview-frame');
  const title = $('#document-preview-title');
  title.textContent = `Ładowanie akt transakcji ${transactionId}`;
  modal.classList.remove('hidden');
  try {
    const detail = await request(`/api/servers/01/purchases/${encodeURIComponent(transactionId)}`);
    const documents = detail.documents.map(document => `
      <button type="button" class="transaction-document-row" data-document-number="${escapeHtml(document.number)}">
        <span><b>${escapeHtml(document.number)}</b><small>${escapeHtml(document.type)}</small></span>
        <span class="status-ok">${escapeHtml(document.status)}</span>
      </button>`).join('');
    const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${escapeHtml(transactionId)}</title><style>
      *{box-sizing:border-box}body{margin:0;background:#edf2ef;color:#17201d;font-family:Arial,sans-serif;font-size:13px}.page{max-width:210mm;min-height:297mm;margin:auto;padding:16mm;background:#fff}.brand{display:flex;justify-content:space-between;border-bottom:3px solid #1e6e48;padding-bottom:10px}.brand h1{margin:0;color:#1e6e48}.brand span{color:#68746f;font-size:10px;text-align:right}.title{display:flex;justify-content:space-between;margin:20px 0}.title h2{margin:4px 0}.badge{padding:7px 10px;border:1px solid #85a18f}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.card{border:1px solid #d5ded8;padding:10px}.card span{display:block;color:#718078;font-size:10px;margin-bottom:5px}.card strong{font-size:12px}.project{margin-top:14px;border:1px solid #d5ded8}.project-head{padding:10px;border-bottom:1px solid #d5ded8}.project-head span{color:#718078;font-size:10px}.project-head strong{display:block;margin-top:4px}.project-photo{height:180px;overflow:hidden;background:linear-gradient(135deg,#dfe9e4,#f7f9f8)}.project-photo svg{width:100%;height:100%;display:block}.documents{margin-top:14px}.document-row{display:grid;grid-template-columns:1fr auto;border-bottom:1px solid #dfe5e1;padding:9px 0}.document-row b{display:block}.document-row small{color:#718078}.transport{margin-top:14px;border-top:2px solid #1e6e48;padding-top:10px}.footer{margin-top:22px;border-top:1px solid #dfe5e1;padding-top:9px;color:#718078;font-size:9px;display:flex;justify-content:space-between}@media print{body{background:#fff}.page{max-width:none;padding:12mm}}
    </style></head><body><main class="page"><div class="brand"><h1>ACCURATE GROUP</h1><span>REJESTR TRANSAKCYJNY<br>ACTA / DOKUMENTACJA / LOGISTYKA</span></div><div class="title"><div><span style="color:#718078;font-size:10px">TRANSAKCJA HANDLU STALĄ</span><h2>${escapeHtml(detail.transactionId)}</h2></div><span class="badge">ZATWIERDZONA</span></div><section class="grid"><div class="card"><span>DATA DOSTAWY</span><strong>${escapeHtml(detail.date)}</strong></div><div class="card"><span>WARTOŚĆ NETTO</span><strong>${escapeHtml(detail.valueNet)} PLN</strong></div><div class="card"><span>MATERIAŁ</span><strong>${escapeHtml(detail.product)} · ${escapeHtml(detail.grade)}</strong></div><div class="card"><span>ILOŚĆ</span><strong>${detail.quantity} szt. · ${detail.tonnes} t</strong></div><div class="card"><span>KONTRAHENT</span><strong>${escapeHtml(detail.counterparty)}</strong></div><div class="card"><span>NUMER ZAMÓWIENIA</span><strong>${escapeHtml(detail.reference)}</strong></div></section><section class="project"><div class="project-head"><span>KARTA PROJEKTU / DANE TECHNICZNE</span><strong>${escapeHtml(detail.project)} · ${escapeHtml(detail.projectCode)}</strong></div><div class="project-photo"><svg viewBox="0 0 900 280" xmlns="http://www.w3.org/2000/svg"><rect width="900" height="280" fill="#e9efec"/><rect x="70" y="155" width="760" height="18" fill="#718078"/><rect x="130" y="75" width="170" height="80" fill="#aebdb5"/><rect x="330" y="50" width="230" height="105" fill="#c6d2cc"/><rect x="590" y="95" width="180" height="60" fill="#9dacA5"/><g fill="#fff" opacity=".9"><rect x="150" y="95" width="35" height="20"/><rect x="205" y="95" width="35" height="20"/><rect x="350" y="72" width="45" height="28"/><rect x="420" y="72" width="45" height="28"/><rect x="490" y="72" width="45" height="28"/><rect x="610" y="115" width="38" height="22"/><rect x="670" y="115" width="38" height="22"/></g><g stroke="#4b6558" stroke-width="4"><line x1="130" y1="155" x2="300" y2="155"/><line x1="330" y1="155" x2="560" y2="155"/><line x1="590" y1="155" x2="770" y2="155"/></g><text x="70" y="235" fill="#52675d" font-family="Arial" font-size="22">${escapeHtml(detail.projectCode)} / MODEL I PARAMETRY MATERIAŁU</text><text x="70" y="258" fill="#718078" font-family="Arial" font-size="14">${escapeHtml(detail.grade)} · ${escapeHtml(detail.category)} · ${detail.tonnes} t</text></svg></div></section><section class="documents"><span style="color:#718078;font-size:10px">REJESTR AKT I DOKUMENTÓW</span>${detail.documents.map(document => `<div class="document-row"><span><b>${escapeHtml(document.number)}</b><small>${escapeHtml(document.type)}</small></span><span style="color:#1e6e48">${escapeHtml(document.status)}</span></div>`).join('')}</section><section class="transport"><span style="color:#718078;font-size:10px">TRANSPORT I SAMOCHÓD CIĘŻAROWY</span><div class="grid" style="margin-top:8px"><div class="card"><span>TRASA</span><strong>${escapeHtml(detail.route)}</strong></div><div class="card"><span>POJAZD</span><strong>${escapeHtml(detail.truck)} · ${escapeHtml(detail.truckId)}</strong></div></div></section><div class="footer"><span>ACCURATE GROUP / rejestr historyczny</span><span>${escapeHtml(detail.transactionId)} · ${escapeHtml(detail.date)}</span></div></main></body></html>`;
    title.textContent = `${transactionId} · Akta transakcji`;
    activeDocumentPreview = { row: [transactionId, detail.date, detail.reference, 'Komplet akt', `${detail.valueNet} PLN`, 'ZATWIERDZONA'], html };
    frame.srcdoc = html;
  } catch (error) {
    title.textContent = 'Nie udało się otworzyć akt';
    frame.srcdoc = `<p style="padding:20px;font-family:sans-serif">${escapeHtml(error.message)}</p>`;
  }
}

function downloadDocumentPreview() {
  if (!activeDocumentPreview) return;
  const blob = new Blob([activeDocumentPreview.html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${activeDocumentPreview.row[0].replace(/[^A-Za-z0-9_-]/g, '_')}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderVerifiedIpRegister() {
  const panel = document.querySelector('.detail-columns .panel');
  if (!panel) return;
  const entries = [
    ['10.24.1.17', 'Aleksander Głuszkowski'], ['10.24.1.28', 'Marta Kowalska'], ['10.24.2.41', 'Piotr Nowak'],
    ['10.24.2.56', 'Katarzyna Wiśniewska'], ['10.24.3.63', 'Tomasz Zieliński'], ['10.24.3.79', 'Agnieszka Wójcik'],
    ['10.24.4.82', 'Michał Kamiński'], ['10.24.4.94', 'Paweł Lewandowski'], ['10.24.5.108', 'Joanna Dąbrowska'],
    ['10.24.5.119', 'Robert Szymański'], ['10.24.6.127', 'Ewa Kozłowska']
  ];
  panel.querySelector('.panel-heading').innerHTML = '<div><span class="panel-kicker">REJESTR ADRESÓW</span><h2>Adresy IP urządzeń</h2></div><span class="panel-meta">11 urządzeń</span>';
  panel.querySelector('.data-table').innerHTML = `<thead><tr><th>ADRES IP</th><th>UŻYTKOWNIK</th><th>STATUS</th></tr></thead><tbody>${entries.map(([ip, person]) => `<tr><td>${ip}</td><td>${person}</td><td class="status-ok">AKTYWNY</td></tr>`).join('')}</tbody>`;
}

function renderCompanyDevices() {
  const panels = document.querySelectorAll('.detail-columns .panel');
  const panel = panels[1];
  if (!panel) return;
  const devices = [
    ['Aleksander Głuszkowski', 'iPhone 17', '10.24.1.17', 'AG17PLX4017', 'iOS 26.1'],
    ['Marta Kowalska', 'Samsung Galaxy S25', '10.24.1.28', 'AGS25PLX4028', 'Android 16'],
    ['Piotr Nowak', 'iPhone 16 Pro', '10.24.2.41', 'AG16PLX4041', 'iOS 26.0'],
    ['Katarzyna Wiśniewska', 'Google Pixel 10', '10.24.2.56', 'AGPX10PL4056', 'Android 16'],
    ['Tomasz Zieliński', 'iPhone 15', '10.24.3.63', 'AG15PLX4063', 'iOS 18.7'],
    ['Agnieszka Wójcik', 'Samsung Galaxy S24', '10.24.3.79', 'AGS24PLX4079', 'Android 15'],
    ['Michał Kamiński', 'iPhone 17 Pro', '10.24.4.82', 'AG17PR4082', 'iOS 26.1'],
    ['Paweł Lewandowski', 'Xiaomi 15', '10.24.4.94', 'AGXM15PL4094', 'Android 15'],
    ['Joanna Dąbrowska', 'iPhone 16', '10.24.5.108', 'AG16PLX4108', 'iOS 26.0'],
    ['Robert Szymański', 'OnePlus 13', '10.24.5.119', 'AGOP13PL4119', 'Android 15'],
    ['Ewa Kozłowska', 'iPhone 15 Pro', '10.24.6.127', 'AG15PR4127', 'iOS 18.7']
  ];
  panel.innerHTML = '<div class="panel-heading"><div><span class="panel-kicker">URZĄDZENIA FIRMOWE</span><h2>Telefony i adresy IP</h2></div><span class="panel-meta">11 urządzeń</span></div><p class="device-hint">Dane przykładowe. Wybierz telefon, aby zobaczyć jego użytkownika, system i adres IP.</p>' + `<div class="device-list">${devices.map(([owner, model], index) => `<button type="button" class="device-row" data-device-index="${index}"><span class="event-time">${String(index + 1).padStart(2, '0')}</span><span><strong>${model}</strong><small>${owner}</small></span><span class="device-arrow">&rarr;</span></button>`).join('')}</div><div class="device-detail hidden" data-device-detail></div>`;
  panel.addEventListener('click', event => {
    const button = event.target.closest('[data-device-index]');
    if (!button || !panel.contains(button)) return;
    const [owner, model, ip, serial, os] = devices[Number(button.dataset.deviceIndex)];
    const detail = panel.querySelector('[data-device-detail]');
    detail.classList.remove('hidden');
    detail.innerHTML = `<strong>${model}</strong><span>Użytkownik: ${owner}</span><span>System: ${os}</span><span>Numer seryjny: ${serial}</span><span>Adres IP (symulowany): ${ip}</span>`;
  });
}

async function renderPurchaseLedger(page = 1) {
  const ledger = $('#purchase-ledger');
  if (!ledger) return;
  const body = ledger.querySelector('[data-ledger-body]');
  const search = ledger.querySelector('[data-ledger-search]');
  const dateFrom = ledger.querySelector('[data-ledger-date-from]');
  const dateTo = ledger.querySelector('[data-ledger-date-to]');
  body.innerHTML = '<tr><td colspan="8">Ładowanie rejestru...</td></tr>';
  try {
    const params = new URLSearchParams({ page: String(page), pageSize: '50' });
    if (search?.value.trim()) params.set('q', search.value.trim());
    if (dateFrom?.value) params.set('dateFrom', dateFrom.value);
    if (dateTo?.value) params.set('dateTo', dateTo.value);
    const data = await request(`/api/servers/01/purchases?${params}`);
    ledger.querySelector('[data-ledger-count]').textContent = `${formatNumber(data.total)} transakcji / strona ${data.page} z ${data.totalPages}`;
    body.innerHTML = data.purchases.length
      ? data.purchases.map(item => `<tr data-purchase-row="${escapeHtml(item.transactionId)}" tabindex="0"><td><strong>${escapeHtml(item.transactionId)}</strong></td><td>${escapeHtml(item.product)}</td><td>${escapeHtml(item.grade)}</td><td>${escapeHtml(item.category)}</td><td>${formatNumber(Number(item.valueNet))} PLN</td><td>${item.quantity} szt. / ${item.tonnes} t</td><td>${escapeHtml(item.date)}</td><td><button type="button" class="domain-row-action" data-purchase-open="${escapeHtml(item.transactionId)}">Wszystkie akta →</button></td></tr>`).join('')
      : '<tr><td colspan="8" class="fleet-empty">Brak transakcji dla podanych kryteriów.</td></tr>';
    ledger.querySelector('[data-ledger-prev]').disabled = data.page <= 1;
    ledger.querySelector('[data-ledger-next]').disabled = data.page >= data.totalPages;
    ledger.querySelector('[data-ledger-prev]').onclick = () => renderPurchaseLedger(data.page - 1);
    ledger.querySelector('[data-ledger-next]').onclick = () => renderPurchaseLedger(data.page + 1);
  } catch (error) {
    body.innerHTML = `<tr><td colspan="8" class="dispatch-error">Nie udało się załadować rejestru: ${escapeHtml(error.message)}</td></tr>`;
  }
}
  const backOverview = $('#back-overview');
  if (backOverview) backOverview.addEventListener('click', renderOverview);
}

const closeDocumentPreview = () => {
  $('#document-preview-modal').classList.add('hidden');
  $('#document-preview-frame').removeAttribute('srcdoc');
  activeDocumentPreview = null;
};

$('#document-preview-close').addEventListener('click', closeDocumentPreview);
$('#document-preview-download').addEventListener('click', () => {
  if (!activeDocumentPreview) return;
  const blob = new Blob([activeDocumentPreview.html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${activeDocumentPreview.row[0].replace(/[^A-Za-z0-9_-]/g, '_')}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('#document-preview-print').addEventListener('click', () => {
  const frame = $('#document-preview-frame');
  if (frame.contentWindow) frame.contentWindow.print();
});
$('#document-preview-modal').addEventListener('click', event => {
  if (event.target === event.currentTarget) closeDocumentPreview();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#document-preview-modal').classList.contains('hidden')) closeDocumentPreview();
});

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  const error = $('#login-error');
  button.disabled = true;
  $('#login-submit-label').textContent = 'Sprawdzanie... ';
  error.textContent = '';
  try { const session = await request('/api/login', { method: 'POST', body: JSON.stringify({ username: $('#username').value, password: $('#password').value }) }); state.authorizedServers.clear(); state.user = session.user; await showDashboard(); }
  catch (requestError) { error.textContent = requestError.message; }
  finally { button.disabled = false; $('#login-submit-label').textContent = loginConfigured ? 'Zaloguj się ' : 'Utwórz dostęp '; }
});

$('#logout-button').addEventListener('click', async () => { await request('/api/logout', { method: 'POST' }); state.authorizedServers.clear(); await showLogin(); });
$('#refresh-button').addEventListener('click', async () => { await showDashboard(true); });

$('#backup-export').addEventListener('click', async () => {
  const status = $('#backup-status');
  try {
    const backup = await request('/api/backup/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `agi-app-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Kopia pobrana. Zachowaj ją bezpiecznie — zawiera weryfikator hasła i zaszyfrowane zlecenia.';
  } catch (error) {
    status.textContent = error.message || 'Nie udało się utworzyć kopii danych.';
  }
});

$('#backup-import').addEventListener('click', () => $('#backup-file').click());
$('#backup-file').addEventListener('change', async event => {
  const file = event.currentTarget.files[0];
  if (!file) return;
  const status = $('#backup-status');
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Plik kopii jest za duży (maks. 5 MB).');
    if (!window.confirm('Odtworzyć tę kopię? Zastąpi ona lokalne hasło i zlecenia floty na tym urządzeniu.')) return;
    const backup = JSON.parse(await file.text());
    await request('/api/backup/import', { method: 'POST', body: JSON.stringify(backup) });
    await request('/api/logout', { method: 'POST' });
    status.textContent = 'Kopia przywrócona. Zaloguj się hasłem zapisanym w tej kopii.';
    await showLogin();
  } catch (error) {
    status.textContent = error.message || 'Nie udało się przywrócić kopii danych.';
  } finally {
    event.currentTarget.value = '';
  }
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/service-worker.js').catch(error => {
    console.error('Nie udało się zarejestrować trybu offline.', error);
  });
}

boot();
