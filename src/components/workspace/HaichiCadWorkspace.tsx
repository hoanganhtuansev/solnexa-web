import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  MousePointer2,
  Hand,
  Ruler,
  Pentagon,
  Minus,
  Square,
  Circle,
  Spline,
  Hash,
  MessageSquarePlus,
  Type,
  Scaling,
  Upload,
  MapPin,
  Sparkles,
  RotateCw,
  Undo2,
  Redo2,
  Download,
  Printer,
  Trash2,
  Copy,
  ZoomIn,
  ZoomOut,
  Maximize2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  X,
  SlidersHorizontal,
  Plus,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  FileText,
  Search,
  Layers,
  Globe
} from 'lucide-react';
import {
  BessProjectState,
  EPCO_AREAS,
  EpcoAreaId,
  recommendTrKva
} from '../../types/bessProject';
import {
  AiLayoutSpec,
  CadEquipmentItem,
  CadLineStyles,
  CadPrimitive,
  CadToolMode,
  DEFAULT_CAD_LINE_STYLES,
  EquipmentCategory,
  HaichiCadDocument,
  HatchPatternType,
  Point2D,
  SatelliteMapLayer
} from '../../types/cadTypes';
import {
  JapanAddressResult,
  build3PointArcSvgPath,
  computeEquipmentLiveDistances,
  computeVisibleMapTiles,
  getEquipmentCorners,
  getRotatedHalfExtents,
  insetPolygon,
  minBoxClearanceToPolygon,
  minGapBetweenBoxes,
  polygonAreaM2,
  runAiPolygonAutoLayout,
  searchJapanAddress,
  worldToLatLon
} from '../../utils/cadGeometry';
import { renderUnderlayFileToImage } from '../../utils/pdfUnderlay';
import { exportFullHaichiCadDxf } from '../../utils/cadDxfExport';

interface HaichiCadWorkspaceProps {
  project: BessProjectState;
  onUpdateProject: (next: BessProjectState) => void;
  onLoadPreset: (preset: 'hv_2mw' | 'ehv_10mw' | 'fip_kyushu') => void;
  onRequestDesignQuote?: () => void;
  lang: 'JP' | 'EN';
}

const WORLD_PX_PER_M = 20; // 1 meter = 20 SVG units at zoom 1.0

function buildInitialCadDocument(project: BessProjectState): HaichiCadDocument {
  if (project.cadDoc && project.cadDoc.sitePolygon && project.cadDoc.sitePolygon.length >= 3) {
    return project.cadDoc;
  }
  const w = project.siteWidthM || 40;
  const d = project.siteDepthM || 20;
  const ox = 10;
  const oy = 10;
  const sitePolygon: Point2D[] = [
    { x: ox, y: oy },
    { x: ox + w, y: oy },
    { x: ox + w, y: oy + d },
    { x: ox, y: oy + d }
  ];

  const aiSpec: AiLayoutSpec = {
    bessCount: project.containerCount || 4,
    bessW: project.containerKind === 'ft40' ? 12.19 : project.containerKind === 'cubicle' ? 2.5 : 6.06,
    bessD: project.containerKind === 'cubicle' ? 1.8 : 2.44,
    bessKwhEach: project.containerKind === 'ft40' ? 5000 : project.containerKind === 'cubicle' ? 500 : 2036,
    pcsW: 3.6,
    pcsD: 2.2,
    includePcs: project.separatePcsSkid ?? true,
    cubicleW: 4.2,
    cubicleD: 2.5,
    boundaryClearanceM: project.hasFirewall ? 1.0 : 3.0,
    interGapM: project.hasFirewall ? 1.5 : 3.0,
    hasFirewall: project.hasFirewall ?? false
  };

  const trKva = project.trKvaOverride ?? recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode);
  const auto = runAiPolygonAutoLayout(sitePolygon, aiSpec, project.pcsTotalKw, trKva);

  return {
    underlay: {
      kind: 'none',
      name: '',
      imageUrl: '',
      imageWidthPx: 0,
      imageHeightPx: 0,
      worldWidthM: 60,
      worldHeightM: 40,
      offsetX: 0,
      offsetY: 0,
      opacity: 0.72,
      locked: true
    },
    sitePolygon,
    equipment: auto.equipment,
    primitives: [
      {
        id: 'prim-leader-init',
        type: 'leader',
        target: { x: ox + w - 2.2, y: oy + d - 1.2 },
        elbow: { x: ox + w + 3.2, y: oy + d - 3.8 },
        text: '構内1号柱(PAS・責任分界点)',
        color: '#b91c1c',
        width: 1.6,
        fontSizeM: 0.75
      }
    ],
    aiSpec,
    styles: { ...DEFAULT_CAD_LINE_STYLES }
  };
}

const CAD_COLOR_SWATCHES = [
  '#0f172a', // Black / Ink
  '#dc2626', // Red (境界線 / 消防)
  '#2563eb', // Blue (BESS / 寸法)
  '#047857', // Green (フェンス / 寸法)
  '#d97706', // Amber / Orange
  '#7c3aed', // Purple (電力柱)
  '#ffffff', // White (航空写真上で見やすい)
  '#64748b'  // Gray
];

function parseCoordsInput(raw: string): { lat: number; lon: number } | null {
  const cleaned = raw.trim();
  // Match Google Maps @lat,lon or ?q=lat,lon or plain "lat, lon"
  const atMatch = cleaned.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return { lat: parseFloat(atMatch[1]), lon: parseFloat(atMatch[2]) };
  }
  const qMatch = cleaned.match(/[?&](?:q|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (qMatch) {
    return { lat: parseFloat(qMatch[1]), lon: parseFloat(qMatch[2]) };
  }
  const plain = cleaned.match(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/);
  if (plain) {
    const lat = parseFloat(plain[1]);
    const lon = parseFloat(plain[2]);
    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return { lat, lon };
    }
  }
  return null;
}

const JAPAN_SAMPLE_SITES = [
  { label: '千葉市 若葉区 (東京PG)', lat: 35.6125, lon: 140.1852 },
  { label: '福島県 相馬市 (東北NW)', lat: 37.7967, lon: 140.9206 },
  { label: '熊本県 菊陽町 (九州送配電)', lat: 32.8636, lon: 130.8421 },
  { label: '北海道 帯広郊外 (北海道NW)', lat: 42.9239, lon: 143.1961 }
];

const EQUIP_PRESETS: Record<
  EquipmentCategory,
  { label: string; sublabel: string; w: number; d: number; kwh?: number }
> = {
  bess: { label: 'BESS', sublabel: '2036kWh', w: 6.06, d: 2.44, kwh: 2036 },
  pcs: { label: 'PCS', sublabel: '1990kW', w: 3.6, d: 2.2 },
  cubicle: { label: 'キュービクル/変圧器', sublabel: '2500kVA', w: 4.2, d: 2.5 },
  pole_konai: { label: '構内1号柱', sublabel: 'PAS/責任分界点', w: 1.2, d: 1.2 },
  pole_renkei: { label: '希望連系柱', sublabel: '電力柱(既設)', w: 1.2, d: 1.2 }
};

