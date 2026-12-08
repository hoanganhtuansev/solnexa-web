/**
 * Lightweight R12 ASCII DXF Exporter (100% compatible with AutoCAD & Japan's Jw_cad)
 * Units: millimeters (mm) for Site Layout (Haichi), schematic units for SLD (Tansen)
 */
import { BessProjectState, EPCO_AREAS, recommendTrKva } from '../types/bessProject';

class DxfBuilder {
  private entities: string[] = [];

  line(layer: string, x1: number, y1: number, x2: number, y2: number, color = 7) {
    this.entities.push(
      `0\nLINE\n8\n${layer}\n62\n${color}\n10\n${x1.toFixed(2)}\n20\n${y1.toFixed(2)}\n30\n0.0\n11\n${x2.toFixed(2)}\n21\n${y2.toFixed(2)}\n31\n0.0`
    );
  }

  rect(layer: string, x: number, y: number, w: number, h: number, color = 7) {
    this.line(layer, x, y, x + w, y, color);
    this.line(layer, x + w, y, x + w, y + h, color);
    this.line(layer, x + w, y + h, x, y + h, color);
    this.line(layer, x, y + h, x, y, color);
  }

  circle(layer: string, cx: number, cy: number, r: number, color = 7) {
    this.entities.push(
      `0\nCIRCLE\n8\n${layer}\n62\n${color}\n10\n${cx.toFixed(2)}\n20\n${cy.toFixed(2)}\n30\n0.0\n40\n${r.toFixed(2)}`
    );
  }

  text(layer: string, x: number, y: number, height: number, content: string, color = 7) {
    // Sanitize newlines for DXF TEXT entity
    const safe = content.replace(/[\r\n]+/g, ' ');
    this.entities.push(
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
      ...this.entities,
      '0', 'ENDSEC',
      '0', 'EOF'
    ].join('\n');
  }
}

export function generateHaichiDxf(project: BessProjectState): string {
  const dxf = new DxfBuilder();
  const W = project.siteWidthM * 1000; // mm
  const D = project.siteDepthM * 1000; // mm

  // Helper: convert top-down canvas meters (x, y) to CAD bottom-up mm (x*1000, D - y*1000)
  const toCadY = (yM: number, hM = 0) => D - (yM + hM) * 1000;

  // 1. Site Boundary (Layer: SITE_BOUNDARY, white/black color 7)
  dxf.rect('SITE_BOUNDARY', 0, 0, W, D, 7);

  // 2. Perimeter Fence (Layer: FENCE, gray color 8)
  if (project.showFence) {
    dxf.rect('FENCE', 300, 300, Math.max(1000, W - 600), Math.max(1000, D - 600), 8);
  }

  // 3. Access Gate on South (Y = 0)
  const gateW = project.gateWidthM * 1000;
  dxf.rect('GATE', 1500, -300, gateW, 600, 4);
  dxf.text('TEXT', 1800, -1400, 600, `GATE W=${gateW}mm`, 4);

  // 4. Equipment & Fire Clearance Halos
  const firePadMm = (project.hasFirewall ? 1.0 : 3.0) * 1000;
  const bessItems = project.items.filter(i => i.kind === 'bess');
  const cubicle = project.items.find(i => i.kind === 'cubicle');
  const pcs = project.items.find(i => i.kind === 'pcs');
  const pole = project.items.find(i => i.kind === 'pole');

  for (const item of project.items) {
    const ix = item.x * 1000;
    const iw = item.w * 1000;
    const id = item.d * 1000;
    const iy = toCadY(item.y, item.d);

    if (item.kind === 'bess') {
      // 3m Fire Safety Clearance Zone (Red color 1)
      dxf.rect('FIRE_CLEARANCE_3M', ix - firePadMm, iy - firePadMm, iw + firePadMm * 2, id + firePadMm * 2, 1);
      // Container outline (Blue color 5)
      dxf.rect('BESS_CONTAINER', ix, iy, iw, id, 5);
      dxf.text('TEXT', ix + 400, iy + id / 2 - 200, 450, `${item.label} (${item.w}x${item.d}m)`, 5);
    } else if (item.kind === 'pcs') {
      dxf.rect('PCS_EQUIPMENT', ix, iy, iw, id, 3);
      dxf.text('TEXT', ix + 200, iy + id / 2 - 200, 380, item.label, 3);
    } else if (item.kind === 'cubicle') {
      dxf.rect('SUBSTATION_CUBICLE', ix, iy, iw, id, 2);
      dxf.text('TEXT', ix + 200, iy + id / 2 - 200, 380, `CUBICLE ${recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode)}kVA`, 2);
    } else if (item.kind === 'pole') {
      dxf.circle('UTILITY_POLE', ix + iw / 2, iy + id / 2, 450, 1);
      dxf.text('TEXT', ix + 600, iy + 200, 380, 'PAS POLE', 1);
    }
  }

  // 5. Underground Cable Route (Cyan color 4)
  if (bessItems.length > 0 && cubicle && pole) {
    const b0 = bessItems[0];
    const x1 = (b0.x + b0.w / 2) * 1000;
    const y1 = toCadY(b0.y + b0.d / 2);
    const xCub = (cubicle.x + cubicle.w / 2) * 1000;
    const yCub = toCadY(cubicle.y + cubicle.d / 2);
    const xPole = (pole.x + pole.w / 2) * 1000;
    const yPole = toCadY(pole.y + pole.d / 2);
    if (pcs) {
      const xPcs = (pcs.x + pcs.w / 2) * 1000;
      const yPcs = toCadY(pcs.y + pcs.d / 2);
      dxf.line('CABLE_ROUTE', x1, y1, xPcs, yPcs, 4);
      dxf.line('CABLE_ROUTE', xPcs, yPcs, xCub, yCub, 4);
    } else {
      dxf.line('CABLE_ROUTE', x1, y1, xCub, yCub, 4);
    }
    dxf.line('CABLE_ROUTE', xCub, yCub, xPole, yPole, 4);
  }

  // 6. Dimension Reference Lines & Title Notes
  dxf.line('DIMENSIONS', 0, D + 1800, W, D + 1800, 7);
  dxf.text('DIMENSIONS', W / 2 - 2000, D + 2200, 650, `W = ${W} mm`, 7);
  dxf.line('DIMENSIONS', -1800, 0, -1800, D, 7);
  dxf.text('DIMENSIONS', -4800, D / 2, 650, `D = ${D} mm`, 7);

  dxf.text('TITLE_BLOCK', 0, -3200, 700, `SOLNEXA BESS SITE LAYOUT | ${project.projectName} | ${project.pcsTotalKw}kW / ${project.bessTotalKwh}kWh`, 7);

  return dxf.build();
}

