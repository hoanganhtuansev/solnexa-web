import React, { useState, useRef } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileCode2,
  Image as ImageIcon,
  Printer,
  ChevronDown,
  ChevronUp,
  Download
} from 'lucide-react';
import {
  BessProjectState,
  EPCO_AREAS,
  EpcoAreaId,
  STANDARD_TR_KVA,
  recommendTrKva
} from '../../types/bessProject';
import { generateTansenDxf, triggerTextFileDownload } from '../../utils/dxfExporter';

interface TansenCadTabProps {
  project: BessProjectState;
  onUpdateProject: (updater: (prev: BessProjectState) => BessProjectState) => void;
  lang: 'JP' | 'EN';
}

export const TansenCadTab: React.FC<TansenCadTabProps> = ({ project, onUpdateProject, lang }) => {
  const isEn = lang === 'EN';
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panDrag, setPanDrag] = useState<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  const epco = EPCO_AREAS[project.epcoArea];
  const autoTrKva = recommendTrKva(project.pcsTotalKw, project.pvDcKw, project.systemMode);
  const effectiveTrKva = project.trKvaOverride || autoTrKva;
  const primaryVoltageKv = project.voltageClass === 'HV_6600' ? 6.6 : 66;
  const primaryCurrentA = Number((effectiveTrKva / (Math.sqrt(3) * primaryVoltageKv)).toFixed(1));
  const secondaryCurrentA = Number(((effectiveTrKva * 1000) / (Math.sqrt(3) * project.secondaryVoltageV)).toFixed(0));
  const pcsUnitKw = Number((project.pcsTotalKw / Math.max(1, project.pcsUnits)).toFixed(1));
  const containerUnitKwh = Math.round(project.bessTotalKwh / Math.max(1, project.containerCount));
  const activeRelayKeys = (Object.keys(project.relays) as (keyof typeof project.relays)[]).filter(
    k => project.relays[k]
  );
  const todayStr = new Date().toISOString().split('T')[0];

  const handleExportDxf = () => {
    const dxf = generateTansenDxf(project);
    triggerTextFileDownload(dxf, `SOLNEXA_Tansen_SLD_${primaryVoltageKv}kV.dxf`, 'application/dxf');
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
      `SOLNEXA_Tansen_SLD_${todayStr}.svg`,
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
        a.download = `SOLNEXA_Tansen_SLD_${todayStr}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-52px)] w-full overflow-hidden bg-slate-100">
      {/* LEFT CLEAN INSPECTOR (330px) */}
      <aside className="w-full lg:w-[330px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto p-4 space-y-4">
        <div className="space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {isEn ? 'Grid Connection Single-Line Specs' : '電力接続検討 単線結線図パラメータ'}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateProject(p => ({ ...p, systemMode: 'STANDALONE_BESS', updatedAt: Date.now() }))}
              className={`py-1.5 text-xs font-bold rounded-lg border cursor-pointer ${
                project.systemMode === 'STANDALONE_BESS'
                  ? 'bg-[#002B49] text-white border-[#002B49]'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {isEn ? 'Standalone BESS' : '系統用単独 BESS'}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateProject(p => ({
                  ...p,
                  systemMode: 'FIP_COLOCATED',
                  pvDcKw: p.pvDcKw || 2500,
                  updatedAt: Date.now()
                }))
              }
              className={`py-1.5 text-xs font-bold rounded-lg border cursor-pointer ${
                project.systemMode === 'FIP_COLOCATED'
                  ? 'bg-[#002B49] text-white border-[#002B49]'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {isEn ? 'FIP Solar + BESS' : '太陽光併設 FIP'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                {isEn ? 'EPCO Utility' : '申請電力会社'}
              </label>
              <select
                value={project.epcoArea}
                onChange={e => onUpdateProject(p => ({ ...p, epcoArea: e.target.value as EpcoAreaId }))}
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
                    incomingType: v === 'HV_6600' ? 'PAS_GR' : 'GIS_VCB'
                  }));
                }}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              >
                <option value="HV_6600">高圧 6.6kV</option>
                <option value="EHV_66000">特高 66kV</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              {isEn ? 'Incoming Switchgear' : '受電開閉器'}
            </label>
            <select
              value={project.incomingType}
              onChange={e => onUpdateProject(p => ({ ...p, incomingType: e.target.value as any }))}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
            >
              <option value="PAS_GR">PAS (GR付気中開閉器)</option>
              <option value="UGS">UGS (地中線用負荷開閉器)</option>
              <option value="GIS_VCB">GIS / DS + VCB (特別高圧)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">PCS合計 (kW)</label>
              <input
                type="number"
                step="100"
                min="50"
                value={project.pcsTotalKw}
                onChange={e => onUpdateProject(p => ({ ...p, pcsTotalKw: Math.max(50, Number(e.target.value)) }))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">PCS台数</label>
              <input
                type="number"
                min="1"
                max="8"
                value={project.pcsUnits}
                onChange={e => onUpdateProject(p => ({ ...p, pcsUnits: Math.max(1, Math.min(8, Number(e.target.value))) }))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">主変圧器 (kVA)</label>
              <select
                value={effectiveTrKva}
                onChange={e => onUpdateProject(p => ({ ...p, trKvaOverride: Number(e.target.value) }))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              >
                {STANDARD_TR_KVA.map(v => (
                  <option key={v} value={v}>
                    {v.toLocaleString()} {v === autoTrKva ? '(推奨)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">二次電圧 (V)</label>
              <select
                value={project.secondaryVoltageV}
                onChange={e => onUpdateProject(p => ({ ...p, secondaryVoltageV: Number(e.target.value) }))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              >
                <option value={400}>400V</option>
                <option value={440}>440V</option>
                <option value={480}>480V</option>
                <option value={690}>690V</option>
              </select>
            </div>
          </div>

          {project.systemMode === 'FIP_COLOCATED' && (
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">併設太陽光 DC容量 (kWp)</label>
              <input
                type="number"
                step="100"
                value={project.pvDcKw}
                onChange={e => onUpdateProject(p => ({ ...p, pvDcKw: Number(e.target.value) }))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
              />
            </div>
          )}
        </div>

        {/* Summary Electrical Readout */}
        <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 grid grid-cols-2 gap-2 text-xs font-mono">
          <div>
            <span className="text-[10px] text-slate-500 block font-sans">一次定格電流</span>
            <strong className="text-[#002B49]">{primaryCurrentA} A</strong>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block font-sans">二次定格電流</span>
            <strong className="text-[#002B49]">{secondaryCurrentA.toLocaleString()} A</strong>
          </div>
        </div>

        {/* Progressive Disclosure: Relays & Transformer Detail */}
        <div className="border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#002B49] py-1 cursor-pointer"
          >
            <span>{isEn ? 'Relays (JEAC 9701) & %Z Detail' : '詳細設定（保護継電器・%Z・結線）'}</span>
            {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showAdvanced && (
            <div className="mt-2.5 space-y-3 bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">結線方式</label>
                  <select
                    value={project.trVectorGroup}
                    onChange={e => onUpdateProject(p => ({ ...p, trVectorGroup: e.target.value as any }))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  >
                    <option value="Δ-Y">Δ-Y</option>
                    <option value="Y-Δ">Y-Δ</option>
                    <option value="Δ-Δ">Δ-Δ</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">インピーダンス %Z</label>
                  <input
                    type="number"
                    step="0.5"
                    min="3"
                    max="15"
                    value={project.trImpedancePct}
                    onChange={e => onUpdateProject(p => ({ ...p, trImpedancePct: Number(e.target.value) }))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-600 block">保護継電器 (JEAC 9701)</span>
                <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono">
                  {(Object.keys(project.relays) as (keyof typeof project.relays)[]).map(key => (
                    <label
                      key={key}
                      className={`flex items-center gap-1 px-1.5 py-1 rounded border cursor-pointer ${
                        project.relays[key]
                          ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={project.relays[key]}
                        onChange={e =>
                          onUpdateProject(p => ({
                            ...p,
                            relays: { ...p.relays, [key]: e.target.checked }
                          }))
                        }
                      />
                      <span>{key === 'ISLANDING' ? '単独' : key}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT FULL-SCREEN SLD CAD VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0 relative bg-[#eef2f6]">
        {/* Crisp CAD Toolbar */}
        <div className="h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 flex items-center justify-between gap-2 shrink-0 z-10">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 rounded-lg border border-slate-200 p-0.5">
              <button
                type="button"
                onClick={() => setZoom(z => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 hover:bg-white rounded text-slate-700 cursor-pointer"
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
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="text-xs font-semibold text-slate-600 hidden md:inline">
              {epco.ja} {primaryVoltageKv}kV ｜ Tr {effectiveTrKva.toLocaleString()}kVA ｜ PCS {project.pcsTotalKw.toLocaleString()}kW
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportDxf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#002B49] hover:bg-[#001d33] text-white shadow-2xs cursor-pointer"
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

        {/* SLD Zoomable Canvas */}
        <div
          className="flex-1 overflow-hidden flex items-center justify-center p-3 sm:p-5 select-none"
          onWheel={e => setZoom(z => Math.min(2.4, Math.max(0.5, Number((z - e.deltaY * 0.0008).toFixed(2)))))}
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
              style={{ fontFamily: '"Noto Sans JP", "Yu Gothic", sans-serif', cursor: panDrag ? 'grabbing' : 'grab' }}
              onPointerDown={e => setPanDrag({ sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y })}
              onPointerMove={e => {
                if (!panDrag) return;
                setPan({ x: panDrag.ox + (e.clientX - panDrag.sx), y: panDrag.oy + (e.clientY - panDrag.sy) });
              }}
              onPointerUp={() => setPanDrag(null)}
              onPointerLeave={() => setPanDrag(null)}
            >
              <rect x="12" y="12" width="1096" height="696" fill="#ffffff" stroke="#0f172a" strokeWidth="2.2" />
              <rect x="18" y="18" width="1084" height="684" fill="none" stroke="#0f172a" strokeWidth="0.7" />

              {/* Utility Grid Busbar */}
              <text x="48" y="48" fontSize="13" fontWeight="700" fill="#002B49">
                {epco.ja} {project.voltageClass === 'HV_6600' ? '高圧 6.6kV 配電線 (3φ3W 50/60Hz)' : '特別高圧 66kV 送電線 (3φ3W)'}
              </text>
              <line x1="48" y1="62" x2="736" y2="62" stroke="#0f172a" strokeWidth="4" />

              {/* Vertical Incoming Spine */}
              <line x1="358" y1="62" x2="358" y2="110" stroke="#0f172a" strokeWidth="2.2" />

              {/* Responsibility Demarcation Point */}
              <line x1="100" y1="88" x2="620" y2="88" stroke="#d81a28" strokeWidth="1.4" strokeDasharray="7 4" />
              <rect x="108" y="77" width="136" height="20" fill="#fff1f2" stroke="#d81a28" strokeWidth="1" rx="3" />
              <text x="176" y="91" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#d81a28">
                責任分界点 (財産分界)
              </text>
              <text x="370" y="82" fontSize="10" fill="#475569">
                {project.voltageClass === 'HV_6600' ? '6.6kV CVT ケーブル引込' : '66kV CV ケーブル引込'}
              </text>

              {/* PAS / UGS / GIS */}
              <rect x="336" y="110" width="44" height="30" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
              <text x="358" y="129" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                {project.incomingType === 'PAS_GR' ? 'PAS' : project.incomingType === 'UGS' ? 'UGS' : 'GIS'}
              </text>
              <text x="392" y="122" fontSize="10.5" fontWeight="700" fill="#0f172a">
                {project.incomingType === 'PAS_GR' ? '気中開閉器 (GR付)' : project.incomingType === 'UGS' ? '地中線用負荷開閉器 (UGS)' : '66kV ガス絶縁開閉装置'}
              </text>
              <text x="392" y="137" fontSize="9.5" fill="#475569">
                一次定格電流: {primaryCurrentA} A
              </text>

              {/* Surge Arrester LA */}
              <line x1="358" y1="156" x2="290" y2="156" stroke="#0f172a" strokeWidth="1.5" />
              <rect x="260" y="146" width="30" height="20" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
              <text x="275" y="160" textAnchor="middle" fontSize="10" fontWeight="700">LA</text>
              <line x1="275" y1="166" x2="275" y2="178" stroke="#0f172a" strokeWidth="1.4" />
              <line x1="265" y1="178" x2="285" y2="178" stroke="#0f172a" strokeWidth="1.4" />
              <line x1="269" y1="182" x2="281" y2="182" stroke="#0f172a" strokeWidth="1.2" />
              <text x="250" y="160" textAnchor="end" fontSize="9.5" fill="#475569">避雷器 (A種接地)</text>

              {/* VCT / MOF + Wh */}
              <line x1="358" y1="140" x2="358" y2="188" stroke="#0f172a" strokeWidth="2.2" />
              <rect x="328" y="188" width="60" height="32" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.8" />
              <text x="358" y="208" textAnchor="middle" fontSize="11" fontWeight="700">
                {project.voltageClass === 'HV_6600' ? 'VCT' : 'MOF'}
              </text>
              <line x1="388" y1="204" x2="428" y2="204" stroke="#0f172a" strokeWidth="1.4" />
              <circle cx="444" cy="204" r="15" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
              <text x="444" y="208" textAnchor="middle" fontSize="10" fontWeight="700">Wh</text>
              <text x="468" y="201" fontSize="10" fontWeight="700" fill="#0f172a">取引用電力量計 (売/買電計量)</text>
              <text x="468" y="215" fontSize="9.5" fill="#475569">電力会社支給 / スマートメータ</text>

              {/* CT + Protection + VCB */}
              <line x1="358" y1="220" x2="358" y2="260" stroke="#0f172a" strokeWidth="2.2" />
              <circle cx="358" cy="242" r="7" fill="none" stroke="#002B49" strokeWidth="1.6" />
              <line x1="365" y1="242" x2="418" y2="242" stroke="#002B49" strokeWidth="1.2" strokeDasharray="3 2" />
              <rect x="418" y="230" width="144" height="24" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.2" rx="4" />
              <text x="490" y="246" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                OCR / DGR / OVGR 保護盤
              </text>

              <rect x="334" y="260" width="48" height="32" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
              <text x="358" y="280" textAnchor="middle" fontSize="11.5" fontWeight="700">VCB</text>
              <text x="392" y="274" fontSize="10.5" fontWeight="700" fill="#0f172a">
                主遮断器 {project.voltageClass === 'HV_6600' ? '7.2kV 600A 20kA' : '72kV 1200A 31.5kA'}
              </text>
              <text x="392" y="288" fontSize="9.5" fill="#475569">系統連系保護連動トリップ付</text>

              {/* Main Transformer */}
              <line x1="358" y1="292" x2="358" y2="330" stroke="#0f172a" strokeWidth="2.2" />
              <circle cx="358" cy="348" r="20" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
              <circle cx="358" cy="374" r="20" fill="none" stroke="#0f172a" strokeWidth="2" />
              <text x="358" y="352" textAnchor="middle" fontSize="9" fontWeight="700">
                {project.trVectorGroup.split('-')[0]}
              </text>
              <text x="358" y="379" textAnchor="middle" fontSize="9" fontWeight="700">
                {project.trVectorGroup.split('-')[1]}
              </text>
              <text x="392" y="346" fontSize="11" fontWeight="700" fill="#002B49">
                主変圧器 (Tr) {effectiveTrKva.toLocaleString()} kVA
              </text>
              <text x="392" y="361" fontSize="10" fill="#334155">
                3φ {primaryVoltageKv}kV / {project.secondaryVoltageV}V ・ {project.trVectorGroup} ・ %Z={project.trImpedancePct}%
              </text>
              <text x="392" y="375" fontSize="9.5" fill="#64748b">
                二次側定格電流: 約 {secondaryCurrentA.toLocaleString()} A
              </text>

              {/* LV Main Bus */}
              <line x1="358" y1="394" x2="358" y2="438" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="88" y1="438" x2="688" y2="438" stroke="#002B49" strokeWidth="4" />
              <text x="92" y="430" fontSize="10.5" fontWeight="700" fill="#002B49">
                AC {project.secondaryVoltageV}V 主母線 (低圧集電盤 / ACB)
              </text>

              {/* Parallel PCS + BESS Branches */}
              {(() => {
                const displayCount = Math.min(4, project.pcsUnits);
                const branchCount = project.systemMode === 'FIP_COLOCATED' ? displayCount + 1 : displayCount;
                const spacing = 540 / Math.max(1, branchCount);
                const startX = 118 + spacing / 2;

                return (
                  <>
                    {Array.from({ length: displayCount }).map((_, idx) => {
                      const bx = startX + idx * spacing;
                      const labelSuffix = project.pcsUnits > 4 && idx === 3 ? `〜#${project.pcsUnits}` : `#${idx + 1}`;
                      return (
                        <g key={idx}>
                          <line x1={bx} y1="438" x2={bx} y2="472" stroke="#0f172a" strokeWidth="1.8" />
                          <rect x={bx - 14} y="472" width="28" height="18" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
                          <text x={bx} y="484" textAnchor="middle" fontSize="8.5" fontWeight="700">ACB</text>
                          <line x1={bx} y1="490" x2={bx} y2="514" stroke="#0f172a" strokeWidth="1.8" />

                          <rect x={bx - 34} y="514" width="68" height="44" fill="#f0f9ff" stroke="#0284c7" strokeWidth="1.8" rx="4" />
                          <line x1={bx - 34} y1="558" x2={bx + 34} y2="514" stroke="#0284c7" strokeWidth="1" />
                          <text x={bx - 16} y="532" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0369a1">AC</text>
                          <text x={bx + 16} y="550" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0369a1">DC</text>
                          <text x={bx} y="572" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">
                            PCS {labelSuffix}
                          </text>
                          <text x={bx} y="585" textAnchor="middle" fontSize="9" fill="#475569">
                            {pcsUnitKw} kW
                          </text>

                          <line x1={bx} y1="592" x2={bx} y2="616" stroke="#059669" strokeWidth="2" />
                          <rect x={bx - 40} y="616" width="80" height="54" fill="#ecfdf5" stroke="#059669" strokeWidth="2" rx="4" />
                          <text x={bx} y="636" textAnchor="middle" fontSize="10" fontWeight="700" fill="#065f46">
                            BESS {labelSuffix}
                          </text>
                          <text x={bx} y="650" textAnchor="middle" fontSize="9" fill="#047857" fontFamily="monospace">
                            {containerUnitKwh} kWh
                          </text>
                          <text x={bx} y="663" textAnchor="middle" fontSize="8" fill="#065f46">
                            DC 1500V LFP
                          </text>
                        </g>
                      );
                    })}

                    {project.systemMode === 'FIP_COLOCATED' && (() => {
                      const bx = startX + displayCount * spacing;
                      return (
                        <g>
                          <line x1={bx} y1="438" x2={bx} y2="472" stroke="#0f172a" strokeWidth="1.8" />
                          <rect x={bx - 14} y="472" width="28" height="18" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
                          <text x={bx} y="484" textAnchor="middle" fontSize="8.5" fontWeight="700">ACB</text>
                          <line x1={bx} y1="490" x2={bx} y2="514" stroke="#0f172a" strokeWidth="1.8" />
                          <rect x={bx - 34} y="514" width="68" height="44" fill="#fffbeb" stroke="#d97706" strokeWidth="1.8" rx="4" />
                          <text x={bx} y="540" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#b45309">PV-PCS</text>
                          <line x1={bx} y1="558" x2={bx} y2="616" stroke="#d97706" strokeWidth="2" />
                          <rect x={bx - 40} y="616" width="80" height="54" fill="#fef3c7" stroke="#d97706" strokeWidth="2" rx="4" />
                          <text x={bx} y="638" textAnchor="middle" fontSize="10" fontWeight="700" fill="#92400e">PVアレイ</text>
                          <text x={bx} y="654" textAnchor="middle" fontSize="9" fill="#b45309" fontFamily="monospace">
                            {project.pvDcKw} kWp
                          </text>
                        </g>
                      );
                    })()}
                  </>
                );
              })()}

              {/* RIGHT: Protection Relay Table */}
              <g transform="translate(766, 36)">
                <rect x="0" y="0" width="320" height="390" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.4" />
                <rect x="0" y="0" width="320" height="28" fill="#002B49" />
                <text x="160" y="18" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
                  系統連系保護継電器 整定一覧 (JEAC 9701)
                </text>
                <line x1="0" y1="52" x2="320" y2="52" stroke="#94a3b8" strokeWidth="1" />
                <text x="12" y="44" fontSize="9.5" fontWeight="700" fill="#334155">記号</text>
                <text x="80" y="44" fontSize="9.5" fontWeight="700" fill="#334155">保護要素</text>
                <text x="218" y="44" fontSize="9.5" fontWeight="700" fill="#334155">標準整定目安</text>

                {activeRelayKeys.map((key, idx) => {
                  const y = 72 + idx * 33;
                  const meta: Record<string, [string, string]> = {
                    OVR: ['過電圧継電器 (59)', '定格+10% / 1.0s'],
                    UVR: ['不足電圧継電器 (27)', '定格-20% / 1.0s'],
                    OFR: ['周波数上昇 (95H)', '+1.0Hz / 1.0s'],
                    UFR: ['周波数低下 (95L)', '-1.5Hz / 1.0s'],
                    RPR: ['逆電力継電器 (67)', '充電制御連動'],
                    DGR: ['地絡方向継電器 (67G)', '0.2A / 0.2s'],
                    OVGR: ['地絡過電圧 (64)', '30% / 0.5s'],
                    OCR: ['過電流継電器 (51)', '150% / 限時'],
                    ISLANDING: ['単独運転検出装置', '能動+受動方式']
                  };
                  return (
                    <g key={key}>
                      <line x1="0" y1={y + 10} x2="320" y2={y + 10} stroke="#e2e8f0" strokeWidth="1" />
                      <text x="12" y={y} fontSize="10" fontWeight="700" fill="#002B49" fontFamily="monospace">
                        {key === 'ISLANDING' ? '単独' : key}
                      </text>
                      <text x="80" y={y} fontSize="9.5" fill="#1e293b">{meta[key][0]}</text>
                      <text x="218" y={y} fontSize="9" fill="#475569" fontFamily="monospace">{meta[key][1]}</text>
                    </g>
                  );
                })}
              </g>

              {/* BOTTOM-RIGHT TITLE BLOCK */}
              <g transform="translate(766, 502)">
                <rect x="0" y="0" width="320" height="186" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
                <rect x="0" y="0" width="320" height="30" fill="#002B49" />
                <text x="160" y="20" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#ffffff">
                  単 線 結 線 図 (SLD)
                </text>
                <line x1="0" y1="64" x2="320" y2="64" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="0" y1="96" x2="320" y2="96" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="0" y1="128" x2="320" y2="128" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="0" y1="158" x2="320" y2="158" stroke="#0f172a" strokeWidth="0.9" />
                <line x1="84" y1="30" x2="84" y2="186" stroke="#0f172a" strokeWidth="0.9" />

                <text x="10" y="51" fontSize="9.5" fontWeight="700" fill="#475569">件 名</text>
                <text x="92" y="51" fontSize="9" fontWeight="700" fill="#0f172a">{project.projectName.slice(0, 26)}</text>

                <text x="10" y="84" fontSize="9.5" fontWeight="700" fill="#475569">設置場所</text>
                <text x="92" y="84" fontSize="9" fill="#0f172a">{project.siteAddress.slice(0, 26)}</text>

                <text x="10" y="116" fontSize="9.5" fontWeight="700" fill="#475569">設備容量</text>
                <text x="92" y="116" fontSize="9.5" fontWeight="700" fontFamily="monospace" fill="#002B49">
                  PCS {project.pcsTotalKw}kW / BESS {project.bessTotalKwh}kWh
                </text>

                <text x="10" y="147" fontSize="9.5" fontWeight="700" fill="#475569">作 成 者</text>
                <text x="92" y="147" fontSize="9.5" fill="#0f172a">{project.applicantName}</text>

                <text x="10" y="176" fontSize="9" fontWeight="700" fill="#475569">作成日 / 縮尺</text>
                <text x="92" y="176" fontSize="9" fontFamily="monospace" fill="#334155">
                  {todayStr} ｜ N.T.S. ｜ SOLNEXA
                </text>
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
