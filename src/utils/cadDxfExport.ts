/**
 * Full Mini-CAD R12 ASCII DXF Exporter (1:1 millimeter coordinates)
 * Exports Site Polygon, Rotated Equipment (BESS, PCS, Cubicle, 構内1号柱, 希望連系柱),
 * 3m Fire Clearance Rings, Lines, Rects, Circles, Arcs, Hatches, Leaders, Texts & Dimensions
 * 100% compatible with AutoCAD and Japan's Jw_cad!
 */
import { BessProjectState } from '../types/bessProject';
import { DEFAULT_CAD_LINE_STYLES, HaichiCadDocument, Point2D } from '../types/cadTypes';
import { getEquipmentCorners, insetPolygon } from './cadGeometry';

class MiniCadDxf {
  private out: string[] = [];

  line(layer: string, x1: number, y1: number, x2: number, y2: number, color = 7) {
    this.out.push(
      `0\nLINE\n8\n${layer}\n62\n${color}\n10\n${x1.toFixed(2)}\n20\n${y1.toFixed(2)}\n30\n0.0\n11\n${x2.toFixed(2)}\n21\n${y2.toFixed(2)}\n31\n0.0`
    );
  }

  polygon(layer: string, pts: Point2D[], closed: boolean, color = 7) {
    if (pts.length < 2) return;
    const count = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      this.line(layer, a.x, a.y, b.x, b.y, color);
    }
  }

  circle(layer: string, cx: number, cy: number, r: number, color = 7) {
    this.out.push(
      `0\nCIRCLE\n8\n${layer}\n62\n${color}\n10\n${cx.toFixed(2)}\n20\n${cy.toFixed(2)}\n30\n0.0\n40\n${r.toFixed(2)}`
    );
  }

  arc(layer: string, cx: number, cy: number, r: number, startDeg: number, endDeg: number, color = 7) {
    this.out.push(
      `0\nARC\n8\n${layer}\n62\n${color}\n10\n${cx.toFixed(2)}\n20\n${cy.toFixed(2)}\n30\n0.0\n40\n${r.toFixed(2)}\n50\n${startDeg.toFixed(2)}\n51\n${endDeg.toFixed(2)}`
    );
  }

  text(layer: string, x: number, y: number, height: number, content: string, color = 7) {
    const safe = content.replace(/[\r\n]+/g, ' ');
    this.out.push(
      `0\nTEXT\n8\n${layer}\n62\n${color}\n10\n${x.toFixed(2)}\n20\n${y.toFixed(2)}\n30\n0.0\n40\n${height.toFixed(2)}\n1\n${safe}`
    );
  }

  build(): string {
    return [
      '0', 'SECTION', '2', 'HEADER',
      '9', '$ACADVER', '1', 'AC1009',
      '9', '$INSUNITS', '70', '4', // Millimeters
      '0', 'ENDSEC',
      '0', 'SECTION', '2', 'ENTITIES',
      ...this.out,
      '0', 'ENDSEC',
      '0', 'EOF'
    ].join('\n');
  }
}

