export type CadToolMode =
  | 'select'
  | 'box_select'    // Drag rectangle to select multiple objects (範囲選択)
  | 'erase'         // 1-click delete OR drag rectangle to erase area (削除・範囲削除)
  | 'pan'
  | 'calibrate'     // 2-point PDF scale calibration (2点縮尺合わせ)
  | 'site_poly'     // Site boundary polygon (敷地境界ポリゴン)
  | 'line'          // Line segment (線分)
  | 'rect'          // Rectangle (矩形)
  | 'circle'        // Circle (円)
  | 'arc'           // 3-point Arc (円弧)
  | 'hatch'         // Hatch polygon (ハッチング)
  | 'leader'        // Leader callout + text (引出線・注記)
  | 'text'          // Free text (文字)
  | 'dimension';    // 2-point dimension/ruler (寸法線)

export type EquipmentCategory =
  | 'bess'          // BESS Container (蓄電池コンテナ)
  | 'pcs'           // PCS / Inverter (パワコン)
  | 'cubicle'       // Cubicle / Transformer (キュービクル・変圧器)
  | 'pole_konai'    // 構内1号柱 (Site Pole #1)
  | 'pole_renkei';  // 希望連系柱 (Desired Utility Interconnection Pole)

export interface Point2D {
  x: number; // world meters (origin 0,0 at top-left of canvas world)
  y: number; // world meters
}

export interface CadEquipmentItem {
  id: string;
  category: EquipmentCategory;
  label: string;
  sublabel?: string;
  x: number;        // center X in meters
  y: number;        // center Y in meters
  w: number;        // width in meters
  d: number;        // depth in meters
  angleDeg: number; // free rotation angle in degrees
  kwh?: number;
  kw?: number;
}

export type HatchPatternType = 'diagonal_red' | 'diagonal_gray' | 'cross_blue' | 'dots_concrete';

export type CadPrimitive =
  | { id: string; type: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; dashed?: boolean; width?: number }
  | { id: string; type: 'rect'; x: number; y: number; w: number; h: number; color: string; dashed?: boolean; width?: number }
  | { id: string; type: 'circle'; cx: number; cy: number; r: number; color: string; dashed?: boolean; width?: number }
  | { id: string; type: 'arc'; p1: Point2D; p2: Point2D; p3: Point2D; color: string; width?: number }
  | { id: string; type: 'hatch'; points: Point2D[]; pattern: HatchPatternType; label?: string; width?: number }
  | { id: string; type: 'leader'; target: Point2D; elbow: Point2D; text: string; color: string; width?: number; fontSizeM?: number }
  | { id: string; type: 'text'; x: number; y: number; text: string; fontSizeM: number; color: string }
  | { id: string; type: 'dimension'; p1: Point2D; p2: Point2D; color: string; width?: number; fontSizeM?: number };

export interface CadLineStyles {
  boundaryColor: string;     // Default '#dc2626' (Red 敷地境界線)
  boundaryWidth: number;     // Stroke width px (1.0 - 6.0)
  fenceEnabled: boolean;     // Show inner フェンス line
  fenceInsetM: number;       // Offset inward from 境界線 in meters (default 0.5m)
  fenceColor: string;        // Default '#15803d'
  fenceWidth: number;        // Stroke width px (1.0 - 4.5)
  equipmentStrokeWidth: number; // Equipment outline width px (1.0 - 4.5)
  dimColor: string;          // Default '#047857'
  dimWidth: number;          // Default 1.8
  textColor: string;         // Default '#0f172a'
  textSizeM: number;         // Default 0.9
  drawWidth: number;         // Active line/shape drawing width (default 2.0)
}

export const DEFAULT_CAD_LINE_STYLES: CadLineStyles = {
  boundaryColor: '#dc2626',
  boundaryWidth: 2.8,
  fenceEnabled: true,
  fenceInsetM: 0.5,
  fenceColor: '#15803d',
  fenceWidth: 1.8,
  equipmentStrokeWidth: 2.0,
  dimColor: '#047857',
  dimWidth: 1.8,
  textColor: '#0f172a',
  textSizeM: 0.9,
  drawWidth: 2.0
};

export type SatelliteMapLayer = 'gsi_photo' | 'esri_hd' | 'hybrid' | 'gsi_pale';

export interface MapGeoBounds {
  northLat: number;
  southLat: number;
  westLon: number;
  eastLon: number;
}

export interface UnderlayLayer {
  kind: 'none' | 'pdf_image' | 'satellite_map';
  name: string;
  imageUrl: string;
  imageWidthPx: number;
  imageHeightPx: number;
  // Physical world size of the underlay image in meters (for both pdf_image & captured satellite_map)
  worldWidthM: number;
  worldHeightM: number;
  offsetX: number; // meters
  offsetY: number; // meters
  opacity: number; // 0.1 to 1.0
  locked: boolean;
  // Geo metadata for editable captured map region (1:1 true Web Mercator scale)
  lat?: number;
  lon?: number;
  mapZoom?: number;
  mapLayer?: SatelliteMapLayer;
  anchorX?: number;   // fixed world X (m) corresponding to (anchorLat, anchorLon)
  anchorY?: number;   // fixed world Y (m) corresponding to (anchorLat, anchorLon)
  anchorLat?: number; // fixed reference lat so re-selecting map region keeps drawings aligned!
  anchorLon?: number; // fixed reference lon
  regionBounds?: MapGeoBounds;
}

export interface AiLayoutSpec {
  bessCount: number;
  bessW: number;
  bessD: number;
  bessKwhEach: number;
  pcsW: number;
  pcsD: number;
  includePcs: boolean;
  cubicleW: number;
  cubicleD: number;
  boundaryClearanceM: number; // 3.0m standard or 1.0m with firewall
  interGapM: number;          // 3.0m standard or 1.5m with firewall
  hasFirewall: boolean;
}

export interface HaichiCadDocument {
  underlay: UnderlayLayer;
  sitePolygon: Point2D[]; // Closed polygon in meters (境界線)
  equipment: CadEquipmentItem[];
  primitives: CadPrimitive[];
  aiSpec: AiLayoutSpec;
  styles?: CadLineStyles;
}