export function generateTansenDxf(project: BessProjectState): string {
  const dxf = new DxfBuilder();
  const trKva = project.trKvaOverride || recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode);
  const epco = EPCO_AREAS[project.epcoArea];
  const hvLabel = project.voltageClass === 'HV_6600' ? '6.6kV' : '66kV';

  // A3 Landscape frame (420 x 297 units = mm)
  dxf.rect('BORDER', 0, 0, 420, 297, 7);
  dxf.rect('BORDER', 5, 5, 410, 287, 7);

  // Utility Busbar (top, y=268)
  dxf.line('GRID_LINE', 25, 268, 280, 268, 7);
  dxf.text('TEXT', 25, 273, 4.5, `${epco.en} ${hvLabel} 3P3W UTILITY GRID`, 7);

  // Main Vertical Incoming Spine (x=140)
  dxf.line('HV_LINE', 140, 268, 140, 245, 7);
  // Demarcation line (red)
  dxf.line('DEMARCATION', 65, 255, 220, 255, 1);
  dxf.text('DEMARCATION', 65, 257, 3.2, 'DEMARCATION POINT (SEKININ BUNKAI-TEN)', 1);

  // PAS / UGS / GIS
  dxf.rect('HV_EQUIPMENT', 131, 233, 18, 12, 7);
  dxf.text('TEXT', 135, 237, 3.5, project.incomingType === 'PAS_GR' ? 'PAS' : project.incomingType === 'UGS' ? 'UGS' : 'GIS', 7);
  dxf.text('TEXT', 153, 237, 3.2, `${project.incomingType} (${hvLabel})`, 7);

  // LA left branch
  dxf.line('HV_LINE', 140, 227, 114, 227, 7);
  dxf.rect('HV_EQUIPMENT', 102, 222, 12, 10, 7);
  dxf.text('TEXT', 105, 225.5, 3, 'LA', 7);

  // VCT / MOF
  dxf.line('HV_LINE', 140, 233, 140, 214, 7);
  dxf.rect('HV_EQUIPMENT', 129, 202, 22, 12, 7);
  dxf.text('TEXT', 134, 206, 3.5, project.voltageClass === 'HV_6600' ? 'VCT' : 'MOF', 7);
  dxf.line('HV_LINE', 151, 208, 166, 208, 7);
  dxf.circle('HV_EQUIPMENT', 172, 208, 6, 7);
  dxf.text('TEXT', 169, 206.5, 3.2, 'Wh', 7);

  // VCB
  dxf.line('HV_LINE', 140, 202, 140, 184, 7);
  dxf.rect('HV_EQUIPMENT', 130, 172, 20, 12, 7);
  dxf.text('TEXT', 134, 176, 3.5, 'VCB', 7);

  // Transformer (2 circles)
  dxf.line('HV_LINE', 140, 172, 140, 158, 7);
  dxf.circle('TRANSFORMER', 140, 150, 8, 5);
  dxf.circle('TRANSFORMER', 140, 139, 8, 5);
  dxf.text('TEXT', 153, 147, 3.5, `MAIN TR ${trKva} kVA (${hvLabel}/${project.secondaryVoltageV}V, %Z=${project.trImpedancePct}%, ${project.trVectorGroup})`, 5);

  // LV Main Busbar (y=114)
  dxf.line('LV_BUS', 140, 131, 140, 114, 7);
  dxf.line('LV_BUS', 35, 114, 260, 114, 5);
  dxf.text('TEXT', 35, 117, 3.2, `AC ${project.secondaryVoltageV}V MAIN BUS`, 5);

  // Parallel PCS & BESS branches
  const branches = Math.min(4, project.pcsUnits);
  const step = 200 / Math.max(1, branches);
  const pcsKwEach = (project.pcsTotalKw / Math.max(1, project.pcsUnits)).toFixed(0);
  const kwhEach = Math.round(project.bessTotalKwh / Math.max(1, project.containerCount));

  for (let i = 0; i < branches; i++) {
    const bx = 55 + i * step + step / 2 - 15;
    dxf.line('LV_BUS', bx, 114, bx, 95, 7);
    dxf.rect('PCS', bx - 12, 78, 24, 17, 4);
    dxf.line('PCS', bx - 12, 78, bx + 12, 95, 4);
    dxf.text('TEXT', bx - 10, 72, 3, `PCS#${i + 1} ${pcsKwEach}kW`, 4);

    dxf.line('DC_LINE', bx, 78, bx, 58, 3);
    dxf.rect('BESS', bx - 15, 38, 30, 20, 3);
    dxf.text('TEXT', bx - 13, 48, 3, `BESS#${i + 1}`, 3);
    dxf.text('TEXT', bx - 13, 42, 2.8, `${kwhEach}kWh`, 3);
  }

  // Relay Table (Right)
  dxf.rect('RELAY_TABLE', 290, 130, 120, 152, 7);
  dxf.text('RELAY_TABLE', 296, 274, 3.8, 'PROTECTION RELAYS (JEAC 9701)', 5);
  const activeRelays = (Object.keys(project.relays) as (keyof typeof project.relays)[]).filter(k => project.relays[k]);
  activeRelays.forEach((k, idx) => {
    dxf.text('RELAY_TABLE', 296, 260 - idx * 13, 3.2, `[OK] ${k}`, 7);
  });

  // Title Block (Bottom-Right)
  dxf.rect('TITLE_BLOCK', 290, 10, 120, 68, 7);
  dxf.text('TITLE_BLOCK', 296, 68, 4.2, 'SINGLE LINE DIAGRAM (SLD)', 5);
  dxf.text('TITLE_BLOCK', 296, 56, 3.2, `PROJECT: ${project.projectName}`, 7);
  dxf.text('TITLE_BLOCK', 296, 44, 3.2, `SPEC: ${project.pcsTotalKw}kW / ${project.bessTotalKwh}kWh / TR ${trKva}kVA`, 7);
  dxf.text('TITLE_BLOCK', 296, 32, 3.0, `EPCO: ${epco.en} (${hvLabel})`, 7);
  dxf.text('TITLE_BLOCK', 296, 20, 2.8, `GENERATED BY SOLNEXA | ${new Date().toISOString().split('T')[0]}`, 8);

  return dxf.build();
}

export function triggerTextFileDownload(content: string, filename: string, mime = 'application/dxf') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
