import { CatmullRomCurve3, MathUtils, Vector3 } from "three";
import buildingNames from "./data/building_names.json";
import layout from "./data/layout_overrides.json";

// Hard-locked timing: 96.50s tour + 6.50s outro = exact 103.00s (1m43s, 3090 frames @ 30fps).
export const TARGET_TOUR_DURATION = 96.5;
export const TOUR_START_MINUTES = 8 * 60;      // 08:00
export const TOUR_DORM_MINUTES = 19 * 60 + 30; // 19:30 at Student Apartment (G3 Dorm) entrance
export const TOUR_END_MINUTES = 23 * 60;       // 23:00

// Campus coordinates: south (X), east (Y), plane altitude (metres), relative speed weight,
// camera elevation (radians) and optional pan (radians).
const route = [
  // 1. Start matching cam=-30.56,3.72,30.91,-42.7,-5.6, enter via open left gate gap onto G1 main avenue.
  [-25.70, -25.64, 3.40, 9.5, -0.098],
  [-17.20, -16.80, 2.20, 11.0, 0.03],
  [-14.20, -11.50, 1.95, 11.5, 0.06],
  [-13.80, -6.50, 1.95, 12.0, 0.08],
  [-11.50, 6.00, 3.20, 13.5, 0.11],
  [-5.50, 24.50, 4.40, 15.0, 0.14],
  [8.00, 39.50, 4.90, 15.5, 0.15],
  [38.00, 42.50, 5.10, 15.5, 0.14],
  [66.00, 41.50, 5.10, 14.0, 0.14],

  // 2. Push close to G1 north entrance before turning west, sweep around G1 & through G1/Art passage (Y=100.4).
  [77.50, 37.00, 5.10, 12.5, 0.14],
  [80.50, 20.00, 5.30, 13.5, 0.15],
  [80.80, -2.00, 5.50, 14.0, 0.15],
  [83.50, -16.00, 5.70, 13.0, 0.16],
  [100.00, -19.00, 5.90, 13.0, 0.16],
  [118.50, -15.50, 6.00, 13.5, 0.16],
  [129.00, 2.00, 6.20, 15.0, 0.16],
  [132.00, 36.00, 6.40, 15.5, 0.16],
  [131.50, 72.00, 6.40, 15.0, 0.16],
  [126.50, 95.50, 5.80, 13.0, 0.14],
  [114.00, 100.40, 5.20, 12.0, 0.12],
  [96.00, 100.40, 4.80, 12.0, 0.11],
  [80.00, 99.00, 4.80, 12.5, 0.12],

  // 3. Turn left (west) back in front of Main Teaching Building, then head north down the central avenue
  //    (Y=42.5) straight through the campus spine toward the Teacher Canteen forecourt.
  [73.50, 82.00, 5.00, 13.5, 0.13],
  [71.00, 58.00, 5.00, 14.0, 0.13],
  [60.00, 43.00, 4.80, 14.5, 0.13],
  [30.00, 42.50, 4.80, 16.0, 0.13],
  [-8.00, 42.50, 4.80, 16.5, 0.13],
  [-48.00, 42.50, 4.80, 16.5, 0.13],
  [-88.00, 42.50, 5.20, 15.5, 0.13],
  [-124.00, 38.00, 5.20, 14.5, 0.13],
  [-148.00, 22.00, 4.80, 12.5, 0.11],
  [-164.00, 13.50, 4.50, 9.5, 0.09],
  [-176.50, 14.20, 4.25, 5.8, 0.06],

  // 4. Slow wide right turn right beside Teacher Canteen (no deep detour), then head east along G1 Dorm lane.
  [-179.50, 21.50, 4.10, 6.2, 0.06],
  [-182.00, 44.00, 3.95, 11.0, 0.06],
  [-182.00, 72.00, 3.95, 11.5, 0.06],
  [-179.50, 96.00, 3.95, 11.5, 0.06],
  [-177.50, 116.50, 4.05, 11.0, 0.07],

  // 5. Turn right (south) along north service boulevard past Bathhouse, Supermarket, Library & Canteen,
  //    then climb high right at Student Apartment (G3 Dorm) entrance at exact 18:30 golden-hour sunset!
  [-166.00, 123.80, 4.20, 12.0, 0.08],
  [-140.00, 124.20, 4.40, 13.0, 0.09],
  [-110.00, 124.20, 5.20, 13.5, 0.12],
  [-81.00, 124.20, 8.20, 14.0, 0.19], // Student Apartment (G3 Dorm) entrance — exact 19:30!
  [-56.00, 118.00, 16.50, 15.0, 0.29],
  [-24.00, 113.50, 26.00, 15.5, 0.38],

  // 6. Wide, smooth outer-ring sweep around the Sail Sculpture Plaza (radius ~25m), then return
  //    to central avenue (Y=42.5) gliding toward the illuminated G3 Teaching Square for fade-out.
  [4.00, 110.50, 32.50, 15.5, 0.44],
  [26.00, 98.00, 34.00, 15.0, 0.45],
  [29.00, 75.00, 29.00, 15.0, 0.40],
  [18.00, 53.00, 19.50, 14.5, 0.30],
  [-4.00, 43.00, 12.00, 14.5, 0.21],
  [-40.00, 42.50, 7.20, 14.5, 0.15],
  [-76.00, 42.50, 5.00, 13.5, 0.13],
  [-108.00, 42.50, 3.90, 11.5, 0.11],
  [-128.00, 42.50, 3.40, 8.5, 0.10],
];

