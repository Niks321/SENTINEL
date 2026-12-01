import type { CitizenRecord, CitizenStatus, DistressReport, LivePoint, MapFeature } from './responderService';

export type EvacuationPerson = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  priority: 'distress' | 'vulnerable' | 'other';
  reason: string;
  priorityPoints: number;
  supportNeeds: string[];
  source: 'citizen' | 'map_marker';
};

export type RoadEvacuationRoute = {
  shelter: MapFeature;
  coordinates: { latitude: number; longitude: number }[];
  distanceMeters: number;
  durationSeconds: number;
};

export type EvacuationAssignment = EvacuationPerson & {
  shelter?: MapFeature;
  distanceMeters?: number;
  inDangerZone: boolean;
  nearDangerZone?: boolean;
  totalPriorityPoints: number;
  route: { latitude: number; longitude: number }[];
};

export function calculateSupportNeedPoints(needs: string[] = []) {
  return needs.filter(need => need.toLowerCase() !== 'no additional assistance needs').reduce((sum, need) => {
    const value = need.toLowerCase();
    return sum + (value.includes('disability') || value.includes('mobility') || value === 'pwd' || value.includes('(pwd)') ? 35 : value.includes('pregnan') || value.includes('infant') || value.includes('young child') || value.includes('child') ? 30 : value.includes('senior') || value.includes('older') ? 25 : value.includes('medical') ? 20 : value.includes('help evacuating') ? 15 : 10);
  }, 0);
}

/** Transparent, rules-based triage scoring. Points prioritize response order; they are not an AI diagnosis. */
export function buildEvacuationPeople(citizens: CitizenRecord[], statuses: Record<string, CitizenStatus>, locations: Record<string, LivePoint>, signals: DistressReport[], features: MapFeature[] = []): EvacuationPerson[] {
  const byUid = new Map(citizens.map(citizen => [citizen.uid, citizen]));
  const pointsByUid = new Map<string, { latitude: number; longitude: number; name: string; distress: boolean }>();
  signals.filter(signal => signal.status !== 'resolved').sort((a, b) => b.createdAt - a.createdAt).forEach(signal => {
    if (!pointsByUid.has(signal.userId)) pointsByUid.set(signal.userId, { latitude: signal.latitude, longitude: signal.longitude, name: signal.name || 'Citizen requesting help', distress: true });
  });
  Object.entries(locations).forEach(([uid, point]) => {
    if (!pointsByUid.has(uid)) pointsByUid.set(uid, { latitude: point.latitude, longitude: point.longitude, name: byUid.get(uid)?.fullName || 'Citizen sharing location', distress: false });
  });
  const locatedPeople = [...pointsByUid.entries()].map<EvacuationPerson>(([uid, point]) => {
    const citizen = byUid.get(uid);
    const rawNeeds: unknown = citizen?.supportNeeds;
    const supportNeeds = (Array.isArray(rawNeeds) ? rawNeeds.filter((need): need is string => typeof need === 'string') : []).filter(need => need.toLowerCase() !== 'no additional assistance needs');
    const vulnerabilityPoints = calculateSupportNeedPoints(supportNeeds);
    const needsHelp = statuses[uid]?.status === 'needs_help';
    const priorityPoints = (point.distress ? 80 : 0) + (needsHelp ? 50 : 0) + vulnerabilityPoints;
    // Assistance needs establish the first planning tier; distress and needs-help
    // remain visible as additional reasons and points within that tier.
    const priority: EvacuationPerson['priority'] = supportNeeds.length ? 'vulnerable' : point.distress || needsHelp ? 'distress' : 'other';
    const reason = [point.distress ? 'Open distress request (+80)' : '', needsHelp ? 'Marked as needing help (+50)' : '', supportNeeds.length ? `Assistance needs: ${supportNeeds.join(', ')} (+${vulnerabilityPoints})` : '', !point.distress && !needsHelp && !supportNeeds.length ? 'Shared location' : ''].filter(Boolean).join(' · ');
    return { id: uid, name: point.name || citizen?.fullName || 'Citizen', latitude: point.latitude, longitude: point.longitude, priority, reason, priorityPoints, supportNeeds, source: 'citizen' };
  });
  const markedVulnerable = features.filter(feature => feature.type === 'vulnerable'
    && Number.isFinite(feature.latitude) && feature.latitude >= -90 && feature.latitude <= 90
    && Number.isFinite(feature.longitude) && feature.longitude >= -180 && feature.longitude <= 180).map(feature => {
      const category = (feature.description || '').replace(/^\s*assistance category\s*:\s*/i, '').trim()
        || feature.name.replace(/^\s*vulnerable person\s*[-:]?\s*/i, '').replace(/\s+\d+$/, '').trim()
        || 'Other assistance need';
      const points = calculateSupportNeedPoints([category]);
      return {
        id: `map-vulnerable:${feature.id}`,
        name: feature.name || `Vulnerable marker - ${category}`,
        latitude: feature.latitude,
        longitude: feature.longitude,
        priority: 'vulnerable' as const,
        reason: `Map marker: ${category} (+${points}). No citizen account is linked to this marker.`,
        priorityPoints: points,
        supportNeeds: [category],
        source: 'map_marker' as const,
      };
    });
  return [...locatedPeople, ...markedVulnerable];
}

