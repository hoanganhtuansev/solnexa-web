import React, { useState, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileCode2,
  Image as ImageIcon,
  Printer,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Move,
  Download
} from 'lucide-react';
import {
  BessProjectState,
  CONTAINER_SPECS,
  ContainerKind,
  EPCO_AREAS,
  EpcoAreaId,
  PlacedItem,
  buildAutoLayoutItems,
  recommendTrKva
} from '../../types/bessProject';
import { generateHaichiDxf, triggerTextFileDownload } from '../../utils/dxfExporter';

interface HaichiCadTabProps {
  project: BessProjectState;
  onUpdateProject: (updater: (prev: BessProjectState) => BessProjectState) => void;
  onLoadPreset: (preset: 'hv_2mw' | 'ehv_10mw' | 'fip_kyushu') => void;
  lang: 'JP' | 'EN';
}

function rectGapMeters(a: PlacedItem, b: PlacedItem): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.d), b.y - (a.y + a.d)));
  return Math.hypot(dx, dy);
}

export const HaichiCadTab: React.FC<HaichiCadTabProps> = ({
  project,
  onUpdateProject,
  onLoadPreset,
  lang
}) => {
  const isEn = lang === 'EN';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Interactive Zoom & Pan state
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragState, setDragState] = useState<
    | null
    | { type: 'item'; itemId: string; startClientX: number; startClientY: number; origX: number; origY: number }
    | { type: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  >(null);

  const trKva = project.trKvaOverride || recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode);
  const minBoundaryReq = project.hasFirewall ? 1.0 : 3.0;
  const minGapReq = project.hasFirewall ? 1.5 : 3.0;

  // Real-time fire-code & boundary compliance evaluated against ACTUAL dragged coordinates!
  const compliance = useMemo(() => {
    const bessItems = project.items.filter(i => i.kind === 'bess');
    const violations: string[] = [];
    const violatingIds = new Set<string>();

    for (const b of bessItems) {
      const leftClear = b.x;
      const rightClear = project.siteWidthM - (b.x + b.w);
      const topClear = b.y;
      const bottomClear = project.siteDepthM - (b.y + b.d);
      const minEdge = Math.min(leftClear, rightClear, topClear, bottomClear);

      if (minEdge < -0.01) {
        violatingIds.add(b.id);
        violations.push(
          isEn ? `${b.label}: Extends outside site boundary` : `${b.label}: 敷地境界をはみ出しています`
        );
      } else if (minEdge < minBoundaryReq - 0.01) {
        violatingIds.add(b.id);
        violations.push(
          isEn
            ? `${b.label}: Boundary clearance ${minEdge.toFixed(1)}m < ${minBoundaryReq}m`
            : `${b.label}: 境界離隔 ${minEdge.toFixed(1)}m（基準 ${minBoundaryReq}m 未満）`
        );
      }
    }

    for (let i = 0; i < bessItems.length; i++) {
      for (let j = i + 1; j < bessItems.length; j++) {
        const gap = rectGapMeters(bessItems[i], bessItems[j]);
        if (gap < minGapReq - 0.01) {
          violatingIds.add(bessItems[i].id);
          violatingIds.add(bessItems[j].id);
          violations.push(
            isEn
              ? `${bessItems[i].label}–${bessItems[j].label}: Gap ${gap.toFixed(1)}m < ${minGapReq}m`
              : `${bessItems[i].label}〜${bessItems[j].label}: 間隔 ${gap.toFixed(1)}m（基準 ${minGapReq}m 未満）`
          );
        }
      }
    }

    // Check non-BESS equipment stays inside site
    for (const item of project.items) {
      if (item.kind === 'bess') continue;
      if (item.x < 0 || item.y < 0 || item.x + item.w > project.siteWidthM + 0.05 || item.y + item.d > project.siteDepthM + 0.05) {
        violatingIds.add(item.id);
        violations.push(isEn ? `${item.label}: Outside site boundary` : `${item.label}: 敷地外にはみ出しています`);
      }
    }

    const gateOk = project.gateWidthM >= 4.0;
    if (!gateOk) {
      violations.push(isEn ? `Access gate ${project.gateWidthM}m < 4.0m` : `搬入入口幅 ${project.gateWidthM}m（4.0m以上推奨）`);
    }

    return {
      pass: violations.length === 0,
      violations,
      violatingIds,
      over4800Kwh: project.bessTotalKwh >= 4800,
      areaM2: Number((project.siteWidthM * project.siteDepthM).toFixed(1)),
      areaTsubo: Number(((project.siteWidthM * project.siteDepthM) / 3.30578).toFixed(1))
    };
  }, [project, minBoundaryReq, minGapReq, isEn]);

  // SVG Drawing coordinate transform (Drawing sheet: 1120 x 720, site viewport x=72..752, y=72..608)
  const drawBoxX = 72;
  const drawBoxY = 72;
  const drawBoxW = 680;
  const drawBoxH = 530;
  const pxPerMeter = Math.min(
    drawBoxW / Math.max(10, project.siteWidthM),
    drawBoxH / Math.max(10, project.siteDepthM)
  );
  const scaledSiteW = project.siteWidthM * pxPerMeter;
  const scaledSiteH = project.siteDepthM * pxPerMeter;
  const originX = drawBoxX + (drawBoxW - scaledSiteW) / 2;
  const originY = drawBoxY + (drawBoxH - scaledSiteH) / 2;
  const approxScale = Math.max(50, Math.round(((1000 / pxPerMeter) * 3.5) / 50) * 50);

  // Convert screen delta pixels to SVG viewBox units
  const getSvgScaleFactor = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return 1;
    const rect = svgEl.getBoundingClientRect();
    return 1120 / Math.max(1, rect.width);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const scale = getSvgScaleFactor() / zoom;
    const dxSvg = (e.clientX - dragState.startClientX) * scale;
    const dySvg = (e.clientY - dragState.startClientY) * scale;

    if (dragState.type === 'pan') {
      setPan({
        x: dragState.origPanX + (e.clientX - dragState.startClientX),
        y: dragState.origPanY + (e.clientY - dragState.startClientY)
      });
      return;
    }

    // Snap dragged item cleanly to 0.5m grid
    const snap = (v: number) => Math.round(v * 2) / 2;
    const newX = snap(dragState.origX + dxSvg / pxPerMeter);
    const newY = snap(dragState.origY + dySvg / pxPerMeter);

    onUpdateProject(prev => ({
      ...prev,
      updatedAt: Date.now(),
      items: prev.items.map(it => (it.id === dragState.itemId ? { ...it, x: newX, y: newY } : it))
    }));
  };

  const handlePointerUp = () => setDragState(null);

  const handleAutoArrange = (overrides?: Partial<BessProjectState>) => {
    onUpdateProject(prev => {
      const next = { ...prev, ...overrides, updatedAt: Date.now() };
      const nextTr = next.trKvaOverride || recommendTrKva(next.pcsTotalKw, next.pvDcKw, next.systemMode);
      return {
        ...next,
        items: buildAutoLayoutItems({
          siteWidthM: next.siteWidthM,
          siteDepthM: next.siteDepthM,
          containerKind: next.containerKind,
          containerCount: next.containerCount,
          containerRows: next.containerRows,
          boundarySetbackM: next.boundarySetbackM,
          interContainerGapM: next.interContainerGapM,
          separatePcsSkid: next.separatePcsSkid,
          pcsTotalKw: next.pcsTotalKw,
          trKva: nextTr
        })
      };
    });
  };

  const handleRotateSelected = () => {
    if (!selectedItemId) return;
    onUpdateProject(prev => ({
      ...prev,
      updatedAt: Date.now(),
      items: prev.items.map(it =>
        it.id === selectedItemId && it.kind !== 'pole'
          ? { ...it, w: it.d, d: it.w, rotated: !it.rotated }
          : it
      )
    }));
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    let src = serializer.serializeToString(svgRef.current);
    if (!src.includes('xmlns="http://www.w3.org/2000/svg"')) {
      src = src.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    triggerTextFileDownload(
      '<?xml version="1.0" encoding="UTF-8"?>\n' + src,
      `SOLNEXA_Haichi_${new Date().toISOString().split('T')[0]}.svg`,
      'image/svg+xml;charset=utf-8'
    );
  };

  const handleExportPng = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    let src = serializer.serializeToString(svgRef.current);
    if (!src.includes('xmlns="http://www.w3.org/2000/svg"')) {
      src = src.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const img = new Image();
    const blob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2240;
      canvas.height = 1440;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `SOLNEXA_Haichi_${new Date().toISOString().split('T')[0]}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleExportDxf = () => {
    const dxf = generateHaichiDxf(project);
    triggerTextFileDownload(dxf, `SOLNEXA_Haichi_${project.siteWidthM}x${project.siteDepthM}m.dxf`, 'application/dxf');
  };

  const selectedItem = project.items.find(i => i.id === selectedItemId) || null;
  const bessItems = project.items.filter(i => i.kind === 'bess');
  const pcsItem = project.items.find(i => i.kind === 'pcs');
  const cubicleItem = project.items.find(i => i.kind === 'cubicle');
  const poleItem = project.items.find(i => i.kind === 'pole');
  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-52px)] w-full overflow-hidden bg-slate-100">
      {/* LEFT CLEAN INSPECTOR PANEL (320px, Progressive Disclosure) */}
      <aside className="w-full lg:w-[330px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto p-4 space-y-4">
        {/* 1-Click Presets */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {isEn ? 'Quick Templates' : '標準案件テンプレート'}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onLoadPreset('hv_2mw')}
              className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-800 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
            >
              高圧 2MW
            </button>
            <button
              type="button"
              onClick={() => onLoadPreset('ehv_10mw')}
              className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-800 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
            >
              特高 10MW
            </button>
            <button
              type="button"
              onClick={() => onLoadPreset('fip_kyushu')}
              className="px-2 py-1.5 rounded-md text-[11px] font-semibold bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 transition-colors cursor-pointer"
            >
              FIP併設
            </button>
          </div>
        </div>

        {/* Core 4 Essential Inputs */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              {isEn ? 'Project Title' : '案件名（図面枠・3タブ連動）'}
            </label>
            <input
              type="text"
              value={project.projectName}
              onChange={e => onUpdateProject(p => ({ ...p, projectName: e.target.value, updatedAt: Date.now() }))}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:bg-white focus:border-blue-500 outline-hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'EPCO Area' : '電力エリア'}
              </label>
              <select
                value={project.epcoArea}
                onChange={e =>
                  onUpdateProject(p => ({ ...p, epcoArea: e.target.value as EpcoAreaId, updatedAt: Date.now() }))
                }
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              >
                {(Object.keys(EPCO_AREAS) as EpcoAreaId[]).map(id => (
                  <option key={id} value={id}>
                    {isEn ? EPCO_AREAS[id].en : EPCO_AREAS[id].ja}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'Voltage' : '連系電圧'}
              </label>
              <select
                value={project.voltageClass}
                onChange={e => {
                  const v = e.target.value as 'HV_6600' | 'EHV_66000';
                  onUpdateProject(p => ({
                    ...p,
                    voltageClass: v,
                    incomingType: v === 'HV_6600' ? 'PAS_GR' : 'GIS_VCB',
                    updatedAt: Date.now()
                  }));
                }}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              >
                <option value="HV_6600">高圧 6.6kV</option>
                <option value="EHV_66000">特高 66kV</option>
              </select>
            </div>
          </div>

          {/* Site Size */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'Site Width W (m)' : '敷地 間口 W (m)'}
              </label>
              <input
                type="number"
                min="10"
                max="150"
                value={project.siteWidthM}
                onChange={e => handleAutoArrange({ siteWidthM: Math.max(10, Number(e.target.value)) })}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'Site Depth D (m)' : '敷地 奥行 D (m)'}
              </label>
              <input
                type="number"
                min="10"
                max="150"
                value={project.siteDepthM}
                onChange={e => handleAutoArrange({ siteDepthM: Math.max(10, Number(e.target.value)) })}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>
          </div>

          {/* BESS Container Spec & Count */}
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              {isEn ? 'BESS Container Type' : '蓄電池コンテナ規格'}
            </label>
            <select
              value={project.containerKind}
              onChange={e => {
                const kind = e.target.value as ContainerKind;
                const spec = CONTAINER_SPECS[kind];
                handleAutoArrange({
                  containerKind: kind,
                  bessTotalKwh: spec.kwhEach * project.containerCount
                });
              }}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
            >
              {(Object.keys(CONTAINER_SPECS) as ContainerKind[]).map(k => (
                <option key={k} value={k}>
                  {isEn ? CONTAINER_SPECS[k].labelEn : CONTAINER_SPECS[k].labelJa}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'Units' : '基数'}
              </label>
              <input
                type="number"
                min="1"
                max="12"
                value={project.containerCount}
                onChange={e => {
                  const cnt = Math.max(1, Math.min(12, Number(e.target.value)));
                  handleAutoArrange({
                    containerCount: cnt,
                    bessTotalKwh: CONTAINER_SPECS[project.containerKind].kwhEach * cnt
                  });
                }}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'Rows' : '配列'}
              </label>
              <select
                value={project.containerRows}
                onChange={e => handleAutoArrange({ containerRows: Number(e.target.value) as 1 | 2 })}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5"
              >
                <option value={1}>1列</option>
                <option value={2}>2列</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">PCS (kW)</label>
              <input
                type="number"
                step="100"
                min="50"
                value={project.pcsTotalKw}
                onChange={e =>
                  onUpdateProject(p => ({
                    ...p,
                    pcsTotalKw: Math.max(50, Number(e.target.value)),
                    items: p.items.map(i => (i.kind === 'pcs' ? { ...i, label: `PCS (${e.target.value}kW)` } : i)),
                    updatedAt: Date.now()
                  }))
                }
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={project.hasFirewall}
              onChange={e =>
                onUpdateProject(p => ({ ...p, hasFirewall: e.target.checked, updatedAt: Date.now() }))
              }
              className="rounded text-rose-600"
            />
            <span>{isEn ? 'Firewall Mitigation (1.0m / 1.5m)' : '耐火壁設置による離隔緩和（境界1m・間1.5m）'}</span>
          </label>
        </div>

        {/* Progressive Disclosure: Advanced Drawer */}
        <div className="border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#002B49] py-1 cursor-pointer"
          >
            <span>{isEn ? 'Advanced Settings (Clearance, Gate, Info)' : '詳細設定（離隔・PCS・入口・住所）'}</span>
            {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showAdvanced && (
            <div className="mt-2.5 space-y-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">自動配置 境界離隔(m)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="6"
                    value={project.boundarySetbackM}
                    onChange={e => handleAutoArrange({ boundarySetbackM: Number(e.target.value) })}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">コンテナ間隔(m)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="6"
                    value={project.interContainerGapM}
                    onChange={e => handleAutoArrange({ interContainerGapM: Number(e.target.value) })}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">搬入入口幅(m)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="3"
                    max="12"
                    value={project.gateWidthM}
                    onChange={e =>
                      onUpdateProject(p => ({ ...p, gateWidthM: Number(e.target.value), updatedAt: Date.now() }))
                    }
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">総容量 (kWh)</label>
                  <input
                    type="number"
                    step="100"
                    value={project.bessTotalKwh}
                    onChange={e =>
                      onUpdateProject(p => ({ ...p, bessTotalKwh: Number(e.target.value), updatedAt: Date.now() }))
                    }
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-600">設置場所（図面枠用）</label>
                <input
                  type="text"
                  value={project.siteAddress}
                  onChange={e => onUpdateProject(p => ({ ...p, siteAddress: e.target.value, updatedAt: Date.now() }))}
                  className="w-full text-xs bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                />
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.separatePcsSkid}
                    onChange={e => handleAutoArrange({ separatePcsSkid: e.target.checked })}
                  />
                  <span>独立PCS</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={project.showFence}
                    onChange={e => onUpdateProject(p => ({ ...p, showFence: e.target.checked }))}
                  />
                  <span>フェンス表示</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Live Fire Safety & Fit Compliance Panel */}
        <div
          className={`rounded-xl border p-3.5 space-y-2 text-xs ${
            compliance.pass
              ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
              : 'bg-rose-50/90 border-rose-300 text-rose-950'
          }`}
        >
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-1.5">
              {compliance.pass ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{compliance.pass ? (isEn ? 'Fire Code & Fit: PASS' : '消防法離隔・配置：適合 (PASS)') : isEn ? 'Clearance Violation (NG)' : '配置・離隔エラー (NG)'}</span>
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono opacity-85 border-t border-black/10 pt-1.5">
            <span>{compliance.areaM2} m² ({compliance.areaTsubo}坪)</span>
            <span>{project.bessTotalKwh.toLocaleString()} kWh</span>
          </div>

          {compliance.over4800Kwh && (
            <div className="text-[10.5px] bg-amber-100/80 text-amber-900 px-2 py-1 rounded font-semibold">
              ※ 4,800kWh超：消防法政令19条 事前協議・消火設備計画が必須
            </div>
          )}

          {compliance.violations.length > 0 && (
            <ul className="text-[10.5px] space-y-0.5 list-disc pl-4 text-rose-800">
              {compliance.violations.slice(0, 4).map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ul>
          )}

          <p className="text-[10px] text-slate-600 pt-1 flex items-center gap-1">
            <Move className="w-3 h-3 shrink-0" />
            <span>{isEn ? 'Drag any equipment directly on canvas (0.5m snap)' : '右の図面上で機器を直接ドラッグ移動・90°回転できます'}</span>
          </p>
        </div>
      </aside>

      {/* RIGHT FULL-SCREEN INTERACTIVE CAD VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0 relative bg-[#eef2f6]">
        {/* Crisp Floating CAD Toolbar */}
        <div className="h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 flex items-center justify-between gap-2 shrink-0 z-10">
          <div className="flex items-center gap-2 overflow-x-auto">
            {/* Zoom Controls */}
            <div className="inline-flex items-center bg-slate-100 rounded-lg border border-slate-200 p-0.5">
              <button
                type="button"
                onClick={() => setZoom(z => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 hover:bg-white rounded text-slate-700 cursor-pointer"
                title="縮小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold text-slate-700 px-2 min-w-[46px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom(z => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 hover:bg-white rounded text-slate-700 cursor-pointer"
                title="拡大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1.0);
                  setPan({ x: 0, y: 0 });
                }}
                className="p-1.5 hover:bg-white rounded text-slate-700 cursor-pointer border-l border-slate-200 ml-0.5"
                title="全体表示"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleAutoArrange()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{isEn ? 'Auto-Arrange' : '自動整列'}</span>
            </button>

            {/* Active Selected Equipment Controls */}
            {selectedItem && (
              <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1 text-xs text-blue-900 whitespace-nowrap">
                <span className="font-bold">{selectedItem.label}</span>
                <span className="font-mono text-[10.5px] text-blue-700">
                  X:{selectedItem.x.toFixed(1)}m Y:{selectedItem.y.toFixed(1)}m
                </span>
                {selectedItem.kind !== 'pole' && (
                  <button
                    type="button"
                    onClick={handleRotateSelected}
                    className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>90°回転</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Export Buttons (DXF / SVG / PNG / PDF) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportDxf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#002B49] hover:bg-[#001d33] text-white shadow-2xs cursor-pointer"
              title="AutoCAD / Jw_cad で開けるDXFファイルを出力"
            >
              <Download className="w-3.5 h-3.5 text-amber-300" />
              <span>DXF (CAD)</span>
            </button>
            <button
              type="button"
              onClick={handleExportSvg}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">SVG</span>
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PNG</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PDF</span>
            </button>
          </div>
        </div>

        {/* Interactive CAD Sheet Container */}
        <div
          className="flex-1 overflow-hidden flex items-center justify-center p-3 sm:p-5 select-none"
          onWheel={e => {
            if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
              setZoom(z => Math.min(2.4, Math.max(0.5, Number((z - e.deltaY * 0.0008).toFixed(2)))));
            }
          }}
        >
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center'
            }}
          >
            <svg
              ref={svgRef}
              viewBox="0 0 1120 720"
              className="max-w-full max-h-full w-auto h-auto bg-white rounded-lg shadow-md border border-slate-300"
              style={{
                fontFamily: '"Noto Sans JP", "Yu Gothic", sans-serif',
                cursor: dragState?.type === 'pan' ? 'grabbing' : dragState?.type === 'item' ? 'grabbing' : 'grab'
              }}
              onPointerDown={e => {
                if ((e.target as Element).getAttribute('data-draggable') !== 'true') {
                  setSelectedItemId(null);
                  setDragState({
                    type: 'pan',
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origPanX: pan.x,
                    origPanY: pan.y
                  });
                }
              }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
            >
              <defs>
                <pattern id="cadGrid" width={Math.max(8, pxPerMeter)} height={Math.max(8, pxPerMeter)} patternUnits="userSpaceOnUse">
                  <path
                    d={`M ${Math.max(8, pxPerMeter)} 0 L 0 0 0 ${Math.max(8, pxPerMeter)}`}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="0.7"
                  />
                </pattern>
                <pattern id="fireHatchClean" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                  <line x1="0" y1="0" x2="0" y2="8" stroke="#ef4444" strokeWidth="1.2" strokeOpacity="0.35" />
                </pattern>
                <clipPath id="siteViewportClip">
                  <rect x="24" y="54" width="740" height="644" />
                </clipPath>
              </defs>

              {/* Outer JIS A3 Border */}
              <rect x="12" y="12" width="1096" height="696" fill="#ffffff" stroke="#0f172a" strokeWidth="2.2" />
              <rect x="18" y="18" width="1084" height="684" fill="none" stroke="#0f172a" strokeWidth="0.7" />

              {/* Header Label & North Arrow */}
              <text x="36" y="44" fontSize="13" fontWeight="700" fill="#002B49">
                機器配置図・消防法保有空地照査（{project.siteWidthM}m × {project.siteDepthM}m ＝ {compliance.areaM2}m²）
              </text>
              <g transform="translate(722, 46)">
                <circle cx="0" cy="0" r="16" fill="none" stroke="#0f172a" strokeWidth="1.2" />
                <polygon points="0,-12 -4.5,4 0,0 4.5,4" fill="#0f172a" />
                <text x="0" y="-19" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0f172a">N</text>
              </g>

              {/* Clipped Site Drawing Area */}
              <g clipPath="url(#siteViewportClip)">
                {/* Front Road */}
                <rect
                  x={originX - 18}
                  y={originY + scaledSiteH + 12}
                  width={scaledSiteW + 36}
                  height="30"
                  fill="#e2e8f0"
                  stroke="#94a3b8"
                  strokeWidth="1"
                />
                <text
                  x={originX + scaledSiteW / 2}
                  y={originY + scaledSiteH + 31}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#475569"
                >
                  前面道路（搬入・消防車両進入路 ｜ 入口幅 {project.gateWidthM}m）
                </text>

                {/* Site Boundary with 1m CAD Grid */}
                <rect x={originX} y={originY} width={scaledSiteW} height={scaledSiteH} fill="url(#cadGrid)" stroke="#0f172a" strokeWidth="2.4" />

                {/* Perimeter Fence */}
                {project.showFence && (
                  <rect
                    x={originX + 4}
                    y={originY + 4}
                    width={Math.max(10, scaledSiteW - 8)}
                    height={Math.max(10, scaledSiteH - 8)}
                    fill="none"
                    stroke="#64748b"
                    strokeWidth="1"
                    strokeDasharray="5 3"
                  />
                )}

                {/* Vehicle Gate */}
                <rect
                  x={originX + 16}
                  y={originY + scaledSiteH - 4}
                  width={Math.min(scaledSiteW - 32, project.gateWidthM * pxPerMeter)}
                  height="8"
                  fill="#ffffff"
                  stroke="#0284c7"
                  strokeWidth="1.8"
                />
                <text
                  x={originX + 16 + Math.min(scaledSiteW - 32, project.gateWidthM * pxPerMeter) / 2}
                  y={originY + scaledSiteH - 9}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#0369a1"
                >
                  GATE {project.gateWidthM}m
                </text>

                {/* Fire Clearance Halos for BESS */}
                {bessItems.map(b => {
                  const padPx = minBoundaryReq * pxPerMeter;
                  const isBad = compliance.violatingIds.has(b.id);
                  return (
                    <rect
                      key={`halo-${b.id}`}
                      x={originX + b.x * pxPerMeter - padPx}
                      y={originY + b.y * pxPerMeter - padPx}
                      width={b.w * pxPerMeter + padPx * 2}
                      height={b.d * pxPerMeter + padPx * 2}
                      fill="url(#fireHatchClean)"
                      stroke={isBad ? '#dc2626' : '#ef4444'}
                      strokeWidth={isBad ? '2.2' : '1.1'}
                      strokeDasharray={isBad ? 'none' : '4 3'}
                    />
                  );
                })}

                {/* Dynamic Underground Cable Route */}
                {bessItems.length > 0 && cubicleItem && poleItem && (
                  <polyline
                    points={[
                      `${originX + (bessItems[0].x + bessItems[0].w / 2) * pxPerMeter},${originY + (bessItems[0].y + bessItems[0].d / 2) * pxPerMeter}`,
                      pcsItem
                        ? `${originX + (pcsItem.x + pcsItem.w / 2) * pxPerMeter},${originY + (pcsItem.y + pcsItem.d / 2) * pxPerMeter}`
                        : null,
                      `${originX + (cubicleItem.x + cubicleItem.w / 2) * pxPerMeter},${originY + (cubicleItem.y + cubicleItem.d / 2) * pxPerMeter}`,
                      `${originX + (poleItem.x + poleItem.w / 2) * pxPerMeter},${originY + (poleItem.y + poleItem.d / 2) * pxPerMeter}`
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="2.2"
                    strokeDasharray="6 3"
                  />
                )}

                {/* Draggable Equipment Blocks */}
                {project.items.map(item => {
                  const ix = originX + item.x * pxPerMeter;
                  const iy = originY + item.y * pxPerMeter;
                  const iw = item.w * pxPerMeter;
                  const ih = item.d * pxPerMeter;
                  const isSelected = selectedItemId === item.id;
                  const isBad = compliance.violatingIds.has(item.id);

                  const startDrag = (e: React.PointerEvent) => {
                    e.stopPropagation();
                    setSelectedItemId(item.id);
                    setDragState({
                      type: 'item',
                      itemId: item.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: item.x,
                      origY: item.y
                    });
                  };

                  if (item.kind === 'pole') {
                    return (
                      <g key={item.id} onPointerDown={startDrag} data-draggable="true" style={{ cursor: 'move' }}>
                        <circle
                          cx={ix + iw / 2}
                          cy={iy + ih / 2}
                          r="9"
                          fill="#d81a28"
                          stroke={isSelected ? '#2563eb' : '#0f172a'}
                          strokeWidth={isSelected ? '2.8' : '1.5'}
                          data-draggable="true"
                        />
                        <text
                          x={ix + iw / 2}
                          y={iy + ih / 2 - 13}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#d81a28"
                          data-draggable="true"
                        >
                          {item.label}
                        </text>
                      </g>
                    );
                  }

                  const fill =
                    item.kind === 'bess'
                      ? isBad
                        ? '#991b1b'
                        : '#002B49'
                      : item.kind === 'pcs'
                      ? '#0d9488'
                      : '#d97706';

                  return (
                    <g key={item.id} onPointerDown={startDrag} data-draggable="true" style={{ cursor: 'move' }}>
                      <rect
                        x={ix}
                        y={iy}
                        width={iw}
                        height={ih}
                        fill={fill}
                        stroke={isSelected ? '#38bdf8' : '#0f172a'}
                        strokeWidth={isSelected ? '2.8' : '1.5'}
                        rx="2"
                        data-draggable="true"
                      />
                      <text
                        x={ix + iw / 2}
                        y={iy + ih / 2 - 2}
                        textAnchor="middle"
                        fontSize={item.kind === 'bess' ? '9.5' : '8.5'}
                        fontWeight="700"
                        fill="#ffffff"
                        data-draggable="true"
                      >
                        {item.kind === 'cubicle' ? 'キュービクル' : item.label}
                      </text>
                      <text
                        x={ix + iw / 2}
                        y={iy + ih / 2 + 10}
                        textAnchor="middle"
                        fontSize="7.8"
                        fill="#e0f2fe"
                        fontFamily="monospace"
                        data-draggable="true"
                      >
                        {item.kind === 'cubicle' ? `${trKva}kVA` : `${item.w}×${item.d}m`}
                      </text>
                    </g>
                  );
                })}

                {/* Width Dimension Line */}
                <line x1={originX} y1={originY - 16} x2={originX + scaledSiteW} y2={originY - 16} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX} y1={originY - 22} x2={originX} y2={originY - 6} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX + scaledSiteW} y1={originY - 22} x2={originX + scaledSiteW} y2={originY - 6} stroke="#0f172a" strokeWidth="1" />
                <rect x={originX + scaledSiteW / 2 - 42} y={originY - 25} width="84" height="16" fill="#ffffff" />
                <text x={originX + scaledSiteW / 2} y={originY - 13} textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="monospace">
                  W = {(project.siteWidthM * 1000).toLocaleString()}
                </text>

                {/* Depth Dimension Line */}
                <line x1={originX - 16} y1={originY} x2={originX - 16} y2={originY + scaledSiteH} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX - 22} y1={originY} x2={originX - 6} y2={originY} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX - 22} y1={originY + scaledSiteH} x2={originX - 6} y2={originY + scaledSiteH} stroke="#0f172a" strokeWidth="1" />
                <text
                  x={originX - 24}
                  y={originY + scaledSiteH / 2}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="monospace"
                  transform={`rotate(-90 ${originX - 24} ${originY + scaledSiteH / 2})`}
                >
                  D = {(project.siteDepthM * 1000).toLocaleString()}
                </text>
              </g>

              {/* RIGHT PANEL: Legend & Compliance */}
              <g transform="translate(778, 36)">
                <rect x="0" y="0" width="308" height="442" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.4" />
                <rect x="0" y="0" width="308" height="28" fill="#002B49" />
                <text x="154" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
                  凡例 ＆ 消防法離隔チェック表
                </text>

                <rect x="16" y="44" width="22" height="13" fill="#002B49" />
                <text x="46" y="55" fontSize="10" fill="#0f172a">
                  BESSコンテナ ({project.containerCount}基 / 計{project.bessTotalKwh.toLocaleString()}kWh)
                </text>

                <rect x="16" y="68" width="22" height="13" fill="#0d9488" />
                <text x="46" y="79" fontSize="10" fill="#0f172a">
                  パワーコンディショナ ({project.pcsTotalKw.toLocaleString()}kW)
                </text>

                <rect x="16" y="92" width="22" height="13" fill="#d97706" />
                <text x="46" y="103" fontSize="10" fill="#0f172a">
                  受変電キュービクル ({trKva.toLocaleString()}kVA)
                </text>

                <rect x="16" y="116" width="22" height="13" fill="url(#fireHatchClean)" stroke="#ef4444" strokeDasharray="3 2" />
                <text x="46" y="127" fontSize="10" fill="#b91c1c" fontWeight="700">
                  消防法 保有空地 ({minBoundaryReq.toFixed(1)}m)
                </text>

                <circle cx="27" cy="146" r="6" fill="#d81a28" />
                <text x="46" y="150" fontSize="10" fill="#0f172a">引込柱・PAS（責任分界点）</text>

                <line x1="16" y1="168" x2="38" y2="168" stroke="#0284c7" strokeWidth="2.4" strokeDasharray="5 2" />
                <text x="46" y="172" fontSize="10" fill="#0f172a">地中埋設ケーブルルート (FEP管)</text>

                <line x1="14" y1="194" x2="294" y2="194" stroke="#cbd5e1" strokeWidth="1" />

                <text x="16" y="216" fontSize="11" fontWeight="700" fill="#002B49">敷地・離隔 照査結果</text>
                <text x="16" y="240" fontSize="10" fill="#334155">
                  敷地面積: {compliance.areaM2} m² ({compliance.areaTsubo} 坪)
                </text>
                <text x="16" y="262" fontSize="10" fill="#334155">
                  連系電力: {EPCO_AREAS[project.epcoArea].ja} ({project.voltageClass === 'HV_6600' ? '高圧6.6kV' : '特高66kV'})
                </text>
                <text x="16" y="284" fontSize="10" fill="#334155">
                  耐火壁緩和: {project.hasFirewall ? 'あり (境界1.0m / 間1.5m)' : 'なし (標準3.0m)'}
                </text>
                <text x="16" y="306" fontSize="10" fill="#334155">
                  4,800kWh基準: {compliance.over4800Kwh ? '超過 (消防事前協議必須)' : '基準未満'}
                </text>
                <text x="16" y="328" fontSize="10" fill="#334155">
                  搬入入口幅: {project.gateWidthM}m ({project.gateWidthM >= 4 ? '適合' : '要拡大'})
                </text>

                <rect
                  x="16"
                  y="366"
                  width="276"
                  height="52"
                  rx="6"
                  fill={compliance.pass ? '#dcfce7' : '#fee2e2'}
                  stroke={compliance.pass ? '#16a34a' : '#dc2626'}
                  strokeWidth="1.5"
                />
                <text
                  x="154"
                  y="397"
                  textAnchor="middle"
                  fontSize="13.5"
                  fontWeight="800"
                  fill={compliance.pass ? '#15803d' : '#b91c1c'}
                >
                  総合判定：{compliance.pass ? '適合 (PASS)' : '要配置見直し (NG)'}
                </text>
              </g>

              {/* BOTTOM-RIGHT TITLE BLOCK */}
              <g transform="translate(778, 502)">
                <rect x="0" y="0" width="308" height="186" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
                <rect x="0" y="0" width="308" height="30" fill="#002B49" />
                <text x="154" y="20" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#ffffff">
                  機 器 配 置 図 (LAYOUT)
                </text>
                <line x1="0" y1="64" x2="308" y2="64" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="0" y1="96" x2="308" y2="96" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="0" y1="128" x2="308" y2="128" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="0" y1="158" x2="308" y2="158" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="78" y1="30" x2="78" y2="186" stroke="#0f172a" strokeWidth="0.9" />

                <text x="10" y="51" fontSize="9.5" fontWeight="700" fill="#475569">件 名</text>
                <text x="86" y="51" fontSize="9" fontWeight="700" fill="#0f172a">{project.projectName.slice(0, 26)}</text>

                <text x="10" y="84" fontSize="9.5" fontWeight="700" fill="#475569">設置場所</text>
                <text x="86" y="84" fontSize="9" fill="#0f172a">{project.siteAddress.slice(0, 26)}</text>

                <text x="10" y="116" fontSize="9.5" fontWeight="700" fill="#475569">敷地寸法</text>
                <text x="86" y="116" fontSize="9.5" fontWeight="700" fontFamily="monospace" fill="#002B49">
                  {project.siteWidthM}m × {project.siteDepthM}m (単位:mm)
                </text>

                <text x="10" y="147" fontSize="9.5" fontWeight="700" fill="#475569">作 成 者</text>
                <text x="86" y="147" fontSize="9.5" fill="#0f172a">{project.applicantName}</text>

                <text x="10" y="176" fontSize="9" fontWeight="700" fill="#475569">縮尺 / 日付</text>
                <text x="86" y="176" fontSize="9" fontFamily="monospace" fill="#334155">
                  S=1:{approxScale} ｜ {todayStr} ｜ SOLNEXA
                </text>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
