import { AiLayoutSpec, CadEquipmentItem, CadPrimitive, MapGeoBounds, Point2D, SatelliteMapLayer } from '../types/cadTypes';

/** Polygon signed area -> positive m² */
export function polygonAreaM2(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** Ray-casting point in polygon test */
export function isPointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return true;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Shortest distance from point to segment AB */
export function distPointToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Shortest distance from point to any edge of polygon */
export function distPointToPolygonBoundary(p: Point2D, poly: Point2D[]): number {
  if (poly.length < 2) return 999;
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const d = distPointToSegment(p, poly[i], poly[(i + 1) % poly.length]);
    if (d < minD) minD = d;
  }
  return minD;
}

/** Get 4 rotated corner points of a centered equipment box */
export function getEquipmentCorners(item: Pick<CadEquipmentItem, 'x' | 'y' | 'w' | 'd' | 'angleDeg'>): Point2D[] {
  const rad = (item.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = item.w / 2;
  const hd = item.d / 2;
  const local: Point2D[] = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd }
  ];
  return local.map(p => ({
    x: item.x + p.x * cos - p.y * sin,
    y: item.y + p.x * sin + p.y * cos
  }));
}

/** Approximate minimum clearance from rotated rectangle to polygon boundary (negative if outside) */
export function minBoxClearanceToPolygon(
  item: Pick<CadEquipmentItem, 'x' | 'y' | 'w' | 'd' | 'angleDeg'>,
  poly: Point2D[]
): number {
  if (poly.length < 3) return 99;
  const corners = getEquipmentCorners(item);
  // Sample 4 corners + 4 edge midpoints + center
  const samples: Point2D[] = [
    { x: item.x, y: item.y },
    ...corners,
    { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 },
    { x: (corners[1].x + corners[2].x) / 2, y: (corners[1].y + corners[2].y) / 2 },
    { x: (corners[2].x + corners[3].x) / 2, y: (corners[2].y + corners[3].y) / 2 },
    { x: (corners[3].x + corners[0].x) / 2, y: (corners[3].y + corners[0].y) / 2 }
  ];
  let minDist = Infinity;
  for (const pt of samples) {
    if (!isPointInPolygon(pt, poly)) return -1;
    const d = distPointToPolygonBoundary(pt, poly);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

/** Approximate edge-to-edge gap between two rotated boxes */
export function minGapBetweenBoxes(a: CadEquipmentItem, b: CadEquipmentItem): number {
  const ca = getEquipmentCorners(a);
  const cb = getEquipmentCorners(b);
  // Check if centers are inside each other
  if (isPointInPolygon({ x: a.x, y: a.y }, cb) || isPointInPolygon({ x: b.x, y: b.y }, ca)) return -1;
  let minD = Infinity;
  for (const pa of ca) {
    if (isPointInPolygon(pa, cb)) return -1;
    minD = Math.min(minD, distPointToPolygonBoundary(pa, cb));
  }
  for (const pb of cb) {
    if (isPointInPolygon(pb, ca)) return -1;
    minD = Math.min(minD, distPointToPolygonBoundary(pb, ca));
  }
  return minD;
}

/** Compute 3-point SVG arc path string */
export function build3PointArcSvgPath(p1: Point2D, p2: Point2D, p3: Point2D, toSvg: (p: Point2D) => Point2D): string {
  const s1 = toSvg(p1);
  const s2 = toSvg(p2);
  const s3 = toSvg(p3);
  const x1 = s1.x, y1 = s1.y;
  const x2 = s2.x, y2 = s2.y;
  const x3 = s3.x, y3 = s3.y;

  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  if (Math.abs(d) < 1e-4) {
    return `M ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3}`;
  }
  const ux = ((x1 * x1 + y1 * y1) * (y2 - y3) + (x2 * x2 + y2 * y2) * (y3 - y1) + (x3 * x3 + y3 * y3) * (y1 - y2)) / d;
  const uy = ((x1 * x1 + y1 * y1) * (x3 - x2) + (x2 * x2 + y2 * y2) * (x1 - x3) + (x3 * x3 + y3 * y3) * (x2 - x1)) / d;
  const r = Math.hypot(x1 - ux, y1 - uy);

  const a1 = Math.atan2(y1 - uy, x1 - ux);
  const a2 = Math.atan2(y2 - uy, x2 - ux);
  const a3 = Math.atan2(y3 - uy, x3 - ux);

  const norm = (a: number) => (a < 0 ? a + Math.PI * 2 : a);
  const diffCW = (from: number, to: number) => norm(to - from);
  const sweepFlag = diffCW(a1, a2) < diffCW(a1, a3) ? 1 : 0;
  const arcAngle = sweepFlag === 1 ? diffCW(a1, a3) : diffCW(a3, a1);
  const largeArcFlag = arcAngle > Math.PI ? 1 : 0;

  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${largeArcFlag} ${sweepFlag} ${x3.toFixed(1)} ${y3.toFixed(1)}`;
}

/**
 * AI Auto-Layout Engine for Arbitrary Site Polygons!
 * - Aligns coordinate frame with the longest edge of the site polygon (tests 0° & 90°)
 * - Respects Fire Service Act boundary setback (3.0m or 1.0m) & inter-container gap (3.0m or 1.5m)
 * - Auto-places BESS containers + PCS + Cubicle/Transformer + 構内1号柱 + 希望連系柱
 */
export function runAiPolygonAutoLayout(
  sitePolygon: Point2D[],
  spec: AiLayoutSpec,
  pcsTotalKw: number,
  trKva: number
): { equipment: CadEquipmentItem[]; placedBessCount: number; angleDeg: number } {
  if (sitePolygon.length < 3) {
    return { equipment: [], placedBessCount: 0, angleDeg: 0 };
  }

  // Find longest edge angle & polygon centroid
  let longestLen = 0;
  let primaryAngleRad = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < sitePolygon.length; i++) {
    const a = sitePolygon[i];
    const b = sitePolygon[(i + 1) % sitePolygon.length];
    cx += a.x;
    cy += a.y;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > longestLen) {
      longestLen = len;
      primaryAngleRad = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }
  cx /= sitePolygon.length;
  cy /= sitePolygon.length;

  // Test two candidate orientations: parallel to longest edge and perpendicular
  const candidateAngles = [primaryAngleRad, primaryAngleRad + Math.PI / 2];
  let bestResult: { equipment: CadEquipmentItem[]; placedBessCount: number; angleDeg: number } = {
    equipment: [],
    placedBessCount: 0,
    angleDeg: 0
  };

  for (const ang of candidateAngles) {
    const cos = Math.cos(-ang);
    const sin = Math.sin(-ang);
    const toLocal = (p: Point2D): Point2D => ({
      x: (p.x - cx) * cos - (p.y - cy) * sin,
      y: (p.x - cx) * sin + (p.y - cy) * cos
    });
    const toWorld = (p: Point2D): Point2D => ({
      x: cx + p.x * Math.cos(ang) - p.y * Math.sin(ang),
      y: cy + p.x * Math.sin(ang) + p.y * Math.cos(ang)
    });

    const localPoly = sitePolygon.map(toLocal);
    const minX = Math.min(...localPoly.map(p => p.x));
    const maxX = Math.max(...localPoly.map(p => p.x));
    const minY = Math.min(...localPoly.map(p => p.y));
    const maxY = Math.max(...localPoly.map(p => p.y));

    const deg = Number((((ang * 180) / Math.PI) % 180).toFixed(1));
    const bessPlaced: CadEquipmentItem[] = [];
    const stepX = spec.bessW + spec.interGapM;
    const stepY = spec.bessD + spec.interGapM;

    // Fine grid scan inside local bounding box for valid BESS positions
    const startX = minX + spec.boundaryClearanceM + spec.bessW / 2;
    const endX = maxX - spec.boundaryClearanceM - spec.bessW / 2;
    const startY = minY + spec.boundaryClearanceM + spec.bessD / 2;
    const endY = maxY - spec.boundaryClearanceM - spec.bessD / 2;

    for (let ly = startY; ly <= endY + 0.05 && bessPlaced.length < spec.bessCount; ly += 1.0) {
      for (let lx = startX; lx <= endX + 0.05 && bessPlaced.length < spec.bessCount; lx += 1.0) {
        const wPt = toWorld({ x: lx, y: ly });
        const cand: CadEquipmentItem = {
          id: `bess-${bessPlaced.length + 1}`,
          category: 'bess',
          label: `BESS-${bessPlaced.length + 1}`,
          sublabel: `${spec.bessKwhEach}kWh`,
          x: Number(wPt.x.toFixed(2)),
          y: Number(wPt.y.toFixed(2)),
          w: spec.bessW,
          d: spec.bessD,
          angleDeg: deg,
          kwh: spec.bessKwhEach
        };

        const boundClear = minBoxClearanceToPolygon(cand, sitePolygon);
        if (boundClear < spec.boundaryClearanceM - 0.05) continue;

        const overlapsExisting = bessPlaced.some(
          other => minGapBetweenBoxes(cand, other) < spec.interGapM - 0.05
        );
        if (!overlapsExisting) {
          bessPlaced.push(cand);
          lx += stepX - 1.0; // Jump efficiently
        }
      }
      if (bessPlaced.length > 0 && bessPlaced.length < spec.bessCount) {
        // advance row cleanly when row filled
        const lastLocal = toLocal({ x: bessPlaced[bessPlaced.length - 1].x, y: bessPlaced[bessPlaced.length - 1].y });
        if (Math.abs(lastLocal.y - ly) < 0.6) ly += stepY - 1.0;
      }
    }

    // Place Cubicle + optional PCS in remaining valid interior space (bottom-right area of local bbox)
    const equipment: CadEquipmentItem[] = [...bessPlaced];
    const placeAux = (
      id: string,
      category: 'cubicle' | 'pcs',
      label: string,
      sublabel: string,
      w: number,
      d: number
    ): CadEquipmentItem | null => {
      for (let ly = maxY - 1.5 - d / 2; ly >= minY + 1.5 + d / 2; ly -= 1.0) {
        for (let lx = maxX - 1.5 - w / 2; lx >= minX + 1.5 + w / 2; lx -= 1.0) {
          const wPt = toWorld({ x: lx, y: ly });
          const cand: CadEquipmentItem = {
            id,
            category,
            label,
            sublabel,
            x: Number(wPt.x.toFixed(2)),
            y: Number(wPt.y.toFixed(2)),
            w,
            d,
            angleDeg: deg
          };
          if (minBoxClearanceToPolygon(cand, sitePolygon) < 1.2) continue;
          const tooClose = equipment.some(other => minGapBetweenBoxes(cand, other) < (other.category === 'bess' ? 2.5 : 1.5));
          if (!tooClose) return cand;
        }
      }
      // Fallback near centroid-bottom
      const fb = toWorld({ x: (minX + maxX) / 2, y: maxY - d / 2 - 1.2 });
      return { id, category, label, sublabel, x: Number(fb.x.toFixed(2)), y: Number(fb.y.toFixed(2)), w, d, angleDeg: deg };
    };

    const cubicle = placeAux('cubicle-1', 'cubicle', 'キュービクル/変圧器', `${trKva}kVA`, spec.cubicleW, spec.cubicleD);
    if (cubicle) equipment.push(cubicle);

    if (spec.includePcs) {
      const pcs = placeAux('pcs-1', 'pcs', 'PCS', `${pcsTotalKw}kW`, spec.pcsW, spec.pcsD);
      if (pcs) equipment.push(pcs);
    }

    // Place 構内1号柱 (just inside boundary near cubicle) & 希望連系柱 (just outside boundary on road side)
    const cubLocal = cubicle ? toLocal({ x: cubicle.x, y: cubicle.y }) : { x: maxX - 3, y: maxY - 3 };
    const konaiPt = toWorld({ x: Math.min(maxX - 1.2, cubLocal.x + spec.cubicleW / 2 + 1.2), y: maxY - 1.2 });
    const renkeiPt = toWorld({ x: Math.min(maxX - 1.2, cubLocal.x + spec.cubicleW / 2 + 1.2), y: maxY + 2.8 });

    equipment.push({
      id: 'pole-konai-1',
      category: 'pole_konai',
      label: '構内1号柱',
      sublabel: 'PAS/責任分界点',
      x: Number(konaiPt.x.toFixed(2)),
      y: Number(konaiPt.y.toFixed(2)),
      w: 1.2,
      d: 1.2,
      angleDeg: 0
    });
    equipment.push({
      id: 'pole-renkei-1',
      category: 'pole_renkei',
      label: '希望連系柱',
      sublabel: '電力柱(既設)',
      x: Number(renkeiPt.x.toFixed(2)),
      y: Number(renkeiPt.y.toFixed(2)),
      w: 1.2,
      d: 1.2,
      angleDeg: 0
    });

    if (bessPlaced.length > bestResult.placedBessCount || bestResult.equipment.length === 0) {
      bestResult = { equipment, placedBessCount: bessPlaced.length, angleDeg: deg };
    }
  }

  return bestResult;
}

/**
 * Fetch & stitch a 3x3 grid of Japan GSI High-Res Aerial Photo tiles (cyberjapandata.gsi.go.jp)
 * centered on (lat, lon) at Web Mercator zoom Z — 100% FREE, exact mathematical real-world scale!
 */
export async function loadJapanSatelliteMapUnderlay(
  lat: number,
  lon: number,
  zoom: number = 18
): Promise<{
  imageUrl: string;
  imageWidthPx: number;
  imageHeightPx: number;
  worldWidthM: number;
  worldHeightM: number;
}> {
  const n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  const xTileFloat = ((lon + 180) / 360) * n;
  const yTileFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const cxTile = Math.floor(xTileFloat);
  const cyTile = Math.floor(yTileFloat);

  const gridSize = 3; // 3x3 tiles = 768 x 768 px
  const tilePx = 256;
  const canvas = document.createElement('canvas');
  canvas.width = gridSize * tilePx;
  canvas.height = gridSize * tilePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not available');

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const loadTile = (tx: number, ty: number): Promise<HTMLImageElement | null> =>
    new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => {
        // Fallback to Esri World Imagery if outside GSI coverage
        const fb = new Image();
        fb.crossOrigin = 'anonymous';
        fb.onload = () => resolve(fb);
        fb.onerror = () => resolve(null);
        fb.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
      };
      img.src = `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${zoom}/${tx}/${ty}.jpg`;
    });

  const tasks: Promise<void>[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = cxTile + dx;
      const ty = cyTile + dy;
      tasks.push(
        loadTile(tx, ty).then(img => {
          if (img) {
            ctx.drawImage(img, (dx + 1) * tilePx, (dy + 1) * tilePx, tilePx, tilePx);
          }
        })
      );
    }
  }
  await Promise.all(tasks);

  // Exact Web Mercator ground resolution (meters per pixel at this latitude & zoom)
  const metersPerPixel = (156543.03392 * Math.cos(latRad)) / n;
  const worldWidthM = Number((canvas.width * metersPerPixel).toFixed(2));
  const worldHeightM = Number((canvas.height * metersPerPixel).toFixed(2));

  // Draw subtle red center crosshair at exact input Lat/Lon
  const fracX = xTileFloat - cxTile;
  const fracY = yTileFloat - cyTile;
  const pinX = (1 + fracX) * tilePx;
  const pinY = (1 + fracY) * tilePx;
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pinX - 10, pinY);
  ctx.lineTo(pinX + 10, pinY);
  ctx.moveTo(pinX, pinY - 10);
  ctx.lineTo(pinX, pinY + 10);
  ctx.stroke();

  let imageUrl = '';
  try {
    imageUrl = canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    throw new Error('CORS blocked tile export');
  }

  return {
    imageUrl,
    imageWidthPx: canvas.width,
    imageHeightPx: canvas.height,
    worldWidthM,
    worldHeightM
  };
}

export interface LiveMapTile {
  key: string;
  url: string;
  overlayUrl?: string;
  worldX: number;
  worldY: number;
  worldSizeM: number;
  tx: number;
  ty: number;
  z: number;
}

const EARTH_CIRCUMFERENCE_M = 40075016.68557849;

export function getMapTileUrl(layer: SatelliteMapLayer, z: number, tx: number, ty: number): { url: string; overlayUrl?: string } {
  if (layer === 'gsi_photo') {
    return { url: `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${tx}/${ty}.jpg` };
  }
  if (layer === 'gsi_pale') {
    return { url: `https://cyberjapandata.gsi.go.jp/xyz/pale/${z}/${tx}/${ty}.png` };
  }
  if (layer === 'hybrid') {
    return {
      url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`,
      overlayUrl: `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${ty}/${tx}`
    };
  }
  // esri_hd (supports Z13-Z19 crisp imagery)
  return { url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}` };
}

/**
 * Compute exact 1:1 real-world Web Mercator tiles covering the current CAD viewport.
 * Automatically adjusts tile zoom LOD (Z13-Z19) as the user zooms in/out & pans infinitely!
 */
export function computeVisibleMapTiles(params: {
  originLat: number;
  originLon: number;
  anchorX: number;
  anchorY: number;
  layer: SatelliteMapLayer;
  viewMinX: number;
  viewMaxX: number;
  viewMinY: number;
  viewMaxY: number;
  screenPxPerMeter: number;
}): { tiles: LiveMapTile[]; tileZoom: number; metersPerTile: number } {
  const { originLat, originLon, anchorX, anchorY, layer, viewMinX, viewMaxX, viewMinY, viewMaxY, screenPxPerMeter } = params;
  const latRad = (originLat * Math.PI) / 180;
  const cosLat = Math.max(0.1, Math.cos(latRad));

  const maxZ = layer === 'esri_hd' || layer === 'hybrid' ? 19 : 18;
  const minZ = 12;

  // Ideal tile zoom so 256px tile matches screen pixel density crisply (slight +0.35 bias for sharpness)
  const idealMetersPerTile = 256 / Math.max(0.5, screenPxPerMeter);
  let z = Math.round(Math.log2((EARTH_CIRCUMFERENCE_M * cosLat) / idealMetersPerTile) + 0.35);
  z = Math.max(minZ, Math.min(maxZ, z));

  const calcBoundsForZ = (zoomLevel: number) => {
    const n = Math.pow(2, zoomLevel);
    const metersPerTile = (EARTH_CIRCUMFERENCE_M * cosLat) / n;
    const x0 = ((originLon + 180) / 360) * n;
    const y0 = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

    const txMin = Math.floor(x0 + (viewMinX - anchorX) / metersPerTile) - 1;
    const txMax = Math.floor(x0 + (viewMaxX - anchorX) / metersPerTile) + 1;
    const tyMin = Math.floor(y0 + (viewMinY - anchorY) / metersPerTile) - 1;
    const tyMax = Math.floor(y0 + (viewMaxY - anchorY) / metersPerTile) + 1;
    return { n, metersPerTile, x0, y0, txMin, txMax, tyMin, tyMax };
  };

  let b = calcBoundsForZ(z);
  // Keep rendered tiles <= 64 for silky 60fps pan & zoom even when zoomed out to 5km!
  while ((b.txMax - b.txMin + 1) * (b.tyMax - b.tyMin + 1) > 64 && z > minZ) {
    z -= 1;
    b = calcBoundsForZ(z);
  }

  const tiles: LiveMapTile[] = [];
  for (let ty = b.tyMin; ty <= b.tyMax; ty++) {
    if (ty < 0 || ty >= b.n) continue;
    for (let tx = b.txMin; tx <= b.txMax; tx++) {
      const wrappedTx = ((tx % b.n) + b.n) % b.n;
      const worldX = anchorX + (tx - b.x0) * b.metersPerTile;
      const worldY = anchorY + (ty - b.y0) * b.metersPerTile;
      const urls = getMapTileUrl(layer, z, wrappedTx, ty);
      tiles.push({
        key: `${layer}-${z}-${wrappedTx}-${ty}`,
        url: urls.url,
        overlayUrl: urls.overlayUrl,
        worldX,
        worldY,
        worldSizeM: b.metersPerTile,
        tx: wrappedTx,
        ty,
        z
      });
    }
  }

  return { tiles, tileZoom: z, metersPerTile: b.metersPerTile };
}

/** Convert any world meter point (x, y) back to real Lat/Lon when satellite map is active */
export function worldToLatLon(
  pt: Point2D,
  originLat: number,
  originLon: number,
  anchorX: number,
  anchorY: number
): { lat: number; lon: number } {
  const latRad = (originLat * Math.PI) / 180;
  const metersPerDegLat = 111320;
  const metersPerDegLon = 111320 * Math.cos(latRad);
  const lat = originLat - (pt.y - anchorY) / metersPerDegLat;
  const lon = originLon + (pt.x - anchorX) / metersPerDegLon;
  return { lat, lon };
}

export interface JapanAddressResult {
  title: string;
  lat: number;
  lon: number;
}

/** Free official Japan GSI Address Search API (国土地理院 ジオコーディング) */
export async function searchJapanAddress(query: string): Promise<JapanAddressResult[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(`https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error('住所検索に失敗しました');
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data.slice(0, 8).map((item: any) => ({
    title: String(item?.properties?.title || q),
    lon: Number(item?.geometry?.coordinates?.[0] || 0),
    lat: Number(item?.geometry?.coordinates?.[1] || 0)
  })).filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lon) && r.lat !== 0);
}

/**
 * Inset a closed polygon inward by `insetM` meters (for drawing フェンス inside 境界線).
 * Handles both clockwise and counter-clockwise winding cleanly.
 */
export function insetPolygon(poly: Point2D[], insetM: number): Point2D[] {
  if (poly.length < 3 || insetM <= 0.01) return poly;
  // Signed area in Y-down screen space: positive = clockwise, negative = counter-clockwise
  let signed2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    signed2 += a.x * b.y - b.x * a.y;
  }
  const cw = signed2 > 0;
  const n = poly.length;

  // Compute offset edge lines
  const lines: { p: Point2D; dx: number; dy: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    // Inward normal for Y-down coordinates: CW => (-dy, dx), CCW => (dy, -dx)
    const nx = cw ? -dy / len : dy / len;
    const ny = cw ? dx / len : -dx / len;
    lines.push({
      p: { x: a.x + nx * insetM, y: a.y + ny * insetM },
      dx,
      dy
    });
  }

  const out: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n];
    const l2 = lines[i];
    const cross = l1.dx * l2.dy - l1.dy * l2.dx;
    if (Math.abs(cross) < 1e-6) {
      out.push(l2.p);
      continue;
    }
    const rx = l2.p.x - l1.p.x;
    const ry = l2.p.y - l1.p.y;
    const t = (rx * l2.dy - ry * l2.dx) / cross;
    const ix = l1.p.x + t * l1.dx;
    const iy = l1.p.y + t * l1.dy;
    // Clamp miter spikes on sharp corners
    const orig = poly[i];
    const miterDist = Math.hypot(ix - orig.x, iy - orig.y);
    if (miterDist > insetM * 4) {
      const k = (insetM * 2) / miterDist;
      out.push({ x: Number((orig.x + (ix - orig.x) * k).toFixed(2)), y: Number((orig.y + (iy - orig.y) * k).toFixed(2)) });
    } else {
      out.push({ x: Number(ix.toFixed(2)), y: Number(iy.toFixed(2)) });
    }
  }
  return out;
}

/** Nearest point on segment AB to point P */
export function nearestPointOnSegment(p: Point2D, a: Point2D, b: Point2D): { point: Point2D; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return { point: a, dist: Math.hypot(p.x - a.x, p.y - a.y) };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const q = { x: a.x + t * dx, y: a.y + t * dy };
  return { point: q, dist: Math.hypot(p.x - q.x, p.y - q.y) };
}

/** Sample perimeter points of a rotated equipment box (4 corners + 4 edge midpoints + quarter points) */
function sampleBoxPerimeter(item: CadEquipmentItem): Point2D[] {
  const c = getEquipmentCorners(item);
  const pts: Point2D[] = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i];
    const b = c[(i + 1) % 4];
    pts.push(a);
    pts.push({ x: a.x + (b.x - a.x) * 0.25, y: a.y + (b.y - a.y) * 0.25 });
    pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    pts.push({ x: a.x + (b.x - a.x) * 0.75, y: a.y + (b.y - a.y) * 0.75 });
  }
  return pts;
}

/** Find shortest connector pair from box perimeter to polygon edges */
function nearestBoxToPolygonConnector(
  item: CadEquipmentItem,
  poly: Point2D[]
): { distM: number; fromPt: Point2D; toPt: Point2D; inside: boolean } | null {
  if (poly.length < 3) return null;
  const samples = sampleBoxPerimeter(item);
  const allInside = samples.every(pt => isPointInPolygon(pt, poly));
  let best = { distM: Infinity, fromPt: samples[0], toPt: poly[0] };
  for (const s of samples) {
    for (let i = 0; i < poly.length; i++) {
      const hit = nearestPointOnSegment(s, poly[i], poly[(i + 1) % poly.length]);
      if (hit.dist < best.distM) {
        best = { distM: hit.dist, fromPt: s, toPt: hit.point };
      }
    }
  }
  return { ...best, inside: allInside };
}

/** Find shortest connector pair between two rotated boxes */
function nearestBoxToBoxConnector(
  a: CadEquipmentItem,
  b: CadEquipmentItem
): { distM: number; fromPt: Point2D; toPt: Point2D; overlapping: boolean } {
  const ca = getEquipmentCorners(a);
  const cb = getEquipmentCorners(b);
  const sa = sampleBoxPerimeter(a);
  const sb = sampleBoxPerimeter(b);
  const overlapping =
    isPointInPolygon({ x: a.x, y: a.y }, cb) ||
    isPointInPolygon({ x: b.x, y: b.y }, ca) ||
    ca.some(p => isPointInPolygon(p, cb)) ||
    cb.some(p => isPointInPolygon(p, ca));

  let best = { distM: Infinity, fromPt: { x: a.x, y: a.y }, toPt: { x: b.x, y: b.y } };
  for (const pa of sa) {
    for (let i = 0; i < 4; i++) {
      const hit = nearestPointOnSegment(pa, cb[i], cb[(i + 1) % 4]);
      if (hit.dist < best.distM) {
        best = { distM: hit.dist, fromPt: pa, toPt: hit.point };
      }
    }
  }
  for (const pb of sb) {
    for (let i = 0; i < 4; i++) {
      const hit = nearestPointOnSegment(pb, ca[i], ca[(i + 1) % 4]);
      if (hit.dist < best.distM) {
        best = { distM: hit.dist, fromPt: hit.point, toPt: pb };
      }
    }
  }
  return { ...best, distM: overlapping ? 0 : best.distM, overlapping };
}

export interface LiveDistanceGuides {
  toBoundary: { distM: number; fromPt: Point2D; toPt: Point2D; inside: boolean } | null;
  toFence: { distM: number; fromPt: Point2D; toPt: Point2D; inside: boolean } | null;
  toNeighbors: {
    otherId: string;
    otherLabel: string;
    distM: number;
    fromPt: Point2D;
    toPt: Point2D;
    overlapping: boolean;
  }[];
}

/** Compute live smart distance measurement guides when selecting or dragging any equipment */
export function computeEquipmentLiveDistances(
  target: CadEquipmentItem,
  allEquip: CadEquipmentItem[],
  sitePoly: Point2D[],
  fencePoly: Point2D[] | null
): LiveDistanceGuides {
  const toBoundary = nearestBoxToPolygonConnector(target, sitePoly);
  const toFence = fencePoly && fencePoly.length >= 3 ? nearestBoxToPolygonConnector(target, fencePoly) : null;

  const others = allEquip
    .filter(e => e.id !== target.id)
    .map(other => {
      const conn = nearestBoxToBoxConnector(target, other);
      return {
        otherId: other.id,
        otherLabel: other.label,
        ...conn
      };
    })
    .sort((a, b) => a.distM - b.distM);

  // Pick nearest 2 neighbors (within 25m) for clean, readable smart guides
  const toNeighbors = others.filter((o, idx) => idx === 0 || (idx === 1 && o.distM <= 20));
  return { toBoundary, toFence, toNeighbors };
}

/** Get axis-aligned bounding half-extents of a rotated equipment item */
export function getRotatedHalfExtents(item: Pick<CadEquipmentItem, 'w' | 'd' | 'angleDeg'>): { hx: number; hy: number } {
  const rad = (item.angleDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    hx: (item.w * c + item.d * s) / 2,
    hy: (item.w * s + item.d * c) / 2
  };
}

/** Convert (lat, lon) to continuous Web Mercator pixel coordinate at zoom z (256px/tile) */
export function latLonToMercatorPx(lat: number, lon: number, z: number): { px: number; py: number } {
  const n = Math.pow(2, z) * 256;
  const latRad = (lat * Math.PI) / 180;
  const px = ((lon + 180) / 360) * n;
  const py = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { px, py };
}

/** Convert continuous Web Mercator pixel coordinate at zoom z back to (lat, lon) */
export function mercatorPxToLatLon(px: number, py: number, z: number): { lat: number; lon: number } {
  const n = Math.pow(2, z) * 256;
  const lon = (px / n) * 360 - 180;
  const mercN = Math.PI * (1 - (2 * py) / n);
  const lat = (Math.atan(Math.sinh(mercN)) * 180) / Math.PI;
  return { lat, lon };
}

/** Exact meters per Mercator pixel at latitude & zoom z */
export function metersPerMercatorPx(lat: number, z: number): number {
  const latRad = (lat * Math.PI) / 180;
  return (EARTH_CIRCUMFERENCE_M * Math.cos(latRad)) / (Math.pow(2, z) * 256);
}

/** Convert a geo point (lat, lon) into CAD world meters relative to a fixed geo-anchor */
export function latLonToWorld(
  lat: number,
  lon: number,
  anchorLat: number,
  anchorLon: number,
  anchorX: number,
  anchorY: number
): Point2D {
  const zRef = 18;
  const mPerPx = metersPerMercatorPx(anchorLat, zRef);
  const p0 = latLonToMercatorPx(anchorLat, anchorLon, zRef);
  const p = latLonToMercatorPx(lat, lon, zRef);
  return {
    x: Number((anchorX + (p.px - p0.px) * mPerPx).toFixed(2)),
    y: Number((anchorY + (p.py - p0.py) * mPerPx).toFixed(2))
  };
}

/**
 * Capture an exact geographic rectangle (MapGeoBounds) into a crisp high-resolution single image
 * at exact 1:1 true-meter dimensions for stable CAD drafting and exact PDF/PNG printing!
 */
export async function captureMapRegionToHighResImage(params: {
  bounds: MapGeoBounds;
  layer: SatelliteMapLayer;
}): Promise<{
  imageUrl: string;
  imageWidthPx: number;
  imageHeightPx: number;
  worldWidthM: number;
  worldHeightM: number;
  captureZoom: number;
}> {
  const { bounds, layer } = params;
  const centerLat = (bounds.northLat + bounds.southLat) / 2;
  const maxZ = layer === 'esri_hd' || layer === 'hybrid' ? 19 : 18;

  // Pick the highest crisp tile zoom such that tile grid stays <= 8x8 (max ~64 tiles, super fast & crisp ~1500-2000px!)
  let z = maxZ;
  let tl = latLonToMercatorPx(bounds.northLat, bounds.westLon, z);
  let br = latLonToMercatorPx(bounds.southLat, bounds.eastLon, z);
  while (z > 13) {
    const tilesX = Math.floor(br.px / 256) - Math.floor(tl.px / 256) + 1;
    const tilesY = Math.floor(br.py / 256) - Math.floor(tl.py / 256) + 1;
    if (tilesX * tilesY <= 49 && br.px - tl.px <= 2200 && br.py - tl.py <= 2200) break;
    z -= 1;
    tl = latLonToMercatorPx(bounds.northLat, bounds.westLon, z);
    br = latLonToMercatorPx(bounds.southLat, bounds.eastLon, z);
  }

  const mPerPx = metersPerMercatorPx(centerLat, z);
  const rawW = Math.max(120, br.px - tl.px);
  const rawH = Math.max(120, br.py - tl.py);
  const worldWidthM = Number((rawW * mPerPx).toFixed(2));
  const worldHeightM = Number((rawH * mPerPx).toFixed(2));

  // Output canvas size (upscale gently if tiny region so image is always crisp >= 1000px wide, capped at 2048px)
  const scaleFactor = rawW < 1000 ? Math.min(2.0, 1100 / rawW) : rawW > 2048 ? 2048 / rawW : 1;
  const outW = Math.round(rawW * scaleFactor);
  const outH = Math.round(rawH * scaleFactor);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, outW, outH);

  const txMin = Math.floor(tl.px / 256);
  const txMax = Math.floor(br.px / 256);
  const tyMin = Math.floor(tl.py / 256);
  const tyMax = Math.floor(br.py / 256);
  const nTiles = Math.pow(2, z);

  const loadImg = (url: string): Promise<HTMLImageElement | null> =>
    new Promise(resolve => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = url;
    });

  const jobs: Promise<void>[] = [];
  for (let ty = tyMin; ty <= tyMax; ty++) {
    if (ty < 0 || ty >= nTiles) continue;
    for (let tx = txMin; tx <= txMax; tx++) {
      const wrappedTx = ((tx % nTiles) + nTiles) % nTiles;
      const { url, overlayUrl } = getMapTileUrl(layer, z, wrappedTx, ty);
      jobs.push(
        (async () => {
          const base = await loadImg(url);
          const dx = (tx * 256 - tl.px) * scaleFactor;
          const dy = (ty * 256 - tl.py) * scaleFactor;
          const dw = 256 * scaleFactor + 0.8;
          const dh = 256 * scaleFactor + 0.8;
          if (base) ctx.drawImage(base, dx, dy, dw, dh);
          if (overlayUrl) {
            const ov = await loadImg(overlayUrl);
            if (ov) ctx.drawImage(ov, dx, dy, dw, dh);
          }
        })()
      );
    }
  }
  await Promise.all(jobs);

  return {
    imageUrl: canvas.toDataURL('image/jpeg', 0.92),
    imageWidthPx: outW,
    imageHeightPx: outH,
    worldWidthM,
    worldHeightM,
    captureZoom: z
  };
}

export interface WorldBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function boxesOverlap(a: WorldBox, b: WorldBox): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

function segmentIntersectsBox(p1: Point2D, p2: Point2D, box: WorldBox): boolean {
  const segBox: WorldBox = {
    minX: Math.min(p1.x, p2.x),
    maxX: Math.max(p1.x, p2.x),
    minY: Math.min(p1.y, p2.y),
    maxY: Math.max(p1.y, p2.y)
  };
  if (!boxesOverlap(segBox, box)) return false;
  // Sample 10 points along segment to ensure accurate diagonal crossing test
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t;
    if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY) return true;
  }
  return false;
}

/** Crossing test: returns true if an equipment item touches or lies inside selection/erase box */
export function isEquipmentInBox(eq: CadEquipmentItem, box: WorldBox): boolean {
  if (eq.category === 'pole_konai' || eq.category === 'pole_renkei') {
    return boxesOverlap({ minX: eq.x - 0.8, maxX: eq.x + 0.8, minY: eq.y - 0.8, maxY: eq.y + 0.8 }, box);
  }
  const c = getEquipmentCorners(eq);
  const xs = c.map(p => p.x);
  const ys = c.map(p => p.y);
  return boxesOverlap(
    { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
    box
  );
}

/** Crossing test: returns true if any CAD primitive (Line, Rect, Circle, Arc, Hatch, Leader, Text, Dim) touches or lies inside box */
export function isPrimitiveInBox(prim: CadPrimitive, box: WorldBox): boolean {
  if (prim.type === 'line') {
    return segmentIntersectsBox({ x: prim.x1, y: prim.y1 }, { x: prim.x2, y: prim.y2 }, box);
  }
  if (prim.type === 'rect') {
    return boxesOverlap({ minX: prim.x, maxX: prim.x + prim.w, minY: prim.y, maxY: prim.y + prim.h }, box);
  }
  if (prim.type === 'circle') {
    return boxesOverlap(
      { minX: prim.cx - prim.r, maxX: prim.cx + prim.r, minY: prim.cy - prim.r, maxY: prim.cy + prim.r },
      box
    );
  }
  if (prim.type === 'arc') {
    return (
      segmentIntersectsBox(prim.p1, prim.p2, box) ||
      segmentIntersectsBox(prim.p2, prim.p3, box)
    );
  }
  if (prim.type === 'hatch') {
    if (prim.points.length === 0) return false;
    const xs = prim.points.map(p => p.x);
    const ys = prim.points.map(p => p.y);
    return boxesOverlap(
      { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) },
      box
    );
  }
  if (prim.type === 'leader') {
    const dir = prim.elbow.x >= prim.target.x ? 1 : -1;
    const shelfEnd: Point2D = {
      x: prim.elbow.x + dir * Math.max(4.2, prim.text.length * (prim.fontSizeM || 0.75) * 0.75),
      y: prim.elbow.y
    };
    return segmentIntersectsBox(prim.target, prim.elbow, box) || segmentIntersectsBox(prim.elbow, shelfEnd, box);
  }
  if (prim.type === 'text') {
    const wEst = Math.max(2.0, prim.text.length * prim.fontSizeM * 0.72);
    return boxesOverlap(
      { minX: prim.x, maxX: prim.x + wEst, minY: prim.y - prim.fontSizeM, maxY: prim.y + 0.3 },
      box
    );
  }
  if (prim.type === 'dimension') {
    return segmentIntersectsBox(prim.p1, prim.p2, box);
  }
  return false;
}