function inPolygon(point: { latitude: number; longitude: number }, zone: MapFeature) {
  const ring = zone.coordinates;
  if (!ring || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]; const b = ring[j];
    const crosses = (a.latitude > point.latitude) !== (b.latitude > point.latitude)
      && point.longitude < ((b.longitude - a.longitude) * (point.latitude - a.latitude)) / ((b.latitude - a.latitude) || Number.EPSILON) + a.longitude;
    if (crosses) inside = !inside;
  }
  return inside;
}

function orientation(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }, c: { latitude: number; longitude: number }) {
  return (b.longitude - a.longitude) * (c.latitude - a.latitude) - (b.latitude - a.latitude) * (c.longitude - a.longitude);
}

function segmentsIntersect(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }, c: { latitude: number; longitude: number }, d: { latitude: number; longitude: number }) {
  const ab1 = orientation(a, b, c); const ab2 = orientation(a, b, d);
  const cd1 = orientation(c, d, a); const cd2 = orientation(c, d, b);
  const onSegment = (p: typeof a, q: typeof a, r: typeof a) => q.longitude <= Math.max(p.longitude, r.longitude) + 1e-10 && q.longitude + 1e-10 >= Math.min(p.longitude, r.longitude) && q.latitude <= Math.max(p.latitude, r.latitude) + 1e-10 && q.latitude + 1e-10 >= Math.min(p.latitude, r.latitude);
  const epsilon = 1e-10;
  if (Math.abs(ab1) <= epsilon && onSegment(a, c, b)) return true;
  if (Math.abs(ab2) <= epsilon && onSegment(a, d, b)) return true;
  if (Math.abs(cd1) <= epsilon && onSegment(c, a, d)) return true;
  if (Math.abs(cd2) <= epsilon && onSegment(c, b, d)) return true;
  return (ab1 > 0) !== (ab2 > 0) && (cd1 > 0) !== (cd2 > 0);
}

function routeAvoidsZones(path: { latitude: number; longitude: number }[], zones: MapFeature[]) {
  if (path.length < 2) return false;
  return zones.every(zone => {
    const ring = zone.coordinates;
    if (!ring || ring.length < 3) return true;
    let hasExitedStartingZone = !inPolygon(path[0], zone);
    for (let i = 1; i < path.length; i++) {
      const fromInside = inPolygon(path[i - 1], zone);
      const toInside = inPolygon(path[i], zone);
      // A person already inside a danger polygon must be able to follow an exit route.
      if (!hasExitedStartingZone && fromInside && !toInside) { hasExitedStartingZone = true; continue; }
      if (!hasExitedStartingZone && fromInside && toInside) continue;
      if (toInside) return false;
      for (let edge = 0; edge < ring.length; edge++) {
        if (segmentsIntersect(path[i - 1], path[i], ring[edge], ring[(edge + 1) % ring.length])) return false;
      }
    }
    return true;
  });
}

function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const radians = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * radians; const dLon = (b.longitude - a.longitude) * radians;
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

const NEAR_DANGER_THRESHOLD_METERS = 500;

function distanceToPolygonMeters(point: { latitude: number; longitude: number }, zone: MapFeature) {
  const ring = zone.coordinates;
  if (!ring || ring.length < 3) return Number.POSITIVE_INFINITY;
  if (inPolygon(point, zone)) return 0;
  const cosLat = Math.cos((point.latitude * Math.PI) / 180) || 1;
  const px = point.longitude * cosLat;
  const py = point.latitude;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const ax = a.longitude * cosLat;
    const ay = a.latitude;
    const bx = b.longitude * cosLat;
    const by = b.latitude;
    const dx = bx - ax;
    const dy = by - ay;
    const denom = dx * dx + dy * dy;
    const t = denom === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / denom));
    const d = distanceMeters(point, { latitude: a.latitude + t * (b.latitude - a.latitude), longitude: a.longitude + t * (b.longitude - a.longitude) });
    if (d < best) best = d;
  }
  return best;
}