const DORM_WAYPOINT_INDEX = route.findIndex(([x, east]) => x === -81 && east === 124.2);

const { lerp, smoothstep, clamp } = MathUtils;
const curve = new CatmullRomCurve3(route.map(([x, east, h]) => new Vector3(x, h, -east)));
const subdivisions = 80;
const steps = (route.length - 1) * subdivisions;
curve.arcLengthDivisions = steps;
const lengths = curve.getLengths();
const total = lengths[steps];
const at = d => curve.getPointAt(clamp(d / total, 0, 1));

function channel(t, index) {
  const u = t * (route.length - 1);
  const i = Math.min(Math.floor(u), route.length - 2);
  return lerp(route[i][index] ?? 0, route[i + 1][index] ?? 0, smoothstep(u - i, 0, 1));
}

// Integrate raw travel time, then scale uniformly so total tour duration locks strictly to TARGET_TOUR_DURATION.
const rawTimes = [0];
for (let i = 1; i <= steps; i++) {
  rawTimes.push(rawTimes[i - 1] + (lengths[i] - lengths[i - 1]) / channel((i - 0.5) / steps, 3));
}
const ramp = 1.6;
const scale = (TARGET_TOUR_DURATION - ramp) / rawTimes[steps];
const times = rawTimes.map(t => t * scale);
export const duration = TARGET_TOUR_DURATION;

// Exact progress when passing Student Apartment (G3 Dorm) entrance -> 18:30.
const dormTime = times[DORM_WAYPOINT_INDEX * subdivisions] + ramp * 0.5;
const dormProgress = clamp(dormTime / duration, 0.2, 0.92);

/**
 * Monotonic smooth time-of-day mapping:
 *   progress = 0            -> 07:00
 *   progress = dormProgress -> 18:30 (exact at Student Apartment / G3 Dorm entrance)
 *   progress = 1            -> 22:00
 */
export function tourMinutes(progress) {
  const p = clamp(progress, 0, 1);
  if (p <= dormProgress) {
    return lerp(TOUR_START_MINUTES, TOUR_DORM_MINUTES, p / dormProgress);
  }
  return lerp(TOUR_DORM_MINUTES, TOUR_END_MINUTES, (p - dormProgress) / (1 - dormProgress));
}

