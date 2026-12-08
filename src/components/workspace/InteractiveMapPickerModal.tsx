import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Globe,
  Search,
  ZoomIn,
  ZoomOut,
  X,
  Loader2,
  ExternalLink,
  CheckCircle2,
  Lock,
  Unlock,
  Crosshair,
  Printer
} from 'lucide-react';
import { MapGeoBounds, SatelliteMapLayer } from '../../types/cadTypes';
import {
  JapanAddressResult,
  captureMapRegionToHighResImage,
  getMapTileUrl,
  latLonToMercatorPx,
  mercatorPxToLatLon,
  metersPerMercatorPx,
  searchJapanAddress
} from '../../utils/cadGeometry';

interface InteractiveMapPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialBounds?: MapGeoBounds;
  initialLat?: number;
  initialLon?: number;
  initialLayer?: SatelliteMapLayer;
  isEditingExisting?: boolean;
  onConfirmRegion: (result: {
    imageUrl: string;
    imageWidthPx: number;
    imageHeightPx: number;
    worldWidthM: number;
    worldHeightM: number;
    bounds: MapGeoBounds;
    layer: SatelliteMapLayer;
    captureZoom: number;
    keepExistingDrawings: boolean;
  }) => void;
}

const SAMPLE_SITES = [
  { label: '千葉市 若葉区', lat: 35.6125, lon: 140.1852 },
  { label: '福島県 相馬市', lat: 37.7967, lon: 140.9206 },
  { label: '熊本県 菊陽町', lat: 32.8636, lon: 130.8421 },
  { label: '北海道 帯広郊外', lat: 42.9239, lon: 143.1961 }
];