export function exportFullHaichiCadDxf(doc: HaichiCadDocument, project: BessProjectState): string {
  const dxf = new MiniCadDxf();

  // Convert world meters (Y-down) to CAD millimeters (Y-up)
  const flipY = 60; // reference height in m
  const toCad = (p: Point2D): Point2D => ({
    x: p.x * 1000,
    y: (flipY - p.y) * 1000
  });

  // 1. Site Boundary Polygon (境界線 — Red ACI 1) & Optional Inner Fence (フェンス — Green ACI 3)
  const styles = doc.styles || DEFAULT_CAD_LINE_STYLES;
  if (doc.sitePolygon.length >= 3) {
    dxf.polygon('SITE_BOUNDARY', doc.sitePolygon.map(toCad), true, 1);
    if (styles.fenceEnabled && styles.fenceInsetM > 0) {
      const fencePts = insetPolygon(doc.sitePolygon, styles.fenceInsetM);
      if (fencePts.length >= 3) {
        dxf.polygon('FENCE', fencePts.map(toCad), true, 3);
      }
    }
    // Edge length labels
    for (let i = 0; i < doc.sitePolygon.length; i++) {
      const a = doc.sitePolygon[i];
      const b = doc.sitePolygon[(i + 1) % doc.sitePolygon.length];
      const lenM = Math.hypot(b.x - a.x, b.y - a.y);
      const mid = toCad({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      dxf.text('DIMENSIONS', mid.x, mid.y + 300, 420, `${(lenM * 1000).toFixed(0)}`, 1);
    }
  }

  // 2. Equipment & 3m Fire Clearance Rings
  const firePadM = doc.aiSpec.boundaryClearanceM;
  for (const eq of doc.equipment) {
    const centerCad = toCad({ x: eq.x, y: eq.y });

    if (eq.category === 'pole_konai' || eq.category === 'pole_renkei') {
      const color = eq.category === 'pole_konai' ? 1 : 6;
      const layer = eq.category === 'pole_konai' ? 'POLE_KONAI_1' : 'POLE_RENKEI';
      dxf.circle(layer, centerCad.x, centerCad.y, 450, color);
      dxf.circle(layer, centerCad.x, centerCad.y, 200, color);
      dxf.text('TEXT', centerCad.x + 600, centerCad.y + 200, 420, eq.label, color);
      continue;
    }

    const corners = getEquipmentCorners(eq).map(toCad);
    const layer =
      eq.category === 'bess' ? 'BESS_CONTAINER' : eq.category === 'pcs' ? 'PCS' : 'SUBSTATION_CUBICLE';
    const color = eq.category === 'bess' ? 5 : eq.category === 'pcs' ? 3 : 2;
    dxf.polygon(layer, corners, true, color);
    dxf.text('TEXT', centerCad.x - eq.w * 350, centerCad.y - 180, 400, `${eq.label} (${eq.w}x${eq.d}m)`, color);

    if (eq.category === 'bess') {
      const haloCorners = getEquipmentCorners({
        ...eq,
        w: eq.w + firePadM * 2,
        d: eq.d + firePadM * 2
      }).map(toCad);
      dxf.polygon('FIRE_CLEARANCE_3M', haloCorners, true, 1);
    }
  }

  // 3. CAD Primitives (Lines, Rects, Circles, Arcs, Hatches, Leaders, Texts, Dimensions)
  for (const prim of doc.primitives) {
    if (prim.type === 'line') {
      const a = toCad({ x: prim.x1, y: prim.y1 });
      const b = toCad({ x: prim.x2, y: prim.y2 });
      dxf.line('CAD_DRAWING', a.x, a.y, b.x, b.y, 7);
    } else if (prim.type === 'rect') {
      const pts = [
        { x: prim.x, y: prim.y },
        { x: prim.x + prim.w, y: prim.y },
        { x: prim.x + prim.w, y: prim.y + prim.h },
        { x: prim.x, y: prim.y + prim.h }
      ].map(toCad);
      dxf.polygon('CAD_DRAWING', pts, true, 7);
    } else if (prim.type === 'circle') {
      const c = toCad({ x: prim.cx, y: prim.cy });
      dxf.circle('CAD_DRAWING', c.x, c.y, prim.r * 1000, 4);
    } else if (prim.type === 'arc') {
      const s1 = toCad(prim.p1);
      const s2 = toCad(prim.p2);
      const s3 = toCad(prim.p3);
      const d = 2 * (s1.x * (s2.y - s3.y) + s2.x * (s3.y - s1.y) + s3.x * (s1.y - s2.y));
      if (Math.abs(d) > 1e-2) {
        const ux = ((s1.x * s1.x + s1.y * s1.y) * (s2.y - s3.y) + (s2.x * s2.x + s2.y * s2.y) * (s3.y - s1.y) + (s3.x * s3.x + s3.y * s3.y) * (s1.y - s2.y)) / d;
        const uy = ((s1.x * s1.x + s1.y * s1.y) * (s3.x - s2.x) + (s2.x * s2.x + s2.y * s2.y) * (s1.x - s3.x) + (s3.x * s3.x + s3.y * s3.y) * (s2.x - s1.x)) / d;
        const r = Math.hypot(s1.x - ux, s1.y - uy);
        const a1 = (Math.atan2(s1.y - uy, s1.x - ux) * 180) / Math.PI;
        const a3 = (Math.atan2(s3.y - uy, s3.x - ux) * 180) / Math.PI;
        dxf.arc('CAD_DRAWING', ux, uy, r, a1 < 0 ? a1 + 360 : a1, a3 < 0 ? a3 + 360 : a3, 4);
      }
    } else if (prim.type === 'hatch' && prim.points.length >= 3) {
      const cadPts = prim.points.map(toCad);
      const col = prim.pattern === 'diagonal_red' ? 1 : prim.pattern === 'cross_blue' ? 4 : 8;
      dxf.polygon('CAD_HATCH', cadPts, true, col);
      // Draw hatch diagonal fill lines inside bounding box for Jw_cad visibility
      const xs = cadPts.map(p => p.x);
      const ys = cadPts.map(p => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      for (let offset = minX - (maxY - minY); offset < maxX; offset += 1200) {
        dxf.line('CAD_HATCH', Math.max(minX, offset), minY, Math.min(maxX, offset + (maxY - minY)), maxY, col);
      }
    } else if (prim.type === 'leader') {
      const t = toCad(prim.target);
      const e = toCad(prim.elbow);
      dxf.line('ANNOTATIONS', t.x, t.y, e.x, e.y, 7);
      dxf.line('ANNOTATIONS', e.x, e.y, e.x + 3500, e.y, 7);
      dxf.text('ANNOTATIONS', e.x + 300, e.y + 250, 420, prim.text, 7);
    } else if (prim.type === 'text') {
      const p = toCad({ x: prim.x, y: prim.y });
      dxf.text('ANNOTATIONS', p.x, p.y, prim.fontSizeM * 700, prim.text, 7);
    } else if (prim.type === 'dimension') {
      const a = toCad(prim.p1);
      const b = toCad(prim.p2);
      const distMm = Math.round(Math.hypot(prim.p2.x - prim.p1.x, prim.p2.y - prim.p1.y) * 1000);
      dxf.line('DIMENSIONS', a.x, a.y, b.x, b.y, 3);
      dxf.text('DIMENSIONS', (a.x + b.x) / 2, (a.y + b.y) / 2 + 300, 450, `${distMm} mm`, 3);
    }
  }

  // Title Note
  dxf.text('TITLE_BLOCK', 0, -2500, 650, `SOLNEXA BESS HAICHI CAD | ${project.projectName} | ${project.pcsTotalKw}kW / ${project.bessTotalKwh}kWh`, 7);

  return dxf.build();
}