export function buildEvacuationAssignments(people: EvacuationPerson[], features: MapFeature[]): EvacuationAssignment[] {
  const dangerZones = features.filter(feature => feature.type === 'danger' && feature.warningLevel && feature.warningLevel !== 'green' && (feature.coordinates?.length ?? 0) >= 3);
  const shelters = features.filter(feature => feature.type === 'evacuation' && !dangerZones.some(zone => inPolygon(feature, zone)));
  return people.map<EvacuationAssignment>(person => {
    const inDangerZone = dangerZones.some(zone => inPolygon(person, zone));
    const minDangerDist = dangerZones.reduce((best, zone) => Math.min(best, distanceToPolygonMeters(person, zone)), Number.POSITIVE_INFINITY);
    const nearDangerZone = !inDangerZone && minDangerDist <= NEAR_DANGER_THRESHOLD_METERS;
    const shelter = [...shelters].sort((a, b) => distanceMeters(person, a) - distanceMeters(person, b))[0];
    const totalPriorityPoints = person.priorityPoints + (inDangerZone ? 50 : nearDangerZone ? 30 : 0);
    const dangerNote = inDangerZone ? 'Inside danger zone (+50)' : nearDangerZone ? `Near danger zone (~${Math.round(minDangerDist)} m, +30)` : '';
    const reason = [person.reason, dangerNote].filter(Boolean).join(' · ');
    return { ...person, reason, inDangerZone, nearDangerZone, totalPriorityPoints, ...(shelter ? { shelter, distanceMeters: distanceMeters(person, shelter) } : {}), route: [] };
  }).sort((a, b) => Number(b.priority === 'vulnerable') - Number(a.priority === 'vulnerable')
    || b.totalPriorityPoints - a.totalPriorityPoints
    || (a.distanceMeters ?? Number.POSITIVE_INFINITY) - (b.distanceMeters ?? Number.POSITIVE_INFINITY));
}

/** Uses road geometry from OSRM and rejects paths that enter any responder-marked danger polygon. */
export async function findRoadEvacuationRoute(person: EvacuationPerson, features: MapFeature[]): Promise<RoadEvacuationRoute | null> {
  const zones = features.filter(feature => feature.type === 'danger' && feature.warningLevel === 'red' && (feature.coordinates?.length ?? 0) >= 3);
  const shelters = features.filter(feature => feature.type === 'evacuation' && !zones.some(zone => inPolygon(feature, zone)))
    .sort((a, b) => distanceMeters(person, a) - distanceMeters(person, b)).slice(0, 8);
  if (!shelters.length) return null;
  let routingServiceResponded = false;
  const candidates: RoadEvacuationRoute[] = [];

  // Try the nearest few shelters in order. A large burst of requests for every
  // shelter/person pair is prone to public demo-service throttling.
  for (const shelter of shelters.slice(0, 3)) {
    const coordinates = `${person.longitude},${person.latitude};${shelter.longitude},${shelter.latitude}`;
    const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?alternatives=3&steps=true&overview=full&geometries=geojson`;
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) continue;
      routingServiceResponded = true;
      const payload = await response.json() as { code?: string; routes?: { geometry?: { coordinates?: [number, number][] }; distance?: number; duration?: number }[] };
      if (payload.code !== 'Ok' || !payload.routes) continue;
      candidates.push(...payload.routes.flatMap(route => {
        const path = route.geometry?.coordinates?.map(([longitude, latitude]) => ({ latitude, longitude })) ?? [];
        if (!routeAvoidsZones(path, zones)) return [];
        return [{ shelter, coordinates: path, distanceMeters: route.distance ?? 0, durationSeconds: route.duration ?? 0 }];
      }));
    } catch { /* Try the next marked shelter if the routing service is intermittent. */ }
    finally { clearTimeout(timeout); }
  }

  if (!routingServiceResponded) throw new Error('The public road routing service is unavailable. Check your connection and retry.');
  return candidates.sort((a, b) => a.durationSeconds - b.durationSeconds || a.distanceMeters - b.distanceMeters)[0] ?? null;
}

export type RoadApproachRoute = {
  coordinates: { latitude: number; longitude: number }[];
  distanceMeters: number;
  durationSeconds: number;
};

/** Computes a road route from the responder's current position to an evacuee's coordinates. */
export async function findRoadApproachRoute(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
  features: MapFeature[],
): Promise<RoadApproachRoute | null> {
  const zones = features.filter(feature => feature.type === 'danger' && feature.warningLevel === 'red' && (feature.coordinates?.length ?? 0) >= 3);
  const coordinates = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?alternatives=3&steps=true&overview=full&geometries=geojson`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const payload = await response.json() as { code?: string; routes?: { geometry?: { coordinates?: [number, number][] }; distance?: number; duration?: number }[] };
    if (payload.code !== 'Ok' || !payload.routes?.length) return null;
    const valid = payload.routes.flatMap(route => {
      const path = route.geometry?.coordinates?.map(([longitude, latitude]) => ({ latitude, longitude })) ?? [];
      if (path.length < 2) return [];
      return [{ coordinates: path, distanceMeters: route.distance ?? 0, durationSeconds: route.duration ?? 0, safe: routeAvoidsZones(path, zones) }];
    });
    const safeFirst = valid.sort((a, b) => Number(b.safe) - Number(a.safe) || a.durationSeconds - b.durationSeconds)[0];
    return safeFirst ? { coordinates: safeFirst.coordinates, distanceMeters: safeFirst.distanceMeters, durationSeconds: safeFirst.durationSeconds } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function formatDistance(meters?: number) {
  if (meters == null) return 'No marked evacuation center';
  return meters < 1000 ? `${Math.round(meters)} m nearby` : `${(meters / 1000).toFixed(1)} km nearby`;
}

export function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min by road` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min by road`;
}
