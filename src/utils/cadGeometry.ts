import { AiLayoutSpec, CadEquipmentItem, Point2D } from '../types/cadTypes';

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