export const HaichiCadWorkspace: React.FC<HaichiCadWorkspaceProps> = ({
  project,
  onUpdateProject,
  onLoadPreset,
  onRequestDesignQuote,
  lang
}) => {
  const isEn = lang === 'EN';

  // Core CAD Document State + History Stack for Undo/Redo
  const [doc, setDoc] = useState<HaichiCadDocument>(() => buildInitialCadDocument(project));
  const [past, setPast] = useState<HaichiCadDocument[]>([]);
  const [future, setFuture] = useState<HaichiCadDocument[]>([]);
  const lastProjectIdRef = useRef<string>(project.id);

  // Reload CAD doc when switching saved projects or presets
  useEffect(() => {
    if (project.id !== lastProjectIdRef.current) {
      lastProjectIdRef.current = project.id;
      setDoc(buildInitialCadDocument(project));
      setPast([]);
      setFuture([]);
    }
  }, [project]);

  const commitDoc = useCallback(
    (updater: (prev: HaichiCadDocument) => HaichiCadDocument, syncCapacity = false) => {
      setDoc(prev => {
        const next = updater(prev);
        setPast(p => [...p.slice(-29), prev]);
        setFuture([]);

        // Sync CAD doc & optionally BESS summary back to parent project state
        const bessItems = next.equipment.filter(e => e.category === 'bess');
        const totalKwh = bessItems.reduce((acc, e) => acc + (e.kwh || next.aiSpec.bessKwhEach), 0);
        const xs = next.sitePolygon.map(pt => pt.x);
        const ys = next.sitePolygon.map(pt => pt.y);
        const bboxW = xs.length >= 3 ? Number((Math.max(...xs) - Math.min(...xs)).toFixed(1)) : project.siteWidthM;
        const bboxD = ys.length >= 3 ? Number((Math.max(...ys) - Math.min(...ys)).toFixed(1)) : project.siteDepthM;

        onUpdateProject({
          ...project,
          siteWidthM: bboxW > 2 ? bboxW : project.siteWidthM,
          siteDepthM: bboxD > 2 ? bboxD : project.siteDepthM,
          containerCount: syncCapacity && bessItems.length > 0 ? bessItems.length : project.containerCount,
          bessTotalKwh: syncCapacity && totalKwh > 0 ? Math.round(totalKwh) : project.bessTotalKwh,
          hasFirewall: next.aiSpec.hasFirewall,
          boundarySetbackM: next.aiSpec.boundaryClearanceM,
          interContainerGapM: next.aiSpec.interGapM,
          cadDoc: next
        });
        return next;
      });
    },
    [onUpdateProject, project]
  );

  const handleUndo = useCallback(() => {
    setPast(prevPast => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setDoc(curr => {
        setFuture(f => [curr, ...f.slice(0, 29)]);
        return previous;
      });
      return prevPast.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture(prevFuture => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setDoc(curr => {
        setPast(p => [...p.slice(-29), curr]);
        return next;
      });
      return prevFuture.slice(1);
    });
  }, []);

  // Tool & Canvas Viewport State
  const [tool, setTool] = useState<CadToolMode>('select');
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<Point2D>({ x: 30, y: 20 }); // SVG pan offset
  const [snapStepM, setSnapStepM] = useState<number>(0); // Default OFF for smooth free-form map & CAD work
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showFireZones, setShowFireZones] = useState<boolean>(true);
  const [showUnderlay, setShowUnderlay] = useState<boolean>(true);
  const [activeHatchPattern, setActiveHatchPattern] = useState<HatchPatternType>('diagonal_red');
  const [activeStrokeColor, setActiveStrokeColor] = useState<string>('#0f172a');
  const [activeStrokeWidth, setActiveStrokeWidth] = useState<number>(2.0);
  const [activeFontSizeM, setActiveFontSizeM] = useState<number>(0.9);

  // Precision spacing panel controls (when an equipment item is selected)
  const [spacingTargetKind, setSpacingTargetKind] = useState<'boundary' | 'fence'>('boundary');
  const [spacingBoundDistM, setSpacingBoundDistM] = useState<string>('3.0');
  const [spacingRefEquipId, setSpacingRefEquipId] = useState<string>('');
  const [spacingEquipDistM, setSpacingEquipDistM] = useState<string>('3.0');

  // AutoCAD-style Plot Window (Print Frame) Selector State
  const [printMode, setPrintMode] = useState<null | {
    format: 'pdf' | 'png';
    paper: 'A3_landscape' | 'A4_landscape' | 'free';
    frame: { x: number; y: number; w: number; h: number };
  }>(null);
  const [isExportingPrint, setIsExportingPrint] = useState<boolean>(false);

  // Selection & Drawing Buffers
  const [selectedEquipId, setSelectedEquipId] = useState<string | null>(null);
  const [selectedPrimId, setSelectedPrimId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [cursorWorld, setCursorWorld] = useState<Point2D>({ x: 0, y: 0 });

  // Interactive Dragging Refs
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragSnapshotRef = useRef<HaichiCadDocument | null>(null);
  const dragMovedRef = useRef<boolean>(false);
  const dragModeRef = useRef<
    | null
    | { kind: 'pan'; startClientX: number; startClientY: number; origPan: Point2D }
    | { kind: 'equip'; id: string; startWorld: Point2D; origX: number; origY: number }
    | { kind: 'vertex'; index: number }
    | { kind: 'underlay'; startWorld: Point2D; origOffX: number; origOffY: number }
    | { kind: 'print_draw'; startWorld: Point2D }
    | { kind: 'print_move'; startWorld: Point2D; origFrame: { x: number; y: number; w: number; h: number } }
  >(null);

  // Modals / Popovers / Context Menu State
  const [contextMenu, setContextMenu] = useState<{
    screenX: number;
    screenY: number;
    worldPt: Point2D;
    equipId?: string;
    primId?: string;
  } | null>(null);

  const [calibrateModal, setCalibrateModal] = useState<{ p1: Point2D; p2: Point2D; measuredM: number } | null>(null);
  const [calibrateInputM, setCalibrateInputM] = useState<string>('25.0');

  const [textModal, setTextModal] = useState<
    | null
    | { mode: 'text'; pt: Point2D; value: string }
    | { mode: 'leader'; target: Point2D; elbow: Point2D; value: string }
    | { mode: 'edit_prim'; primId: string; value: string }
  >(null);

  const [isMapModalOpen, setIsMapModalOpen] = useState<boolean>(false);
  const [mapCoordsInput, setMapCoordsInput] = useState<string>('35.6125, 140.1852');
  const [addressQuery, setAddressQuery] = useState<string>('');
  const [addressResults, setAddressResults] = useState<JapanAddressResult[]>([]);
  const [isSearchingAddress, setIsSearchingAddress] = useState<boolean>(false);
  const [selectedMapLayer, setSelectedMapLayer] = useState<SatelliteMapLayer>('hybrid');
  const [initialViewSpanM, setInitialViewSpanM] = useState<number>(160);
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 1000, h: 680 });
  const [isLoadingUnderlay, setIsLoadingUnderlay] = useState<boolean>(false);
  const [underlayError, setUnderlayError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(true);

  // Track SVG viewport size so Infinite Live-Tile Map always covers 100% of screen
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const updateSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSvgSize({ w: r.width, h: r.height });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute Infinite Live-Tile Web Mercator Map tiles for current viewport (auto LOD Z12-Z19!)
  const liveMapState = useMemo(() => {
    if (
      !showUnderlay ||
      doc.underlay.kind !== 'satellite_map' ||
      typeof doc.underlay.lat !== 'number' ||
      typeof doc.underlay.lon !== 'number'
    ) {
      return null;
    }
    const anchorX = doc.underlay.anchorX ?? 30;
    const anchorY = doc.underlay.anchorY ?? 20;
    const layer: SatelliteMapLayer = doc.underlay.mapLayer || 'hybrid';
    const pxPerM = WORLD_PX_PER_M * zoom;
    const viewMinX = -pan.x / pxPerM;
    const viewMaxX = (svgSize.w - pan.x) / pxPerM;
    const viewMinY = -pan.y / pxPerM;
    const viewMaxY = (svgSize.h - pan.y) / pxPerM;

    const computed = computeVisibleMapTiles({
      originLat: doc.underlay.lat,
      originLon: doc.underlay.lon,
      anchorX,
      anchorY,
      layer,
      viewMinX,
      viewMaxX,
      viewMinY,
      viewMaxY,
      screenPxPerMeter: pxPerM
    });

    return {
      ...computed,
      anchorX,
      anchorY,
      layer,
      viewWidthM: Math.round(viewMaxX - viewMinX)
    };
  }, [doc.underlay, pan, showUnderlay, svgSize, zoom]);

  const cursorGeo = useMemo(() => {
    if (!liveMapState || typeof doc.underlay.lat !== 'number' || typeof doc.underlay.lon !== 'number') return null;
    return worldToLatLon(cursorWorld, doc.underlay.lat, doc.underlay.lon, liveMapState.anchorX, liveMapState.anchorY);
  }, [cursorWorld, doc.underlay.lat, doc.underlay.lon, liveMapState]);

  const flashToast = useCallback((msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(prev => (prev === msg ? null : prev)), 3200);
  }, []);

  // Coordinate conversions
  const worldToSvg = useCallback((p: Point2D): Point2D => ({
    x: p.x * WORLD_PX_PER_M,
    y: p.y * WORLD_PX_PER_M
  }), []);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number, applySnap = true): Point2D => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const sx = (clientX - rect.left - pan.x) / zoom;
      const sy = (clientY - rect.top - pan.y) / zoom;
      let wx = sx / WORLD_PX_PER_M;
      let wy = sy / WORLD_PX_PER_M;
      if (applySnap && snapStepM > 0) {
        wx = Math.round(wx / snapStepM) * snapStepM;
        wy = Math.round(wy / snapStepM) * snapStepM;
      }
      return { x: Number(wx.toFixed(2)), y: Number(wy.toFixed(2)) };
    },
    [pan, zoom, snapStepM]
  );

  const styles: CadLineStyles = useMemo(
    () => ({ ...DEFAULT_CAD_LINE_STYLES, ...(doc.styles || {}) }),
    [doc.styles]
  );

  const updateStyles = useCallback(
    (patch: Partial<CadLineStyles>) => {
      commitDoc(prev => ({
        ...prev,
        styles: { ...DEFAULT_CAD_LINE_STYLES, ...(prev.styles || {}), ...patch }
      }));
    },
    [commitDoc]
  );

  const fencePolygon = useMemo(() => {
    if (!styles.fenceEnabled || styles.fenceInsetM <= 0.01 || doc.sitePolygon.length < 3) return [];
    return insetPolygon(doc.sitePolygon, styles.fenceInsetM);
  }, [doc.sitePolygon, styles.fenceEnabled, styles.fenceInsetM]);

  // Live smart distance guides whenever an equipment item is selected (including during drag!)
  const liveGuides = useMemo(() => {
    if (!selectedEquipId) return null;
    const target = doc.equipment.find(e => e.id === selectedEquipId);
    if (!target) return null;
    return computeEquipmentLiveDistances(target, doc.equipment, doc.sitePolygon, fencePolygon);
  }, [doc.equipment, doc.sitePolygon, fencePolygon, selectedEquipId]);

  // Exact precision spacing: move selected equipment to exact distance from 境界線 or フェンス
  const alignEquipmentToPerimeter = useCallback(
    (equipId: string, side: 'top' | 'bottom' | 'left' | 'right', targetKind: 'boundary' | 'fence', distM: number) => {
      const poly = targetKind === 'fence' && fencePolygon.length >= 3 ? fencePolygon : doc.sitePolygon;
      const item = doc.equipment.find(e => e.id === equipId);
      if (!item || poly.length < 3 || !Number.isFinite(distM)) return;

      const xs = poly.map(p => p.x);
      const ys = poly.map(p => p.y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const { hx, hy } = getRotatedHalfExtents(item);

      let nx = item.x;
      let ny = item.y;
      if (side === 'top') ny = minY + distM + hy;
      else if (side === 'bottom') ny = maxY - distM - hy;
      else if (side === 'left') nx = minX + distM + hx;
      else if (side === 'right') nx = maxX - distM - hx;

      commitDoc(prev => ({
        ...prev,
        equipment: prev.equipment.map(e =>
          e.id === equipId ? { ...e, x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) } : e
        )
      }));
      flashToast(`${item.label} を ${targetKind === 'fence' ? 'フェンス' : '境界線'} から ${distM.toFixed(2)}m に配置しました`);
    },
    [commitDoc, doc.equipment, doc.sitePolygon, fencePolygon, flashToast]
  );

  // Exact precision spacing: move selected equipment to exact edge-to-edge gap from another equipment item
  const alignEquipmentToOther = useCallback(
    (equipId: string, refId: string, dir: 'left' | 'right' | 'top' | 'bottom', gapM: number) => {
      const item = doc.equipment.find(e => e.id === equipId);
      const ref = doc.equipment.find(e => e.id === refId);
      if (!item || !ref || !Number.isFinite(gapM)) return;

      const iExt = getRotatedHalfExtents(item);
      const rExt = getRotatedHalfExtents(ref);

      let nx = ref.x;
      let ny = ref.y;
      if (dir === 'right') {
        nx = ref.x + rExt.hx + gapM + iExt.hx;
        ny = ref.y;
      } else if (dir === 'left') {
        nx = ref.x - rExt.hx - gapM - iExt.hx;
        ny = ref.y;
      } else if (dir === 'bottom') {
        nx = ref.x;
        ny = ref.y + rExt.hy + gapM + iExt.hy;
      } else if (dir === 'top') {
        nx = ref.x;
        ny = ref.y - rExt.hy - gapM - iExt.hy;
      }

      commitDoc(prev => ({
        ...prev,
        equipment: prev.equipment.map(e =>
          e.id === equipId ? { ...e, x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) } : e
        )
      }));
      flashToast(`${item.label} を ${ref.label} から ${gapM.toFixed(2)}m 離して配置しました`);
    },
    [commitDoc, doc.equipment, flashToast]
  );

  // Fire safety & polygon clearance live evaluation
  const evaluation = useMemo(() => {
    const areaM2 = polygonAreaM2(doc.sitePolygon);
    const tsubo = areaM2 / 3.305785;
    const bessList = doc.equipment.filter(e => e.category === 'bess');
    const reqBound = doc.aiSpec.boundaryClearanceM;
    const reqGap = doc.aiSpec.interGapM;

    const violatingIds = new Set<string>();
    let minBoundaryM = Infinity;
    let minInterM = Infinity;

    for (const b of bessList) {
      const bc = minBoxClearanceToPolygon(b, doc.sitePolygon);
      if (bc < minBoundaryM) minBoundaryM = bc;
      if (bc < reqBound - 0.05) violatingIds.add(b.id);
    }
    for (let i = 0; i < bessList.length; i++) {
      for (let j = i + 1; j < bessList.length; j++) {
        const g = minGapBetweenBoxes(bessList[i], bessList[j]);
        if (g < minInterM) minInterM = g;
        if (g < reqGap - 0.05) {
          violatingIds.add(bessList[i].id);
          violatingIds.add(bessList[j].id);
        }
      }
    }

    const totalKwh = bessList.reduce((acc, b) => acc + (b.kwh || doc.aiSpec.bessKwhEach), 0);
    const hasKonaiPole = doc.equipment.some(e => e.category === 'pole_konai');
    const hasRenkeiPole = doc.equipment.some(e => e.category === 'pole_renkei');
    const firePass = bessList.length > 0 && violatingIds.size === 0;

    return {
      areaM2,
      tsubo,
      bessCount: bessList.length,
      totalKwh,
      minBoundaryM: Number.isFinite(minBoundaryM) ? minBoundaryM : 0,
      minInterM: Number.isFinite(minInterM) ? minInterM : reqGap,
      violatingIds,
      firePass,
      hasKonaiPole,
      hasRenkeiPole
    };
  }, [doc]);

  // Fit viewport to given points (or current Site Polygon / Underlay)
  const fitToPoints = useCallback((pts: Point2D[], padM = 6) => {
    const svg = svgRef.current;
    if (!svg || pts.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const minX = Math.min(...xs) - padM;
    const maxX = Math.max(...xs) + padM;
    const minY = Math.min(...ys) - padM;
    const maxY = Math.max(...ys) + padM;
    const contentW = Math.max(10, maxX - minX) * WORLD_PX_PER_M;
    const contentH = Math.max(10, maxY - minY) * WORLD_PX_PER_M;
    const nextZoom = Math.min(4.0, Math.max(0.05, Math.min((rect.width - 40) / contentW, (rect.height - 40) / contentH)));
    const nextPanX = (rect.width - contentW * nextZoom) / 2 - minX * WORLD_PX_PER_M * nextZoom;
    const nextPanY = (rect.height - contentH * nextZoom) / 2 - minY * WORLD_PX_PER_M * nextZoom;
    setZoom(Number(nextZoom.toFixed(3)));
    setPan({ x: nextPanX, y: nextPanY });
  }, []);

  // Zoom smoothly to show a target horizontal span in meters centered on (cx, cy)
  const zoomToSpanAt = useCallback((cx: number, cy: number, spanWidthM: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const nextZoom = Math.min(6.0, Math.max(0.05, rect.width / Math.max(15, spanWidthM * WORLD_PX_PER_M)));
    setZoom(Number(nextZoom.toFixed(3)));
    setPan({
      x: rect.width / 2 - cx * WORLD_PX_PER_M * nextZoom,
      y: rect.height / 2 - cy * WORLD_PX_PER_M * nextZoom
    });
  }, []);

  const handleFitView = useCallback(() => {
    if (doc.sitePolygon.length >= 3) {
      fitToPoints(doc.sitePolygon);
    } else if (doc.underlay.kind === 'satellite_map') {
      zoomToSpanAt(doc.underlay.anchorX ?? 30, doc.underlay.anchorY ?? 20, 180);
    } else if (doc.underlay.kind === 'pdf_image') {
      fitToPoints([
        { x: doc.underlay.offsetX, y: doc.underlay.offsetY },
        { x: doc.underlay.offsetX + doc.underlay.worldWidthM, y: doc.underlay.offsetY + doc.underlay.worldHeightM }
      ]);
    }
  }, [doc.sitePolygon, doc.underlay, fitToPoints, zoomToSpanAt]);

  useEffect(() => {
    const t = setTimeout(() => handleFitView(), 80);
    return () => clearTimeout(t);
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Equipment Helpers
  const addEquipmentAt = useCallback(
    (category: EquipmentCategory, pt: Point2D) => {
      const preset = EQUIP_PRESETS[category];
      const existingCount = doc.equipment.filter(e => e.category === category).length;
      const newItem: CadEquipmentItem = {
        id: `${category}-${Date.now()}`,
        category,
        label:
          category === 'bess'
            ? `BESS-${existingCount + 1}`
            : category === 'pcs'
            ? `PCS-${existingCount + 1}`
            : preset.label,
        sublabel:
          category === 'bess'
            ? `${doc.aiSpec.bessKwhEach}kWh`
            : category === 'pcs'
            ? `${project.pcsTotalKw}kW`
            : preset.sublabel,
        x: pt.x,
        y: pt.y,
        w: category === 'bess' ? doc.aiSpec.bessW : category === 'pcs' ? doc.aiSpec.pcsW : category === 'cubicle' ? doc.aiSpec.cubicleW : preset.w,
        d: category === 'bess' ? doc.aiSpec.bessD : category === 'pcs' ? doc.aiSpec.pcsD : category === 'cubicle' ? doc.aiSpec.cubicleD : preset.d,
        angleDeg: 0,
        kwh: category === 'bess' ? doc.aiSpec.bessKwhEach : undefined
      };
      commitDoc(prev => ({ ...prev, equipment: [...prev.equipment, newItem] }), category === 'bess');
      setSelectedEquipId(newItem.id);
      setSelectedPrimId(null);
      setTool('select');
    },
    [commitDoc, doc.aiSpec, doc.equipment, project.pcsTotalKw]
  );

  const rotateSelectedEquip = useCallback(
    (id: string, deltaDeg = 90) => {
      commitDoc(prev => ({
        ...prev,
        equipment: prev.equipment.map(e =>
          e.id === id ? { ...e, angleDeg: Number(((e.angleDeg + deltaDeg) % 360).toFixed(1)) } : e
        )
      }));
    },
    [commitDoc]
  );

  const duplicateEquip = useCallback(
    (id: string) => {
      const src = doc.equipment.find(e => e.id === id);
      if (!src) return;
      const dup: CadEquipmentItem = {
        ...src,
        id: `${src.category}-${Date.now()}`,
        label: `${src.label}-copy`,
        x: Number((src.x + 2.0).toFixed(2)),
        y: Number((src.y + 2.0).toFixed(2))
      };
      commitDoc(prev => ({ ...prev, equipment: [...prev.equipment, dup] }), src.category === 'bess');
      setSelectedEquipId(dup.id);
    },
    [commitDoc, doc.equipment]
  );

  const deleteSelection = useCallback(
    (equipId?: string | null, primId?: string | null) => {
      const eId = equipId ?? selectedEquipId;
      const pId = primId ?? selectedPrimId;
      if (eId) {
        commitDoc(prev => ({ ...prev, equipment: prev.equipment.filter(e => e.id !== eId) }), true);
        setSelectedEquipId(null);
      } else if (pId) {
        commitDoc(prev => ({ ...prev, primitives: prev.primitives.filter(p => p.id !== pId) }));
        setSelectedPrimId(null);
      }
    },
    [commitDoc, selectedEquipId, selectedPrimId]
  );

  // AI Auto-Layout Execution
  const handleRunAiLayout = useCallback(
    (overrideSpec?: AiLayoutSpec) => {
      const activeSpec = overrideSpec || doc.aiSpec;
      if (doc.sitePolygon.length < 3) {
        flashToast('先に「敷地境界」ポリゴンを描画してください');
        return;
      }
      const trKva = project.trKvaOverride ?? recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode);
      const res = runAiPolygonAutoLayout(doc.sitePolygon, activeSpec, project.pcsTotalKw, trKva);
      commitDoc(
        prev => ({
          ...prev,
          aiSpec: activeSpec,
          equipment: res.equipment
        }),
        true
      );
      setSelectedEquipId(null);
      flashToast(
        res.placedBessCount < activeSpec.bessCount
          ? `AI自動配置完了: ${res.placedBessCount}/${activeSpec.bessCount}台配置（敷地または離隔3m制約あり）`
          : `AI自動配置完了: BESS ${res.placedBessCount}台 + 受変電 + 構内1号柱・希望連系柱を自動配置しました`
      );
    },
    [commitDoc, doc.aiSpec, doc.sitePolygon, flashToast, project]
  );

  // Close polygon or hatch helper
  const finishPolygonDraft = useCallback(() => {
    if (draftPoints.length < 3) {
      setDraftPoints([]);
      return;
    }
    if (tool === 'site_poly') {
      commitDoc(prev => ({ ...prev, sitePolygon: draftPoints }));
      setDraftPoints([]);
      setTool('select');
      flashToast(`敷地境界を更新しました（面積 ${polygonAreaM2(draftPoints).toFixed(1)}㎡）`);
    } else if (tool === 'hatch') {
      const prim: CadPrimitive = {
        id: `hatch-${Date.now()}`,
        type: 'hatch',
        points: draftPoints,
        pattern: activeHatchPattern,
        label: 'ハッチ領域'
      };
      commitDoc(prev => ({ ...prev, primitives: [...prev.primitives, prim] }));
      setDraftPoints([]);
      setSelectedPrimId(prim.id);
      setTool('select');
    }
  }, [activeHatchPattern, commitDoc, draftPoints, flashToast, tool]);

  // Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        setPrintMode(null);
        setDraftPoints([]);
        setContextMenu(null);
        setTool('select');
      } else if (e.key === 'Enter' && (tool === 'site_poly' || tool === 'hatch') && draftPoints.length >= 3) {
        e.preventDefault();
        finishPolygonDraft();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedEquipId || selectedPrimId)) {
        e.preventDefault();
        deleteSelection();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if (e.key.toLowerCase() === 'r' && selectedEquipId) {
        e.preventDefault();
        rotateSelectedEquip(selectedEquipId, 90);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteSelection, draftPoints.length, finishPolygonDraft, handleRedo, handleUndo, rotateSelectedEquip, selectedEquipId, selectedPrimId, tool]);

  // Upload PDF 公図 / Image Underlay
  const handleUploadUnderlay = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsLoadingUnderlay(true);
    setUnderlayError(null);
    try {
      const rendered = await renderUnderlayFileToImage(file);
      const aspect = rendered.imageHeightPx / Math.max(1, rendered.imageWidthPx);
      const initialW = 60;
      const initialH = Number((initialW * aspect).toFixed(2));
      commitDoc(prev => ({
        ...prev,
        underlay: {
          kind: 'pdf_image',
          name: file.name,
          imageUrl: rendered.imageUrl,
          imageWidthPx: rendered.imageWidthPx,
          imageHeightPx: rendered.imageHeightPx,
          worldWidthM: initialW,
          worldHeightM: initialH,
          offsetX: 0,
          offsetY: 0,
          opacity: 0.78,
          locked: true
        }
      }));
      setShowUnderlay(true);
      setTool('calibrate');
      setDraftPoints([]);
      flashToast('公図/図面を読込完了！次は図面上の2点をクリックして実寸法(m)で縮尺を合わせてください');
    } catch (err: any) {
      setUnderlayError(err?.message || 'PDF/画像の読込に失敗しました');
    } finally {
      setIsLoadingUnderlay(false);
      e.target.value = '';
    }
  };

  // Japan GSI Address Search (国土地理院 住所検索)
  const handleSearchAddress = async () => {
    if (!addressQuery.trim()) return;
    setIsSearchingAddress(true);
    setUnderlayError(null);
    try {
      const results = await searchJapanAddress(addressQuery);
      setAddressResults(results);
      if (results.length === 0) {
        setUnderlayError('該当する住所が見つかりませんでした（例: 千葉県千葉市若葉区）');
      } else {
        setMapCoordsInput(`${results[0].lat.toFixed(6)}, ${results[0].lon.toFixed(6)}`);
      }
    } catch (err: any) {
      setUnderlayError(err?.message || '住所検索に失敗しました');
    } finally {
      setIsSearchingAddress(false);
    }
  };

  // Activate Infinite Live-Tile Map Mode (1:1 Real-World Scale, Unlimited Pan & Zoom Z12-Z19!)
  const handleLoadSatelliteMap = () => {
    const parsed = parseCoordsInput(mapCoordsInput);
    if (!parsed) {
      setUnderlayError('緯度・経度（例: 35.6125, 140.1852）またはGoogleマップURLを入力してください');
      return;
    }
    setUnderlayError(null);

    const anchorX = 30;
    const anchorY = 20;
    const centeredPoly: Point2D[] = [
      { x: anchorX - 18, y: anchorY - 11 },
      { x: anchorX + 18, y: anchorY - 11 },
      { x: anchorX + 18, y: anchorY + 11 },
      { x: anchorX - 18, y: anchorY + 11 }
    ];
    const trKva = project.trKvaOverride ?? recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode);
    const auto = runAiPolygonAutoLayout(centeredPoly, doc.aiSpec, project.pcsTotalKw, trKva);

    commitDoc(
      prev => ({
        ...prev,
        underlay: {
          kind: 'satellite_map',
          name: `ライブ地図 (${parsed.lat.toFixed(5)}, ${parsed.lon.toFixed(5)})`,
          imageUrl: '',
          imageWidthPx: 0,
          imageHeightPx: 0,
          worldWidthM: 0,
          worldHeightM: 0,
          offsetX: 0,
          offsetY: 0,
          opacity: 0.92,
          locked: true,
          lat: parsed.lat,
          lon: parsed.lon,
          mapLayer: selectedMapLayer,
          anchorX,
          anchorY
        },
        sitePolygon: centeredPoly,
        equipment: auto.equipment
      }),
      true
    );
    setShowUnderlay(true);
    setIsMapModalOpen(false);
    setTimeout(() => zoomToSpanAt(anchorX, anchorY, initialViewSpanM), 40);
    flashToast('実縮尺ライブ地図を起動！ホイールで広域〜詳細(Z19)まで無制限ズーム、ドラッグで自由移動できます');
  };

  // Apply 2-Point Real-World Scale Calibration
  const handleConfirmCalibration = () => {
    if (!calibrateModal) return;
    const realDistM = parseFloat(calibrateInputM);
    if (!Number.isFinite(realDistM) || realDistM <= 0.1) return;
    const scaleFactor = realDistM / Math.max(0.05, calibrateModal.measuredM);

    commitDoc(prev => {
      const u = prev.underlay;
      if (u.kind === 'none') return prev;
      // Scale underlay around p1 so p1 stays anchored
      const anchor = calibrateModal.p1;
      const newOffsetX = anchor.x + (u.offsetX - anchor.x) * scaleFactor;
      const newOffsetY = anchor.y + (u.offsetY - anchor.y) * scaleFactor;
      return {
        ...prev,
        underlay: {
          ...u,
          worldWidthM: Number((u.worldWidthM * scaleFactor).toFixed(2)),
          worldHeightM: Number((u.worldHeightM * scaleFactor).toFixed(2)),
          offsetX: Number(newOffsetX.toFixed(2)),
          offsetY: Number(newOffsetY.toFixed(2))
        }
      };
    });

    setCalibrateModal(null);
    setDraftPoints([]);
    setTool('site_poly');
    flashToast(`縮尺を実寸法 (${realDistM}m) に合わせました！続けて「敷地境界」を描画してください`);
  };

  // Mouse / Canvas Event Handlers
  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const nextZoom = Math.min(6.0, Math.max(0.05, Number((zoom * factor).toFixed(4))));
    const ratio = nextZoom / zoom;
    setPan({
      x: mouseX - (mouseX - pan.x) * ratio,
      y: mouseY - (mouseY - pan.y) * ratio
    });
    setZoom(nextZoom);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (contextMenu) setContextMenu(null);

    // Middle mouse or Pan tool or Alt+LeftClick => Pan
    if (e.button === 1 || tool === 'pan' || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      dragModeRef.current = {
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPan: { ...pan }
      };
      return;
    }

    if (e.button !== 0) return;

    const wPt = clientToWorld(e.clientX, e.clientY, tool !== 'calibrate' && !printMode);

    // Plot-Window Print Frame Selection Mode: drag inside frame to move, or drag anywhere outside to draw new window!
    if (printMode) {
      const f = printMode.frame;
      const inside = wPt.x >= f.x && wPt.x <= f.x + f.w && wPt.y >= f.y && wPt.y <= f.y + f.h;
      if (inside) {
        dragModeRef.current = { kind: 'print_move', startWorld: wPt, origFrame: { ...f } };
      } else {
        dragModeRef.current = { kind: 'print_draw', startWorld: wPt };
        setPrintMode(prev => (prev ? { ...prev, frame: { x: wPt.x, y: wPt.y, w: 1, h: 1 } } : null));
      }
      return;
    }

    // Drawing tools click workflow
    if (tool === 'calibrate') {
      if (doc.underlay.kind === 'none') {
        flashToast('先に「公図PDF/画像」を読み込んでください');
        setTool('select');
        return;
      }
      if (draftPoints.length === 0) {
        setDraftPoints([wPt]);
      } else {
        const p1 = draftPoints[0];
        const dist = Math.hypot(wPt.x - p1.x, wPt.y - p1.y);
        if (dist < 0.1) return;
        setCalibrateModal({ p1, p2: wPt, measuredM: dist });
        setCalibrateInputM(dist.toFixed(1));
        setDraftPoints([p1, wPt]);
      }
      return;
    }

    if (tool === 'site_poly' || tool === 'hatch') {
      // Close polygon if clicking close to first point with >=3 vertices
      if (draftPoints.length >= 3) {
        const first = draftPoints[0];
        if (Math.hypot(wPt.x - first.x, wPt.y - first.y) < 1.2 / Math.max(0.5, zoom)) {
          finishPolygonDraft();
          return;
        }
      }
      setDraftPoints(prev => [...prev, wPt]);
      return;
    }

    if (tool === 'line' || tool === 'rect' || tool === 'circle' || tool === 'dimension') {
      if (draftPoints.length === 0) {
        setDraftPoints([wPt]);
      } else {
        const p1 = draftPoints[0];
        let prim: CadPrimitive | null = null;
        if (tool === 'line') {
          prim = { id: `line-${Date.now()}`, type: 'line', x1: p1.x, y1: p1.y, x2: wPt.x, y2: wPt.y, color: activeStrokeColor, width: activeStrokeWidth };
        } else if (tool === 'rect') {
          prim = {
            id: `rect-${Date.now()}`,
            type: 'rect',
            x: Math.min(p1.x, wPt.x),
            y: Math.min(p1.y, wPt.y),
            w: Math.max(0.3, Math.abs(wPt.x - p1.x)),
            h: Math.max(0.3, Math.abs(wPt.y - p1.y)),
            color: activeStrokeColor,
            width: activeStrokeWidth
          };
        } else if (tool === 'circle') {
          prim = {
            id: `circle-${Date.now()}`,
            type: 'circle',
            cx: p1.x,
            cy: p1.y,
            r: Math.max(0.3, Number(Math.hypot(wPt.x - p1.x, wPt.y - p1.y).toFixed(2))),
            color: activeStrokeColor,
            width: activeStrokeWidth
          };
        } else if (tool === 'dimension') {
          prim = {
            id: `dim-${Date.now()}`,
            type: 'dimension',
            p1,
            p2: wPt,
            color: styles.dimColor,
            width: styles.dimWidth,
            fontSizeM: 0.65
          };
        }
        if (prim) {
          commitDoc(prev => ({ ...prev, primitives: [...prev.primitives, prim!] }));
          setSelectedPrimId(prim.id);
        }
        setDraftPoints([]);
      }
      return;
    }

    if (tool === 'arc') {
      if (draftPoints.length < 2) {
        setDraftPoints(prev => [...prev, wPt]);
      } else {
        const prim: CadPrimitive = {
          id: `arc-${Date.now()}`,
          type: 'arc',
          p1: draftPoints[0],
          p2: draftPoints[1],
          p3: wPt,
          color: activeStrokeColor,
          width: activeStrokeWidth
        };
        commitDoc(prev => ({ ...prev, primitives: [...prev.primitives, prim] }));
        setSelectedPrimId(prim.id);
        setDraftPoints([]);
      }
      return;
    }

    if (tool === 'leader') {
      if (draftPoints.length === 0) {
        setDraftPoints([wPt]);
      } else {
        setTextModal({ mode: 'leader', target: draftPoints[0], elbow: wPt, value: '注記・指示事項' });
        setDraftPoints([]);
      }
      return;
    }

    if (tool === 'text') {
      setTextModal({ mode: 'text', pt: wPt, value: '進入路 W=6.0m' });
      return;
    }

    // Select mode on empty canvas => deselect, drag unlocked PDF underlay, OR pan map smoothly like Google Maps!
    if (tool === 'select') {
      setSelectedEquipId(null);
      setSelectedPrimId(null);
      if (doc.underlay.kind === 'pdf_image' && !doc.underlay.locked) {
        dragModeRef.current = {
          kind: 'underlay',
          startWorld: wPt,
          origOffX: doc.underlay.offsetX,
          origOffY: doc.underlay.offsetY
        };
      } else {
        // Drag blank canvas to pan seamlessly (unlimited live map exploration!)
        dragModeRef.current = {
          kind: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPan: { ...pan }
        };
      }
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const wPt = clientToWorld(e.clientX, e.clientY, tool !== 'calibrate');
    setCursorWorld(wPt);

    const drag = dragModeRef.current;
    if (!drag) return;

    if (drag.kind === 'pan') {
      setPan({
        x: drag.origPan.x + (e.clientX - drag.startClientX),
        y: drag.origPan.y + (e.clientY - drag.startClientY)
      });
    } else if (drag.kind === 'equip') {
      dragMovedRef.current = true;
      const dx = wPt.x - drag.startWorld.x;
      const dy = wPt.y - drag.startWorld.y;
      setDoc(prev => ({
        ...prev,
        equipment: prev.equipment.map(item =>
          item.id === drag.id
            ? { ...item, x: Number((drag.origX + dx).toFixed(2)), y: Number((drag.origY + dy).toFixed(2)) }
            : item
        )
      }));
    } else if (drag.kind === 'vertex') {
      dragMovedRef.current = true;
      setDoc(prev => ({
        ...prev,
        sitePolygon: prev.sitePolygon.map((pt, idx) => (idx === drag.index ? wPt : pt))
      }));
    } else if (drag.kind === 'print_move') {
      const dx = wPt.x - drag.startWorld.x;
      const dy = wPt.y - drag.startWorld.y;
      setPrintMode(prev =>
        prev
          ? {
              ...prev,
              frame: {
                ...drag.origFrame,
                x: Number((drag.origFrame.x + dx).toFixed(2)),
                y: Number((drag.origFrame.y + dy).toFixed(2))
              }
            }
          : null
      );
    } else if (drag.kind === 'print_draw') {
      const dx = wPt.x - drag.startWorld.x;
      const dy = wPt.y - drag.startWorld.y;
      setPrintMode(prev => {
        if (!prev) return null;
        let w = Math.max(4, Math.abs(dx));
        let h = Math.max(3, Math.abs(dy));
        if (prev.paper !== 'free') {
          // Lock to A3/A4 landscape printable aspect ratio (~1.48 : 1)
          const aspect = 1.48;
          if (w / h > aspect) h = w / aspect;
          else w = h * aspect;
        }
        const x = dx >= 0 ? drag.startWorld.x : drag.startWorld.x - w;
        const y = dy >= 0 ? drag.startWorld.y : drag.startWorld.y - h;
        return {
          ...prev,
          frame: {
            x: Number(x.toFixed(2)),
            y: Number(y.toFixed(2)),
            w: Number(w.toFixed(2)),
            h: Number(h.toFixed(2))
          }
        };
      });
    } else if (drag.kind === 'underlay') {
      const dx = wPt.x - drag.startWorld.x;
      const dy = wPt.y - drag.startWorld.y;
      setDoc(prev => ({
        ...prev,
        underlay: {
          ...prev.underlay,
          offsetX: Number((drag.origOffX + dx).toFixed(2)),
          offsetY: Number((drag.origOffY + dy).toFixed(2))
        }
      }));
    }
  };

  const handleCanvasMouseUp = () => {
    if (dragModeRef.current && (dragModeRef.current.kind === 'equip' || dragModeRef.current.kind === 'vertex' || dragModeRef.current.kind === 'underlay')) {
      if (dragMovedRef.current && dragSnapshotRef.current) {
        const snap = dragSnapshotRef.current;
        setPast(p => [...p.slice(-29), snap]);
        setFuture([]);
      }
      onUpdateProject({ ...project, cadDoc: doc });
    }
    dragSnapshotRef.current = null;
    dragMovedRef.current = false;
    dragModeRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent, equipId?: string, primId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (equipId) {
      setSelectedEquipId(equipId);
      setSelectedPrimId(null);
    } else if (primId) {
      setSelectedPrimId(primId);
      setSelectedEquipId(null);
    }
    const worldPt = clientToWorld(e.clientX, e.clientY, true);
    setContextMenu({
      screenX: Math.min(window.innerWidth - 230, e.clientX),
      screenY: Math.min(window.innerHeight - 360, e.clientY),
      worldPt,
      equipId,
      primId
    });
  };

  // Text / Leader Submit
  const handleConfirmTextModal = () => {
    if (!textModal) return;
    const val = textModal.value.trim();
    if (!val) {
      setTextModal(null);
      return;
    }
    if (textModal.mode === 'text') {
      const prim: CadPrimitive = {
        id: `txt-${Date.now()}`,
        type: 'text',
        x: textModal.pt.x,
        y: textModal.pt.y,
        text: val,
        fontSizeM: activeFontSizeM,
        color: activeStrokeColor
      };
      commitDoc(prev => ({ ...prev, primitives: [...prev.primitives, prim] }));
      setSelectedPrimId(prim.id);
    } else if (textModal.mode === 'leader') {
      const prim: CadPrimitive = {
        id: `ldr-${Date.now()}`,
        type: 'leader',
        target: textModal.target,
        elbow: textModal.elbow,
        text: val,
        color: activeStrokeColor,
        width: activeStrokeWidth,
        fontSizeM: activeFontSizeM * 0.85
      };
      commitDoc(prev => ({ ...prev, primitives: [...prev.primitives, prim] }));
      setSelectedPrimId(prim.id);
    } else if (textModal.mode === 'edit_prim') {
      commitDoc(prev => ({
        ...prev,
        primitives: prev.primitives.map(p =>
          p.id === textModal.primId && (p.type === 'text' || p.type === 'leader') ? { ...p, text: val } : p
        )
      }));
    }
    setTextModal(null);
    setTool('select');
  };

  // EXPORTS: DXF, SVG, PNG, PDF Print
  const handleExportDxf = () => {
    const content = exportFullHaichiCadDxf(doc, project);
    const blob = new Blob([content], { type: 'application/dxf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOLNEXA_Haichi_${project.projectName.replace(/[^a-zA-Z0-9\u3040-\u30ff\u4e00-\u9faf_-]/g, '_').slice(0, 28)}.dxf`;
    a.click();
    URL.revokeObjectURL(url);
    flashToast('DXF (AutoCAD / Jw_cad 1:1 mm) をダウンロードしました');
  };

  const buildCleanExportSvgString = (): string => {
    const svgEl = svgRef.current;
    if (!svgEl) return '';
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1400');
    clone.setAttribute('height', '960');
    return new XMLSerializer().serializeToString(clone);
  };

  const handleExportSvg = () => {
    const str = buildCleanExportSvgString();
    if (!str) return;
    const blob = new Blob([str], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOLNEXA_Haichi_${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Compute smart default Plot-Window Frame enclosing Site Polygon + Equipment (including Poles)
  const computeAutoPrintFrame = useCallback(
    (paper: 'A3_landscape' | 'A4_landscape' | 'free') => {
      const xs: number[] = [...doc.sitePolygon.map(p => p.x)];
      const ys: number[] = [...doc.sitePolygon.map(p => p.y)];
      doc.equipment.forEach(eq => {
        xs.push(eq.x - eq.w / 2 - 2, eq.x + eq.w / 2 + 2);
        ys.push(eq.y - eq.d / 2 - 2, eq.y + eq.d / 2 + 2);
      });
      if (xs.length === 0) return { x: 0, y: 0, w: 60, h: 40 };
      const pad = 5;
      let minX = Math.min(...xs) - pad;
      let maxX = Math.max(...xs) + pad;
      let minY = Math.min(...ys) - pad;
      let maxY = Math.max(...ys) + pad;
      let w = Math.max(12, maxX - minX);
      let h = Math.max(10, maxY - minY);
      if (paper !== 'free') {
        const aspect = 1.48;
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        if (w / h > aspect) h = w / aspect;
        else w = h * aspect;
        minX = cx - w / 2;
        minY = cy - h / 2;
      }
      return { x: Number(minX.toFixed(1)), y: Number(minY.toFixed(1)), w: Number(w.toFixed(1)), h: Number(h.toFixed(1)) };
    },
    [doc.equipment, doc.sitePolygon]
  );

  const computeCurrentViewportFrame = useCallback(() => {
    const pxPerM = WORLD_PX_PER_M * zoom;
    const x = -pan.x / pxPerM;
    const y = -pan.y / pxPerM;
    const w = svgSize.w / pxPerM;
    const h = svgSize.h / pxPerM;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), w: Number(w.toFixed(1)), h: Number(h.toFixed(1)) };
  }, [pan, svgSize, zoom]);

  const openPrintFrameSelector = (format: 'pdf' | 'png') => {
    setSelectedEquipId(null);
    setSelectedPrimId(null);
    setDraftPoints([]);
    setTool('select');
    const paper: 'A3_landscape' | 'A4_landscape' | 'free' = format === 'pdf' ? 'A3_landscape' : 'free';
    setPrintMode({
      format,
      paper,
      frame: computeAutoPrintFrame(paper)
    });
    flashToast('印刷・出力枠をドラッグで調整（または枠外ドラッグで新規範囲指定）して「選択範囲を出力」を押してください');
  };

  /** Build exact cropped SVG string for a world-meter Plot Window Frame (with high-res map tiles hydrated if satellite active) */
  const buildWindowVectorSvg = (
    frame: { x: number; y: number; w: number; h: number },
    includeLiveMapTilesInline: boolean
  ): string => {
    const svgEl = svgRef.current;
    if (!svgEl) return '';
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    // Strip interactive print-window overlay, live smart guides & live-map-tiles (re-hydrated cleanly below!)
    clone.querySelectorAll('[data-print-frame-ui="true"]').forEach(n => n.remove());
    clone.querySelectorAll('[data-live-guides="true"]').forEach(n => n.remove());
    clone.querySelectorAll('[data-live-map-tiles="true"]').forEach(n => n.remove());

    const vx = frame.x * WORLD_PX_PER_M;
    const vy = frame.y * WORLD_PX_PER_M;
    const vw = frame.w * WORLD_PX_PER_M;
    const vh = frame.h * WORLD_PX_PER_M;

    const camG = clone.querySelector('[data-camera-group="true"]');
    if (camG) {
      camG.removeAttribute('transform');
      if (
        includeLiveMapTilesInline &&
        showUnderlay &&
        doc.underlay.kind === 'satellite_map' &&
        typeof doc.underlay.lat === 'number' &&
        typeof doc.underlay.lon === 'number'
      ) {
        const printTiles = computeVisibleMapTiles({
          originLat: doc.underlay.lat,
          originLon: doc.underlay.lon,
          anchorX: doc.underlay.anchorX ?? 30,
          anchorY: doc.underlay.anchorY ?? 20,
          layer: doc.underlay.mapLayer || 'hybrid',
          viewMinX: frame.x,
          viewMaxX: frame.x + frame.w,
          viewMinY: frame.y,
          viewMaxY: frame.y + frame.h,
          screenPxPerMeter: 1800 / Math.max(10, frame.w)
        });
        const ns = 'http://www.w3.org/2000/svg';
        const gTiles = document.createElementNS(ns, 'g');
        gTiles.setAttribute('opacity', String(doc.underlay.opacity));
        for (const t of printTiles.tiles) {
          const im = document.createElementNS(ns, 'image');
          im.setAttribute('href', t.url);
          im.setAttribute('x', String(t.worldX * WORLD_PX_PER_M));
          im.setAttribute('y', String(t.worldY * WORLD_PX_PER_M));
          im.setAttribute('width', String(t.worldSizeM * WORLD_PX_PER_M + 0.6));
          im.setAttribute('height', String(t.worldSizeM * WORLD_PX_PER_M + 0.6));
          im.setAttribute('preserveAspectRatio', 'none');
          gTiles.appendChild(im);
          if (t.overlayUrl) {
            const ov = document.createElementNS(ns, 'image');
            ov.setAttribute('href', t.overlayUrl);
            ov.setAttribute('x', String(t.worldX * WORLD_PX_PER_M));
            ov.setAttribute('y', String(t.worldY * WORLD_PX_PER_M));
            ov.setAttribute('width', String(t.worldSizeM * WORLD_PX_PER_M + 0.6));
            ov.setAttribute('height', String(t.worldSizeM * WORLD_PX_PER_M + 0.6));
            ov.setAttribute('preserveAspectRatio', 'none');
            gTiles.appendChild(ov);
          }
        }
        camG.insertBefore(gTiles, camG.firstChild);
      }
    }

    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
    clone.setAttribute('width', String(Math.round(vw)));
    clone.setAttribute('height', String(Math.round(vh)));
    clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    return new XMLSerializer().serializeToString(clone);
  };

  const executeWindowExportPng = async (frame: { x: number; y: number; w: number; h: number }) => {
    setIsExportingPrint(true);
    try {
      const outW = 2000;
      const outH = Math.max(700, Math.round((outW * frame.h) / Math.max(1, frame.w)));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);

      // 1. Hydrate & draw exact high-res CORS map tiles for the selected Plot Window Frame
      if (
        showUnderlay &&
        doc.underlay.kind === 'satellite_map' &&
        typeof doc.underlay.lat === 'number' &&
        typeof doc.underlay.lon === 'number'
      ) {
        const printTiles = computeVisibleMapTiles({
          originLat: doc.underlay.lat,
          originLon: doc.underlay.lon,
          anchorX: doc.underlay.anchorX ?? 30,
          anchorY: doc.underlay.anchorY ?? 20,
          layer: doc.underlay.mapLayer || 'hybrid',
          viewMinX: frame.x,
          viewMaxX: frame.x + frame.w,
          viewMinY: frame.y,
          viewMaxY: frame.y + frame.h,
          screenPxPerMeter: outW / Math.max(10, frame.w)
        });
        const loadCorsImg = (url: string): Promise<HTMLImageElement | null> =>
          new Promise(resolve => {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            im.onload = () => resolve(im);
            im.onerror = () => resolve(null);
            im.src = url;
          });

        const pxPerMOutX = outW / frame.w;
        const pxPerMOutY = outH / frame.h;
        ctx.save();
        ctx.globalAlpha = doc.underlay.opacity;
        await Promise.all(
          printTiles.tiles.map(async t => {
            const base = await loadCorsImg(t.url);
            const dx = (t.worldX - frame.x) * pxPerMOutX;
            const dy = (t.worldY - frame.y) * pxPerMOutY;
            const dw = t.worldSizeM * pxPerMOutX + 1;
            const dh = t.worldSizeM * pxPerMOutY + 1;
            if (base) ctx.drawImage(base, dx, dy, dw, dh);
            if (t.overlayUrl) {
              const ov = await loadCorsImg(t.overlayUrl);
              if (ov) ctx.drawImage(ov, dx, dy, dw, dh);
            }
          })
        );
        ctx.restore();
      }

      // 2. Draw cropped CAD vector SVG cleanly on top
      const vectorStr = buildWindowVectorSvg(frame, false);
      await new Promise<void>(resolve => {
        const svgImg = new Image();
        svgImg.onload = () => {
          ctx.drawImage(svgImg, 0, 0, outW, outH);
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = `SOLNEXA_Haichi_${Math.round(frame.w)}x${Math.round(frame.h)}m.png`;
          a.click();
          resolve();
        };
        svgImg.onerror = () => resolve();
        svgImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(vectorStr);
      });
      setPrintMode(null);
      flashToast(`選択範囲 (${frame.w.toFixed(1)}m × ${frame.h.toFixed(1)}m) の高解像度PNGを保存しました`);
    } finally {
      setIsExportingPrint(false);
    }
  };

  const executeWindowPrintPdf = (
    frame: { x: number; y: number; w: number; h: number },
    paper: 'A3_landscape' | 'A4_landscape' | 'free'
  ) => {
    const str = buildWindowVectorSvg(frame, true);
    if (!str) return;
    const isA4 = paper === 'A4_landscape';
    const pageRule = isA4 ? 'A4 landscape' : 'A3 landscape';
    const printMmW = isA4 ? 270 : 385;
    const printMmH = isA4 ? 172 : 248;
    const estScale = Math.max(10, Math.round(Math.max((frame.w * 1000) / printMmW, (frame.h * 1000) / printMmH)));

    const w = window.open('', '_blank', 'width=1320,height=920');
    if (!w) return;
    w.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>配置図 - ${project.projectName}</title>
  <style>
    @page { size: ${pageRule}; margin: 7mm; }
    body { margin: 0; font-family: 'Noto Sans JP', sans-serif; color: #0f172a; background: #fff; }
    .sheet { border: 2px solid #002b49; padding: 8px; box-sizing: border-box; height: 96vh; display: flex; flex-direction: column; }
    .canvas-wrap { flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; border: 1px solid #cbd5e1; background: #fff; }
    .canvas-wrap svg { width: 100%; height: 100%; display: block; }
    .titleblock { border-top: 2px solid #002b49; margin-top: 6px; padding-top: 6px; display: flex; justify-content: space-between; gap: 12px; font-size: 11px; flex-wrap: wrap; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="canvas-wrap">${str}</div>
    <div class="titleblock">
      <div><strong>図面名称：</strong>機器配置図・消防保有空地検討図 (SOLNEXA) &nbsp;|&nbsp; <strong>件名：</strong>${project.projectName}</div>
      <div><strong>出力範囲：</strong>${frame.w.toFixed(1)}m × ${frame.h.toFixed(1)}m (目安縮尺 S≈1:${estScale} / ${isA4 ? 'A4横' : 'A3横'}) &nbsp;|&nbsp; <strong>敷地：</strong>${evaluation.areaM2.toFixed(1)}㎡ (${evaluation.tsubo.toFixed(0)}坪) &nbsp;|&nbsp; <strong>容量：</strong>${project.pcsTotalKw}kW / ${evaluation.totalKwh.toLocaleString()}kWh &nbsp;|&nbsp; <strong>判定：</strong>${evaluation.firePass ? '適合 (PASS)' : '要確認'}</div>
    </div>
  </div>
  <script>setTimeout(() => window.print(), 750);</script>
</body>
</html>`);
    w.document.close();
    setPrintMode(null);
  };

  const selectedEquip = doc.equipment.find(e => e.id === selectedEquipId) || null;
  const selectedPrim = doc.primitives.find(p => p.id === selectedPrimId) || null;
  const konaiPole = doc.equipment.find(e => e.category === 'pole_konai');
  const renkeiPole = doc.equipment.find(e => e.category === 'pole_renkei');

  // Tool Palette Definitions
  const toolItems: { id: CadToolMode; label: string; hint: string; icon: React.ComponentType<any>; accent?: boolean }[] = [
    { id: 'select', label: isEn ? 'Select' : '選択・移動', hint: 'オブジェクト選択・ドラッグ移動 (Esc)', icon: MousePointer2 },
    { id: 'pan', label: isEn ? 'Pan' : '画面移動', hint: 'キャンバス移動（中ボタン/Alt+ドラッグも可）', icon: Hand },
    { id: 'calibrate', label: isEn ? '2-Pt Scale' : '2点縮尺', hint: '公図PDF上の2点をクリック→実距離(m)入力で縮尺合わせ', icon: Scaling, accent: true },
    { id: 'site_poly', label: isEn ? 'Site Poly' : '敷地境界', hint: '敷地の頂点をクリック、ダブルクリック/Enterで閉じる', icon: Pentagon, accent: true },
    { id: 'line', label: isEn ? 'Line' : '線分', hint: '2点クリックで直線を描画', icon: Minus },
    { id: 'rect', label: isEn ? 'Rect' : '矩形', hint: '対角2点クリックで四角形を描画', icon: Square },
    { id: 'circle', label: isEn ? 'Circle' : '円', hint: '中心→外周の2点クリックで円を描画', icon: Circle },
    { id: 'arc', label: isEn ? '3-Pt Arc' : '円弧', hint: '始点→通過点→終点の3点クリックで円弧を描画', icon: Spline },
    { id: 'hatch', label: isEn ? 'Hatch' : 'ハッチ', hint: '領域の頂点をクリック→ダブルクリック/Enterでハッチング作成', icon: Hash },
    { id: 'leader', label: isEn ? 'Leader' : '引出線', hint: '対象点→折れ点の2点クリックで指示注記を追加', icon: MessageSquarePlus },
    { id: 'text', label: isEn ? 'Text' : '文字', hint: 'クリック位置に自由テキストを配置', icon: Type },
    { id: 'dimension', label: isEn ? 'Dim' : '寸法計測', hint: '2点間の実距離(mm/m)を計測・作図', icon: Ruler }
  ];

  // Tool instruction banner text
  const activeHintText = useMemo(() => {
    switch (tool) {
      case 'calibrate':
        return draftPoints.length === 0
          ? '【2点縮尺合わせ】PDF公図上の基準線の「1点目」をクリックしてください'
          : '【2点縮尺合わせ】基準線の「2点目」をクリックして実距離(m)を入力してください';
      case 'site_poly':
        return `【敷地境界ポリゴン】頂点をクリック（現在 ${draftPoints.length} 点）。始点をクリック・ダブルクリック・または Enter で完了`;
      case 'hatch':
        return `【ハッチング】領域頂点をクリック（現在 ${draftPoints.length} 点）。ダブルクリックまたは Enter で塗り潰し完了`;
      case 'line':
        return draftPoints.length === 0 ? '【線分】始点をクリック' : '【線分】終点をクリック';
      case 'rect':
        return draftPoints.length === 0 ? '【矩形】1点目（角）をクリック' : '【矩形】対角の2点目をクリック';
      case 'circle':
        return draftPoints.length === 0 ? '【円】中心点をクリック' : '【円】円周上の点をクリック';
      case 'arc':
        return draftPoints.length === 0 ? '【3点円弧】始点(1/3)をクリック' : draftPoints.length === 1 ? '【3点円弧】通過点(2/3)をクリック' : '【3点円弧】終点(3/3)をクリック';
      case 'leader':
        return draftPoints.length === 0 ? '【引出線・注記】矢印の先端（対象位置）をクリック' : '【引出線・注記】テキスト配置位置をクリック';
      case 'text':
        return '【文字入力】テキストを配置する場所をクリック';
      case 'dimension':
        return draftPoints.length === 0 ? '【寸法計測】1点目をクリック' : '【寸法計測】2点目をクリック';
      case 'pan':
        return '【画面移動】ドラッグして図面を移動、ホイールで拡大縮小';
      default:
        return '【選択モード】機器をドラッグ移動 / 頂点ドラッグで敷地変形 / 右クリックでクイック作図・機器追加';
    }
  }, [draftPoints.length, tool]);

  return (
    <div className="h-full flex flex-col bg-slate-100 select-none overflow-hidden">
      {/* Hidden file input for PDF 公図 / Image upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadUnderlay}
      />

      {/* TOP COMPACT CAD ACTION TOOLBAR */}
      <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20">
        {/* Left: Underlay (PDF 公図 + Google Map Satellite) + AI Auto-Layout */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoadingUnderlay}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer shadow-2xs disabled:opacity-50"
            title="公図PDF・地積測量図・敷地画像を下絵として読み込みます"
          >
            {isLoadingUnderlay ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-amber-300" />}
            <span>{isEn ? 'Load PDF / Map' : '公図PDF・画像読込'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUnderlayError(null);
              setIsMapModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold cursor-pointer"
            title="住所検索や緯度・経度から無制限にズーム・移動できる実縮尺ライブ地図を開きます"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            <span>{isEn ? 'Live Map / Address' : '地図・座標/住所'}</span>
          </button>

          {doc.underlay.kind === 'pdf_image' && (
            <button
              type="button"
              onClick={() => {
                setTool('calibrate');
                setDraftPoints([]);
              }}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                tool === 'calibrate'
                  ? 'bg-amber-500 text-white border-amber-600'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
              }`}
              title="図面上の2点を選んで実距離(m)を入力し縮尺を合わせます"
            >
              <Scaling className="w-3.5 h-3.5" />
              <span>2点縮尺合わせ</span>
            </button>
          )}

          <div className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:block" />

          {/* AI Auto-Layout CTA */}
          <button
            type="button"
            onClick={() => handleRunAiLayout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-700 hover:from-indigo-700 hover:to-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer"
            title="敷地ポリゴン内に消防法離隔3mを満たす形でBESS・PCS・変圧器・構内1号柱・希望連系柱を自動配置"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>{isEn ? 'AI Auto-Layout' : 'AI自動配置'}</span>
          </button>

          {/* Quick Equipment Stamp Buttons */}
          <div className="hidden xl:flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5 ml-1">
            {(
              [
                { cat: 'bess', label: '+BESS', cls: 'hover:bg-blue-50 hover:text-blue-800' },
                { cat: 'pcs', label: '+PCS', cls: 'hover:bg-teal-50 hover:text-teal-800' },
                { cat: 'cubicle', label: '+変圧器/ｷｭｰﾋﾞｸﾙ', cls: 'hover:bg-amber-50 hover:text-amber-800' },
                { cat: 'pole_konai', label: '+構内1号柱', cls: 'hover:bg-rose-50 hover:text-rose-800' },
                { cat: 'pole_renkei', label: '+希望連系柱', cls: 'hover:bg-purple-50 hover:text-purple-800' }
              ] as { cat: EquipmentCategory; label: string; cls: string }[]
            ).map(btn => (
              <button
                key={btn.cat}
                type="button"
                onClick={() => {
                  const cx =
                    doc.sitePolygon.length >= 3
                      ? doc.sitePolygon.reduce((s, p) => s + p.x, 0) / doc.sitePolygon.length
                      : 25;
                  const cy =
                    doc.sitePolygon.length >= 3
                      ? doc.sitePolygon.reduce((s, p) => s + p.y, 0) / doc.sitePolygon.length
                      : 18;
                  addEquipmentAt(btn.cat, { x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) });
                }}
                className={`px-2 py-1 rounded text-[11px] font-bold text-slate-700 transition-colors cursor-pointer ${btn.cls}`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Undo/Redo/Delete, Zoom, Exports */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white text-[11px] font-bold">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              className="px-2 py-1.5 hover:bg-slate-100 text-slate-700 disabled:opacity-35 cursor-pointer inline-flex items-center gap-1"
              title="元に戻す (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">戻す</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              className="px-2 py-1.5 hover:bg-slate-100 text-slate-700 border-l border-slate-200 disabled:opacity-35 cursor-pointer inline-flex items-center gap-1"
              title="やり直す (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">進む</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => deleteSelection()}
            disabled={!selectedEquipId && !selectedPrimId}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
              selectedEquipId || selectedPrimId
                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300 cursor-pointer'
                : 'bg-white text-slate-300 border-slate-200 cursor-not-allowed'
            }`}
            title="選択中の機器・線・文字・寸法を削除 (Delete)"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">削除</span>
          </button>

          <div className="hidden md:flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(0.05, Number((z * 0.78).toFixed(3))))}
              className="p-1.5 hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="縮小（広域表示）"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-bold text-slate-700">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(6.0, Number((z * 1.28).toFixed(3))))}
              className="p-1.5 hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="拡大（詳細表示）"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitView}
              className="p-1.5 hover:bg-slate-100 text-slate-600 border-l border-slate-200 cursor-pointer"
              title="敷地全体表示 (Fit)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportDxf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#002B49] hover:bg-[#001d32] text-white text-xs font-bold cursor-pointer shadow-2xs"
            title="AutoCAD / Jw_cad 互換 DXF (1:1 mm) を出力"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>DXF</span>
          </button>

          <button
            type="button"
            onClick={() => openPrintFrameSelector('pdf')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
              printMode?.format === 'pdf'
                ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
            }`}
            title="印刷したい範囲を枠で選んでPDF出力（AutoCAD 窓印刷方式）"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PDF (範囲印刷)</span>
          </button>

          <button
            type="button"
            onClick={() => openPrintFrameSelector('png')}
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              printMode?.format === 'png'
                ? 'bg-blue-600 text-white border-blue-700'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="出力したい範囲を枠で選んで高解像度PNG保存"
          >
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={handleExportSvg}
            className="hidden lg:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer"
            title="SVGベクター出力"
          >
            <span>SVG</span>
          </button>

          <button
            type="button"
            onClick={() => setIsInspectorOpen(v => !v)}
            className={`p-1.5 rounded-lg border cursor-pointer ${
              isInspectorOpen ? 'bg-blue-50 border-blue-200 text-[#002B49]' : 'bg-white border-slate-200 text-slate-600'
            }`}
            title="右パネル開閉"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MAIN 3-COLUMN CAD BODY */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* LEFT SLIM VERTICAL AUTOCAD TOOL PALETTE (56px) */}
        <aside className="w-[58px] bg-white border-r border-slate-200 py-2 px-1 flex flex-col items-center gap-1 overflow-y-auto shrink-0 z-10">
          {toolItems.map(item => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTool(item.id);
                  setDraftPoints([]);
                }}
                title={`${item.label} — ${item.hint}`}
                className={`w-full py-1.5 px-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#002B49] text-white shadow-xs'
                    : item.accent
                    ? 'bg-amber-50/70 text-amber-900 hover:bg-amber-100 border border-amber-200/70'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[9px] font-bold leading-none text-center truncate w-full">{item.label}</span>
              </button>
            );
          })}

          <div className="w-8 h-px bg-slate-200 my-1" />

          {/* Hatch Pattern Quick Selector when hatch tool active */}
          {tool === 'hatch' && (
            <div className="flex flex-col gap-1 w-full items-center">
              {(
                [
                  { id: 'diagonal_red', cls: 'bg-rose-500' },
                  { id: 'diagonal_gray', cls: 'bg-slate-500' },
                  { id: 'cross_blue', cls: 'bg-blue-500' },
                  { id: 'dots_concrete', cls: 'bg-amber-600' }
                ] as { id: HatchPatternType; cls: string }[]
              ).map(h => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setActiveHatchPattern(h.id)}
                  className={`w-5 h-5 rounded-full ${h.cls} cursor-pointer border-2 ${
                    activeHatchPattern === h.id ? 'border-slate-900 scale-110' : 'border-white'
                  }`}
                  title={h.id}
                />
              ))}
            </div>
          )}

          {/* Stroke color swatches + custom picker */}
          <div className="flex flex-col gap-1 items-center mt-auto pt-1">
            {['#0f172a', '#dc2626', '#2563eb', '#047857', '#d97706', '#ffffff'].map(col => (
              <button
                key={col}
                type="button"
                onClick={() => setActiveStrokeColor(col)}
                style={{ backgroundColor: col }}
                className={`w-4 h-4 rounded-full cursor-pointer border-2 ${
                  activeStrokeColor === col ? 'border-amber-400 scale-115 shadow' : 'border-slate-300'
                }`}
                title={`作図・文字色 ${col}`}
              />
            ))}
            <input
              type="color"
              value={activeStrokeColor}
              onChange={e => setActiveStrokeColor(e.target.value)}
              className="w-5 h-5 p-0 border border-slate-300 rounded cursor-pointer"
              title="カスタム色を選択"
            />
          </div>
        </aside>

        {/* CENTER INTERACTIVE MINI-AUTOCAD SVG CANVAS */}
        <div className="flex-1 min-w-0 relative flex flex-col bg-[#f8fafc] overflow-hidden">
          {/* Status / Instruction Strip */}
          <div className="bg-slate-900 text-white px-3 py-1 flex items-center justify-between text-[11px] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-mono font-bold text-[10px] shrink-0">
                {tool.toUpperCase()}
              </span>
              <span className="truncate text-slate-200">{activeHintText}</span>
              {(tool === 'site_poly' || tool === 'hatch') && draftPoints.length >= 3 && (
                <button
                  type="button"
                  onClick={finishPolygonDraft}
                  className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] cursor-pointer shrink-0"
                >
                  確定 (Enter)
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-slate-300 shrink-0">
              {liveMapState && cursorGeo && (
                <span className="text-emerald-300 hidden lg:inline">
                  {cursorGeo.lat.toFixed(5)}, {cursorGeo.lon.toFixed(5)} · Z{liveMapState.tileZoom} (表示幅 約{liveMapState.viewWidthM}m)
                </span>
              )}
              <span>
                X: {cursorWorld.x.toFixed(1)}m / Y: {cursorWorld.y.toFixed(1)}m
              </span>
              <button
                type="button"
                onClick={() => setSnapStepM(s => (s === 0.5 ? 0.1 : s === 0.1 ? 0 : 0.5))}
                className="px-1.5 py-0.2 rounded bg-slate-700 hover:bg-slate-600 text-amber-300 cursor-pointer"
              >
                SNAP: {snapStepM === 0 ? 'OFF' : `${snapStepM}m`}
              </button>
              <button
                type="button"
                onClick={() => setShowGrid(v => !v)}
                className="px-1.5 py-0.2 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
              >
                GRID: {showGrid ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Toast Banner (bottom-center so it never overlaps floating top map/print bars) */}
          {statusToast && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 bg-[#002B49] text-white px-4 py-2 rounded-full text-xs font-bold shadow-lg border border-blue-400/40 flex items-center gap-2 max-w-[92%]">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">{statusToast}</span>
            </div>
          )}

          {/* FLOATING AUTOCAD PLOT-WINDOW PRINT FRAME BAR (When PDF / PNG range selection active) */}
          {printMode && (
            <div className="absolute top-9 left-1/2 -translate-x-1/2 z-30 bg-[#002B49] text-white rounded-xl px-3 py-2 shadow-2xl border border-blue-400/50 flex flex-wrap items-center gap-2 text-xs max-w-[96%]">
              <span className="font-bold text-amber-300 flex items-center gap-1 shrink-0">
                <Printer className="w-3.5 h-3.5" />
                <span>{printMode.format === 'pdf' ? 'PDF印刷範囲を選択' : 'PNG出力範囲を選択'}</span>
              </span>
              <span className="text-[11px] text-slate-200 hidden xl:inline">
                枠内ドラッグで移動 / 枠外ドラッグで新規囲み（ホイールで地図ズーム可）
              </span>
              <div className="flex items-center bg-white/10 rounded-lg p-0.5 text-[10px] font-bold">
                {(
                  [
                    { id: 'A3_landscape', label: 'A3横' },
                    { id: 'A4_landscape', label: 'A4横' },
                    { id: 'free', label: '自由枠' }
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setPrintMode(prev =>
                        prev ? { ...prev, paper: opt.id, frame: computeAutoPrintFrame(opt.id) } : null
                      )
                    }
                    className={`px-2 py-1 rounded cursor-pointer ${
                      printMode.paper === opt.id ? 'bg-amber-400 text-[#002B49]' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPrintMode(prev => (prev ? { ...prev, frame: computeCurrentViewportFrame() } : null))}
                className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold cursor-pointer"
              >
                現在画面を枠に
              </button>
              <button
                type="button"
                onClick={() => setPrintMode(prev => (prev ? { ...prev, frame: computeAutoPrintFrame(prev.paper) } : null))}
                className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold cursor-pointer"
              >
                敷地フィット
              </button>
              <button
                type="button"
                disabled={isExportingPrint}
                onClick={() =>
                  printMode.format === 'pdf'
                    ? executeWindowPrintPdf(printMode.frame, printMode.paper)
                    : executeWindowExportPng(printMode.frame)
                }
                className="px-3 py-1.5 rounded-lg bg-[#d81a28] hover:bg-[#b51420] text-white text-xs font-extrabold inline-flex items-center gap-1 shadow cursor-pointer disabled:opacity-50"
              >
                {isExportingPrint ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                <span>{printMode.format === 'pdf' ? 'この枠内をPDF出力' : 'この枠内をPNG保存'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintMode(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
                title="キャンセル (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* FLOATING LIVE MAP LAYER & RANGE CONTROLS (When Satellite Map is active) */}
          {doc.underlay.kind === 'satellite_map' && !printMode && (
            <div className="absolute top-9 right-3 z-20 flex flex-wrap items-center gap-1 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl p-1 shadow-md text-[11px]">
              {(
                [
                  { id: 'hybrid', label: 'ハイブリッド' },
                  { id: 'esri_hd', label: 'HD衛星(Z19)' },
                  { id: 'gsi_photo', label: '地理院写真' },
                  { id: 'gsi_pale', label: '地理院地図' }
                ] as { id: SatelliteMapLayer; label: string }[]
              ).map(ly => {
                const active = (doc.underlay.mapLayer || 'hybrid') === ly.id;
                return (
                  <button
                    key={ly.id}
                    type="button"
                    onClick={() =>
                      setDoc(prev => ({
                        ...prev,
                        underlay: { ...prev.underlay, mapLayer: ly.id }
                      }))
                    }
                    className={`px-2 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                      active ? 'bg-[#002B49] text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {ly.label}
                  </button>
                );
              })}
              <span className="w-px h-4 bg-slate-200 mx-0.5" />
              <button
                type="button"
                onClick={() => {
                  const cx = doc.sitePolygon.length >= 3 ? doc.sitePolygon.reduce((s, p) => s + p.x, 0) / doc.sitePolygon.length : doc.underlay.anchorX ?? 30;
                  const cy = doc.sitePolygon.length >= 3 ? doc.sitePolygon.reduce((s, p) => s + p.y, 0) / doc.sitePolygon.length : doc.underlay.anchorY ?? 20;
                  zoomToSpanAt(cx, cy, 550);
                }}
                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                title="周辺約550mを広域表示（電柱・道路・変電所確認）"
              >
                広域550m
              </button>
              <button
                type="button"
                onClick={handleFitView}
                className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold cursor-pointer"
                title="敷地にズームフィット"
              >
                敷地ズーム
              </button>
            </div>
          )}

          {/* SVG CAD Canvas */}
          <svg
            ref={svgRef}
            className={`w-full h-full block ${
              tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
            }`}
            onWheel={handleWheel}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            onDoubleClick={() => {
              if (tool === 'site_poly' || tool === 'hatch') finishPolygonDraft();
            }}
            onContextMenu={e => handleContextMenu(e)}
          >
            <defs>
              {/* 1m & 5m CAD Grid */}
              <pattern id="cad-grid-1m" width={WORLD_PX_PER_M} height={WORLD_PX_PER_M} patternUnits="userSpaceOnUse">
                <path
                  d={`M ${WORLD_PX_PER_M} 0 L 0 0 0 ${WORLD_PX_PER_M}`}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="0.7"
                />
              </pattern>
              <pattern
                id="cad-grid-5m"
                width={WORLD_PX_PER_M * 5}
                height={WORLD_PX_PER_M * 5}
                patternUnits="userSpaceOnUse"
              >
                <rect width={WORLD_PX_PER_M * 5} height={WORLD_PX_PER_M * 5} fill="url(#cad-grid-1m)" />
                <path
                  d={`M ${WORLD_PX_PER_M * 5} 0 L 0 0 0 ${WORLD_PX_PER_M * 5}`}
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="1.2"
                />
              </pattern>

              {/* Hatch Patterns */}
              <pattern id="hatch-diagonal_red" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#ef4444" strokeWidth="1.5" strokeOpacity="0.65" />
              </pattern>
              <pattern id="hatch-diagonal_gray" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#64748b" strokeWidth="1.4" strokeOpacity="0.6" />
              </pattern>
              <pattern id="hatch-cross_blue" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 0 0 L 10 10 M 10 0 L 0 10" stroke="#2563eb" strokeWidth="1.2" strokeOpacity="0.55" />
              </pattern>
              <pattern id="hatch-dots_concrete" width="10" height="10" patternUnits="userSpaceOnUse">
                <circle cx="3" cy="3" r="1.2" fill="#78716c" fillOpacity="0.6" />
                <circle cx="8" cy="7" r="1" fill="#78716c" fillOpacity="0.45" />
              </pattern>
              <pattern id="fire-halo-ok" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#f97316" strokeWidth="1.2" strokeOpacity="0.35" />
              </pattern>
              <pattern id="fire-halo-ng" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#dc2626" strokeWidth="2" strokeOpacity="0.55" />
              </pattern>

              <marker id="cad-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f172a" />
              </marker>
            </defs>

            {/* Camera Transform Group */}
            <g data-camera-group="true" transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* Infinite World Background Grid (hidden when opaque satellite map covers viewport, or subtle) */}
              {showGrid && !liveMapState && (
                <rect x={-50000} y={-50000} width={100000} height={100000} fill="url(#cad-grid-5m)" />
              )}

              {/* LAYER 1A: INFINITE LIVE-TILE SATELLITE / GSI MAP (Auto-LOD Z12-Z19, 1:1 Real Meters!) */}
              {liveMapState && (
                <g data-live-map-tiles="true" opacity={doc.underlay.opacity}>
                  {liveMapState.tiles.map(t => (
                    <g key={t.key}>
                      <image
                        href={t.url}
                        x={t.worldX * WORLD_PX_PER_M}
                        y={t.worldY * WORLD_PX_PER_M}
                        width={t.worldSizeM * WORLD_PX_PER_M + 0.6}
                        height={t.worldSizeM * WORLD_PX_PER_M + 0.6}
                        preserveAspectRatio="none"
                      />
                      {t.overlayUrl && (
                        <image
                          href={t.overlayUrl}
                          x={t.worldX * WORLD_PX_PER_M}
                          y={t.worldY * WORLD_PX_PER_M}
                          width={t.worldSizeM * WORLD_PX_PER_M + 0.6}
                          height={t.worldSizeM * WORLD_PX_PER_M + 0.6}
                          preserveAspectRatio="none"
                        />
                      )}
                    </g>
                  ))}
                  {/* Subtle coordinate anchor crosshair */}
                  <g pointerEvents="none" opacity={0.75}>
                    <line
                      x1={(liveMapState.anchorX * WORLD_PX_PER_M) - 10 / zoom}
                      y1={liveMapState.anchorY * WORLD_PX_PER_M}
                      x2={(liveMapState.anchorX * WORLD_PX_PER_M) + 10 / zoom}
                      y2={liveMapState.anchorY * WORLD_PX_PER_M}
                      stroke="#ef4444"
                      strokeWidth={1.6 / zoom}
                    />
                    <line
                      x1={liveMapState.anchorX * WORLD_PX_PER_M}
                      y1={(liveMapState.anchorY * WORLD_PX_PER_M) - 10 / zoom}
                      x2={liveMapState.anchorX * WORLD_PX_PER_M}
                      y2={(liveMapState.anchorY * WORLD_PX_PER_M) + 10 / zoom}
                      stroke="#ef4444"
                      strokeWidth={1.6 / zoom}
                    />
                  </g>
                </g>
              )}

              {/* Subtle CAD Grid overlay over live map when Grid is ON and zoomed in */}
              {showGrid && liveMapState && zoom >= 0.35 && (
                <rect x={-10000} y={-10000} width={20000} height={20000} fill="url(#cad-grid-5m)" opacity={0.28} pointerEvents="none" />
              )}

              {/* LAYER 1B: PDF 公図 / Image Underlay (1:1 Real-World Scale after 2-pt calibration) */}
              {showUnderlay && doc.underlay.kind === 'pdf_image' && doc.underlay.imageUrl && (
                <g opacity={doc.underlay.opacity}>
                  <image
                    href={doc.underlay.imageUrl}
                    x={doc.underlay.offsetX * WORLD_PX_PER_M}
                    y={doc.underlay.offsetY * WORLD_PX_PER_M}
                    width={doc.underlay.worldWidthM * WORLD_PX_PER_M}
                    height={doc.underlay.worldHeightM * WORLD_PX_PER_M}
                    preserveAspectRatio="none"
                  />
                  <rect
                    x={doc.underlay.offsetX * WORLD_PX_PER_M}
                    y={doc.underlay.offsetY * WORLD_PX_PER_M}
                    width={doc.underlay.worldWidthM * WORLD_PX_PER_M}
                    height={doc.underlay.worldHeightM * WORLD_PX_PER_M}
                    fill="none"
                    stroke="#0284c7"
                    strokeDasharray="6 4"
                    strokeWidth={1.2 / zoom}
                  />
                </g>
              )}

              {/* LAYER 2: Hatch Primitives (drawn under equipment) */}
              {doc.primitives
                .filter(p => p.type === 'hatch')
                .map(prim => {
                  if (prim.type !== 'hatch') return null;
                  const ptsStr = prim.points.map(pt => `${pt.x * WORLD_PX_PER_M},${pt.y * WORLD_PX_PER_M}`).join(' ');
                  const isSel = selectedPrimId === prim.id;
                  return (
                    <g
                      key={prim.id}
                      onMouseDown={e => {
                        if (tool === 'select') {
                          e.stopPropagation();
                          setSelectedPrimId(prim.id);
                          setSelectedEquipId(null);
                        }
                      }}
                      onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      className="cursor-pointer"
                    >
                      <polygon
                        points={ptsStr}
                        fill={`url(#hatch-${prim.pattern})`}
                        stroke={isSel ? '#2563eb' : '#475569'}
                        strokeWidth={(isSel ? 2.5 : 1.2) / zoom}
                      />
                    </g>
                  );
                })}

              {/* LAYER 3: Red Site Boundary Polygon (敷地境界線) + Inner Fence (フェンス) + Edge Dimensions + Draggable Vertices */}
              {doc.sitePolygon.length >= 3 && (
                <g>
                  <polygon
                    points={doc.sitePolygon.map(p => `${p.x * WORLD_PX_PER_M},${p.y * WORLD_PX_PER_M}`).join(' ')}
                    fill={doc.underlay.kind === 'none' ? '#ffffff' : 'rgba(255,255,255,0.14)'}
                    stroke={styles.boundaryColor}
                    strokeWidth={styles.boundaryWidth / zoom}
                    strokeDasharray={`${12 / zoom} ${4 / zoom} ${2.5 / zoom} ${4 / zoom}`}
                  />

                  {/* Inner Fence Polygon (フェンス) */}
                  {fencePolygon.length >= 3 && (
                    <g>
                      <polygon
                        points={fencePolygon.map(p => `${p.x * WORLD_PX_PER_M},${p.y * WORLD_PX_PER_M}`).join(' ')}
                        fill="none"
                        stroke={styles.fenceColor}
                        strokeWidth={styles.fenceWidth / zoom}
                        strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                      />
                      {/* Fence label on top edge */}
                      <g
                        transform={`translate(${((fencePolygon[0].x + fencePolygon[1].x) / 2) * WORLD_PX_PER_M + 36 / zoom}, ${((fencePolygon[0].y + fencePolygon[1].y) / 2) * WORLD_PX_PER_M + 10 / zoom})`}
                        pointerEvents="none"
                      >
                        <rect
                          x={-34 / zoom}
                          y={-9 / zoom}
                          width={68 / zoom}
                          height={12 / zoom}
                          rx={2 / zoom}
                          fill="rgba(255,255,255,0.88)"
                          stroke={styles.fenceColor}
                          strokeWidth={0.7 / zoom}
                        />
                        <text
                          y={0}
                          textAnchor="middle"
                          fontSize={8 / zoom}
                          fontWeight="800"
                          fill={styles.fenceColor}
                        >
                          フェンス ({styles.fenceInsetM}m)
                        </text>
                      </g>
                    </g>
                  )}

                  {/* Edge lengths along Red 境界線 */}
                  {doc.sitePolygon.map((a, idx) => {
                    const b = doc.sitePolygon[(idx + 1) % doc.sitePolygon.length];
                    const lenM = Math.hypot(b.x - a.x, b.y - a.y);
                    const mx = ((a.x + b.x) / 2) * WORLD_PX_PER_M;
                    const my = ((a.y + b.y) / 2) * WORLD_PX_PER_M;
                    const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
                    const flip = ang > 90 || ang < -90 ? ang + 180 : ang;
                    return (
                      <g key={`edge-${idx}`} transform={`translate(${mx}, ${my}) rotate(${flip})`}>
                        <rect
                          x={-32 / zoom}
                          y={-15 / zoom}
                          width={64 / zoom}
                          height={13 / zoom}
                          rx={3 / zoom}
                          fill="rgba(255,255,255,0.92)"
                          stroke={styles.boundaryColor}
                          strokeWidth={0.8 / zoom}
                        />
                        <text
                          y={-5.5 / zoom}
                          textAnchor="middle"
                          fontSize={9 / zoom}
                          fontWeight="800"
                          fontFamily="monospace"
                          fill={styles.boundaryColor}
                        >
                          {idx === 0 ? `境界 ${lenM.toFixed(1)}m` : `${lenM.toFixed(1)}m`}
                        </text>
                      </g>
                    );
                  })}

                  {/* Draggable vertex handles in select mode */}
                  {tool === 'select' && !printMode &&
                    doc.sitePolygon.map((pt, idx) => (
                      <circle
                        key={`v-${idx}`}
                        cx={pt.x * WORLD_PX_PER_M}
                        cy={pt.y * WORLD_PX_PER_M}
                        r={5 / zoom}
                        fill="#ffffff"
                        stroke={styles.boundaryColor}
                        strokeWidth={2 / zoom}
                        className="cursor-move hover:fill-rose-100"
                        onMouseDown={e => {
                          e.stopPropagation();
                          dragSnapshotRef.current = doc;
                          dragMovedRef.current = false;
                          dragModeRef.current = { kind: 'vertex', index: idx };
                        }}
                      />
                    ))}
                </g>
              )}

              {/* LAYER 4: Overhead High-Voltage Lead-In Wire Preview (希望連系柱 <-> 構内1号柱) */}
              {konaiPole && renkeiPole && (
                <g>
                  <line
                    x1={renkeiPole.x * WORLD_PX_PER_M}
                    y1={renkeiPole.y * WORLD_PX_PER_M}
                    x2={konaiPole.x * WORLD_PX_PER_M}
                    y2={konaiPole.y * WORLD_PX_PER_M}
                    stroke="#7c3aed"
                    strokeWidth={2.2 / zoom}
                    strokeDasharray="6 4"
                  />
                  <text
                    x={((renkeiPole.x + konaiPole.x) / 2) * WORLD_PX_PER_M + 6 / zoom}
                    y={((renkeiPole.y + konaiPole.y) / 2) * WORLD_PX_PER_M}
                    fontSize={9.5 / zoom}
                    fontWeight="700"
                    fill="#6d28d9"
                  >
                    架空引込 ({Math.hypot(renkeiPole.x - konaiPole.x, renkeiPole.y - konaiPole.y).toFixed(1)}m)
                  </text>
                </g>
              )}

              {/* LAYER 5: Equipment (BESS + 3m Fire Halos, PCS, Cubicle/TR, 構内1号柱, 希望連系柱) */}
              {doc.equipment.map(eq => {
                const isSelected = selectedEquipId === eq.id;
                const isViolating = evaluation.violatingIds.has(eq.id);
                const cx = eq.x * WORLD_PX_PER_M;
                const cy = eq.y * WORLD_PX_PER_M;
                const wPx = eq.w * WORLD_PX_PER_M;
                const dPx = eq.d * WORLD_PX_PER_M;
                const firePadPx = doc.aiSpec.boundaryClearanceM * WORLD_PX_PER_M;

                const onEquipDown = (e: React.MouseEvent) => {
                  if (tool !== 'select' || printMode || e.button !== 0) return;
                  e.stopPropagation();
                  setSelectedEquipId(eq.id);
                  setSelectedPrimId(null);
                  const wPt = clientToWorld(e.clientX, e.clientY, true);
                  dragSnapshotRef.current = doc;
                  dragMovedRef.current = false;
                  dragModeRef.current = {
                    kind: 'equip',
                    id: eq.id,
                    startWorld: wPt,
                    origX: eq.x,
                    origY: eq.y
                  };
                };

                // Poles (構内1号柱 & 希望連系柱)
                if (eq.category === 'pole_konai' || eq.category === 'pole_renkei') {
                  const isKonai = eq.category === 'pole_konai';
                  const mainCol = isKonai ? '#dc2626' : '#7c3aed';
                  const bgCol = isKonai ? '#fef2f2' : '#f5f3ff';
                  return (
                    <g
                      key={eq.id}
                      transform={`translate(${cx}, ${cy})`}
                      onMouseDown={onEquipDown}
                      onContextMenu={e => handleContextMenu(e, eq.id)}
                      className="cursor-move"
                    >
                      {isSelected && (
                        <circle r={17 / zoom} fill="none" stroke="#2563eb" strokeWidth={2 / zoom} strokeDasharray="3 2" />
                      )}
                      <circle r={11} fill={bgCol} stroke={mainCol} strokeWidth={2.2} />
                      <circle r={4.5} fill={mainCol} />
                      <line x1={-11} y1={0} x2={11} y2={0} stroke={mainCol} strokeWidth={1.2} />
                      <line x1={0} y1={-11} x2={0} y2={11} stroke={mainCol} strokeWidth={1.2} />
                      <rect
                        x={14}
                        y={-12}
                        width={76}
                        height={24}
                        rx={3}
                        fill="rgba(255,255,255,0.92)"
                        stroke={mainCol}
                        strokeWidth={1}
                      />
                      <text x={18} y={-1} fontSize={9.5} fontWeight="800" fill={mainCol}>
                        {eq.label}
                      </text>
                      <text x={18} y={9} fontSize={7.5} fill="#475569">
                        {eq.sublabel || (isKonai ? 'PAS/分界点' : '電力柱')}
                      </text>
                    </g>
                  );
                }

                // Rectangular Equipment (BESS, PCS, Cubicle/Transformer)
                const fillMap: Record<string, string> = {
                  bess: isViolating ? '#fef2f2' : '#eff6ff',
                  pcs: '#ecfdf5',
                  cubicle: '#fffbeb'
                };
                const strokeMap: Record<string, string> = {
                  bess: isViolating ? '#dc2626' : '#002B49',
                  pcs: '#047857',
                  cubicle: '#b45309'
                };

                return (
                  <g
                    key={eq.id}
                    transform={`translate(${cx}, ${cy}) rotate(${eq.angleDeg})`}
                    onMouseDown={onEquipDown}
                    onContextMenu={e => handleContextMenu(e, eq.id)}
                    className="cursor-move"
                  >
                    {/* 3m / 1m Fire Clearance Zone around BESS */}
                    {eq.category === 'bess' && showFireZones && (
                      <rect
                        x={-wPx / 2 - firePadPx}
                        y={-dPx / 2 - firePadPx}
                        width={wPx + firePadPx * 2}
                        height={dPx + firePadPx * 2}
                        fill={isViolating ? 'url(#fire-halo-ng)' : 'url(#fire-halo-ok)'}
                        stroke={isViolating ? '#dc2626' : '#ea580c'}
                        strokeWidth={isViolating ? 1.8 : 1.1}
                        strokeDasharray="5 3"
                        pointerEvents="none"
                      />
                    )}

                    {/* Main Box */}
                    <rect
                      x={-wPx / 2}
                      y={-dPx / 2}
                      width={wPx}
                      height={dPx}
                      rx={2}
                      fill={fillMap[eq.category]}
                      stroke={isSelected ? '#2563eb' : strokeMap[eq.category]}
                      strokeWidth={isSelected ? Math.max(3, styles.equipmentStrokeWidth + 1) : styles.equipmentStrokeWidth}
                    />

                    {/* Subtle internal symbol detail */}
                    {eq.category === 'cubicle' && (
                      <g opacity={0.45}>
                        <circle cx={-wPx * 0.25} cy={0} r={Math.min(wPx, dPx) * 0.22} fill="none" stroke="#b45309" strokeWidth={1.3} />
                        <circle cx={-wPx * 0.13} cy={0} r={Math.min(wPx, dPx) * 0.22} fill="none" stroke="#b45309" strokeWidth={1.3} />
                      </g>
                    )}

                    {/* Labels (auto-scaled to stay strictly inside box width & height) */}
                    {(() => {
                      const titleStr = eq.label;
                      const dimStr = `${eq.w}×${eq.d}m`;
                      const titleWeightLen = Array.from(titleStr).reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 1.05 : 0.62), 0);
                      const titleSize = Math.min(10.5, Math.max(6.2, (wPx - 8) / Math.max(2, titleWeightLen)), dPx * 0.24);
                      const subFull = eq.sublabel ? `${dimStr} (${eq.sublabel})` : dimStr;
                      const showFullSub = wPx >= subFull.length * 4.5;
                      const subText = showFullSub ? subFull : eq.sublabel || dimStr;
                      const subSize = Math.min(8.2, Math.max(5.8, (wPx - 8) / Math.max(4, subText.length * 0.62)), dPx * 0.18);
                      return (
                        <>
                          <text
                            x={0}
                            y={-2}
                            textAnchor="middle"
                            fontSize={titleSize}
                            fontWeight="800"
                            fill={strokeMap[eq.category]}
                          >
                            {titleStr}
                          </text>
                          <text
                            x={0}
                            y={subSize + 1.5}
                            textAnchor="middle"
                            fontSize={subSize}
                            fontFamily="monospace"
                            fill="#475569"
                          >
                            {subText}
                          </text>
                        </>
                      );
                    })()}
                  </g>
                );
              })}

              {/* LAYER 6: CAD Primitives (Line, Rect, Circle, Arc, Leader, Text, Dimension) */}
              {doc.primitives
                .filter(p => p.type !== 'hatch')
                .map(prim => {
                  const isSel = selectedPrimId === prim.id;
                  const onPrimDown = (e: React.MouseEvent) => {
                    if (tool === 'select') {
                      e.stopPropagation();
                      setSelectedPrimId(prim.id);
                      setSelectedEquipId(null);
                    }
                  };

                  if (prim.type === 'line') {
                    return (
                      <line
                        key={prim.id}
                        x1={prim.x1 * WORLD_PX_PER_M}
                        y1={prim.y1 * WORLD_PX_PER_M}
                        x2={prim.x2 * WORLD_PX_PER_M}
                        y2={prim.y2 * WORLD_PX_PER_M}
                        stroke={isSel ? '#2563eb' : prim.color}
                        strokeWidth={(isSel ? 3.2 : prim.width || 2) / zoom}
                        strokeDasharray={prim.dashed ? '6 4' : undefined}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      />
                    );
                  }
                  if (prim.type === 'rect') {
                    return (
                      <rect
                        key={prim.id}
                        x={prim.x * WORLD_PX_PER_M}
                        y={prim.y * WORLD_PX_PER_M}
                        width={prim.w * WORLD_PX_PER_M}
                        height={prim.h * WORLD_PX_PER_M}
                        fill="rgba(255,255,255,0.06)"
                        stroke={isSel ? '#2563eb' : prim.color}
                        strokeWidth={(isSel ? Math.max(3, (prim.width || 1.8) + 1) : prim.width || 1.8) / zoom}
                        strokeDasharray={prim.dashed ? '6 4' : undefined}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      />
                    );
                  }
                  if (prim.type === 'circle') {
                    return (
                      <circle
                        key={prim.id}
                        cx={prim.cx * WORLD_PX_PER_M}
                        cy={prim.cy * WORLD_PX_PER_M}
                        r={prim.r * WORLD_PX_PER_M}
                        fill="none"
                        stroke={isSel ? '#2563eb' : prim.color}
                        strokeWidth={(isSel ? Math.max(3, (prim.width || 1.8) + 1) : prim.width || 1.8) / zoom}
                        strokeDasharray={prim.dashed ? '6 4' : undefined}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      />
                    );
                  }
                  if (prim.type === 'arc') {
                    const d = build3PointArcSvgPath(prim.p1, prim.p2, prim.p3, worldToSvg);
                    return (
                      <path
                        key={prim.id}
                        d={d}
                        fill="none"
                        stroke={isSel ? '#2563eb' : prim.color}
                        strokeWidth={(isSel ? Math.max(3, (prim.width || 2) + 1) : prim.width || 2) / zoom}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      />
                    );
                  }
                  if (prim.type === 'leader') {
                    const t = worldToSvg(prim.target);
                    const ePt = worldToSvg(prim.elbow);
                    const dir = ePt.x >= t.x ? 1 : -1;
                    const fSize = (prim.fontSizeM || 0.75) * WORLD_PX_PER_M * 0.72;
                    const shelfX = ePt.x + dir * Math.max(85, prim.text.length * fSize * 0.92);
                    const lw = prim.width || 1.6;
                    return (
                      <g
                        key={prim.id}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onDoubleClick={() => setTextModal({ mode: 'edit_prim', primId: prim.id, value: prim.text })}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      >
                        <line
                          x1={ePt.x}
                          y1={ePt.y}
                          x2={t.x}
                          y2={t.y}
                          stroke={isSel ? '#2563eb' : prim.color}
                          strokeWidth={(isSel ? lw + 1 : lw) / zoom}
                          markerEnd="url(#cad-arrow)"
                        />
                        <line
                          x1={ePt.x}
                          y1={ePt.y}
                          x2={shelfX}
                          y2={ePt.y}
                          stroke={isSel ? '#2563eb' : prim.color}
                          strokeWidth={(isSel ? lw + 1 : lw) / zoom}
                        />
                        <text
                          x={dir > 0 ? ePt.x + 4 : shelfX + 4}
                          y={ePt.y - 4}
                          fontSize={fSize}
                          fontWeight="700"
                          fill={isSel ? '#2563eb' : prim.color}
                        >
                          {prim.text}
                        </text>
                      </g>
                    );
                  }
                  if (prim.type === 'text') {
                    const p = worldToSvg({ x: prim.x, y: prim.y });
                    return (
                      <text
                        key={prim.id}
                        x={p.x}
                        y={p.y}
                        fontSize={prim.fontSizeM * WORLD_PX_PER_M * 0.72}
                        fontWeight="700"
                        fill={isSel ? '#2563eb' : prim.color}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onDoubleClick={() => setTextModal({ mode: 'edit_prim', primId: prim.id, value: prim.text })}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      >
                        {prim.text}
                      </text>
                    );
                  }
                  if (prim.type === 'dimension') {
                    const a = worldToSvg(prim.p1);
                    const b = worldToSvg(prim.p2);
                    const distM = Math.hypot(prim.p2.x - prim.p1.x, prim.p2.y - prim.p1.y);
                    const mx = (a.x + b.x) / 2;
                    const my = (a.y + b.y) / 2;
                    const dw = prim.width || 1.8;
                    const dFont = ((prim.fontSizeM || 0.65) * 14.5) / zoom;
                    const boxW = Math.max(66, dFont * 6.8 * zoom) / zoom;
                    const boxH = Math.max(15, dFont * 1.55 * zoom) / zoom;
                    const col = isSel ? '#2563eb' : prim.color;
                    return (
                      <g
                        key={prim.id}
                        className="cursor-pointer"
                        onMouseDown={onPrimDown}
                        onContextMenu={e => handleContextMenu(e, undefined, prim.id)}
                      >
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke={col}
                          strokeWidth={(isSel ? dw + 1 : dw) / zoom}
                        />
                        <circle cx={a.x} cy={a.y} r={(dw + 1.5) / zoom} fill={col} />
                        <circle cx={b.x} cy={b.y} r={(dw + 1.5) / zoom} fill={col} />
                        <rect
                          x={mx - boxW / 2}
                          y={my - boxH - 3 / zoom}
                          width={boxW}
                          height={boxH}
                          rx={3 / zoom}
                          fill="rgba(255,255,255,0.95)"
                          stroke={col}
                          strokeWidth={1 / zoom}
                        />
                        <text
                          x={mx}
                          y={my - 6 / zoom}
                          textAnchor="middle"
                          fontSize={dFont}
                          fontWeight="800"
                          fontFamily="monospace"
                          fill={col}
                        >
                          {distM.toFixed(2)}m
                        </text>
                      </g>
                    );
                  }
                  return null;
                })}

              {/* LAYER 7: LIVE RUBBER-BAND PREVIEW WHILE DRAWING */}
              {draftPoints.length > 0 && (
                <g pointerEvents="none">
                  {(tool === 'line' || tool === 'dimension' || tool === 'calibrate' || tool === 'leader') && (
                    <>
                      <line
                        x1={draftPoints[0].x * WORLD_PX_PER_M}
                        y1={draftPoints[0].y * WORLD_PX_PER_M}
                        x2={cursorWorld.x * WORLD_PX_PER_M}
                        y2={cursorWorld.y * WORLD_PX_PER_M}
                        stroke={tool === 'calibrate' ? '#d97706' : '#2563eb'}
                        strokeWidth={2 / zoom}
                        strokeDasharray="5 3"
                      />
                      <circle cx={draftPoints[0].x * WORLD_PX_PER_M} cy={draftPoints[0].y * WORLD_PX_PER_M} r={4.5 / zoom} fill="#f59e0b" />
                      <text
                        x={((draftPoints[0].x + cursorWorld.x) / 2) * WORLD_PX_PER_M}
                        y={((draftPoints[0].y + cursorWorld.y) / 2) * WORLD_PX_PER_M - 8 / zoom}
                        textAnchor="middle"
                        fontSize={11 / zoom}
                        fontWeight="800"
                        fontFamily="monospace"
                        fill={tool === 'calibrate' ? '#b45309' : '#1d4ed8'}
                      >
                        {Math.hypot(cursorWorld.x - draftPoints[0].x, cursorWorld.y - draftPoints[0].y).toFixed(2)}m
                      </text>
                    </>
                  )}
                  {tool === 'rect' && (
                    <rect
                      x={Math.min(draftPoints[0].x, cursorWorld.x) * WORLD_PX_PER_M}
                      y={Math.min(draftPoints[0].y, cursorWorld.y) * WORLD_PX_PER_M}
                      width={Math.abs(cursorWorld.x - draftPoints[0].x) * WORLD_PX_PER_M}
                      height={Math.abs(cursorWorld.y - draftPoints[0].y) * WORLD_PX_PER_M}
                      fill="rgba(37,99,235,0.08)"
                      stroke="#2563eb"
                      strokeWidth={1.8 / zoom}
                      strokeDasharray="5 3"
                    />
                  )}
                  {tool === 'circle' && (
                    <circle
                      cx={draftPoints[0].x * WORLD_PX_PER_M}
                      cy={draftPoints[0].y * WORLD_PX_PER_M}
                      r={Math.hypot(cursorWorld.x - draftPoints[0].x, cursorWorld.y - draftPoints[0].y) * WORLD_PX_PER_M}
                      fill="rgba(37,99,235,0.06)"
                      stroke="#2563eb"
                      strokeWidth={1.8 / zoom}
                      strokeDasharray="5 3"
                    />
                  )}
                  {tool === 'arc' && draftPoints.length === 1 && (
                    <line
                      x1={draftPoints[0].x * WORLD_PX_PER_M}
                      y1={draftPoints[0].y * WORLD_PX_PER_M}
                      x2={cursorWorld.x * WORLD_PX_PER_M}
                      y2={cursorWorld.y * WORLD_PX_PER_M}
                      stroke="#2563eb"
                      strokeWidth={1.8 / zoom}
                      strokeDasharray="4 3"
                    />
                  )}
                  {tool === 'arc' && draftPoints.length === 2 && (
                    <path
                      d={build3PointArcSvgPath(draftPoints[0], draftPoints[1], cursorWorld, worldToSvg)}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth={2 / zoom}
                      strokeDasharray="5 3"
                    />
                  )}
                  {(tool === 'site_poly' || tool === 'hatch') && (
                    <>
                      <polyline
                        points={[...draftPoints, cursorWorld]
                          .map(p => `${p.x * WORLD_PX_PER_M},${p.y * WORLD_PX_PER_M}`)
                          .join(' ')}
                        fill="rgba(37,99,235,0.08)"
                        stroke={tool === 'site_poly' ? '#002B49' : '#dc2626'}
                        strokeWidth={2 / zoom}
                        strokeDasharray="5 3"
                      />
                      {draftPoints.map((pt, i) => (
                        <circle
                          key={i}
                          cx={pt.x * WORLD_PX_PER_M}
                          cy={pt.y * WORLD_PX_PER_M}
                          r={(i === 0 ? 5.5 : 3.5) / zoom}
                          fill={i === 0 ? '#10b981' : '#2563eb'}
                        />
                      ))}
                    </>
                  )}
                </g>
              )}

              {/* LAYER 7B: LIVE SMART DISTANCE GUIDES (境界線・フェンス・最寄り機器へのリアルタイム距離表示) */}
              {liveGuides && !printMode && (
                <g data-live-guides="true" pointerEvents="none">
                  {/* Distance to Red 境界線 */}
                  {liveGuides.toBoundary && (
                    (() => {
                      const a = worldToSvg(liveGuides.toBoundary.fromPt);
                      const b = worldToSvg(liveGuides.toBoundary.toPt);
                      const mx = (a.x + b.x) / 2;
                      const my = (a.y + b.y) / 2;
                      const col = !liveGuides.toBoundary.inside ? '#dc2626' : '#e11d48';
                      return (
                        <g>
                          <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke={col}
                            strokeWidth={1.8 / zoom}
                            strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                          />
                          <circle cx={a.x} cy={a.y} r={2.8 / zoom} fill={col} />
                          <circle cx={b.x} cy={b.y} r={2.8 / zoom} fill={col} />
                          <rect
                            x={mx - 42 / zoom}
                            y={my - 9 / zoom}
                            width={84 / zoom}
                            height={15 / zoom}
                            rx={3 / zoom}
                            fill="#fff1f2"
                            stroke={col}
                            strokeWidth={1 / zoom}
                          />
                          <text
                            x={mx}
                            y={my + 1.5 / zoom}
                            textAnchor="middle"
                            fontSize={9 / zoom}
                            fontWeight="800"
                            fontFamily="monospace"
                            fill={col}
                          >
                            境界 {liveGuides.toBoundary.distM.toFixed(2)}m
                          </text>
                        </g>
                      );
                    })()
                  )}

                  {/* Distance to フェンス */}
                  {liveGuides.toFence && (
                    (() => {
                      const a = worldToSvg(liveGuides.toFence.fromPt);
                      const b = worldToSvg(liveGuides.toFence.toPt);
                      const mx = (a.x + b.x) / 2;
                      const my = (a.y + b.y) / 2 + 17 / zoom;
                      const col = '#15803d';
                      return (
                        <g>
                          <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke={col}
                            strokeWidth={1.5 / zoom}
                            strokeDasharray={`${3 / zoom} ${2 / zoom}`}
                          />
                          <rect
                            x={mx - 46 / zoom}
                            y={my - 9 / zoom}
                            width={92 / zoom}
                            height={15 / zoom}
                            rx={3 / zoom}
                            fill="#f0fdf4"
                            stroke={col}
                            strokeWidth={1 / zoom}
                          />
                          <text
                            x={mx}
                            y={my + 1.5 / zoom}
                            textAnchor="middle"
                            fontSize={8.5 / zoom}
                            fontWeight="800"
                            fontFamily="monospace"
                            fill={col}
                          >
                            ﾌｪﾝｽ {liveGuides.toFence.distM.toFixed(2)}m
                          </text>
                        </g>
                      );
                    })()
                  )}

                  {/* Distance to Nearest 1-2 Equipment Neighbors */}
                  {liveGuides.toNeighbors.map(nb => {
                    const a = worldToSvg(nb.fromPt);
                    const b = worldToSvg(nb.toPt);
                    const mx = (a.x + b.x) / 2;
                    const my = (a.y + b.y) / 2;
                    const col = nb.overlapping ? '#dc2626' : '#2563eb';
                    const labelText = `${nb.otherLabel}: ${nb.distM.toFixed(2)}m`;
                    const boxW = Math.max(82, labelText.length * 6.4) / zoom;
                    return (
                      <g key={nb.otherId}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke={col}
                          strokeWidth={1.8 / zoom}
                          strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                        />
                        <circle cx={a.x} cy={a.y} r={3 / zoom} fill={col} />
                        <circle cx={b.x} cy={b.y} r={3 / zoom} fill={col} />
                        <rect
                          x={mx - boxW / 2}
                          y={my - 9 / zoom}
                          width={boxW}
                          height={15 / zoom}
                          rx={3 / zoom}
                          fill="#eff6ff"
                          stroke={col}
                          strokeWidth={1 / zoom}
                        />
                        <text
                          x={mx}
                          y={my + 1.5 / zoom}
                          textAnchor="middle"
                          fontSize={8.8 / zoom}
                          fontWeight="800"
                          fontFamily="monospace"
                          fill={col}
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}

              {/* LAYER 8: AUTOCAD-STYLE PLOT WINDOW (PRINT FRAME SELECTION OVERLAY) */}
              {printMode && (() => {
                const f = printMode.frame;
                const fx = f.x * WORLD_PX_PER_M;
                const fy = f.y * WORLD_PX_PER_M;
                const fw = f.w * WORLD_PX_PER_M;
                const fh = f.h * WORLD_PX_PER_M;
                const isA4 = printMode.paper === 'A4_landscape';
                const estScale = Math.max(
                  10,
                  Math.round(Math.max((f.w * 1000) / (isA4 ? 270 : 385), (f.h * 1000) / (isA4 ? 172 : 248)))
                );
                const big = 200000;
                return (
                  <g data-print-frame-ui="true">
                    {/* 4-rect outside dim mask */}
                    <rect x={-big} y={-big} width={big * 2} height={big + fy} fill="rgba(15,23,42,0.42)" pointerEvents="none" />
                    <rect x={-big} y={fy + fh} width={big * 2} height={big} fill="rgba(15,23,42,0.42)" pointerEvents="none" />
                    <rect x={-big} y={fy} width={big + fx} height={fh} fill="rgba(15,23,42,0.42)" pointerEvents="none" />
                    <rect x={fx + fw} y={fy} width={big} height={fh} fill="rgba(15,23,42,0.42)" pointerEvents="none" />

                    {/* Crisp dashed print window box */}
                    <rect
                      x={fx}
                      y={fy}
                      width={fw}
                      height={fh}
                      fill="rgba(59,130,246,0.04)"
                      stroke="#2563eb"
                      strokeWidth={2.5 / zoom}
                      strokeDasharray={`${8 / zoom} ${4 / zoom}`}
                      className="cursor-move"
                    />
                    {/* Corner ticks */}
                    {[
                      [fx, fy],
                      [fx + fw, fy],
                      [fx + fw, fy + fh],
                      [fx, fy + fh]
                    ].map(([cx, cy], idx) => (
                      <rect
                        key={idx}
                        x={cx - 4 / zoom}
                        y={cy - 4 / zoom}
                        width={8 / zoom}
                        height={8 / zoom}
                        fill="#ffffff"
                        stroke="#2563eb"
                        strokeWidth={2 / zoom}
                        pointerEvents="none"
                      />
                    ))}
                    {/* Frame dimension & estimated print scale badge (inside top-left so it never clips) */}
                    <g transform={`translate(${fx + 6 / zoom}, ${fy + 6 / zoom})`} pointerEvents="none">
                      <rect
                        x={0}
                        y={0}
                        width={240 / zoom}
                        height={19 / zoom}
                        rx={4 / zoom}
                        fill="#2563eb"
                      />
                      <text
                        x={8 / zoom}
                        y={13 / zoom}
                        fontSize={10.5 / zoom}
                        fontWeight="800"
                        fontFamily="monospace"
                        fill="#ffffff"
                      >
                        印刷枠: {f.w.toFixed(1)}m × {f.h.toFixed(1)}m (目安 S≈1:{estScale})
                      </text>
                    </g>
                  </g>
                );
              })()}
            </g>
          </svg>

          {/* Floating Bottom-Left Summary Pill */}
          <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-3 text-[11px] pointer-events-auto">
            <div className="flex items-center gap-1.5">
              {evaluation.firePass ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              )}
              <span className={`font-bold ${evaluation.firePass ? 'text-emerald-700' : 'text-rose-700'}`}>
                {evaluation.firePass ? '消防離隔 適合 (PASS)' : '離隔距離 要確認'}
              </span>
            </div>
            <span className="text-slate-300">|</span>
            <span className="font-mono text-slate-700">
              敷地: <strong>{evaluation.areaM2.toFixed(0)}㎡</strong> ({evaluation.tsubo.toFixed(0)}坪)
            </span>
            <span className="text-slate-300 hidden sm:inline">|</span>
            <span className="font-mono text-slate-700 hidden sm:inline">
              BESS: <strong>{evaluation.bessCount}台</strong> ({(evaluation.totalKwh / 1000).toFixed(2)} MWh)
            </span>
          </div>
        </div>

        {/* RIGHT COMPACT INSPECTOR PANEL (296px, Collapsible) */}
        {isInspectorOpen && (
          <aside className="w-[296px] bg-white border-l border-slate-200 flex flex-col overflow-y-auto shrink-0 z-10 text-xs">
            {/* CASE A: Selected Equipment Properties */}
            {selectedEquip ? (
              <div className="p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase font-bold text-blue-700">SELECTED EQUIPMENT</span>
                    <h3 className="text-sm font-bold text-[#002B49]">{selectedEquip.label}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEquipId(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">機器名称</label>
                    <input
                      type="text"
                      value={selectedEquip.label}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          equipment: prev.equipment.map(item =>
                            item.id === selectedEquip.id ? { ...item, label: e.target.value } : item
                          )
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs font-semibold"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">補足ラベル（容量・備考）</label>
                    <input
                      type="text"
                      value={selectedEquip.sublabel || ''}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          equipment: prev.equipment.map(item =>
                            item.id === selectedEquip.id ? { ...item, sublabel: e.target.value } : item
                          )
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">幅 W (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      value={selectedEquip.w}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          equipment: prev.equipment.map(item =>
                            item.id === selectedEquip.id ? { ...item, w: Math.max(0.5, parseFloat(e.target.value) || 1) } : item
                          )
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">奥行 D (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      value={selectedEquip.d}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          equipment: prev.equipment.map(item =>
                            item.id === selectedEquip.id ? { ...item, d: Math.max(0.5, parseFloat(e.target.value) || 1) } : item
                          )
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-xs"
                    />
                  </div>

                  <div className="col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] font-bold text-slate-500">回転角度 ({selectedEquip.angleDeg}°)</label>
                      <button
                        type="button"
                        onClick={() => rotateSelectedEquip(selectedEquip.id, 90)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[10px] cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>+90°</span>
                      </button>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="360"
                      step="1"
                      value={selectedEquip.angleDeg}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          equipment: prev.equipment.map(item =>
                            item.id === selectedEquip.id ? { ...item, angleDeg: parseFloat(e.target.value) } : item
                          )
                        }))
                      }
                      className="w-full accent-[#002B49]"
                    />
                  </div>
                </div>

                {/* Live Distance Readout & Precision Spacing Controls (境界線・フェンス・他機器への距離指定) */}
                {liveGuides && (
                  <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                    <div className="text-[10.5px] font-bold text-[#002B49] flex items-center justify-between">
                      <span>リアルタイム距離計測</span>
                      <span className="font-mono text-[9.5px] text-blue-700">ドラッグ中も自動更新</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1 text-[11px] font-mono bg-white p-2 rounded-lg border border-blue-100">
                      {liveGuides.toBoundary && (
                        <div className="flex justify-between">
                          <span className="text-rose-700 font-sans font-bold">境界線 (赤) まで:</span>
                          <strong className="text-rose-700">{liveGuides.toBoundary.distM.toFixed(2)} m</strong>
                        </div>
                      )}
                      {liveGuides.toFence && (
                        <div className="flex justify-between">
                          <span className="text-emerald-700 font-sans font-bold">フェンス まで:</span>
                          <strong className="text-emerald-700">{liveGuides.toFence.distM.toFixed(2)} m</strong>
                        </div>
                      )}
                      {liveGuides.toNeighbors[0] && (
                        <div className="flex justify-between">
                          <span className="text-blue-700 font-sans font-bold truncate max-w-[140px]">
                            最寄り ({liveGuides.toNeighbors[0].otherLabel}):
                          </span>
                          <strong className="text-blue-700">{liveGuides.toNeighbors[0].distM.toFixed(2)} m</strong>
                        </div>
                      )}
                    </div>

                    {/* A. Set Exact Distance to 境界線 or フェンス */}
                    <div className="space-y-1.5 pt-1 border-t border-blue-200/70">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold text-slate-700">境界線/フェンスから指定配置</span>
                        <div className="flex bg-white rounded border border-slate-200 p-0.5 text-[9.5px] font-bold">
                          <button
                            type="button"
                            onClick={() => setSpacingTargetKind('boundary')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              spacingTargetKind === 'boundary' ? 'bg-rose-600 text-white' : 'text-slate-600'
                            }`}
                          >
                            境界線
                          </button>
                          <button
                            type="button"
                            onClick={() => setSpacingTargetKind('fence')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              spacingTargetKind === 'fence' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                            }`}
                          >
                            フェンス
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={spacingBoundDistM}
                          onChange={e => setSpacingBoundDistM(e.target.value)}
                          className="w-16 px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                        />
                        <span className="text-[10px] font-mono text-slate-500">m</span>
                        {['1.0', '1.5', '3.0'].map(v => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setSpacingBoundDistM(v)}
                            className="px-1.5 py-0.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-mono font-bold text-slate-700 cursor-pointer"
                          >
                            {v}m
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { side: 'top', label: '上辺から' },
                            { side: 'bottom', label: '下辺から' },
                            { side: 'left', label: '左辺から' },
                            { side: 'right', label: '右辺から' }
                          ] as const
                        ).map(b => (
                          <button
                            key={b.side}
                            type="button"
                            onClick={() =>
                              alignEquipmentToPerimeter(
                                selectedEquip.id,
                                b.side,
                                spacingTargetKind,
                                parseFloat(spacingBoundDistM) || 0
                              )
                            }
                            className="py-1 rounded bg-white hover:bg-[#002B49] hover:text-white border border-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer transition-colors"
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* B. Set Exact Distance to Another Equipment Item */}
                    {doc.equipment.length > 1 && (
                      <div className="space-y-1.5 pt-1.5 border-t border-blue-200/70">
                        <span className="block text-[10px] font-bold text-slate-700">他機器からの離隔距離を指定配置</span>
                        <div className="flex gap-1">
                          <select
                            value={
                              spacingRefEquipId && doc.equipment.some(e => e.id === spacingRefEquipId && e.id !== selectedEquip.id)
                                ? spacingRefEquipId
                                : doc.equipment.find(e => e.id !== selectedEquip.id)?.id || ''
                            }
                            onChange={e => setSpacingRefEquipId(e.target.value)}
                            className="flex-1 px-1.5 py-1 border border-slate-300 rounded text-[11px] bg-white font-semibold min-w-0"
                          >
                            {doc.equipment
                              .filter(e => e.id !== selectedEquip.id)
                              .map(other => (
                                <option key={other.id} value={other.id}>
                                  {other.label}
                                </option>
                              ))}
                          </select>
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={spacingEquipDistM}
                            onChange={e => setSpacingEquipDistM(e.target.value)}
                            className="w-14 px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                          />
                          <span className="self-center text-[10px] font-mono text-slate-500">m</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {(
                            [
                              { dir: 'left', label: '左隣へ' },
                              { dir: 'right', label: '右隣へ' },
                              { dir: 'top', label: '上側へ' },
                              { dir: 'bottom', label: '下側へ' }
                            ] as const
                          ).map(b => (
                            <button
                              key={b.dir}
                              type="button"
                              onClick={() => {
                                const refId =
                                  spacingRefEquipId && doc.equipment.some(e => e.id === spacingRefEquipId && e.id !== selectedEquip.id)
                                    ? spacingRefEquipId
                                    : doc.equipment.find(e => e.id !== selectedEquip.id)?.id;
                                if (refId) {
                                  alignEquipmentToOther(selectedEquip.id, refId, b.dir, parseFloat(spacingEquipDistM) || 0);
                                }
                              }}
                              className="py-1 rounded bg-white hover:bg-blue-600 hover:text-white border border-blue-300 text-[10px] font-bold text-blue-800 cursor-pointer transition-colors"
                            >
                              {b.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => duplicateEquip(selectedEquip.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>複製</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSelection(selectedEquip.id, null)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>削除</span>
                  </button>
                </div>
              </div>
            ) : selectedPrim ? (
              /* CASE B: Selected Primitive Properties */
              <div className="p-3.5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase font-bold text-slate-500">CAD OBJECT</span>
                    <h3 className="text-sm font-bold text-[#002B49]">{selectedPrim.type.toUpperCase()}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPrimId(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(selectedPrim.type === 'text' || selectedPrim.type === 'leader') && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">注記・テキスト内容</label>
                    <input
                      type="text"
                      value={selectedPrim.text}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          primitives: prev.primitives.map(p =>
                            p.id === selectedPrim.id && (p.type === 'text' || p.type === 'leader')
                              ? { ...p, text: e.target.value }
                              : p
                          )
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                    />
                  </div>
                )}

                {selectedPrim.type === 'hatch' && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">ハッチング種別</label>
                    <select
                      value={selectedPrim.pattern}
                      onChange={e =>
                        commitDoc(prev => ({
                          ...prev,
                          primitives: prev.primitives.map(p =>
                            p.id === selectedPrim.id && p.type === 'hatch'
                              ? { ...p, pattern: e.target.value as HatchPatternType }
                              : p
                          )
                        }))
                      }
                      className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                    >
                      <option value="diagonal_red">赤斜線（消防保有空地等）</option>
                      <option value="diagonal_gray">グレー斜線（コンクリート基礎）</option>
                      <option value="cross_blue">青クロス（ケーブルトレンチ）</option>
                      <option value="dots_concrete">ドット（砕石・舗装）</option>
                    </select>
                  </div>
                )}

                {/* Color Picker for Text, Leader, Dim, Line, Rect, Circle, Arc */}
                {selectedPrim.type !== 'hatch' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-slate-500">色（文字・線・寸法カラー）</label>
                      <input
                        type="color"
                        value={selectedPrim.color}
                        onChange={e => {
                          const c = e.target.value;
                          commitDoc(prev => ({
                            ...prev,
                            primitives: prev.primitives.map(p =>
                              p.id === selectedPrim.id && p.type !== 'hatch' ? { ...p, color: c } : p
                            )
                          }));
                        }}
                        className="w-6 h-5 p-0 border border-slate-300 rounded cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CAD_COLOR_SWATCHES.map(col => (
                        <button
                          key={col}
                          type="button"
                          onClick={() =>
                            commitDoc(prev => ({
                              ...prev,
                              primitives: prev.primitives.map(p =>
                                p.id === selectedPrim.id && p.type !== 'hatch' ? { ...p, color: col } : p
                              )
                            }))
                          }
                          style={{ backgroundColor: col }}
                          className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                            selectedPrim.color.toLowerCase() === col.toLowerCase()
                              ? 'border-amber-400 scale-110 shadow'
                              : 'border-slate-300'
                          }`}
                          title={col}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Line Width Slider (for Line, Rect, Circle, Arc, Leader, Dimension) */}
                {selectedPrim.type !== 'text' && selectedPrim.type !== 'hatch' && (
                  <div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-0.5">
                      <span>線幅（印刷時の太さ）</span>
                      <span className="font-mono text-slate-700">{(selectedPrim.width || 1.8).toFixed(1)} px</span>
                    </div>
                    <input
                      type="range"
                      min="0.8"
                      max="6.0"
                      step="0.2"
                      value={selectedPrim.width || 1.8}
                      onChange={e => {
                        const w = parseFloat(e.target.value);
                        commitDoc(prev => ({
                          ...prev,
                          primitives: prev.primitives.map(p =>
                            p.id === selectedPrim.id && p.type !== 'text' && p.type !== 'hatch' ? { ...p, width: w } : p
                          )
                        }));
                      }}
                      className="w-full accent-[#002B49]"
                    />
                  </div>
                )}

                {/* Font Size Slider (for Text, Leader, Dimension) */}
                {(selectedPrim.type === 'text' || selectedPrim.type === 'leader' || selectedPrim.type === 'dimension') && (
                  <div>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-0.5">
                      <span>文字サイズ</span>
                      <span className="font-mono text-slate-700">
                        {(selectedPrim.fontSizeM || (selectedPrim.type === 'dimension' ? 0.65 : 0.85)).toFixed(2)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.35"
                      max="2.5"
                      step="0.05"
                      value={selectedPrim.fontSizeM || (selectedPrim.type === 'dimension' ? 0.65 : 0.85)}
                      onChange={e => {
                        const fs = parseFloat(e.target.value);
                        commitDoc(prev => ({
                          ...prev,
                          primitives: prev.primitives.map(p =>
                            p.id === selectedPrim.id && (p.type === 'text' || p.type === 'leader' || p.type === 'dimension')
                              ? { ...p, fontSizeM: fs }
                              : p
                          )
                        }));
                      }}
                      className="w-full accent-[#002B49]"
                    />
                  </div>
                )}

                {/* Dashed Toggle (for Line, Rect, Circle) */}
                {(selectedPrim.type === 'line' || selectedPrim.type === 'rect' || selectedPrim.type === 'circle') && (
                  <label className="flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer">
                    <span>破線表示 (Dashed)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedPrim.dashed)}
                      onChange={e => {
                        const d = e.target.checked;
                        commitDoc(prev => ({
                          ...prev,
                          primitives: prev.primitives.map(p =>
                            p.id === selectedPrim.id && (p.type === 'line' || p.type === 'rect' || p.type === 'circle')
                              ? { ...p, dashed: d }
                              : p
                          )
                        }));
                      }}
                      className="rounded accent-[#002B49]"
                    />
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => deleteSelection(null, selectedPrim.id)}
                  className="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>この作図オブジェクトを削除</span>
                </button>
              </div>
            ) : (
              /* CASE C: Project Info, Underlay Controls, AI Layout Spec & Fire Safety Verdict */
              <div className="p-3.5 space-y-4">
                {/* 1. Project & Preset */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">PROJECT / 案件情報</span>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'hv_2mw', label: '2MW' },
                          { id: 'ehv_10mw', label: '10MW' },
                          { id: 'fip_kyushu', label: 'FIP' }
                        ] as const
                      ).map(pr => (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() => onLoadPreset(pr.id)}
                          className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                        >
                          {pr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={project.projectName}
                    onChange={e => onUpdateProject({ ...project, projectName: e.target.value })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs font-bold text-[#002B49]"
                    placeholder="案件名"
                  />
                  <select
                    value={project.epcoArea}
                    onChange={e => onUpdateProject({ ...project, epcoArea: e.target.value as EpcoAreaId })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs bg-white"
                  >
                    {Object.values(EPCO_AREAS).map(a => (
                      <option key={a.id} value={a.id}>
                        {a.ja} ({a.en})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Underlay Layer Controls (if PDF / Satellite loaded) */}
                {doc.underlay.kind !== 'none' && (
                  <div className="p-2.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-sky-900 truncate max-w-[160px]" title={doc.underlay.name}>
                        下絵: {doc.underlay.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setShowUnderlay(v => !v)}
                          className="p-1 rounded hover:bg-sky-100 text-sky-800 cursor-pointer"
                          title="表示/非表示"
                        >
                          {showUnderlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitDoc(prev => ({
                              ...prev,
                              underlay: { ...prev.underlay, locked: !prev.underlay.locked }
                            }))
                          }
                          className="p-1 rounded hover:bg-sky-100 text-sky-800 cursor-pointer"
                          title={doc.underlay.locked ? 'ロック解除して下絵をドラッグ移動' : '下絵をロック'}
                        >
                          {doc.underlay.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5 text-amber-600" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitDoc(prev => ({
                              ...prev,
                              underlay: { ...prev.underlay, kind: 'none', imageUrl: '', name: '' }
                            }))
                          }
                          className="p-1 rounded hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="下絵を削除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-sky-800">
                      <span>
                        {doc.underlay.kind === 'satellite_map'
                          ? `無制限ライブ地図 (Z${liveMapState?.tileZoom || 18})`
                          : `実寸: ${doc.underlay.worldWidthM}m × ${doc.underlay.worldHeightM}m`}
                      </span>
                      <span>透過 {Math.round(doc.underlay.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.15"
                      max="1"
                      step="0.05"
                      value={doc.underlay.opacity}
                      onChange={e =>
                        setDoc(prev => ({
                          ...prev,
                          underlay: { ...prev.underlay, opacity: parseFloat(e.target.value) }
                        }))
                      }
                      className="w-full accent-sky-600"
                    />
                  </div>
                )}

                {/* 2B. Line Width, Red 境界線, フェンス & Dim/Text Default Style Controls */}
                <div className="p-3 rounded-xl bg-rose-50/40 border border-rose-200/80 space-y-2.5">
                  <div className="text-[11px] font-bold text-[#002B49] flex items-center justify-between">
                    <span>境界線(赤)・フェンス・線幅設定</span>
                    <span className="text-[9.5px] font-mono text-rose-700">印刷品質調整</span>
                  </div>

                  {/* Boundary Line (境界線) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-bold text-rose-700">敷地境界線（外周）</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-slate-600">{styles.boundaryWidth.toFixed(1)}px</span>
                        <input
                          type="color"
                          value={styles.boundaryColor}
                          onChange={e => updateStyles({ boundaryColor: e.target.value })}
                          className="w-5 h-4 p-0 border border-slate-300 rounded cursor-pointer"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      min="1.0"
                      max="6.0"
                      step="0.2"
                      value={styles.boundaryWidth}
                      onChange={e => updateStyles({ boundaryWidth: parseFloat(e.target.value) })}
                      className="w-full accent-rose-600"
                    />
                  </div>

                  {/* Fence (フェンス) */}
                  <div className="space-y-1 pt-1.5 border-t border-rose-200/60">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <label className="flex items-center gap-1.5 font-bold text-emerald-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={styles.fenceEnabled}
                          onChange={e => updateStyles({ fenceEnabled: e.target.checked })}
                          className="rounded accent-emerald-600"
                        />
                        <span>フェンス表示</span>
                      </label>
                      <div className="flex items-center gap-1">
                        <span className="text-[9.5px] text-slate-500">境界から</span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="5"
                          value={styles.fenceInsetM}
                          onChange={e => updateStyles({ fenceInsetM: Math.max(0, parseFloat(e.target.value) || 0) })}
                          className="w-12 px-1 py-0.5 border border-slate-300 rounded font-mono text-[10.5px] bg-white"
                        />
                        <span className="text-[9.5px] font-mono text-slate-500">m</span>
                        <input
                          type="color"
                          value={styles.fenceColor}
                          onChange={e => updateStyles({ fenceColor: e.target.value })}
                          className="w-5 h-4 p-0 border border-slate-300 rounded cursor-pointer"
                        />
                      </div>
                    </div>
                    {styles.fenceEnabled && (
                      <input
                        type="range"
                        min="0.8"
                        max="4.5"
                        step="0.2"
                        value={styles.fenceWidth}
                        onChange={e => updateStyles({ fenceWidth: parseFloat(e.target.value) })}
                        className="w-full accent-emerald-600"
                        title={`フェンス線幅 ${styles.fenceWidth}px`}
                      />
                    )}
                  </div>

                  {/* Equipment Outline, New Line & Dim Default Width/Color */}
                  <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-rose-200/60 text-[10px]">
                    <div>
                      <div className="flex justify-between font-bold text-slate-600">
                        <span>機器枠線幅</span>
                        <span className="font-mono">{styles.equipmentStrokeWidth.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min="1.0"
                        max="4.5"
                        step="0.2"
                        value={styles.equipmentStrokeWidth}
                        onChange={e => updateStyles({ equipmentStrokeWidth: parseFloat(e.target.value) })}
                        className="w-full accent-[#002B49]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between font-bold text-slate-600">
                        <span>新規作図線幅</span>
                        <span className="font-mono">{activeStrokeWidth.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min="0.8"
                        max="5.0"
                        step="0.2"
                        value={activeStrokeWidth}
                        onChange={e => setActiveStrokeWidth(parseFloat(e.target.value))}
                        className="w-full accent-[#002B49]"
                      />
                    </div>
                    <div className="col-span-2 flex items-center justify-between pt-0.5">
                      <span className="font-bold text-slate-600">新規 Dim (寸法) 色・太さ</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={styles.dimColor}
                          onChange={e => updateStyles({ dimColor: e.target.value })}
                          className="w-5 h-4 p-0 border border-slate-300 rounded cursor-pointer"
                        />
                        <input
                          type="range"
                          min="0.8"
                          max="4.5"
                          step="0.2"
                          value={styles.dimWidth}
                          onChange={e => updateStyles({ dimWidth: parseFloat(e.target.value) })}
                          className="w-16 accent-emerald-700"
                        />
                        <span className="font-mono text-slate-600">{styles.dimWidth.toFixed(1)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. AI Auto-Layout Equipment Dimensions */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#002B49] flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                      <span>AI自動配置 機器寸法</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRunAiLayout()}
                      className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      再配置
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500">BESS台数</label>
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={doc.aiSpec.bessCount}
                        onChange={e =>
                          setDoc(prev => ({
                            ...prev,
                            aiSpec: { ...prev.aiSpec, bessCount: Math.max(1, parseInt(e.target.value) || 1) }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500">BESS幅(m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={doc.aiSpec.bessW}
                        onChange={e =>
                          setDoc(prev => ({
                            ...prev,
                            aiSpec: { ...prev.aiSpec, bessW: Math.max(1, parseFloat(e.target.value) || 6.06) }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500">BESS奥(m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={doc.aiSpec.bessD}
                        onChange={e =>
                          setDoc(prev => ({
                            ...prev,
                            aiSpec: { ...prev.aiSpec, bessD: Math.max(1, parseFloat(e.target.value) || 2.44) }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500">kWh/台</label>
                      <input
                        type="number"
                        step="50"
                        value={doc.aiSpec.bessKwhEach}
                        onChange={e =>
                          setDoc(prev => ({
                            ...prev,
                            aiSpec: { ...prev.aiSpec, bessKwhEach: Math.max(100, parseInt(e.target.value) || 2036) }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500">変圧器幅(m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={doc.aiSpec.cubicleW}
                        onChange={e =>
                          setDoc(prev => ({
                            ...prev,
                            aiSpec: { ...prev.aiSpec, cubicleW: Math.max(1, parseFloat(e.target.value) || 4.2) }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500">変圧器奥(m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={doc.aiSpec.cubicleD}
                        onChange={e =>
                          setDoc(prev => ({
                            ...prev,
                            aiSpec: { ...prev.aiSpec, cubicleD: Math.max(1, parseFloat(e.target.value) || 2.5) }
                          }))
                        }
                        className="w-full px-1.5 py-1 border border-slate-300 rounded font-mono text-xs bg-white"
                      />
                    </div>
                  </div>

                  {/* Firewall 3m -> 1m toggle */}
                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <span className="text-[11px] text-slate-700 font-medium">耐火壁緩和（保有空地 3m→1m）</span>
                    <input
                      type="checkbox"
                      checked={doc.aiSpec.hasFirewall}
                      onChange={e => {
                        const fw = e.target.checked;
                        const nextSpec: AiLayoutSpec = {
                          ...doc.aiSpec,
                          hasFirewall: fw,
                          boundaryClearanceM: fw ? 1.0 : 3.0,
                          interGapM: fw ? 1.5 : 3.0
                        };
                        handleRunAiLayout(nextSpec);
                      }}
                      className="rounded accent-[#002B49]"
                    />
                  </label>
                </div>

                {/* 4. Quick Add Poles & Equipment (compact mobile/narrow fallback) */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">QUICK STAMP / 機器追加</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { cat: 'bess', label: 'BESSコンテナ' },
                        { cat: 'cubicle', label: 'キュービクル/変圧器' },
                        { cat: 'pcs', label: 'PCS (パワコン)' },
                        { cat: 'pole_konai', label: '構内1号柱' },
                        { cat: 'pole_renkei', label: '希望連系柱' }
                      ] as { cat: EquipmentCategory; label: string }[]
                    ).map(item => (
                      <button
                        key={item.cat}
                        type="button"
                        onClick={() => {
                          const cx =
                            doc.sitePolygon.length >= 3
                              ? doc.sitePolygon.reduce((s, p) => s + p.x, 0) / doc.sitePolygon.length
                              : 25;
                          const cy =
                            doc.sitePolygon.length >= 3
                              ? doc.sitePolygon.reduce((s, p) => s + p.y, 0) / doc.sitePolygon.length
                              : 18;
                          addEquipmentAt(item.cat, { x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) });
                        }}
                        className="flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 hover:border-[#002B49] hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-blue-600 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5. Live Fire Code & Pole Check Card */}
                <div
                  className={`p-3 rounded-xl border space-y-1.5 ${
                    evaluation.firePass ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50/80 border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs flex items-center gap-1 text-slate-800">
                      <ShieldCheck className={`w-4 h-4 ${evaluation.firePass ? 'text-emerald-600' : 'text-rose-600'}`} />
                      <span>消防法・配置照査</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowFireZones(v => !v)}
                      className="text-[10px] font-bold text-slate-600 underline cursor-pointer"
                    >
                      {showFireZones ? '離隔枠OFF' : '離隔枠ON'}
                    </button>
                  </div>
                  <div className="text-[11px] space-y-0.5 text-slate-700 font-mono">
                    <div className="flex justify-between">
                      <span>境界最小離隔:</span>
                      <strong className={evaluation.minBoundaryM < doc.aiSpec.boundaryClearanceM - 0.05 ? 'text-rose-700' : 'text-emerald-700'}>
                        {evaluation.minBoundaryM < 0 ? '敷地外' : `${evaluation.minBoundaryM.toFixed(2)} m`} (要{doc.aiSpec.boundaryClearanceM}m)
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>機器間最小離隔:</span>
                      <strong className={evaluation.minInterM < doc.aiSpec.interGapM - 0.05 ? 'text-rose-700' : 'text-emerald-700'}>
                        {evaluation.minInterM < 0 ? '重複' : `${evaluation.minInterM.toFixed(2)} m`} (要{doc.aiSpec.interGapM}m)
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>電柱配置:</span>
                      <span>
                        1号柱:{evaluation.hasKonaiPole ? '○' : '未'} / 連系柱:{evaluation.hasRenkeiPole ? '○' : '未'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 6. Direct Quotation Funnel CTA */}
                {onRequestDesignQuote && (
                  <button
                    type="button"
                    onClick={onRequestDesignQuote}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#d81a28] hover:bg-[#b51420] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>この配置図で正式設計・見積を依頼</span>
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* RIGHT-CLICK CONTEXT MENU (Flexible AutoCAD-style Quick Actions) */}
      {contextMenu && (
        <div
          style={{ left: contextMenu.screenX, top: contextMenu.screenY }}
          className="fixed z-50 w-56 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 text-xs overflow-hidden"
          onMouseLeave={() => setContextMenu(null)}
        >
          {contextMenu.equipId ? (
            <>
              <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 border-b border-slate-100">
                機器操作
              </div>
              <button
                type="button"
                onClick={() => {
                  rotateSelectedEquip(contextMenu.equipId!, 90);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-blue-600" />
                <span>90°回転 (R)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  duplicateEquip(contextMenu.equipId!);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>複製 (Duplicate)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteSelection(contextMenu.equipId, null);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 font-bold text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>削除 (Delete)</span>
              </button>
            </>
          ) : contextMenu.primId ? (
            <>
              <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 border-b border-slate-100">
                作図オブジェクト操作
              </div>
              {(() => {
                const p = doc.primitives.find(x => x.id === contextMenu.primId);
                if (p && (p.type === 'text' || p.type === 'leader')) {
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setTextModal({ mode: 'edit_prim', primId: p.id, value: p.text });
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-700 cursor-pointer"
                    >
                      <Type className="w-3.5 h-3.5 text-blue-600" />
                      <span>テキスト編集</span>
                    </button>
                  );
                }
                return null;
              })()}
              <button
                type="button"
                onClick={() => {
                  deleteSelection(null, contextMenu.primId);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 font-bold text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>削除 (Delete)</span>
              </button>
            </>
          ) : (
            <>
              <div className="px-3 py-1 text-[10px] font-mono font-bold text-slate-400 border-b border-slate-100">
                この位置 ({contextMenu.worldPt.x}m, {contextMenu.worldPt.y}m) に追加
              </div>
              <button
                type="button"
                onClick={() => {
                  addEquipmentAt('bess', contextMenu.worldPt);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-blue-50 font-semibold text-slate-800 cursor-pointer"
              >
                + BESSコンテナを配置
              </button>
              <button
                type="button"
                onClick={() => {
                  addEquipmentAt('cubicle', contextMenu.worldPt);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-amber-50 font-semibold text-slate-800 cursor-pointer"
              >
                + キュービクル / 変圧器
              </button>
              <button
                type="button"
                onClick={() => {
                  addEquipmentAt('pcs', contextMenu.worldPt);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-emerald-50 font-semibold text-slate-800 cursor-pointer"
              >
                + PCS (パワコン)
              </button>
              <button
                type="button"
                onClick={() => {
                  addEquipmentAt('pole_konai', contextMenu.worldPt);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-rose-50 font-bold text-rose-700 cursor-pointer"
              >
                + 構内1号柱 (PAS/分界点)
              </button>
              <button
                type="button"
                onClick={() => {
                  addEquipmentAt('pole_renkei', contextMenu.worldPt);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-purple-50 font-bold text-purple-700 cursor-pointer"
              >
                + 希望連系柱 (電力柱)
              </button>

              <div className="my-1 border-t border-slate-100" />
              <div className="px-3 py-0.5 text-[10px] font-mono font-bold text-slate-400">作図・ツール切替</div>
              <div className="grid grid-cols-2 gap-0.5 px-1.5 py-1">
                {(
                  [
                    { id: 'line', label: '線分' },
                    { id: 'rect', label: '矩形' },
                    { id: 'circle', label: '円' },
                    { id: 'arc', label: '3点円弧' },
                    { id: 'hatch', label: 'ハッチ' },
                    { id: 'leader', label: '引出線' },
                    { id: 'text', label: '文字' },
                    { id: 'dimension', label: '寸法' }
                  ] as { id: CadToolMode; label: string }[]
                ).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTool(t.id);
                      setDraftPoints([]);
                      setContextMenu(null);
                    }}
                    className="px-2 py-1 text-left rounded hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setTool('site_poly');
                  setDraftPoints([]);
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
              >
                敷地境界ポリゴンを描画
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRunAiLayout();
                  setContextMenu(null);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-indigo-50 font-bold text-indigo-700 flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI自動配置を実行</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* MODAL 1: 2-POINT SCALE CALIBRATION (2点縮尺合わせ) */}
      {calibrateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-[#002B49] flex items-center gap-1.5">
                <Scaling className="w-4 h-4 text-amber-600" />
                <span>PDF公図 2点縮尺合わせ</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCalibrateModal(null);
                  setDraftPoints([]);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              選択した2点間の現在の図上長さは <strong className="font-mono">{calibrateModal.measuredM.toFixed(2)} m</strong> です。実際の境界距離（メートル）を入力すると、下絵PDF全体を正確な1:1縮尺に自動調整します。
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">2点間の実距離 (m)</label>
              <input
                type="number"
                step="0.1"
                min="0.5"
                autoFocus
                value={calibrateInputM}
                onChange={e => setCalibrateInputM(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleConfirmCalibration()}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-sm font-bold text-[#002B49]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCalibrateModal(null);
                  setDraftPoints([]);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmCalibration}
                className="px-4 py-1.5 rounded-lg bg-[#002B49] text-white text-xs font-bold cursor-pointer"
              >
                縮尺を適用
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: INFINITE LIVE MAP / JAPAN ADDRESS SEARCH & COORDINATES */}
      {isMapModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsMapModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-[#002B49] flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-emerald-600" />
                <span>実縮尺ライブ地図・Google Map座標 / 住所検索</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsMapModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              住所検索またはGoogleマップ座標で、<strong>1:1実縮尺の無制限ライブ地図</strong>をCADキャンバスに展開します。ホイールで<strong>広域（数km）〜超高精細（Z19）</strong>まで自由にズーム・ドラッグ移動でき、周辺道路や希望連系柱の位置もそのまま確認できます。
            </p>

            <div className="space-y-3">
              {/* 1. Free Japan GSI Address Search */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">住所から検索（国土地理院API・全国対応）</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={addressQuery}
                    onChange={e => setAddressQuery(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSearchAddress()}
                    placeholder="例: 千葉県千葉市若葉区 / 茨城県つくば市 / 熊本県菊陽町"
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSearchAddress}
                    disabled={isSearchingAddress}
                    className="px-3 py-2 rounded-lg bg-[#002B49] hover:bg-[#001d32] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {isSearchingAddress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    <span>検索</span>
                  </button>
                </div>
                {addressResults.length > 0 && (
                  <div className="mt-1.5 max-h-28 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50">
                    {addressResults.map((r, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setMapCoordsInput(`${r.lat.toFixed(6)}, ${r.lon.toFixed(6)}`);
                          setAddressResults([]);
                        }}
                        className="w-full px-2.5 py-1.5 text-left text-[11px] hover:bg-emerald-50 flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800 truncate">{r.title}</span>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0 ml-2">
                          {r.lat.toFixed(4)}, {r.lon.toFixed(4)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Lat, Lon or Google Maps URL */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">緯度, 経度 または Google Maps URL</label>
                <input
                  type="text"
                  value={mapCoordsInput}
                  onChange={e => setMapCoordsInput(e.target.value)}
                  placeholder="例: 35.6125, 140.1852 または https://maps.google.com/..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {JAPAN_SAMPLE_SITES.map(s => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setMapCoordsInput(`${s.lat}, ${s.lon}`)}
                    className="px-2 py-1 rounded bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-[10px] font-semibold text-slate-600 cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* 3. Map Layer & Initial Span */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-slate-500" />
                    <span>地図レイヤー（読込後も切替可）</span>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'hybrid', label: 'ハイブリッド' },
                        { id: 'esri_hd', label: 'HD衛星(Z19)' },
                        { id: 'gsi_photo', label: '地理院写真' },
                        { id: 'gsi_pale', label: '地理院地図' }
                      ] as { id: SatelliteMapLayer; label: string }[]
                    ).map(ly => (
                      <button
                        key={ly.id}
                        type="button"
                        onClick={() => setSelectedMapLayer(ly.id)}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          selectedMapLayer === ly.id
                            ? 'bg-[#002B49] text-white border-[#002B49]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {ly.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">初期表示の広さ</label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {[
                      { span: 85, label: '敷地クローズアップ (~85m)' },
                      { span: 220, label: '標準・周辺確認 (~220m)' },
                      { span: 600, label: '広域・道路/電柱確認 (~600m)' }
                    ].map(opt => (
                      <button
                        key={opt.span}
                        type="button"
                        onClick={() => setInitialViewSpanM(opt.span)}
                        className={`py-1 px-2.5 rounded-lg border text-[11px] font-bold text-left cursor-pointer ${
                          initialViewSpanM === opt.span
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {underlayError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                  {underlayError}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              {(() => {
                const p = parseCoordsInput(mapCoordsInput);
                return p ? (
                  <a
                    href={`https://www.google.com/maps?q=${p.lat},${p.lon}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Google Mapsで確認</span>
                  </a>
                ) : (
                  <span />
                );
              })()}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsMapModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  閉じる
                </button>
                <button
                  type="button"
                  onClick={handleLoadSatelliteMap}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>実縮尺ライブ地図で開く</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: TEXT / LEADER CALLOUT INPUT */}
      {textModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-[#002B49]">
              {textModal.mode === 'leader' ? '引出線・指示注記テキスト' : 'テキスト入力'}
            </h3>
            <input
              type="text"
              autoFocus
              value={textModal.value}
              onChange={e => setTextModal({ ...textModal, value: e.target.value })}
              onKeyDown={e => e.key === 'Enter' && handleConfirmTextModal()}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
              placeholder="例: 構内1号柱 (PAS) / 防火壁 H=3.0m"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTextModal(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmTextModal}
                className="px-4 py-1.5 rounded-lg bg-[#002B49] text-white text-xs font-bold cursor-pointer"
              >
                配置する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