export function tourPose(seconds) {
  const t = clamp(seconds, 0, duration);
  const remaining = duration - t;
  const time = t < ramp ? t * t / (2 * ramp) : remaining < ramp
    ? times[steps] - remaining * remaining / (2 * ramp) : t - ramp / 2;
  let lo = 0, hi = steps;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < time) lo = mid;
    else hi = mid;
  }
  const u = (lo + (time - times[lo]) / (times[hi] - times[lo])) / steps;
  const d = lerp(lengths[lo], lengths[hi], u * steps - lo);
  const position = curve.getPoint(u);
  const heading = offset => {
    const v = at(d + offset + 3.5).sub(at(d + offset - 3.5));
    return Math.atan2(-v.x, -v.z);
  };
  const behind = at(d - 7);
  const ahead = at(d + 1);
  const yaw = Math.atan2(behind.x - ahead.x, behind.z - ahead.z);
  const planeYaw = heading(0);
  const turn = Math.sin(heading(4) - heading(-4));
  const direction = at(d + 3).sub(at(d - 3)).normalize();
  return {
    position,
    yaw: yaw + channel(u, 5),
    planeYaw,
    pitch: channel(u, 4),
    nose: clamp(direction.y, -0.45, 0.45) * (1 - smoothstep(t, duration - 2, duration)),
    bank: turn * 0.56,
    progress: clamp(t / duration, 0, 1),
  };
}

// Formal display names from building_names.json mapped to campus footprints (cx, cy, halfW, halfL).
const bNames = buildingNames.buildings || {};
const lNames = buildingNames.landmarks || {};
const wings = layout.buildings_wings || {};

const NAMED_PLACES = [
  { key: "main_gate", name: lNames.main_gate?.displayName || "正门", cx: -11, cy: -14, hw: 14, hl: 8 },
  { key: "main_teaching_building", name: bNames.main_teaching_building?.displayName || "主教学楼", cx: layout.main_teaching_building.cx, cy: layout.main_teaching_building.cy, hw: 14, hl: 52 },
  { key: "art_building", name: bNames.art_building?.displayName || "艺术楼", cx: layout.art_building.cx, cy: layout.art_building.cy, hw: 14, hl: 26 },
  { key: "auditorium", name: bNames.auditorium?.displayName || "演播厅", cx: 89.2, cy: 146.5, hw: 11, hl: 11 },
  { key: "track_field", name: lNames.track_field?.displayName || "运动场", cx: layout.track_field.cx, cy: layout.track_field.cy, hw: 34, hl: 66 },
  { key: "sculpture_plaza", name: lNames.sculpture_plaza?.displayName || "雕塑广场", cx: layout.sculpture_plaza.cx, cy: layout.sculpture_plaza.cy, hw: 20, hl: 20 },
  { key: "basketball_zone", name: lNames.basketball_zone?.displayName || "篮球场", cx: layout.basketball_zone.cx, cy: layout.basketball_zone.cy, hw: 44, hl: 14 },
  { key: "north_gate", name: lNames.north_gate?.displayName || "北门", cx: -210, cy: 118, hw: 6, hl: 8 },
  ...Object.entries(wings)
    .filter(([k]) => k !== "RedAnnex" && k !== "Tech_Review_Front" && k !== "Tech_Library_Connector" && k !== "Canteen_NorthAnnex")
    .map(([k, v]) => ({
      key: k,
      name: bNames[k]?.displayName || v.名称,
      cx: v.cx,
      cy: v.cy,
      hw: (v.w || 10) * 0.5,
      hl: (v.l || 10) * 0.5,
    })),
];

function boxDist(x, y, p) {
  const dx = Math.max(0, Math.abs(x - p.cx) - p.hw);
  const dy = Math.max(0, Math.abs(y - p.cy) - p.hl);
  return Math.hypot(dx, dy);
}

/**
 * Return the single nearest formal building/landmark displayName for (southX, eastY),
 * using mild hysteresis so the label never flickers on boundaries.
 */
export function nearbyBuilding(x, east, currentName = "") {
  let best = NAMED_PLACES[0];
  let bestDist = Infinity;
  let currentDist = Infinity;

  for (const p of NAMED_PLACES) {
    const d = boxDist(x, east, p);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
    if (p.name === currentName && d < currentDist) {
      currentDist = d;
    }
  }
  if (currentName && currentDist <= bestDist + 6.5) {
    return currentName;
  }
  return best.name;
}