function parseCoordsText(raw: string): { lat: number; lon: number } | null {
  const s = raw.trim();
  const at = s.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (at) return { lat: parseFloat(at[1]), lon: parseFloat(at[2]) };
  const q = s.match(/[?&](?:q|ll|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (q) return { lat: parseFloat(q[1]), lon: parseFloat(q[2]) };
  const plain = s.match(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/);
  if (plain) {
    const lat = parseFloat(plain[1]);
    const lon = parseFloat(plain[2]);
    if (lat >= -85 && lat <= 85 && lon >= -180 && lon <= 180) return { lat, lon };
  }
  return null;
}

const A3_ASPECT = 1.48; // Printable A3/A4 landscape aspect ratio

function makeBoundsCentered(lat: number, lon: number, widthM: number, heightM: number): MapGeoBounds {
  const z = 18;
  const mPerPx = metersPerMercatorPx(lat, z);
  const c = latLonToMercatorPx(lat, lon, z);
  const halfWpx = widthM / 2 / mPerPx;
  const halfHpx = heightM / 2 / mPerPx;
  const tl = mercatorPxToLatLon(c.px - halfWpx, c.py - halfHpx, z);
  const br = mercatorPxToLatLon(c.px + halfWpx, c.py + halfHpx, z);
  return { northLat: tl.lat, westLon: tl.lon, southLat: br.lat, eastLon: br.lon };
}

export const InteractiveMapPickerModal: React.FC<InteractiveMapPickerModalProps> = ({
  isOpen,
  onClose,
  initialBounds,
  initialLat = 35.6125,
  initialLon = 140.1852,
  initialLayer = 'hybrid',
  isEditingExisting = false,
  onConfirmRegion
}) => {
  // Interactive slippy map state
  const [centerLat, setCenterLat] = useState<number>(initialLat);
  const [centerLon, setCenterLon] = useState<number>(initialLon);
  const [mapZoom, setMapZoom] = useState<number>(17);
  const [layer, setLayer] = useState<SatelliteMapLayer>(initialLayer);
  const [lockA3Aspect, setLockA3Aspect] = useState<boolean>(true);
  const [keepExistingDrawings, setKeepExistingDrawings] = useState<boolean>(isEditingExisting);

  // Geographic selection rectangle (THIS becomes the CAD underlay & default PDF print area!)
  const [bounds, setBounds] = useState<MapGeoBounds>(() =>
    initialBounds || makeBoundsCentered(initialLat, initialLon, 140, 140 / A3_ASPECT)
  );

  // Search & UI state
  const [addressQuery, setAddressQuery] = useState<string>('');
  const [addressResults, setAddressResults] = useState<JapanAddressResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [coordsInput, setCoordsInput] = useState<string>(`${initialLat.toFixed(5)}, ${initialLon.toFixed(5)}`);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mapBoxRef = useRef<HTMLDivElement | null>(null);
  const [viewSize, setViewSize] = useState<{ w: number; h: number }>({ w: 860, h: 460 });

  const dragRef = useRef<
    | null
    | { kind: 'map_pan'; startX: number; startY: number; origCenterPx: { px: number; py: number } }
    | { kind: 'frame_move'; startX: number; startY: number; origTlPx: { px: number; py: number }; origBrPx: { px: number; py: number } }
    | { kind: 'frame_resize'; corner: 'nw' | 'ne' | 'sw' | 'se'; origTlPx: { px: number; py: number }; origBrPx: { px: number; py: number } }
  >(null);

  // Reset state cleanly whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setKeepExistingDrawings(isEditingExisting);
    setLayer(initialLayer || 'hybrid');
    if (initialBounds) {
      const cLat = (initialBounds.northLat + initialBounds.southLat) / 2;
      const cLon = (initialBounds.westLon + initialBounds.eastLon) / 2;
      setBounds(initialBounds);
      setCenterLat(cLat);
      setCenterLon(cLon);
      setCoordsInput(`${cLat.toFixed(5)}, ${cLon.toFixed(5)}`);
      // Fit zoom nicely around existing bounds
      const tl18 = latLonToMercatorPx(initialBounds.northLat, initialBounds.westLon, 18);
      const br18 = latLonToMercatorPx(initialBounds.southLat, initialBounds.eastLon, 18);
      const spanM = (br18.px - tl18.px) * metersPerMercatorPx(cLat, 18);
      setMapZoom(spanM > 450 ? 15 : spanM > 220 ? 16 : spanM > 110 ? 17 : 18);
    } else {
      setCenterLat(initialLat);
      setCenterLon(initialLon);
      setCoordsInput(`${initialLat.toFixed(5)}, ${initialLon.toFixed(5)}`);
      setBounds(makeBoundsCentered(initialLat, initialLon, 140, 140 / A3_ASPECT));
      setMapZoom(17);
    }
  }, [isOpen, initialBounds, initialLat, initialLon, initialLayer, isEditingExisting]);

  // Observe map viewport size
  useEffect(() => {
    if (!isOpen) return;
    const el = mapBoxRef.current;
    if (!el) return;
    const sync = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setViewSize({ w: r.width, h: r.height });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen]);

  const maxLayerZ = layer === 'esri_hd' || layer === 'hybrid' ? 19 : 18;
  const effectiveZoom = Math.min(maxLayerZ, Math.max(13, mapZoom));

  // Center Mercator pixel at effectiveZoom
  const centerMerc = useMemo(
    () => latLonToMercatorPx(centerLat, centerLon, effectiveZoom),
    [centerLat, centerLon, effectiveZoom]
  );

  // Visible tiles for slippy map viewport
  const visibleTiles = useMemo(() => {
    const leftPx = centerMerc.px - viewSize.w / 2;
    const topPx = centerMerc.py - viewSize.h / 2;
    const rightPx = centerMerc.px + viewSize.w / 2;
    const bottomPx = centerMerc.py + viewSize.h / 2;

    const txMin = Math.floor(leftPx / 256) - 1;
    const txMax = Math.floor(rightPx / 256) + 1;
    const tyMin = Math.floor(topPx / 256) - 1;
    const tyMax = Math.floor(bottomPx / 256) + 1;
    const n = Math.pow(2, effectiveZoom);

    const list: { key: string; url: string; overlayUrl?: string; left: number; top: number }[] = [];
    for (let ty = tyMin; ty <= tyMax; ty++) {
      if (ty < 0 || ty >= n) continue;
      for (let tx = txMin; tx <= txMax; tx++) {
        const wtx = ((tx % n) + n) % n;
        const { url, overlayUrl } = getMapTileUrl(layer, effectiveZoom, wtx, ty);
        list.push({
          key: `${layer}-${effectiveZoom}-${wtx}-${ty}`,
          url,
          overlayUrl,
          left: tx * 256 - leftPx,
          top: ty * 256 - topPx
        });
      }
    }
    return list;
  }, [centerMerc, effectiveZoom, layer, viewSize]);

  // Project geographic selection `bounds` onto screen pixels in the map viewport
  const frameRect = useMemo(() => {
    const leftPx = centerMerc.px - viewSize.w / 2;
    const topPx = centerMerc.py - viewSize.h / 2;
    const tl = latLonToMercatorPx(bounds.northLat, bounds.westLon, effectiveZoom);
    const br = latLonToMercatorPx(bounds.southLat, bounds.eastLon, effectiveZoom);
    const cLat = (bounds.northLat + bounds.southLat) / 2;
    const mPerPx = metersPerMercatorPx(cLat, effectiveZoom);
    const worldW = Math.max(5, (br.px - tl.px) * mPerPx);
    const worldH = Math.max(5, (br.py - tl.py) * mPerPx);
    const estScale = Math.max(10, Math.round(Math.max((worldW * 1000) / 385, (worldH * 1000) / 248)));
    return {
      x: tl.px - leftPx,
      y: tl.py - topPx,
      w: br.px - tl.px,
      h: br.py - tl.py,
      worldW,
      worldH,
      estScale,
      tlMerc: tl,
      brMerc: br
    };
  }, [bounds, centerMerc, effectiveZoom, viewSize]);

  // Jump map + optionally recenter selection box to a new coordinate
  const flyToCoord = useCallback(
    (lat: number, lon: number, recenterBox = true) => {
      setCenterLat(lat);
      setCenterLon(lon);
      setCoordsInput(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
      if (recenterBox) {
        const w = Math.min(400, Math.max(60, frameRect.worldW || 140));
        const h = lockA3Aspect ? w / A3_ASPECT : Math.min(300, Math.max(45, frameRect.worldH || 95));
        setBounds(makeBoundsCentered(lat, lon, w, h));
      }
    },
    [frameRect.worldH, frameRect.worldW, lockA3Aspect]
  );

  const handleSearchAddress = async () => {
    if (!addressQuery.trim()) return;
    setIsSearching(true);
    setErrorMsg(null);
    try {
      const res = await searchJapanAddress(addressQuery);
      setAddressResults(res);
      if (res.length === 0) {
        setErrorMsg('該当住所が見つかりませんでした（例: 千葉県千葉市若葉区）');
      } else {
        flyToCoord(res[0].lat, res[0].lon, !keepExistingDrawings);
      }
    } catch {
      setErrorMsg('住所検索に失敗しました');
    } finally {
      setIsSearching(false);
    }
  };

  const handleGoCoords = () => {
    const parsed = parseCoordsText(coordsInput);
    if (!parsed) {
      setErrorMsg('緯度, 経度（例: 35.6125, 140.1852）またはGoogleマップURLを入力してください');
      return;
    }
    setErrorMsg(null);
    flyToCoord(parsed.lat, parsed.lon, !keepExistingDrawings);
  };

  const applyQuickWidthM = (targetW: number) => {
    const cLat = (bounds.northLat + bounds.southLat) / 2;
    const cLon = (bounds.westLon + bounds.eastLon) / 2;
    const h = lockA3Aspect ? targetW / A3_ASPECT : (targetW * frameRect.worldH) / Math.max(10, frameRect.worldW);
    setBounds(makeBoundsCentered(cLat, cLon, targetW, h));
    setCenterLat(cLat);
    setCenterLon(cLon);
    setMapZoom(targetW >= 320 ? 15 : targetW >= 180 ? 16 : targetW >= 95 ? 17 : 18);
  };

  const centerFrameOnCurrentMap = () => {
    const w = Math.max(30, frameRect.worldW);
    const h = lockA3Aspect ? w / A3_ASPECT : Math.max(20, frameRect.worldH);
    setBounds(makeBoundsCentered(centerLat, centerLon, w, h));
  };

  // Mouse Drag Handlers (Pan Map / Move Selection Frame / Resize Frame Corners)
  const handleMapMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragRef.current = {
      kind: 'map_pan',
      startX: e.clientX,
      startY: e.clientY,
      origCenterPx: { ...centerMerc }
    };
  };

  const handleFrameMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = {
      kind: 'frame_move',
      startX: e.clientX,
      startY: e.clientY,
      origTlPx: { ...frameRect.tlMerc },
      origBrPx: { ...frameRect.brMerc }
    };
  };

  const handleCornerMouseDown = (corner: 'nw' | 'ne' | 'sw' | 'se') => (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = {
      kind: 'frame_resize',
      corner,
      origTlPx: { ...frameRect.tlMerc },
      origBrPx: { ...frameRect.brMerc }
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.kind === 'map_pan') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const next = mercatorPxToLatLon(drag.origCenterPx.px - dx, drag.origCenterPx.py - dy, effectiveZoom);
      setCenterLat(next.lat);
      setCenterLon(next.lon);
    } else if (drag.kind === 'frame_move') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const tl = mercatorPxToLatLon(drag.origTlPx.px + dx, drag.origTlPx.py + dy, effectiveZoom);
      const br = mercatorPxToLatLon(drag.origBrPx.px + dx, drag.origBrPx.py + dy, effectiveZoom);
      setBounds({ northLat: tl.lat, westLon: tl.lon, southLat: br.lat, eastLon: br.lon });
    } else if (drag.kind === 'frame_resize') {
      const box = mapBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const leftPx = centerMerc.px - viewSize.w / 2;
      const topPx = centerMerc.py - viewSize.h / 2;
      const curPx = leftPx + (e.clientX - rect.left);
      const curPy = topPx + (e.clientY - rect.top);

      // Anchor opposite corner
      const ax = drag.corner === 'nw' || drag.corner === 'sw' ? drag.origBrPx.px : drag.origTlPx.px;
      const ay = drag.corner === 'nw' || drag.corner === 'ne' ? drag.origBrPx.py : drag.origTlPx.py;

      let wPx = Math.max(40, Math.abs(curPx - ax));
      let hPx = Math.max(30, Math.abs(curPy - ay));
      if (lockA3Aspect) {
        if (wPx / hPx > A3_ASPECT) hPx = wPx / A3_ASPECT;
        else wPx = hPx * A3_ASPECT;
      }

      const x1 = drag.corner === 'nw' || drag.corner === 'sw' ? ax - wPx : ax;
      const x2 = drag.corner === 'nw' || drag.corner === 'sw' ? ax : ax + wPx;
      const y1 = drag.corner === 'nw' || drag.corner === 'ne' ? ay - hPx : ay;
      const y2 = drag.corner === 'nw' || drag.corner === 'ne' ? ay : ay + hPx;

      const tl = mercatorPxToLatLon(x1, y1, effectiveZoom);
      const br = mercatorPxToLatLon(x2, y2, effectiveZoom);
      setBounds({ northLat: tl.lat, westLon: tl.lon, southLat: br.lat, eastLon: br.lon });
    }
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setMapZoom(z => {
      const next = e.deltaY < 0 ? z + 1 : z - 1;
      return Math.min(maxLayerZ, Math.max(13, next));
    });
  };

  // Capture crisp high-res single image for the exact selected region!
  const handleConfirm = async () => {
    setIsCapturing(true);
    setErrorMsg(null);
    try {
      const cap = await captureMapRegionToHighResImage({ bounds, layer });
      onConfirmRegion({
        ...cap,
        bounds,
        layer,
        keepExistingDrawings
      });
    } catch (err: any) {
      setErrorMsg(err?.message || '地図画像の取り込みに失敗しました');
    } finally {
      setIsCapturing(false);
    }
  };

  if (!isOpen) return null;

  const centerBoundsLat = (bounds.northLat + bounds.southLat) / 2;
  const centerBoundsLon = (bounds.westLon + bounds.eastLon) / 2;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[95vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#002B49] text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="text-sm font-bold !text-white truncate">
              {isEditingExisting
                ? '地図・印刷範囲を再選択・調整（既存の機器・境界線は位置維持）'
                : '地図から取り込み・印刷範囲を選択（実縮尺 1:1 固定）'}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Coordinates Bar */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs shrink-0">
          {/* Japan GSI Address Search */}
          <div className="relative flex-1 min-w-[220px] flex gap-1">
            <input
              type="text"
              value={addressQuery}
              onChange={e => setAddressQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearchAddress()}
              placeholder="住所検索（例: 千葉県千葉市若葉区 / 熊本県菊陽町）"
              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
            />
            <button
              type="button"
              onClick={handleSearchAddress}
              disabled={isSearching}
              className="px-2.5 py-1.5 rounded-lg bg-[#002B49] hover:bg-[#001d32] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>検索</span>
            </button>

            {addressResults.length > 0 && (
              <div className="absolute left-0 top-full mt-1 w-full bg-white rounded-xl shadow-xl border border-slate-200 max-h-44 overflow-y-auto z-40 divide-y divide-slate-100">
                {addressResults.map((r, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      flyToCoord(r.lat, r.lon, !keepExistingDrawings);
                      setAddressResults([]);
                    }}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-semibold text-slate-800 truncate">{r.title}</span>
                    <span className="font-mono text-[10px] text-slate-500 ml-2 shrink-0">
                      {r.lat.toFixed(4)}, {r.lon.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Direct Lat/Lon or Google Maps URL */}
          <div className="flex gap-1 min-w-[220px]">
            <input
              type="text"
              value={coordsInput}
              onChange={e => setCoordsInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleGoCoords()}
              placeholder="緯度, 経度 または GoogleマップURL"
              className="w-44 sm:w-52 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={handleGoCoords}
              className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold cursor-pointer"
            >
              移動
            </button>
          </div>

          {/* Quick sample sites */}
          <div className="hidden xl:flex items-center gap-1">
            {SAMPLE_SITES.map(s => (
              <button
                key={s.label}
                type="button"
                onClick={() => flyToCoord(s.lat, s.lon, !keepExistingDrawings)}
                className="px-2 py-1 rounded bg-white border border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 text-[10px] font-semibold text-slate-600 cursor-pointer"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Map Controls Strip */}
        <div className="px-4 py-1.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          {/* Layer buttons */}
          <div className="flex items-center gap-1">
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
                onClick={() => setLayer(ly.id)}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  layer === ly.id ? 'bg-[#002B49] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {ly.label}
              </button>
            ))}
          </div>

          {/* Frame Size Presets & A3 Aspect Lock */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-slate-500">枠サイズ目安:</span>
            {[80, 140, 220, 360].map(m => (
              <button
                key={m}
                type="button"
                onClick={() => applyQuickWidthM(m)}
                className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-mono font-bold text-[10px] cursor-pointer"
              >
                {m}m
              </button>
            ))}

            <button
              type="button"
              onClick={centerFrameOnCurrentMap}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] cursor-pointer"
              title="選択枠を現在の地図中央へ呼び寄せる"
            >
              <Crosshair className="w-3 h-3" />
              <span>枠を中央へ</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const nextLock = !lockA3Aspect;
                setLockA3Aspect(nextLock);
                if (nextLock) {
                  const cLat = (bounds.northLat + bounds.southLat) / 2;
                  const cLon = (bounds.westLon + bounds.eastLon) / 2;
                  setBounds(makeBoundsCentered(cLat, cLon, frameRect.worldW, frameRect.worldW / A3_ASPECT));
                }
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] border cursor-pointer ${
                lockA3Aspect
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {lockA3Aspect ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{lockA3Aspect ? 'A3横比率固定' : '自由比率'}</span>
            </button>
          </div>
        </div>

        {/* INTERACTIVE SLIPPY MAP VIEWPORT WITH DRAGGABLE/RESIZABLE SELECTION FRAME */}
        <div
          ref={mapBoxRef}
          onMouseDown={handleMapMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          className="relative flex-1 min-h-[380px] sm:min-h-[450px] bg-slate-200 overflow-hidden cursor-grab active:cursor-grabbing"
        >
          {/* Slippy Map Tiles */}
          {visibleTiles.map(t => (
            <React.Fragment key={t.key}>
              <img
                src={t.url}
                alt=""
                draggable={false}
                style={{
                  position: 'absolute',
                  left: Math.round(t.left),
                  top: Math.round(t.top),
                  width: 257,
                  height: 257,
                  pointerEvents: 'none'
                }}
              />
              {t.overlayUrl && (
                <img
                  src={t.overlayUrl}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: Math.round(t.left),
                    top: Math.round(t.top),
                    width: 257,
                    height: 257,
                    pointerEvents: 'none'
                  }}
                />
              )}
            </React.Fragment>
          ))}

          {/* Dimmed 4-part mask outside the selected region frame */}
          <div
            className="absolute inset-x-0 top-0 bg-slate-950/40 pointer-events-none"
            style={{ height: Math.max(0, frameRect.y) }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-slate-950/40 pointer-events-none"
            style={{ top: Math.max(0, frameRect.y + frameRect.h) }}
          />
          <div
            className="absolute left-0 bg-slate-950/40 pointer-events-none"
            style={{
              top: Math.max(0, frameRect.y),
              height: Math.max(0, frameRect.h),
              width: Math.max(0, frameRect.x)
            }}
          />
          <div
            className="absolute right-0 bg-slate-950/40 pointer-events-none"
            style={{
              top: Math.max(0, frameRect.y),
              height: Math.max(0, frameRect.h),
              left: Math.max(0, frameRect.x + frameRect.w)
            }}
          />

          {/* Interactive Draggable & Resizable Map/Print Region Frame */}
          <div
            onMouseDown={handleFrameMouseDown}
            style={{
              left: frameRect.x,
              top: frameRect.y,
              width: Math.max(24, frameRect.w),
              height: Math.max(24, frameRect.h)
            }}
            className="absolute border-2 border-dashed border-blue-500 bg-blue-500/5 cursor-move shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
          >
            {/* Top-inside dimension & print scale badge */}
            <div className="absolute top-1.5 left-1.5 bg-blue-600 text-white px-2 py-0.5 rounded text-[11px] font-mono font-bold shadow flex items-center gap-1.5 pointer-events-none whitespace-nowrap">
              <Printer className="w-3 h-3 text-amber-300" />
              <span>
                地図・印刷範囲: {frameRect.worldW.toFixed(1)}m × {frameRect.worldH.toFixed(1)}m (A3目安 S≈1:{frameRect.estScale})
              </span>
            </div>

            {/* Subtle center crosshair */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 pointer-events-none">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-rose-500/80" />
              <div className="absolute top-1/2 left-0 right-0 h-px bg-rose-500/80" />
            </div>

            {/* 4 Resizable Corner Handles */}
            {(
              [
                { id: 'nw', cls: '-top-2 -left-2 cursor-nwse-resize' },
                { id: 'ne', cls: '-top-2 -right-2 cursor-nesw-resize' },
                { id: 'sw', cls: '-bottom-2 -left-2 cursor-nesw-resize' },
                { id: 'se', cls: '-bottom-2 -right-2 cursor-nwse-resize' }
              ] as const
            ).map(h => (
              <div
                key={h.id}
                onMouseDown={handleCornerMouseDown(h.id)}
                className={`absolute w-4 h-4 bg-white border-2 border-blue-600 rounded-xs shadow ${h.cls}`}
                title="角をドラッグして範囲サイズを調整"
              />
            ))}
          </div>

          {/* Floating Map Zoom Controls */}
          <div
            onMouseDown={e => e.stopPropagation()}
            className="absolute bottom-3 right-3 bg-white/95 border border-slate-200 rounded-xl shadow-md flex flex-col overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setMapZoom(z => Math.min(maxLayerZ, z + 1))}
              className="p-2 hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="地図拡大"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <div className="px-1.5 py-0.5 text-center font-mono text-[10px] font-bold text-[#002B49] border-y border-slate-200 bg-slate-50">
              Z{effectiveZoom}
            </div>
            <button
              type="button"
              onClick={() => setMapZoom(z => Math.max(13, z - 1))}
              className="p-2 hover:bg-slate-100 text-slate-700 cursor-pointer"
              title="地図縮小"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          {/* Floating Hint Pill */}
          <div className="absolute bottom-3 left-3 bg-slate-900/85 text-white px-3 py-1.5 rounded-lg text-[11px] pointer-events-none">
            地図外ドラッグ＝地図移動 / 青枠内ドラッグ＝枠移動 / 青枠4隅ドラッグ＝範囲拡大縮小（この範囲がCAD下絵＆PDF印刷範囲になります）
          </div>
        </div>

        {/* Footer Confirm Bar */}
        <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {isEditingExisting && (
              <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepExistingDrawings}
                  onChange={e => setKeepExistingDrawings(e.target.checked)}
                  className="rounded accent-[#002B49]"
                />
                <span>既存の境界線・BESS機器の位置をそのまま維持して地図範囲のみ更新</span>
              </label>
            )}
            <a
              href={`https://www.google.com/maps?q=${centerBoundsLat.toFixed(6)},${centerBoundsLon.toFixed(6)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-blue-700 hover:underline font-semibold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Google Mapsで確認</span>
            </a>
            {errorMsg && <span className="text-rose-600 font-bold">{errorMsg}</span>}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={isCapturing}
              onClick={handleConfirm}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
            >
              {isCapturing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>
                {isCapturing
                  ? '高解像度地図を取り込み中...'
                  : isEditingExisting
                  ? 'この範囲で地図を更新する'
                  : 'この範囲をCAD地図・印刷範囲に確定'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
