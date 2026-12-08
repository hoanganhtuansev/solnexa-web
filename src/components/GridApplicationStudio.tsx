import React, { useState, useMemo, useRef } from 'react';
import {
  GitFork,
  LayoutGrid,
  Download,
  Printer,
  BookmarkCheck,
  CheckCircle2,
  AlertTriangle,
  FileCode2,
  Image as ImageIcon,
  ShieldCheck,
  Globe,
  Sliders,
  Compass
} from 'lucide-react';

interface GridApplicationStudioProps {
  lang?: 'JP' | 'EN';
}

const EPCO_LIST = [
  { id: 'tokyo', ja: '東京電力パワーグリッド', en: 'TEPCO Power Grid' },
  { id: 'kyushu', ja: '九州電力送配電', en: 'Kyushu Electric T&D' },
  { id: 'tohoku', ja: '東北電力ネットワーク', en: 'Tohoku Electric NW' },
  { id: 'chubu', ja: '中部電力パワーグリッド', en: 'Chubu Electric PG' },
  { id: 'kansai', ja: '関西電力送配電', en: 'Kansai T&D' },
  { id: 'hokkaido', ja: '北海道電力ネットワーク', en: 'Hokkaido Electric NW' },
  { id: 'chugoku', ja: '中国電力ネットワーク', en: 'Chugoku Electric NW' },
  { id: 'shikoku', ja: '四国電力送配電', en: 'Shikoku Electric T&D' },
  { id: 'hokuriku', ja: '北陸電力送配電', en: 'Hokuriku Electric T&D' }
];

const STANDARD_TR_KVA = [300, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000];

const CONTAINER_SPECS = {
  ft20: { labelJa: '20ft コンテナ (6.06×2.44m / 約2.0MWh)', labelEn: '20ft Container (6.06×2.44m / ~2MWh)', w: 6.06, d: 2.44, kwhEach: 2000 },
  ft40: { labelJa: '40ft コンテナ (12.19×2.44m / 約5.0MWh)', labelEn: '40ft Container (12.19×2.44m / ~5MWh)', w: 12.19, d: 2.44, kwhEach: 5000 },
  cubicle: { labelJa: '小型屋外キャビネット (2.50×1.80m / 500kWh)', labelEn: 'Outdoor Cabinet (2.50×1.80m / 500kWh)', w: 2.5, d: 1.8, kwhEach: 500 }
};

