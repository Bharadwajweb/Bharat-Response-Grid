import type { Incident, Severity, Shelter } from '../types';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface IncidentCluster {
  id: string;
  centroid: [number, number];
  incidents: Incident[];
  maxSeverity: Severity;
  totalAffected: number;
}

const SEV_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function clusterIncidents(incidents: Incident[], radiusKm = 45): IncidentCluster[] {
  const visited = new Set<string>();
  const clusters: IncidentCluster[] = [];

  for (const inc of incidents) {
    if (visited.has(inc.id)) continue;
    visited.add(inc.id);

    const members: Incident[] = [inc];
    const queue: Incident[] = [inc];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const cand of incidents) {
        if (visited.has(cand.id)) continue;
        const dist = haversineKm(
          cur.location.coordinates.lat,
          cur.location.coordinates.lng,
          cand.location.coordinates.lat,
          cand.location.coordinates.lng,
        );
        if (dist <= radiusKm) {
          visited.add(cand.id);
          members.push(cand);
          queue.push(cand);
        }
      }
    }

    const avgLat = members.reduce((s, m) => s + m.location.coordinates.lat, 0) / members.length;
    const avgLng = members.reduce((s, m) => s + m.location.coordinates.lng, 0) / members.length;
    let maxSeverity: Severity = 'low';
    for (const m of members) {
      if (SEV_RANK[m.severity] > SEV_RANK[maxSeverity]) maxSeverity = m.severity;
    }

    clusters.push({
      id: `CLU-${clusters.length + 1}`,
      centroid: [avgLat, avgLng],
      incidents: members,
      maxSeverity,
      totalAffected: members.reduce((s, m) => s + (m.affectedPopulation || 0), 0),
    });
  }

  return clusters;
}

export interface LocalMcdaShelterRank {
  shelter: Shelter;
  mcdaScore: number;
  remainingCapacity: number;
  distanceKm: number;
  estimatedTravelMin: number;
  breakdown: {
    capacity: number;
    proximity: number;
    medical: number;
    supplies: number;
  };
}

export function rankSheltersLocally(
  originLat: number,
  originLng: number,
  demand: number,
  shelters: Shelter[],
): LocalMcdaShelterRank[] {
  const stockWeight = { adequate: 1.0, low: 0.55, critical: 0.2, none: 0.0 };

  return shelters
    .filter((s) => s.status === 'active' && s.capacity - s.occupancy > 0)
    .map((s) => {
      const remaining = Math.max(0, s.capacity - s.occupancy);
      const distKm = haversineKm(
        originLat,
        originLng,
        s.location.coordinates.lat,
        s.location.coordinates.lng,
      );
      const capScore = Math.min(1, remaining / Math.max(1, demand)) * 100;
      const proxScore = Math.max(0, 100 - (distKm / 80) * 100);
      const medScore = s.medicalSupport ? 90 : 35;
      const supplyScore = ((stockWeight[s.foodStock] + stockWeight[s.waterStock]) / 2) * 100;
      const mcdaScore = Number(
        (0.32 * capScore + 0.32 * proxScore + 0.20 * medScore + 0.16 * supplyScore).toFixed(1),
      );

      return {
        shelter: s,
        mcdaScore,
        remainingCapacity: remaining,
        distanceKm: Number(distKm.toFixed(2)),
        estimatedTravelMin: Number((((distKm * 1.25) / 40) * 60).toFixed(1)),
        breakdown: {
          capacity: Math.round(capScore),
          proximity: Math.round(proxScore),
          medical: Math.round(medScore),
          supplies: Math.round(supplyScore),
        },
      };
    })
    .sort((a, b) => b.mcdaScore - a.mcdaScore);
}