export const GridApplicationStudio: React.FC<GridApplicationStudioProps> = ({ lang: propLang }) => {
  const [localLang, setLocalLang] = useState<'JP' | 'EN'>(propLang || 'JP');
  const activeLang = propLang || localLang;
  const isEn = activeLang === 'EN';

  const [activeStudioTab, setActiveStudioTab] = useState<'tansen' | 'haichi'>('tansen');
  const [savedToDossier, setSavedToDossier] = useState(false);

  const tansenSvgRef = useRef<SVGSVGElement | null>(null);
  const haichiSvgRef = useRef<SVGSVGElement | null>(null);

  // Shared Application Metadata
  const [projectName, setProjectName] = useState('千葉市 2MW/8MWh 系統用蓄電所 接続検討');
  const [siteAddress, setSiteAddress] = useState('千葉県千葉市若葉区〇〇番地');
  const [epcoId, setEpcoId] = useState('tokyo');
  const [applicantName, setApplicantName] = useState('SOLNEXA エンジニアリング');
  const [voltageClass, setVoltageClass] = useState<'HV_6600' | 'EHV_66000'>('HV_6600');
  const [systemMode, setSystemMode] = useState<'BESS_ONLY' | 'FIP_SOLAR_BESS'>('BESS_ONLY');

  // --- TAB A: TANSEN (SLD) Parameters ---
  const [pcsTotalKw, setPcsTotalKw] = useState<number>(1990);
  const [pcsUnits, setPcsUnits] = useState<number>(4);
  const [bessTotalKwh, setBessTotalKwh] = useState<number>(8146);
  const [pvDcKw, setPvDcKw] = useState<number>(2500);
  const [incomingType, setIncomingType] = useState<'PAS_GR' | 'UGS' | 'GIS_VCB'>('PAS_GR');
  const [secondaryVoltageV, setSecondaryVoltageV] = useState<number>(440);
  const [trImpedancePct, setTrImpedancePct] = useState<number>(6.0);
  const [trVectorGroup, setTrVectorGroup] = useState<'Δ-Y' | 'Y-Δ' | 'Δ-Δ'>('Δ-Y');
  const [customTrKva, setCustomTrKva] = useState<number | null>(null);

  const [relays, setRelays] = useState({
    OVR: true,
    UVR: true,
    OFR: true,
    UFR: true,
    RPR: true,
    DGR: true,
    OVGR: true,
    OCR: true,
    ISLANDING: true
  });

  // --- TAB B: HAICHI (Site Layout) Parameters ---
  const [siteWidthM, setSiteWidthM] = useState<number>(40);
  const [siteDepthM, setSiteDepthM] = useState<number>(22);
  const [roadSide, setRoadSide] = useState<'SOUTH' | 'NORTH' | 'EAST' | 'WEST'>('SOUTH');
  const [containerType, setContainerType] = useState<'ft20' | 'ft40' | 'cubicle'>('ft20');
  const [containerCount, setContainerCount] = useState<number>(4);
  const [containerRows, setContainerRows] = useState<1 | 2>(1);
  const [boundarySetbackM, setBoundarySetbackM] = useState<number>(3.0);
  const [interContainerGapM, setInterContainerGapM] = useState<number>(3.0);
  const [hasFirewall, setHasFirewall] = useState<boolean>(false);
  const [separatePcsSkid, setSeparatePcsSkid] = useState<boolean>(true);
  const [cubicleW, setCubicleW] = useState<number>(4.2);
  const [cubicleD, setCubicleD] = useState<number>(2.5);
  const [gateWidthM, setGateWidthM] = useState<number>(6.0);
  const [showFence, setShowFence] = useState<boolean>(true);

  const epcoObj = EPCO_LIST.find(e => e.id === epcoId) || EPCO_LIST[0];

  // Auto-recommended Transformer kVA
  const autoTrKva = useMemo(() => {
    const activeKw = systemMode === 'FIP_SOLAR_BESS' ? Math.max(pcsTotalKw, pvDcKw * 0.8) : pcsTotalKw;
    const minKva = (activeKw / 0.95) * 1.1;
    return STANDARD_TR_KVA.find(v => v >= minKva) || 20000;
  }, [pcsTotalKw, pvDcKw, systemMode]);

  const effectiveTrKva = customTrKva || autoTrKva;
  const primaryVoltageKv = voltageClass === 'HV_6600' ? 6.6 : 66;
  const primaryCurrentA = Number(((effectiveTrKva / (Math.sqrt(3) * primaryVoltageKv))).toFixed(1));
  const secondaryCurrentA = Number(((effectiveTrKva * 1000) / (Math.sqrt(3) * secondaryVoltageV)).toFixed(0));
  const pcsUnitKw = Number((pcsTotalKw / Math.max(1, pcsUnits)).toFixed(1));
  const containerUnitKwh = Math.round(bessTotalKwh / Math.max(1, containerCount));

  // Quick Presets
  const applyPreset = (type: 'hv_2mw' | 'ehv_10mw' | 'fip_2mw') => {
    setCustomTrKva(null);
    if (type === 'hv_2mw') {
      setProjectName('関東エリア 高圧 2MW/8MWh 系統用蓄電所 接続検討');
      setVoltageClass('HV_6600');
      setSystemMode('BESS_ONLY');
      setIncomingType('PAS_GR');
      setPcsTotalKw(1990);
      setPcsUnits(4);
      setBessTotalKwh(8146);
      setSecondaryVoltageV(440);
      setContainerType('ft20');
      setContainerCount(4);
      setContainerRows(1);
      setSiteWidthM(38);
      setSiteDepthM(22);
      setBoundarySetbackM(3.0);
      setInterContainerGapM(3.0);
      setHasFirewall(false);
    } else if (type === 'ehv_10mw') {
      setProjectName('東北エリア 特別高圧66kV 10MW/40MWh 蓄電所');
      setVoltageClass('EHV_66000');
      setSystemMode('BESS_ONLY');
      setIncomingType('GIS_VCB');
      setPcsTotalKw(10000);
      setPcsUnits(4);
      setBessTotalKwh(40000);
      setSecondaryVoltageV(690);
      setContainerType('ft40');
      setContainerCount(8);
      setContainerRows(2);
      setSiteWidthM(68);
      setSiteDepthM(36);
      setBoundarySetbackM(3.0);
      setInterContainerGapM(3.0);
      setHasFirewall(false);
    } else {
      setProjectName('九州エリア FIP太陽光 2.5MW + BESS 8MWh 併設案件');
      setVoltageClass('HV_6600');
      setSystemMode('FIP_SOLAR_BESS');
      setIncomingType('PAS_GR');
      setPcsTotalKw(1990);
      setPcsUnits(4);
      setBessTotalKwh(8000);
      setPvDcKw(2500);
      setSecondaryVoltageV(440);
      setContainerType('ft20');
      setContainerCount(4);
      setContainerRows(2);
      setSiteWidthM(32);
      setSiteDepthM(24);
      setBoundarySetbackM(3.0);
      setInterContainerGapM(3.0);
      setHasFirewall(false);
    }
  };

  // --- HAICHI GEOMETRY & COMPLIANCE CALCULATION ---
  const haichiLayout = useMemo(() => {
    const spec = CONTAINER_SPECS[containerType];
    const cols = Math.ceil(containerCount / containerRows);
    const totalBessBlockW = cols * spec.w + Math.max(0, cols - 1) * interContainerGapM;
    const totalBessBlockD = containerRows * spec.d + Math.max(0, containerRows - 1) * interContainerGapM;

    // Equipment strip (Cubicle + optional PCS Skid) placed below/beside BESS with clearance
    const pcsW = separatePcsSkid ? 3.2 : 0;
    const pcsD = separatePcsSkid ? 2.2 : 0;
    const auxRowH = Math.max(cubicleD, pcsD);
    const serviceGapM = 3.0; // Maintenance corridor between BESS and Cubicle/PCS
    const roadAccessCorridorM = 4.0; // Crane / vehicle strip on road side

    const reqWidthM = Math.max(totalBessBlockW, cubicleW + (separatePcsSkid ? pcsW + 2.0 : 0)) + boundarySetbackM * 2;
    const reqDepthM = totalBessBlockD + serviceGapM + auxRowH + boundarySetbackM + roadAccessCorridorM;

    const fitsWidth = siteWidthM >= reqWidthM - 0.05;
    const fitsDepth = siteDepthM >= reqDepthM - 0.05;
    const minBoundaryReq = hasFirewall ? 1.0 : 3.0;
    const minGapReq = hasFirewall ? 1.5 : 3.0;
    const fireBoundaryOk = boundarySetbackM >= minBoundaryReq;
    const fireGapOk = containerCount <= 1 || interContainerGapM >= minGapReq;
    const gateOk = gateWidthM >= 4.0;
    const over4800Kwh = bessTotalKwh >= 4800;

    const overallPass = fitsWidth && fitsDepth && fireBoundaryOk && fireGapOk && gateOk;

    // Build container coordinates (in meters from top-left of site)
    const startX = Math.max(boundarySetbackM, (siteWidthM - totalBessBlockW) / 2);
    const startY = boundarySetbackM;

    const containers: { id: number; x: number; y: number; w: number; d: number }[] = [];
    for (let i = 0; i < containerCount; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      containers.push({
        id: i + 1,
        x: startX + c * (spec.w + interContainerGapM),
        y: startY + r * (spec.d + interContainerGapM),
        w: spec.w,
        d: spec.d
      });
    }

    const auxY = startY + totalBessBlockD + serviceGapM;
    const cubiclePos = {
      x: Math.max(boundarySetbackM, siteWidthM - boundarySetbackM - cubicleW - 1.5),
      y: Math.min(siteDepthM - cubicleD - 1.5, auxY),
      w: cubicleW,
      d: cubicleD
    };
    const pcsPos = separatePcsSkid
      ? {
          x: Math.max(boundarySetbackM, cubiclePos.x - pcsW - 2.2),
          y: Math.min(siteDepthM - pcsD - 1.5, auxY),
          w: pcsW,
          d: pcsD
        }
      : null;

    const polePos = {
      x: Math.min(siteWidthM - 1.5, cubiclePos.x + cubicleW + 0.8),
      y: siteDepthM - 1.0
    };

    return {
      spec,
      cols,
      totalBessBlockW,
      totalBessBlockD,
      reqWidthM: Number(reqWidthM.toFixed(1)),
      reqDepthM: Number(reqDepthM.toFixed(1)),
      siteAreaM2: Number((siteWidthM * siteDepthM).toFixed(1)),
      siteAreaTsubo: Number(((siteWidthM * siteDepthM) / 3.30578).toFixed(1)),
      fitsWidth,
      fitsDepth,
      fireBoundaryOk,
      fireGapOk,
      gateOk,
      over4800Kwh,
      overallPass,
      containers,
      cubiclePos,
      pcsPos,
      polePos
    };
  }, [
    siteWidthM,
    siteDepthM,
    containerType,
    containerCount,
    containerRows,
    boundarySetbackM,
    interContainerGapM,
    hasFirewall,
    separatePcsSkid,
    cubicleW,
    cubicleD,
    gateWidthM,
    bessTotalKwh
  ]);

  // --- SVG & PNG EXPORT HELPERS ---
  const handleDownloadSvg = (svgEl: SVGSVGElement | null, filename: string) => {
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgEl);
    if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
      source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + source], {
      type: 'image/svg+xml;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = (svgEl: SVGSVGElement | null, filename: string) => {
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgEl);
    if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
      source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const img = new Image();
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 2240; // High-res 2x A3 quality
      canvas.height = 1480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleSaveToDossier = () => {
    try {
      const existing = localStorage.getItem('solnexa_engineering_dossier');
      const dossierList = existing ? JSON.parse(existing) : [];
      const item = {
        id: `grid-application-${Date.now()}`,
        toolId: 'grid-application',
        toolTitle: '電力申請 単線結線図(SLD)・機器配置図(配置図) パッケージ',
        timestamp: Date.now(),
        dateStr: new Date().toLocaleString('ja-JP'),
        summary: `${projectName} ｜ ${epcoObj.ja} ${primaryVoltageKv}kV ｜ PCS ${pcsTotalKw}kW / BESS ${bessTotalKwh}kWh ｜ 敷地 ${siteWidthM}×${siteDepthM}m (${haichiLayout.overallPass ? '適合PASS' : '要調整NG'})`,
        data: {
          project: projectName,
          epco: epcoObj.ja,
          voltage: voltageClass === 'HV_6600' ? '高圧 6.6kV' : '特別高圧 66kV',
          pcsAndBess: `PCS ${pcsTotalKw}kW (${pcsUnits}台) / BESS ${bessTotalKwh}kWh (${containerCount}基)`,
          transformer: `${effectiveTrKva} kVA (${primaryVoltageKv}kV/${secondaryVoltageV}V, %Z=${trImpedancePct}%, ${trVectorGroup})`,
          siteLayout: `${siteWidthM}m × ${siteDepthM}m (${haichiLayout.siteAreaM2}m² / ${haichiLayout.siteAreaTsubo}坪) ｜ 境界離隔 ${boundarySetbackM}m ｜ 判定: ${haichiLayout.overallPass ? 'PASS' : 'NG'}`
        }
      };
      const updated = [item, ...dossierList.filter((d: any) => d.toolId !== 'grid-application')];
      localStorage.setItem('solnexa_engineering_dossier', JSON.stringify(updated));
      window.dispatchEvent(new Event('solnexa-dossier-updated'));
      setSavedToDossier(true);
      setTimeout(() => setSavedToDossier(false), 3000);
    } catch (e) {
      console.warn('Dossier save failed:', e);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  // Calculate SVG coordinate transform for Haichi drawing area (x: 60..760, y: 70..640)
  const drawBoxX = 85;
  const drawBoxY = 85;
  const drawBoxW = 660;
  const drawBoxH = 520;
  const pxPerMeter = Math.min(drawBoxW / Math.max(10, siteWidthM), drawBoxH / Math.max(10, siteDepthM));
  const scaledSiteW = siteWidthM * pxPerMeter;
  const scaledSiteH = siteDepthM * pxPerMeter;
  const originX = drawBoxX + (drawBoxW - scaledSiteW) / 2;
  const originY = drawBoxY + (drawBoxH - scaledSiteH) / 2;
  const approxScale = Math.max(50, Math.round((1000 / pxPerMeter) * 3.5 / 50) * 50);

  const activeRelayKeys = (Object.keys(relays) as (keyof typeof relays)[]).filter(k => relays[k]);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 font-sans">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#002B49] via-[#0c3c61] to-[#134e7a] rounded-2xl p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 bg-sky-400/20 border border-sky-300/30 rounded-lg text-sky-200">
                <GitFork className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-mono font-bold tracking-widest text-amber-300 uppercase bg-amber-400/15 px-2.5 py-0.5 rounded-full border border-amber-300/30">
                GRID CONNECTION APPLICATION STUDIO ｜ 電力接続検討・消防事前協議 図面自動生成
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight !text-white">
              {isEn
                ? 'Japan Grid Application: Tansen (SLD) & Haichi (Site Layout) Generator'
                : '電力申請用 単線結線図(単線)・機器配置図(配置) Web作成スタジオ'}
            </h1>
            <p className="text-xs text-blue-100 max-w-3xl leading-relaxed">
              {isEn
                ? 'Generate CAD-ready Japanese High-Voltage (6.6kV) & EHV (66kV) Single Line Diagrams (単線結線図) and Fire-Code compliant Site Layouts (機器配置図) with 3m clearance overlays for METI/EPCO grid applications.'
                : '高圧6.6kV・特別高圧66kVの系統用蓄電所およびFIP太陽光併設案件の「単線結線図（JIS記号・保護継電器表・図面枠付）」と「機器配置図（消防法保有空地3m判定・寸法線付）」をWeb上で自動作図し、SVG / 高解像度PNG / PDFで即時出力します。'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!propLang && (
              <button
                type="button"
                onClick={() => setLocalLang(activeLang === 'JP' ? 'EN' : 'JP')}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-mono font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{activeLang === 'JP' ? 'JP → EN' : 'EN → JP'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveToDossier}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                savedToDossier
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
              }`}
            >
              <BookmarkCheck className="w-4 h-4" />
              <span>{savedToDossier ? (isEn ? 'Saved' : '計算書保存済') : isEn ? 'Save Dossier' : '計算書に追加'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white text-[#002B49] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{isEn ? 'Print A3/PDF' : 'A3印刷 / PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode Switcher + 1-Click Presets */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Main Drawing Type Tabs */}
        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveStudioTab('tansen')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeStudioTab === 'tansen'
                ? 'bg-[#002B49] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitFork className="w-4 h-4" />
            <span>{isEn ? '1. Tansen (Single Line Diagram)' : '1. 単線結線図 (単線 / SLD)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveStudioTab('haichi')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeStudioTab === 'haichi'
                ? 'bg-[#002B49] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{isEn ? '2. Haichi (Site Layout + 3m Fire)' : '2. 機器配置図 (配置 / 離隔3m)'}</span>
          </button>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <Sliders className="w-3.5 h-3.5 text-blue-600" />
            {isEn ? 'Presets:' : 'ひな形読込:'}
          </span>
          <button
            type="button"
            onClick={() => applyPreset('hv_2mw')}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 cursor-pointer"
          >
            高圧6.6kV 2MW/8MWh
          </button>
          <button
            type="button"
            onClick={() => applyPreset('ehv_10mw')}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100 cursor-pointer"
          >
            特高66kV 10MW/40MWh
          </button>
          <button
            type="button"
            onClick={() => applyPreset('fip_2mw')}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
          >
            FIP太陽光+BESS併設
          </button>
        </div>
      </div>

      {/* Main 12-Col Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* LEFT CONTROLS (4 cols) */}
        <div className="xl:col-span-4 space-y-4">
          {/* Shared Metadata Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              {isEn ? 'Application Title Block Info' : '申請案件・図面枠 情報'}
            </h2>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'Project Name' : '件名（図面タイトル）'}</label>
                <input
                  type="text"
                  value={projectName}
                  onChange={e => setProjectName(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'EPCO Utility' : '申請電力会社'}</label>
                  <select
                    value={epcoId}
                    onChange={e => setEpcoId(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                  >
                    {EPCO_LIST.map(ep => (
                      <option key={ep.id} value={ep.id}>
                        {isEn ? ep.en : ep.ja}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'Voltage Class' : '連系電圧区分'}</label>
                  <select
                    value={voltageClass}
                    onChange={e => {
                      const v = e.target.value as 'HV_6600' | 'EHV_66000';
                      setVoltageClass(v);
                      setIncomingType(v === 'HV_6600' ? 'PAS_GR' : 'GIS_VCB');
                    }}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                  >
                    <option value="HV_6600">高圧 6.6kV</option>
                    <option value="EHV_66000">特別高圧 66kV</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'Site Address' : '設置場所'}</label>
                  <input
                    type="text"
                    value={siteAddress}
                    onChange={e => setSiteAddress(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'Prepared By' : '作成者・会社名'}</label>
                  <input
                    type="text"
                    value={applicantName}
                    onChange={e => setApplicantName(e.target.value)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* TAB A CONTROLS: TANSEN (SLD) */}
          {activeStudioTab === 'tansen' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-2xs">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                {isEn ? 'Single Line Electrical Specs' : '単線結線図 電気機器パラメータ'}
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSystemMode('BESS_ONLY')}
                  className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                    systemMode === 'BESS_ONLY'
                      ? 'bg-blue-50 border-blue-600 text-blue-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {isEn ? 'Standalone BESS' : '系統用単独 BESS'}
                </button>
                <button
                  type="button"
                  onClick={() => setSystemMode('FIP_SOLAR_BESS')}
                  className={`py-2 text-xs font-bold rounded-lg border cursor-pointer ${
                    systemMode === 'FIP_SOLAR_BESS'
                      ? 'bg-blue-50 border-blue-600 text-blue-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {isEn ? 'FIP Solar + BESS' : '太陽光併設 FIP'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">PCS 合計出力 (kW)</label>
                  <input
                    type="number"
                    step="100"
                    min="50"
                    value={pcsTotalKw}
                    onChange={e => setPcsTotalKw(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">PCS 台数 (台)</label>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    value={pcsUnits}
                    onChange={e => setPcsUnits(Math.max(1, Math.min(8, Number(e.target.value))))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">BESS 合計容量 (kWh)</label>
                  <input
                    type="number"
                    step="500"
                    min="100"
                    value={bessTotalKwh}
                    onChange={e => setBessTotalKwh(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">受電開閉器</label>
                  <select
                    value={incomingType}
                    onChange={e => setIncomingType(e.target.value as any)}
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                  >
                    <option value="PAS_GR">PAS (GR付気中開閉器)</option>
                    <option value="UGS">UGS (地中線用開閉器)</option>
                    <option value="GIS_VCB">GIS / DS + VCB (特高)</option>
                  </select>
                </div>
              </div>

              {systemMode === 'FIP_SOLAR_BESS' && (
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">併設太陽光 DC容量 (kWp)</label>
                  <input
                    type="number"
                    step="100"
                    value={pvDcKw}
                    onChange={e => setPvDcKw(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
              )}

              {/* Transformer */}
              <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">変圧器 (kVA)</label>
                  <select
                    value={effectiveTrKva}
                    onChange={e => setCustomTrKva(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5 mt-0.5"
                  >
                    {STANDARD_TR_KVA.map(v => (
                      <option key={v} value={v}>
                        {v} {v === autoTrKva ? '(推奨)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">二次電圧 (V)</label>
                  <select
                    value={secondaryVoltageV}
                    onChange={e => setSecondaryVoltageV(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5 mt-0.5"
                  >
                    <option value={400}>400V</option>
                    <option value={440}>440V</option>
                    <option value={480}>480V</option>
                    <option value={690}>690V</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">結線 / %Z</label>
                  <select
                    value={trVectorGroup}
                    onChange={e => setTrVectorGroup(e.target.value as any)}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5 mt-0.5"
                  >
                    <option value="Δ-Y">Δ-Y ({trImpedancePct}%)</option>
                    <option value="Y-Δ">Y-Δ ({trImpedancePct}%)</option>
                    <option value="Δ-Δ">Δ-Δ ({trImpedancePct}%)</option>
                  </select>
                </div>
              </div>

              {/* Protection Relays */}
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-700 block">
                  {isEn ? 'Grid Interconnection Relays (JEAC 9701)' : '系統連系保護継電器（JEAC 9701準拠）'}
                </span>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                  {(Object.keys(relays) as (keyof typeof relays)[]).map(key => (
                    <label
                      key={key}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-md border cursor-pointer ${
                        relays[key]
                          ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={relays[key]}
                        onChange={e => setRelays(prev => ({ ...prev, [key]: e.target.checked }))}
                        className="rounded text-blue-600"
                      />
                      <span>{key === 'ISLANDING' ? '単独運転' : key}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB B CONTROLS: HAICHI (SITE LAYOUT) */}
          {activeStudioTab === 'haichi' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-2xs">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                {isEn ? 'Site Dimensions & Fire Clearance' : '敷地寸法・コンテナ配置・消防離隔'}
              </h2>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">敷地 間口 W (m)</label>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    max="150"
                    value={siteWidthM}
                    onChange={e => setSiteWidthM(Math.max(10, Number(e.target.value)))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">敷地 奥行 D (m)</label>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    max="150"
                    value={siteDepthM}
                    onChange={e => setSiteDepthM(Math.max(10, Number(e.target.value)))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-700">BESS コンテナ規格</label>
                <select
                  value={containerType}
                  onChange={e => setContainerType(e.target.value as any)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                >
                  {(Object.keys(CONTAINER_SPECS) as (keyof typeof CONTAINER_SPECS)[]).map(k => (
                    <option key={k} value={k}>
                      {isEn ? CONTAINER_SPECS[k].labelEn : CONTAINER_SPECS[k].labelJa}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">コンテナ基数</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={containerCount}
                    onChange={e => setContainerCount(Math.max(1, Math.min(12, Number(e.target.value))))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">配置列数</label>
                  <select
                    value={containerRows}
                    onChange={e => setContainerRows(Number(e.target.value) as 1 | 2)}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                  >
                    <option value={1}>1列配置</option>
                    <option value={2}>2列配置</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">入口幅 (m)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="3"
                    max="12"
                    value={gateWidthM}
                    onChange={e => setGateWidthM(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 flex justify-between">
                    <span>境界離隔 (m)</span>
                    <span className="font-mono text-rose-600">{boundarySetbackM}m</span>
                  </label>
                  <input
                    type="range"
                    min="1.0"
                    max="6.0"
                    step="0.5"
                    value={boundarySetbackM}
                    onChange={e => setBoundarySetbackM(Number(e.target.value))}
                    className="w-full accent-rose-600 mt-1"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 flex justify-between">
                    <span>コンテナ間隔 (m)</span>
                    <span className="font-mono text-blue-600">{interContainerGapM}m</span>
                  </label>
                  <input
                    type="range"
                    min="1.0"
                    max="5.0"
                    step="0.5"
                    value={interContainerGapM}
                    onChange={e => setInterContainerGapM(Number(e.target.value))}
                    className="w-full accent-blue-600 mt-1"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-xs pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={hasFirewall}
                    onChange={e => setHasFirewall(e.target.checked)}
                    className="rounded text-rose-600"
                  />
                  <span>耐火壁緩和 (RC100mm等)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={separatePcsSkid}
                    onChange={e => setSeparatePcsSkid(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>独立PCSスキッド</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={showFence}
                    onChange={e => setShowFence(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>外周フェンス</span>
                </label>
              </div>

              {/* Instant Compliance Verdict Card */}
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  haichiLayout.overallPass
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <div className="font-bold flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    {haichiLayout.overallPass ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                    )}
                    {haichiLayout.overallPass ? '配置・消防離隔 適合 (PASS)' : '敷地不足または離隔違反 (NG)'}
                  </span>
                  <span className="font-mono text-[11px]">
                    {haichiLayout.siteAreaM2}m² ({haichiLayout.siteAreaTsubo}坪)
                  </span>
                </div>
                <div className="text-[11px] space-y-0.5">
                  <div>
                    • 必要最小寸法: <strong className="font-mono">{haichiLayout.reqWidthM}m × {haichiLayout.reqDepthM}m</strong>{' '}
                    ({haichiLayout.fitsWidth && haichiLayout.fitsDepth ? '収容OK' : '敷地拡張または2列化が必要'})
                  </div>
                  <div>
                    • 消防法 保有空地: 境界 {boundarySetbackM}m ({haichiLayout.fireBoundaryOk ? 'OK' : '基準未満'}) / コンテナ間 {interContainerGapM}m ({haichiLayout.fireGapOk ? 'OK' : '基準未満'})
                  </div>
                  {haichiLayout.over4800Kwh && (
                    <div className="text-amber-800 font-semibold">
                      ※ 4,800kWh超（{bessTotalKwh.toLocaleString()}kWh）：消防署事前協議・消火設備計画が必須
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT CAD DRAWING CANVAS (8 cols) */}
        <div className="xl:col-span-8 space-y-3">
          {/* Export Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#002B49]" />
              <span className="text-xs font-bold text-slate-800">
                {activeStudioTab === 'tansen'
                  ? isEn
                    ? 'CAD Preview: Single Line Diagram (単線結線図)'
                    : 'CADプレビュー：単線結線図（高圧/特高 電力接続検討用）'
                  : isEn
                  ? `CAD Preview: Site Equipment Layout (Scale 1:${approxScale})`
                  : `CADプレビュー：機器配置図（自動縮尺 約 1:${approxScale}）`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  activeStudioTab === 'tansen'
                    ? handleDownloadSvg(tansenSvgRef.current, `SOLNEXA_Tansen_SLD_${todayStr}.svg`)
                    : handleDownloadSvg(haichiSvgRef.current, `SOLNEXA_Haichi_Layout_${todayStr}.svg`)
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#002B49] hover:bg-[#001D33] text-white cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>SVG出力 (CAD編集可)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  activeStudioTab === 'tansen'
                    ? handleDownloadPng(tansenSvgRef.current, `SOLNEXA_Tansen_SLD_${todayStr}.png`)
                    : handleDownloadPng(haichiSvgRef.current, `SOLNEXA_Haichi_Layout_${todayStr}.png`)
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>高解像度PNG</span>
              </button>
            </div>
          </div>

          {/* DRAWING SHEET CANVAS */}
          <div className="bg-white rounded-2xl border-2 border-slate-300 shadow-md overflow-hidden p-2">
            {/* ==================== TAB A: TANSEN (SLD) SVG ==================== */}
            {activeStudioTab === 'tansen' && (
              <svg
                ref={tansenSvgRef}
                viewBox="0 0 1120 740"
                className="w-full h-auto bg-white select-none"
                style={{ fontFamily: '"Noto Sans JP", "Yu Gothic", sans-serif' }}
              >
                {/* Outer JIS A3 Drawing Border */}
                <rect x="14" y="14" width="1092" height="712" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
                <rect x="20" y="20" width="1080" height="700" fill="none" stroke="#0f172a" strokeWidth="0.8" />

                {/* Top Grid Utility Busbar */}
                <text x="50" y="50" fontSize="13" fontWeight="700" fill="#002B49">
                  {epcoObj.ja} {voltageClass === 'HV_6600' ? '高圧 6.6kV 配電線 (3φ3W 50/60Hz)' : '特別高圧 66kV 送電線 (3φ3W)'}
                </text>
                <line x1="50" y1="64" x2="740" y2="64" stroke="#0f172a" strokeWidth="4" />

                {/* Vertical Incoming Feeder Line */}
                <line x1="360" y1="64" x2="360" y2="112" stroke="#0f172a" strokeWidth="2.2" />

                {/* Responsibility Demarcation Point (責任分界点) */}
                <line x1="120" y1="92" x2="620" y2="92" stroke="#d81a28" strokeWidth="1.4" strokeDasharray="7 4" />
                <rect x="128" y="81" width="132" height="20" fill="#fff1f2" stroke="#d81a28" strokeWidth="1" rx="3" />
                <text x="194" y="95" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#d81a28">
                  責任分界点 (財産分界)
                </text>
                <text x="372" y="86" fontSize="10" fill="#475569">
                  {voltageClass === 'HV_6600' ? '6.6kV CVT ケーブル引込' : '66kV CV ケーブル引込'}
                </text>

                {/* Incoming Switchgear: PAS / UGS / GIS-VCB */}
                <rect x="338" y="112" width="44" height="30" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
                <text x="360" y="131" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                  {incomingType === 'PAS_GR' ? 'PAS' : incomingType === 'UGS' ? 'UGS' : 'VCB'}
                </text>
                <text x="394" y="124" fontSize="10.5" fontWeight="700" fill="#0f172a">
                  {incomingType === 'PAS_GR' ? '気中開閉器 (GR付 200A/400A)' : incomingType === 'UGS' ? '地中線用負荷開閉器 (UGS)' : 'ガス絶縁遮断器 (66kV GIS)'}
                </text>
                <text x="394" y="139" fontSize="9.5" fill="#475569">
                  定格一次電流: {primaryCurrentA} A
                </text>

                {/* Surge Arrester (LA) branch left */}
                <line x1="360" y1="158" x2="290" y2="158" stroke="#0f172a" strokeWidth="1.5" />
                <rect x="260" y="148" width="30" height="20" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
                <text x="275" y="162" textAnchor="middle" fontSize="10" fontWeight="700">LA</text>
                <line x1="275" y1="168" x2="275" y2="180" stroke="#0f172a" strokeWidth="1.4" />
                <line x1="265" y1="180" x2="285" y2="180" stroke="#0f172a" strokeWidth="1.4" />
                <line x1="269" y1="184" x2="281" y2="184" stroke="#0f172a" strokeWidth="1.2" />
                <text x="250" y="162" textAnchor="end" fontSize="9.5" fill="#475569">避雷器 (A種接地)</text>

                {/* Metering VCT / MOF */}
                <line x1="360" y1="142" x2="360" y2="190" stroke="#0f172a" strokeWidth="2.2" />
                <rect x="330" y="190" width="60" height="32" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.8" />
                <text x="360" y="210" textAnchor="middle" fontSize="11" fontWeight="700">
                  {voltageClass === 'HV_6600' ? 'VCT' : 'MOF'}
                </text>
                <line x1="390" y1="206" x2="430" y2="206" stroke="#0f172a" strokeWidth="1.4" />
                <circle cx="446" cy="206" r="15" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
                <text x="446" y="210" textAnchor="middle" fontSize="10" fontWeight="700">Wh</text>
                <text x="470" y="203" fontSize="10" fontWeight="700" fill="#0f172a">取引用電力量計 (売/買電計量)</text>
                <text x="470" y="217" fontSize="9.5" fill="#475569">電力会社支給 / スマートメータ</text>

                {/* Main Breaker VCB + CT/VT Protection */}
                <line x1="360" y1="222" x2="360" y2="262" stroke="#0f172a" strokeWidth="2.2" />
                {/* CT symbol */}
                <circle cx="360" cy="245" r="7" fill="none" stroke="#002B49" strokeWidth="1.6" />
                <line x1="367" y1="245" x2="420" y2="245" stroke="#002B49" strokeWidth="1.2" strokeDasharray="3 2" />
                <rect x="420" y="233" width="136" height="24" fill="#eff6ff" stroke="#2563eb" strokeWidth="1.2" rx="4" />
                <text x="488" y="249" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1d4ed8">
                  OCR / DGR / OVGR 保護盤
                </text>

                {/* VCB Box */}
                <rect x="336" y="262" width="48" height="32" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                <text x="360" y="282" textAnchor="middle" fontSize="11.5" fontWeight="700">VCB</text>
                <text x="394" y="276" fontSize="10.5" fontWeight="700" fill="#0f172a">
                  主遮断器 {voltageClass === 'HV_6600' ? '7.2kV 600A 20kA' : '72kV 1200A 31.5kA'}
                </text>
                <text x="394" y="290" fontSize="9.5" fill="#475569">系統連系保護連動トリップ付</text>

                {/* Main Transformer (JIS 2-circle symbol) */}
                <line x1="360" y1="294" x2="360" y2="332" stroke="#0f172a" strokeWidth="2.2" />
                <circle cx="360" cy="350" r="20" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                <circle cx="360" cy="376" r="20" fill="none" stroke="#0f172a" strokeWidth="2" />
                <text x="360" y="354" textAnchor="middle" fontSize="9" fontWeight="700">
                  {trVectorGroup.split('-')[0]}
                </text>
                <text x="360" y="381" textAnchor="middle" fontSize="9" fontWeight="700">
                  {trVectorGroup.split('-')[1]}
                </text>
                <text x="394" y="348" fontSize="11" fontWeight="700" fill="#002B49">
                  主変圧器 (Tr) {effectiveTrKva.toLocaleString()} kVA
                </text>
                <text x="394" y="363" fontSize="10" fill="#334155">
                  3φ {primaryVoltageKv}kV / {secondaryVoltageV}V ・ {trVectorGroup}結線 ・ %Z={trImpedancePct}%
                </text>
                <text x="394" y="377" fontSize="9.5" fill="#64748b">
                  二次側定格電流: 約 {secondaryCurrentA.toLocaleString()} A
                </text>

                {/* Low Voltage AC Main Busbar */}
                <line x1="360" y1="396" x2="360" y2="442" stroke="#0f172a" strokeWidth="2.5" />
                <line x1="90" y1="442" x2="690" y2="442" stroke="#002B49" strokeWidth="4" />
                <text x="95" y="434" fontSize="10.5" fontWeight="700" fill="#002B49">
                  AC {secondaryVoltageV}V 主母線 (低圧集電盤 / ACB)
                </text>

                {/* Parallel PCS + BESS Branches */}
                {(() => {
                  const displayCount = Math.min(4, pcsUnits);
                  const branchCount = systemMode === 'FIP_SOLAR_BESS' ? displayCount + 1 : displayCount;
                  const spacing = 540 / Math.max(1, branchCount);
                  const startX = 120 + spacing / 2;

                  return (
                    <>
                      {Array.from({ length: displayCount }).map((_, idx) => {
                        const bx = startX + idx * spacing;
                        const labelSuffix = pcsUnits > 4 && idx === 3 ? `〜#${pcsUnits}` : `#${idx + 1}`;
                        return (
                          <g key={idx}>
                            <line x1={bx} y1="442" x2={bx} y2="478" stroke="#0f172a" strokeWidth="1.8" />
                            {/* MCCB */}
                            <rect x={bx - 14} y="478" width="28" height="18" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
                            <text x={bx} y="490" textAnchor="middle" fontSize="8.5" fontWeight="700">ACB</text>
                            <line x1={bx} y1="496" x2={bx} y2="520" stroke="#0f172a" strokeWidth="1.8" />

                            {/* PCS Inverter Box (JIS DC/AC symbol) */}
                            <rect x={bx - 34} y="520" width="68" height="44" fill="#f0f9ff" stroke="#0284c7" strokeWidth="1.8" rx="4" />
                            <line x1={bx - 34} y1="564" x2={bx + 34} y2="520" stroke="#0284c7" strokeWidth="1" />
                            <text x={bx - 16} y="538" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0369a1">AC</text>
                            <text x={bx + 16} y="556" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0369a1">DC</text>
                            <text x={bx} y="578" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">
                              PCS {labelSuffix}
                            </text>
                            <text x={bx} y="591" textAnchor="middle" fontSize="9" fill="#475569">
                              {pcsUnitKw} kW
                            </text>

                            {/* DC Line to BESS */}
                            <line x1={bx} y1="598" x2={bx} y2="622" stroke="#059669" strokeWidth="2" />
                            {/* BESS Container Box */}
                            <rect x={bx - 40} y="622" width="80" height="54" fill="#ecfdf5" stroke="#059669" strokeWidth="2" rx="4" />
                            <text x={bx} y="642" textAnchor="middle" fontSize="10" fontWeight="700" fill="#065f46">
                              BESS {labelSuffix}
                            </text>
                            <text x={bx} y="656" textAnchor="middle" fontSize="9" fill="#047857" fontFamily="monospace">
                              {containerUnitKwh} kWh
                            </text>
                            <text x={bx} y="669" textAnchor="middle" fontSize="8" fill="#065f46">
                              DC 1500V LFP
                            </text>
                          </g>
                        );
                      })}

                      {/* Optional PV Branch for FIP Co-located */}
                      {systemMode === 'FIP_SOLAR_BESS' && (() => {
                        const bx = startX + displayCount * spacing;
                        return (
                          <g>
                            <line x1={bx} y1="442" x2={bx} y2="478" stroke="#0f172a" strokeWidth="1.8" />
                            <rect x={bx - 14} y="478" width="28" height="18" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
                            <text x={bx} y="490" textAnchor="middle" fontSize="8.5" fontWeight="700">ACB</text>
                            <line x1={bx} y1="496" x2={bx} y2="520" stroke="#0f172a" strokeWidth="1.8" />
                            <rect x={bx - 34} y="520" width="68" height="44" fill="#fffbeb" stroke="#d97706" strokeWidth="1.8" rx="4" />
                            <text x={bx} y="546" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#b45309">PV-PCS</text>
                            <line x1={bx} y1="564" x2={bx} y2="622" stroke="#d97706" strokeWidth="2" />
                            <rect x={bx - 40} y="622" width="80" height="54" fill="#fef3c7" stroke="#d97706" strokeWidth="2" rx="4" />
                            <text x={bx} y="644" textAnchor="middle" fontSize="10" fontWeight="700" fill="#92400e">PVアレイ</text>
                            <text x={bx} y="660" textAnchor="middle" fontSize="9" fill="#b45309" fontFamily="monospace">
                              {pvDcKw} kWp
                            </text>
                          </g>
                        );
                      })()}
                    </>
                  );
                })()}

                {/* RIGHT PANEL: Protection Relay Table (保護継電器一覧) */}
                <g transform="translate(758, 42)">
                  <rect x="0" y="0" width="326" height="390" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
                  <rect x="0" y="0" width="326" height="30" fill="#002B49" />
                  <text x="163" y="20" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">
                    系統連系保護継電器 整定一覧 (JEAC 9701)
                  </text>

                  {/* Table Header */}
                  <line x1="0" y1="54" x2="326" y2="54" stroke="#94a3b8" strokeWidth="1" />
                  <text x="14" y="46" fontSize="9.5" fontWeight="700" fill="#334155">記号</text>
                  <text x="86" y="46" fontSize="9.5" fontWeight="700" fill="#334155">保護要素</text>
                  <text x="224" y="46" fontSize="9.5" fontWeight="700" fill="#334155">標準整定目安</text>

                  {activeRelayKeys.map((key, idx) => {
                    const y = 74 + idx * 33;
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
                        <line x1="0" y1={y + 10} x2="326" y2={y + 10} stroke="#e2e8f0" strokeWidth="1" />
                        <text x="14" y={y} fontSize="10" fontWeight="700" fill="#002B49" fontFamily="monospace">
                          {key === 'ISLANDING' ? '単独' : key}
                        </text>
                        <text x="86" y={y} fontSize="9.5" fill="#1e293b">{meta[key][0]}</text>
                        <text x="224" y={y} fontSize="9" fill="#475569" fontFamily="monospace">{meta[key][1]}</text>
                      </g>
                    );
                  })}
                </g>

                {/* BOTTOM-RIGHT: JIS CAD TITLE BLOCK (図面枠) */}
                <g transform="translate(758, 520)">
                  <rect x="0" y="0" width="326" height="186" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                  <line x1="0" y1="32" x2="326" y2="32" stroke="#0f172a" strokeWidth="1.2" />
                  <line x1="0" y1="68" x2="326" y2="68" stroke="#0f172a" strokeWidth="1" />
                  <line x1="0" y1="100" x2="326" y2="100" stroke="#0f172a" strokeWidth="1" />
                  <line x1="0" y1="132" x2="326" y2="132" stroke="#0f172a" strokeWidth="1" />
                  <line x1="0" y1="160" x2="326" y2="160" stroke="#0f172a" strokeWidth="1" />
                  <line x1="88" y1="32" x2="88" y2="186" stroke="#0f172a" strokeWidth="1" />

                  <rect x="0" y="0" width="326" height="32" fill="#002B49" />
                  <text x="163" y="21" textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffffff">
                    単 線 結 線 図 (SLD)
                  </text>

                  <text x="10" y="54" fontSize="10" fontWeight="700" fill="#475569">件 名</text>
                  <text x="96" y="54" fontSize="9.5" fontWeight="700" fill="#0f172a">{projectName.slice(0, 26)}</text>

                  <text x="10" y="88" fontSize="10" fontWeight="700" fill="#475569">設置場所</text>
                  <text x="96" y="88" fontSize="10" fill="#0f172a">{siteAddress.slice(0, 24)}</text>

                  <text x="10" y="120" fontSize="10" fontWeight="700" fill="#475569">設 備 容 量</text>
                  <text x="96" y="120" fontSize="10" fontWeight="700" fill="#002B49" fontFamily="monospace">
                    PCS {pcsTotalKw}kW / BESS {bessTotalKwh}kWh
                  </text>

                  <text x="10" y="150" fontSize="10" fontWeight="700" fill="#475569">作 成 者</text>
                  <text x="96" y="150" fontSize="10" fill="#0f172a">{applicantName}</text>

                  <text x="10" y="177" fontSize="9.5" fontWeight="700" fill="#475569">作成日 / 縮尺</text>
                  <text x="96" y="177" fontSize="9.5" fontFamily="monospace" fill="#334155">
                    {todayStr} ｜ Scale: N.T.S. ｜ SOLNEXA
                  </text>
                </g>
              </svg>
            )}

            {/* ==================== TAB B: HAICHI (SITE LAYOUT) SVG ==================== */}
            {activeStudioTab === 'haichi' && (
              <svg
                ref={haichiSvgRef}
                viewBox="0 0 1120 740"
                className="w-full h-auto bg-white select-none"
                style={{ fontFamily: '"Noto Sans JP", "Yu Gothic", sans-serif' }}
              >
                <defs>
                  <pattern id="fireHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                    <line x1="0" y1="0" x2="0" y2="8" stroke="#ef4444" strokeWidth="1.2" strokeOpacity="0.35" />
                  </pattern>
                  <clipPath id="haichiDrawingClip">
                    <rect x="26" y="58" width="738" height="654" />
                  </clipPath>
                </defs>

                {/* Outer JIS Drawing Border */}
                <rect x="14" y="14" width="1092" height="712" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
                <rect x="20" y="20" width="1080" height="700" fill="none" stroke="#0f172a" strokeWidth="0.8" />

                {/* Top Title & North Arrow */}
                <text x="42" y="48" fontSize="13" fontWeight="700" fill="#002B49">
                  機器配置図・消防法保有空地チェック ({siteWidthM}m × {siteDepthM}m = {haichiLayout.siteAreaM2}m²)
                </text>
                <g transform="translate(715, 52)">
                  <circle cx="0" cy="0" r="18" fill="none" stroke="#0f172a" strokeWidth="1.2" />
                  <polygon points="0,-14 -5,4 0,0 5,4" fill="#0f172a" />
                  <text x="0" y="-22" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0f172a">N</text>
                </g>

                {/* Front Road Banner (South) */}
                <rect
                  x={originX - 20}
                  y={originY + scaledSiteH + 14}
                  width={scaledSiteW + 40}
                  height="32"
                  fill="#e2e8f0"
                  stroke="#94a3b8"
                  strokeWidth="1"
                />
                <text
                  x={originX + scaledSiteW / 2}
                  y={originY + scaledSiteH + 34}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#475569"
                >
                  前面道路（搬入・消防車両進入路 ｜ 入口幅 {gateWidthM}m）
                </text>

                {/* Site Boundary Rectangle */}
                <rect
                  x={originX}
                  y={originY}
                  width={scaledSiteW}
                  height={scaledSiteH}
                  fill="#f8fafc"
                  stroke="#0f172a"
                  strokeWidth="2.4"
                />

                {/* Perimeter Fence (dashed inner 0.4m) */}
                {showFence && (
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

                {/* Vehicle Gate Opening on South Edge */}
                <rect
                  x={originX + 16}
                  y={originY + scaledSiteH - 4}
                  width={Math.min(scaledSiteW - 32, gateWidthM * pxPerMeter)}
                  height="8"
                  fill="#ffffff"
                  stroke="#0284c7"
                  strokeWidth="1.8"
                />
                <text
                  x={originX + 16 + Math.min(scaledSiteW - 32, gateWidthM * pxPerMeter) / 2}
                  y={originY + scaledSiteH - 9}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#0369a1"
                >
                  GATE ({gateWidthM}m)
                </text>

                {/* Fire Clearance 3m Zone around Each BESS Container */}
                <g clipPath="url(#haichiDrawingClip)">
                {haichiLayout.containers.map(c => {
                  const padPx = (hasFirewall ? 1.0 : 3.0) * pxPerMeter;
                  const rx = originX + c.x * pxPerMeter - padPx;
                  const ry = originY + c.y * pxPerMeter - padPx;
                  const rw = c.w * pxPerMeter + padPx * 2;
                  const rh = c.d * pxPerMeter + padPx * 2;
                  return (
                    <rect
                      key={`fire-${c.id}`}
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      fill="url(#fireHatch)"
                      stroke="#ef4444"
                      strokeWidth="1.2"
                      strokeDasharray="4 3"
                    />
                  );
                })}

                {/* Underground Cable Trench Dashed Route */}
                {haichiLayout.containers.length > 0 && (
                  <polyline
                    points={`${originX + (haichiLayout.containers[0].x + haichiLayout.containers[0].w / 2) * pxPerMeter},${originY + (haichiLayout.containers[0].y + haichiLayout.containers[0].d) * pxPerMeter} ${originX + (haichiLayout.pcsPos ? haichiLayout.pcsPos.x + haichiLayout.pcsPos.w / 2 : haichiLayout.cubiclePos.x + haichiLayout.cubiclePos.w / 2) * pxPerMeter},${originY + (haichiLayout.cubiclePos.y + haichiLayout.cubiclePos.d / 2) * pxPerMeter} ${originX + (haichiLayout.cubiclePos.x + haichiLayout.cubiclePos.w / 2) * pxPerMeter},${originY + (haichiLayout.cubiclePos.y + haichiLayout.cubiclePos.d / 2) * pxPerMeter} ${originX + haichiLayout.polePos.x * pxPerMeter},${originY + haichiLayout.polePos.y * pxPerMeter}`}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="2.2"
                    strokeDasharray="6 3"
                  />
                )}

                {/* BESS Containers */}
                {haichiLayout.containers.map(c => {
                  const cx = originX + c.x * pxPerMeter;
                  const cy = originY + c.y * pxPerMeter;
                  const cw = c.w * pxPerMeter;
                  const ch = c.d * pxPerMeter;
                  return (
                    <g key={`bess-${c.id}`}>
                      <rect x={cx} y={cy} width={cw} height={ch} fill="#002B49" stroke="#0f172a" strokeWidth="1.6" rx="2" />
                      <text x={cx + cw / 2} y={cy + ch / 2 - 2} textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffffff">
                        BESS-{c.id}
                      </text>
                      <text x={cx + cw / 2} y={cy + ch / 2 + 10} textAnchor="middle" fontSize="8" fill="#bae6fd" fontFamily="monospace">
                        {c.w}×{c.d}m
                      </text>
                    </g>
                  );
                })}

                {/* Separate PCS Skid */}
                {haichiLayout.pcsPos && (
                  <g>
                    <rect
                      x={originX + haichiLayout.pcsPos.x * pxPerMeter}
                      y={originY + haichiLayout.pcsPos.y * pxPerMeter}
                      width={haichiLayout.pcsPos.w * pxPerMeter}
                      height={haichiLayout.pcsPos.d * pxPerMeter}
                      fill="#0d9488"
                      stroke="#0f172a"
                      strokeWidth="1.5"
                      rx="2"
                    />
                    <text
                      x={originX + (haichiLayout.pcsPos.x + haichiLayout.pcsPos.w / 2) * pxPerMeter}
                      y={originY + (haichiLayout.pcsPos.y + haichiLayout.pcsPos.d / 2) * pxPerMeter + 3}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#ffffff"
                    >
                      PCS ({pcsTotalKw}kW)
                    </text>
                  </g>
                )}

                {/* Cubicle / Main Transformer */}
                <g>
                  <rect
                    x={originX + haichiLayout.cubiclePos.x * pxPerMeter}
                    y={originY + haichiLayout.cubiclePos.y * pxPerMeter}
                    width={haichiLayout.cubiclePos.w * pxPerMeter}
                    height={haichiLayout.cubiclePos.d * pxPerMeter}
                    fill="#d97706"
                    stroke="#0f172a"
                    strokeWidth="1.6"
                    rx="2"
                  />
                  <text
                    x={originX + (haichiLayout.cubiclePos.x + haichiLayout.cubiclePos.w / 2) * pxPerMeter}
                    y={originY + (haichiLayout.cubiclePos.y + haichiLayout.cubiclePos.d / 2) * pxPerMeter - 3}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#ffffff"
                  >
                    キュービクル
                  </text>
                  <text
                    x={originX + (haichiLayout.cubiclePos.x + haichiLayout.cubiclePos.w / 2) * pxPerMeter}
                    y={originY + (haichiLayout.cubiclePos.y + haichiLayout.cubiclePos.d / 2) * pxPerMeter + 9}
                    textAnchor="middle"
                    fontSize="8"
                    fill="#fef3c7"
                    fontFamily="monospace"
                  >
                    {effectiveTrKva}kVA
                  </text>
                </g>

                {/* Utility Pole (引込柱 / PAS) */}
                <g>
                  <circle
                    cx={originX + haichiLayout.polePos.x * pxPerMeter}
                    cy={originY + haichiLayout.polePos.y * pxPerMeter}
                    r="8"
                    fill="#d81a28"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                  <text
                    x={originX + haichiLayout.polePos.x * pxPerMeter}
                    y={originY + haichiLayout.polePos.y * pxPerMeter - 12}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#d81a28"
                  >
                    引込柱(PAS)
                  </text>
                </g>
                </g>

                {/* Site Width Dimension Line (Top) */}
                <line x1={originX} y1={originY - 18} x2={originX + scaledSiteW} y2={originY - 18} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX} y1={originY - 24} x2={originX} y2={originY - 6} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX + scaledSiteW} y1={originY - 24} x2={originX + scaledSiteW} y2={originY - 6} stroke="#0f172a" strokeWidth="1" />
                <rect x={originX + scaledSiteW / 2 - 42} y={originY - 28} width="84" height="18" fill="#ffffff" />
                <text x={originX + scaledSiteW / 2} y={originY - 15} textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="monospace">
                  W = {(siteWidthM * 1000).toLocaleString()}
                </text>

                {/* Site Depth Dimension Line (Left) */}
                <line x1={originX - 18} y1={originY} x2={originX - 18} y2={originY + scaledSiteH} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX - 24} y1={originY} x2={originX - 6} y2={originY} stroke="#0f172a" strokeWidth="1" />
                <line x1={originX - 24} y1={originY + scaledSiteH} x2={originX - 6} y2={originY + scaledSiteH} stroke="#0f172a" strokeWidth="1" />
                <text
                  x={originX - 26}
                  y={originY + scaledSiteH / 2}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="monospace"
                  transform={`rotate(-90 ${originX - 26} ${originY + scaledSiteH / 2})`}
                >
                  D = {(siteDepthM * 1000).toLocaleString()}
                </text>

                {/* RIGHT PANEL: Legend & Compliance Summary */}
                <g transform="translate(772, 42)">
                  <rect x="0" y="0" width="312" height="445" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
                  <rect x="0" y="0" width="312" height="30" fill="#002B49" />
                  <text x="156" y="20" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#ffffff">
                    凡例 ＆ 消防法離隔チェック表
                  </text>

                  {/* Legend Items */}
                  <rect x="16" y="48" width="22" height="14" fill="#002B49" />
                  <text x="46" y="59" fontSize="10" fill="#0f172a">BESSコンテナ ({containerCount}基 / 計{bessTotalKwh}kWh)</text>

                  <rect x="16" y="72" width="22" height="14" fill="#0d9488" />
                  <text x="46" y="83" fontSize="10" fill="#0f172a">パワーコンディショナ ({pcsTotalKw}kW)</text>

                  <rect x="16" y="96" width="22" height="14" fill="#d97706" />
                  <text x="46" y="107" fontSize="10" fill="#0f172a">受変電キュービクル ({effectiveTrKva}kVA)</text>

                  <rect x="16" y="120" width="22" height="14" fill="url(#fireHatch)" stroke="#ef4444" strokeDasharray="3 2" />
                  <text x="46" y="131" fontSize="10" fill="#b91c1c" fontWeight="700">
                    消防法 保有空地ゾーン ({hasFirewall ? '緩和1.0m' : '3.0m'})
                  </text>

                  <circle cx="27" cy="151" r="6" fill="#d81a28" />
                  <text x="46" y="155" fontSize="10" fill="#0f172a">引込柱・PAS（責任分界点）</text>

                  <line x1="16" y1="175" x2="38" y2="175" stroke="#0284c7" strokeWidth="2.5" strokeDasharray="5 2" />
                  <text x="46" y="179" fontSize="10" fill="#0f172a">地中埋設ケーブルルート (FEP管)</text>

                  {/* Divider */}
                  <line x1="14" y1="202" x2="298" y2="202" stroke="#cbd5e1" strokeWidth="1" />

                  <text x="16" y="224" fontSize="11" fontWeight="700" fill="#002B49">敷地・離隔 照査結果</text>
                  <text x="16" y="248" fontSize="10" fill="#334155">
                    敷地面積: {haichiLayout.siteAreaM2} m² ({haichiLayout.siteAreaTsubo} 坪)
                  </text>
                  <text x="16" y="270" fontSize="10" fill="#334155">
                    必要最小寸法: {haichiLayout.reqWidthM}m × {haichiLayout.reqDepthM}m
                  </text>
                  <text x="16" y="292" fontSize="10" fill="#334155">
                    敷地境界離隔: {boundarySetbackM}m ({haichiLayout.fireBoundaryOk ? 'PASS' : 'NG'})
                  </text>
                  <text x="16" y="314" fontSize="10" fill="#334155">
                    コンテナ離隔: {interContainerGapM}m ({haichiLayout.fireGapOk ? 'PASS' : 'NG'})
                  </text>
                  <text x="16" y="336" fontSize="10" fill="#334155">
                    車両進入幅: {gateWidthM}m ({haichiLayout.gateOk ? 'PASS' : 'NG'})
                  </text>
                  <text x="16" y="358" fontSize="10" fill="#334155">
                    耐火壁緩和: {hasFirewall ? 'あり (RC100mm等)' : 'なし (標準3m)'}
                  </text>

                  <rect
                    x="16"
                    y="382"
                    width="280"
                    height="44"
                    rx="6"
                    fill={haichiLayout.overallPass ? '#dcfce7' : '#fee2e2'}
                    stroke={haichiLayout.overallPass ? '#16a34a' : '#dc2626'}
                    strokeWidth="1.5"
                  />
                  <text
                    x="156"
                    y="409"
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="800"
                    fill={haichiLayout.overallPass ? '#15803d' : '#b91c1c'}
                  >
                    総合判定：{haichiLayout.overallPass ? '適合 (PASS)' : '要配置見直し (NG)'}
                  </text>
                </g>

                {/* BOTTOM-RIGHT TITLE BLOCK */}
                <g transform="translate(772, 520)">
                  <rect x="0" y="0" width="312" height="186" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
                  <rect x="0" y="0" width="312" height="32" fill="#002B49" />
                  <text x="156" y="21" textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffffff">
                    機 器 配 置 図 (LAYOUT)
                  </text>
                  <line x1="0" y1="68" x2="312" y2="68" stroke="#0f172a" strokeWidth="1" />
                  <line x1="0" y1="100" x2="312" y2="100" stroke="#0f172a" strokeWidth="1" />
                  <line x1="0" y1="132" x2="312" y2="132" stroke="#0f172a" strokeWidth="1" />
                  <line x1="0" y1="160" x2="312" y2="160" stroke="#0f172a" strokeWidth="1" />
                  <line x1="82" y1="32" x2="82" y2="186" stroke="#0f172a" strokeWidth="1" />

                  <text x="10" y="54" fontSize="10" fontWeight="700" fill="#475569">件 名</text>
                  <text x="90" y="54" fontSize="9" fontWeight="700" fill="#0f172a">{projectName.slice(0, 26)}</text>

                  <text x="10" y="88" fontSize="10" fontWeight="700" fill="#475569">設置場所</text>
                  <text x="90" y="88" fontSize="10" fill="#0f172a">{siteAddress.slice(0, 22)}</text>

                  <text x="10" y="120" fontSize="10" fontWeight="700" fill="#475569">敷地寸法</text>
                  <text x="90" y="120" fontSize="10" fontWeight="700" fontFamily="monospace" fill="#002B49">
                    {siteWidthM}m × {siteDepthM}m (単位:mm)
                  </text>

                  <text x="10" y="150" fontSize="10" fontWeight="700" fill="#475569">作 成 者</text>
                  <text x="90" y="150" fontSize="10" fill="#0f172a">{applicantName}</text>

                  <text x="10" y="177" fontSize="9.5" fontWeight="700" fill="#475569">縮尺 / 日付</text>
                  <text x="90" y="177" fontSize="9.5" fontFamily="monospace" fill="#334155">
                    S=1:{approxScale} ｜ {todayStr}
                  </text>
                </g>
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
