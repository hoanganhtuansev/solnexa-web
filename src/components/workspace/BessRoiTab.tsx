import React, { useState, useMemo, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  X,
  BarChart3,
  Sliders,
  Table,
  ShieldCheck,
  Info
} from 'lucide-react';
import { BessProjectState, EPCO_AREAS, EpcoAreaId } from '../../types/bessProject';

interface BessRoiTabProps {
  project: BessProjectState;
  onUpdateProject: (updater: (prev: BessProjectState) => BessProjectState) => void;
  lang: 'JP' | 'EN';
}

interface JepxBacktestData {
  fileName: string;
  daysCount: number;
  slotsCount: number;
  detectedColumn: string;
  dailyPrices: number[][];
  avgHourly24: number[];
}

interface CashFlowRow {
  year: number;
  retentionPct: number;
  grossRevenueMan: number;
  takusoCostMan: number;
  aggregatorFeeMan: number;
  fixedOpexMan: number;
  propertyTaxMan: number;
  augmentationMan: number;
  netCashFlowMan: number;
  cumulativeCashFlowMan: number;
}

function parseJepxCsvText(text: string, regionHints: string[]) {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length < 49) return null;

  const split = (line: string) => line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
  const header = split(lines[0]);

  let priceColIdx = header.findIndex(h => regionHints.some(hint => h.toLowerCase().includes(hint.toLowerCase())));
  if (priceColIdx === -1) {
    priceColIdx = header.findIndex(h => {
      const l = h.toLowerCase();
      return l.includes('システムプライス') || l.includes('price') || l.includes('円/kwh');
    });
  }
  if (priceColIdx === -1) {
    const sample = split(lines[1]);
    for (let i = sample.length - 1; i >= 0; i--) {
      if (!isNaN(Number(sample[i])) && sample[i] !== '') {
        priceColIdx = i;
        break;
      }
    }
  }
  if (priceColIdx === -1) return null;

  const detectedColumn = header[priceColIdx] || `Col #${priceColIdx + 1}`;
  const dayMap = new Map<string, number[]>();
  const flat: number[] = [];

  for (let r = 1; r < lines.length; r++) {
    const cols = split(lines[r]);
    if (cols.length <= priceColIdx) continue;
    const val = Number(cols[priceColIdx]);
    if (isNaN(val)) continue;
    flat.push(val);
    const key = cols[0] || `day-${Math.floor((r - 1) / 48)}`;
    const arr = dayMap.get(key) || [];
    arr.push(val);
    dayMap.set(key, arr);
  }

  const dailyPrices: number[][] = [];
  for (const arr of dayMap.values()) {
    if (arr.length === 24) {
      const expanded: number[] = [];
      for (const p of arr) expanded.push(p, p);
      dailyPrices.push(expanded);
    } else if (arr.length >= 48) {
      dailyPrices.push(arr.slice(0, 48));
    }
  }
  if (dailyPrices.length === 0 && flat.length >= 48) {
    for (let i = 0; i + 48 <= flat.length; i += 48) dailyPrices.push(flat.slice(i, i + 48));
  }
  if (dailyPrices.length === 0) return null;

  const hourSums = new Array(24).fill(0);
  const hourCounts = new Array(24).fill(0);
  for (const day of dailyPrices) {
    for (let s = 0; s < Math.min(48, day.length); s++) {
      const h = Math.floor(s / 2);
      hourSums[h] += day[s];
      hourCounts[h] += 1;
    }
  }
  return {
    dailyPrices,
    detectedColumn,
    slotsCount: dailyPrices.reduce((a, d) => a + d.length, 0),
    avgHourly24: hourSums.map((s, h) => (hourCounts[h] ? Number((s / hourCounts[h]).toFixed(2)) : 12))
  };
}

function runDailyBacktest(
  dailyPrices: number[][],
  pcsMw: number,
  usableMwh: number,
  rte: number,
  takuso: number,
  cycles: number
) {
  if (!dailyPrices.length || pcsMw <= 0 || usableMwh <= 0) {
    return { grossYen: 0, takusoYen: 0, avgCharge: 0, avgDischarge: 0, effectiveSpread: 0 };
  }
  const slotMwh = pcsMw * 0.5;
  const maxPairs = Math.min(20, Math.max(1, Math.ceil((usableMwh * cycles) / slotMwh)));
  let grossYen = 0;
  let takusoYen = 0;
  let chMwhSum = 0;
  let disMwhSum = 0;
  let wCharge = 0;
  let wDischarge = 0;

  for (const day of dailyPrices) {
    const idx = day.map((price, slot) => ({ price, slot }));
    const asc = [...idx].sort((a, b) => a.price - b.price);
    const desc = [...idx].sort((a, b) => b.price - a.price);
    let rem = usableMwh * cycles;
    const n = Math.min(maxPairs, Math.floor(day.length / 2));

    for (let k = 0; k < n && rem > 0.001; k++) {
      const b = asc[k];
      const s = desc[k];
      if (!b || !s || b.slot === s.slot) break;
      const cMwh = Math.min(slotMwh, rem);
      const dMwh = cMwh * rte;
      const buyCost = cMwh * 1000 * b.price;
      const tCost = cMwh * 1000 * takuso;
      const sellRev = dMwh * 1000 * s.price;
      if (sellRev > buyCost + tCost) {
        grossYen += sellRev - buyCost;
        takusoYen += tCost;
        chMwhSum += cMwh;
        disMwhSum += dMwh;
        wCharge += b.price * cMwh;
        wDischarge += s.price * dMwh;
        rem -= cMwh;
      } else break;
    }
  }
  const scale = 365 / dailyPrices.length;
  const avgCharge = chMwhSum > 0 ? wCharge / chMwhSum : 0;
  const avgDischarge = disMwhSum > 0 ? wDischarge / disMwhSum : 0;
  return {
    grossYen: grossYen * scale,
    takusoYen: takusoYen * scale,
    avgCharge,
    avgDischarge,
    effectiveSpread: Math.max(0, avgDischarge - (avgCharge + takuso) / rte)
  };
}

function solveIrr(cf: number[]): number {
  if (cf.length < 2 || cf[0] >= 0) return 0;
  if (cf.slice(1).reduce((a, b) => a + b, 0) <= -cf[0] * 0.2) return -10;
  let lo = -0.25;
  let hi = 0.65;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    let npv = cf[0];
    for (let t = 1; t < cf.length; t++) npv += cf[t] / Math.pow(1 + mid, t);
    if (npv > 0) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 100;
}

export const BessRoiTab: React.FC<BessRoiTabProps> = ({ project, onUpdateProject, lang }) => {
  const isEn = lang === 'EN';
  const epco = EPCO_AREAS[project.epcoArea];
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Synced MW / MWh directly from shared project state!
  const bessPcsMw = Number((project.pcsTotalKw / 1000).toFixed(2));
  const bessCapacityMwh = Number((project.bessTotalKwh / 1000).toFixed(2));
  const solarDcMw = Number((project.pvDcKw / 1000).toFixed(2));

  // Core Financial Inputs
  const [bessCapexManPerKwh, setBessCapexManPerKwh] = useState(4.8);
  const [subsidyRatePct, setSubsidyRatePct] = useState(0);
  const [middayChargeYen, setMiddayChargeYen] = useState(epco.defaultChargeYen);
  const [eveningDischargeYen, setEveningDischargeYen] = useState(epco.defaultDischargeYen);
  const [dailyCycles, setDailyCycles] = useState(1.0);

  // Advanced Inputs (Progressive Disclosure)
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [gridConnectionMan, setGridConnectionMan] = useState(project.voltageClass === 'EHV_66000' ? 18000 : 3500);
  const [takusoYen, setTakusoYen] = useState(epco.takusoYenPerKwh);
  const [aggregatorFeePct, setAggregatorFeePct] = useState(15);
  const [rtePct, setRtePct] = useState(86.5);
  const [dodPct, setDodPct] = useState(90);
  const [degradPct, setDegradPct] = useState(2.0);
  const [enableCapacity, setEnableCapacity] = useState(true);
  const [capacityYenPerKw, setCapacityYenPerKw] = useState(7200);
  const [enableBalancing, setEnableBalancing] = useState(true);
  const [balancingManYr, setBalancingManYr] = useState(Math.round(bessPcsMw * 240));
  const [omPct, setOmPct] = useState(1.5);
  const [fixedSiteManYr, setFixedSiteManYr] = useState(360);
  const [enablePropTax, setEnablePropTax] = useState(true);
  const [enableAugYr10, setEnableAugYr10] = useState(true);

  const [jepxCsv, setJepxCsv] = useState<JepxBacktestData | null>(null);
  const [csvErr, setCsvErr] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'overview' | 'sensitivity' | 'cashflow'>('overview');

  const handleAreaChange = (area: EpcoAreaId) => {
    const info = EPCO_AREAS[area];
    onUpdateProject(p => ({ ...p, epcoArea: area, updatedAt: Date.now() }));
    setMiddayChargeYen(project.systemMode === 'FIP_COLOCATED' ? 0.01 : info.defaultChargeYen);
    setEveningDischargeYen(info.defaultDischargeYen);
    setTakusoYen(info.takusoYenPerKwh);
  };

  const handleDownloadSampleCsv = () => {
    const col = `エリアプライス${epco.ja.slice(0, 2)}(円/kWh)`;
    const rows = [`受渡日,時刻コード,システムプライス(円/kWh),${col}`];
    const shape = [
      0.52, 0.48, 0.46, 0.45, 0.47, 0.54, 0.68, 0.85, 0.78, 0.55, 0.3, 0.14,
      0.08, 0.12, 0.25, 0.62, 1.08, 1.48, 1.62, 1.45, 1.18, 0.92, 0.72, 0.58
    ];
    const start = new Date(2025, 3, 1);
    for (let d = 0; d < 365; d++) {
      const dt = new Date(start.getTime() + d * 86400000);
      const ds = `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`;
      const m = dt.getMonth() + 1;
      const seas = m === 1 || m === 2 || m === 7 || m === 8 ? 1.22 : m === 4 || m === 5 || m === 10 ? 0.82 : 1.0;
      for (let slot = 1; slot <= 48; slot++) {
        const h = Math.floor((slot - 1) / 2);
        let p = epco.defaultDischargeYen * 0.62 * shape[h] * seas * (0.88 + ((d * 17 + slot * 31) % 25) / 100);
        if ((m === 4 || m === 5 || m === 10) && h >= 10 && h <= 14 && d % Math.max(2, Math.round(35 / Math.max(2, epco.curtailmentRatePct))) === 0) {
          p = 0.01;
        }
        p = Math.max(0.01, Number(p.toFixed(2)));
        rows.push(`${ds},${slot},${p},${p}`);
      }
    }
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `JEPX_Sample_FY2025_${project.epcoArea}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvErr(null);
    try {
      const buf = await file.arrayBuffer();
      let txt = new TextDecoder('utf-8').decode(buf);
      if (txt.includes('\uFFFD')) {
        try {
          txt = new TextDecoder('shift-jis').decode(buf);
        } catch {}
      }
      const parsed = parseJepxCsvText(txt, epco.jepxColHints);
      if (!parsed) {
        setCsvErr(isEn ? 'Invalid JEPX CSV format.' : 'CSV形式を読み取れませんでした（48コマ以上の価格列が必要）。');
        return;
      }
      setJepxCsv({
        fileName: file.name,
        daysCount: parsed.dailyPrices.length,
        slotsCount: parsed.slotsCount,
        detectedColumn: parsed.detectedColumn,
        dailyPrices: parsed.dailyPrices,
        avgHourly24: parsed.avgHourly24
      });
    } catch {
      setCsvErr('読込エラー');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runModel = (spreadMult: number, capexMult: number) => {
    const usableMwh = bessCapacityMwh * (dodPct / 100);
    const rte = rtePct / 100;
    const isFip = project.systemMode === 'FIP_COLOCATED';
    const curtDays = isFip ? Math.min(180, Math.round(epco.curtailmentRatePct * 6.5)) : 0;
    const arbDays = isFip ? 365 - curtDays : 365;

    const annualSolarMwh = solarDcMw * epco.solarYield;
    const annualCurtailedMwh = isFip ? annualSolarMwh * (epco.curtailmentRatePct / 100) : 0;
    const dailyRec = curtDays > 0 ? Math.min(usableMwh, annualCurtailedMwh / curtDays) : 0;
    const annualCurtRevMan = (dailyRec * curtDays * rte * 1000 * Math.max(9.5, eveningDischargeYen * spreadMult)) / 10000;

    let arbGrossMan = 0;
    let takusoMan = 0;
    let effectiveSpread = 0;
    let btInfo: { avgCharge: number; avgDischarge: number } | null = null;

    if (jepxCsv && !isFip) {
      const days =
        spreadMult === 1
          ? jepxCsv.dailyPrices
          : jepxCsv.dailyPrices.map(d => {
              const mean = d.reduce((a, b) => a + b, 0) / d.length;
              return d.map(p => Math.max(0.01, mean + (p - mean) * spreadMult));
            });
      const bt = runDailyBacktest(days, bessPcsMw, usableMwh, rte, takusoYen, dailyCycles);
      arbGrossMan = bt.grossYen / 10000;
      takusoMan = bt.takusoYen / 10000;
      effectiveSpread = bt.effectiveSpread;
      btInfo = { avgCharge: bt.avgCharge, avgDischarge: bt.avgDischarge };
    } else {
      const chMwh = usableMwh * dailyCycles;
      const disMwh = chMwh * rte;
      const rawSpread = Math.max(0, eveningDischargeYen - middayChargeYen) * spreadMult;
      const effDisPrice = middayChargeYen + rawSpread;
      const unitMargin = Math.max(0, effDisPrice - middayChargeYen / rte);
      arbGrossMan = (disMwh * arbDays * 1000 * unitMargin) / 10000;
      takusoMan = (chMwh * arbDays * 1000 * takusoYen) / 10000;
      effectiveSpread = Math.max(0, effDisPrice - (middayChargeYen + takusoYen) / rte);
    }

    const durH = bessPcsMw > 0 ? bessCapacityMwh / bessPcsMw : 0;
    const capFactor = durH >= 4 ? 0.84 : durH >= 2 ? 0.65 : 0.4;
    const capRevMan = enableCapacity ? (bessPcsMw * 1000 * capFactor * capacityYenPerKw) / 10000 : 0;
    const balRevMan = enableBalancing ? balancingManYr : 0;

    const hwCapexMan = bessCapacityMwh * 1000 * bessCapexManPerKwh * capexMult;
    const subsidyMan = hwCapexMan * (subsidyRatePct / 100);
    const netCapexMan = Math.max(100, hwCapexMan + gridConnectionMan - subsidyMan);
    const deposit2026Man = gridConnectionMan * 0.1;

    const fixedOpexMan = hwCapexMan * (omPct / 100) + fixedSiteManYr;
    const augCostMan = enableAugYr10 ? hwCapexMan * 0.15 : 0;

    const rows: CashFlowRow[] = [
      {
        year: 0,
        retentionPct: 100,
        grossRevenueMan: 0,
        takusoCostMan: 0,
        aggregatorFeeMan: 0,
        fixedOpexMan: 0,
        propertyTaxMan: 0,
        augmentationMan: 0,
        netCashFlowMan: -netCapexMan,
        cumulativeCashFlowMan: -netCapexMan
      }
    ];
    const irrArr = [-netCapexMan];
    let cum = -netCapexMan;
    let payback = 99;
    let bookVal = hwCapexMan;

    for (let yr = 1; yr <= 20; yr++) {
      const age = enableAugYr10 && yr > 10 ? yr - 10 : yr - 1;
      const ret = Math.max(0.6, Math.pow(1 - degradPct / 100, age));
      const gross = (annualCurtRevMan + arbGrossMan) * ret + capRevMan + balRevMan;
      const yTak = takusoMan * ret;
      const yAgg = Math.max(0, gross - yTak) * (aggregatorFeePct / 100);
      const yTax = enablePropTax ? Math.max(hwCapexMan * 0.05, bookVal) * 0.014 : 0;
      bookVal *= 1 - 0.127;
      const yAug = enableAugYr10 && yr === 10 ? augCostMan : 0;
      const net = gross - yTak - yAgg - fixedOpexMan - yTax - yAug;
      const prev = cum;
      cum += net;
      if (payback === 99 && prev < 0 && cum >= 0 && net > 0) payback = yr - 1 + -prev / net;
      irrArr.push(net);
      rows.push({
        year: yr,
        retentionPct: Number((ret * 100).toFixed(1)),
        grossRevenueMan: gross,
        takusoCostMan: yTak,
        aggregatorFeeMan: yAgg,
        fixedOpexMan,
        propertyTaxMan: yTax,
        augmentationMan: yAug,
        netCashFlowMan: net,
        cumulativeCashFlowMan: cum
      });
    }

    return {
      irr: solveIrr(irrArr),
      payback,
      netCapexMan,
      deposit2026Man,
      cum20Man: cum,
      effectiveSpread,
      annualCurtRevMan,
      arbGrossMan,
      capRevMan,
      balRevMan,
      yr1: rows[1],
      rows,
      btInfo
    };
  };

  const res = useMemo(
    () => runModel(1.0, 1.0),
    [
      project.epcoArea,
      project.pcsTotalKw,
      project.bessTotalKwh,
      project.systemMode,
      project.pvDcKw,
      bessCapexManPerKwh,
      subsidyRatePct,
      middayChargeYen,
      eveningDischargeYen,
      dailyCycles,
      gridConnectionMan,
      takusoYen,
      aggregatorFeePct,
      rtePct,
      dodPct,
      degradPct,
      enableCapacity,
      capacityYenPerKw,
      enableBalancing,
      balancingManYr,
      omPct,
      fixedSiteManYr,
      enablePropTax,
      enableAugYr10,
      jepxCsv
    ]
  );

  const sens = useMemo(() => {
    const sSteps = [
      { label: isEn ? 'Spread -20%' : '値差 -20%', m: 0.8 },
      { label: isEn ? 'Base' : '基準 (Base)', m: 1.0 },
      { label: isEn ? 'Spread +20%' : '値差 +20%', m: 1.2 }
    ];
    const cSteps = [
      { label: 'CAPEX -10%', m: 0.9 },
      { label: isEn ? 'Base CAPEX' : '基準 CAPEX', m: 1.0 },
      { label: 'CAPEX +10%', m: 1.1 }
    ];
    return {
      cSteps,
      rows: sSteps.map(s => ({
        ...s,
        cells: cSteps.map(c => runModel(s.m, c.m))
      }))
    };
  }, [res, isEn]);

  const curve24 = useMemo(() => {
    if (jepxCsv) return jepxCsv.avgHourly24;
    const lo = middayChargeYen;
    const hi = eveningDischargeYen;
    const md = (lo + hi) * 0.45;
    return [
      md * 0.72, md * 0.65, md * 0.62, md * 0.6, md * 0.65, md * 0.75,
      md * 0.92, md * 1.05, md * 0.9, lo * 1.4, lo * 1.1, lo,
      lo, lo * 1.05, lo * 1.25, md * 0.95, hi * 0.82, hi * 0.96,
      hi, hi * 0.94, hi * 0.78, md * 0.95, md * 0.82, md * 0.74
    ].map(v => Number(Math.max(0.01, v).toFixed(1)));
  }, [jepxCsv, middayChargeYen, eveningDischargeYen]);

  const handleExportCsv = () => {
    const header = '年次,残存容量(%),総売上(万円),託送料金(万円),アグリ費(万円),固定O&M(万円),償却資産税(万円),セル増設(万円),単年CF(万円),累計CF(万円)';
    const lines = [
      header,
      ...res.rows.map(r =>
        [
          r.year,
          r.retentionPct,
          Math.round(r.grossRevenueMan),
          Math.round(r.takusoCostMan),
          Math.round(r.aggregatorFeeMan),
          Math.round(r.fixedOpexMan),
          Math.round(r.propertyTaxMan),
          Math.round(r.augmentationMan),
          Math.round(r.netCashFlowMan),
          Math.round(r.cumulativeCashFlowMan)
        ].join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOLNEXA_BESS_20Y_DCF_${project.epcoArea}_${bessPcsMw}MW.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxChart = Math.max(30, ...curve24);

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-52px)] w-full overflow-hidden bg-slate-50">
      {/* LEFT CLEAN INPUTS (340px, Progressive Disclosure) */}
      <aside className="w-full lg:w-[340px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto p-4 space-y-4">
        {/* Synced Spec Pill */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs">
          <div>
            <span className="text-[10px] text-slate-500 block">{isEn ? 'Synced from Tab 1/2' : '配置図・単線図と連動中'}</span>
            <strong className="font-mono text-[#002B49]">
              {bessPcsMw} MW / {bessCapacityMwh} MWh ({(bessCapacityMwh / Math.max(0.1, bessPcsMw)).toFixed(1)}h)
            </strong>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
            {project.voltageClass === 'HV_6600' ? '高圧' : '特高'}
          </span>
        </div>

        {/* Core 5 Inputs */}
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">
              {isEn ? 'EPCO Area (9 Regions)' : '連系電力エリア（全国9エリア）'}
            </label>
            <select
              value={project.epcoArea}
              onChange={e => handleAreaChange(e.target.value as EpcoAreaId)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
            >
              {(Object.keys(EPCO_AREAS) as EpcoAreaId[]).map(id => (
                <option key={id} value={id}>
                  {isEn ? EPCO_AREAS[id].en : `${EPCO_AREAS[id].ja}（制御率 ${EPCO_AREAS[id].curtailmentRatePct}%）`}
                </option>
              ))}
            </select>
            <p className="text-[10.5px] text-slate-500 mt-1">{isEn ? epco.noteEn : epco.noteJa}</p>
          </div>

          {/* Official JEPX CSV Upload */}
          <div className="bg-slate-900 text-white rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-emerald-300 flex items-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                {isEn ? 'JEPX 30-min CSV Backtest' : 'JEPX公式CSV 実データ読込'}
              </span>
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="text-[10px] text-sky-300 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>{isEn ? 'Sample' : 'サンプル'}</span>
              </button>
            </div>
            <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleUploadCsv} className="hidden" />
            {jepxCsv ? (
              <div className="bg-emerald-500/20 border border-emerald-400/40 rounded-lg p-2 flex items-center justify-between gap-2 text-[10.5px]">
                <div className="min-w-0">
                  <div className="font-bold text-emerald-200 truncate flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{jepxCsv.fileName}</span>
                  </div>
                  <div className="font-mono text-emerald-100/80">
                    {jepxCsv.daysCount}日 / {jepxCsv.slotsCount.toLocaleString()}コマ
                  </div>
                </div>
                <button type="button" onClick={() => setJepxCsv(null)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-2 rounded-lg border border-dashed border-sky-400/60 bg-white/5 hover:bg-white/10 text-[11px] font-bold text-sky-200 cursor-pointer"
              >
                {isEn ? 'Drop / Select JEPX CSV (17,520 slots)' : 'JEPX 30分CSVを選択 (ブラウザ内計算)'}
              </button>
            )}
            {csvErr && (
              <div className="text-[10px] text-rose-300 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                <span>{csvErr}</span>
              </div>
            )}
          </div>

          {!jepxCsv && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  {isEn ? 'Charge (¥/kWh)' : '昼間充電 (円/kWh)'}
                </label>
                <input
                  type="number"
                  step="0.2"
                  min="0.01"
                  value={middayChargeYen}
                  onChange={e => setMiddayChargeYen(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                  {isEn ? 'Discharge (¥/kWh)' : '夕方放電 (円/kWh)'}
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="5"
                  value={eveningDischargeYen}
                  onChange={e => setEveningDischargeYen(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">単価(万/kWh)</label>
              <input
                type="number"
                step="0.2"
                min="2"
                value={bessCapexManPerKwh}
                onChange={e => setBessCapexManPerKwh(Number(e.target.value))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">補助金(%)</label>
              <input
                type="number"
                step="5"
                min="0"
                max="66"
                value={subsidyRatePct}
                onChange={e => setSubsidyRatePct(Number(e.target.value))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">日サイクル</label>
              <select
                value={dailyCycles}
                onChange={e => setDailyCycles(Number(e.target.value))}
                className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1.5"
              >
                <option value={1.0}>1.0</option>
                <option value={1.5}>1.5</option>
                <option value={2.0}>2.0</option>
              </select>
            </div>
          </div>
        </div>

        {/* Progressive Disclosure: 2026 Japan Financial Details */}
        <div className="border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 hover:text-[#002B49] py-1 cursor-pointer"
          >
            <span>{isEn ? '2026 Costs (Takuso, Aggregator, Tax, Grid)' : '詳細条件（託送・アグリ・負担金・税務）'}</span>
            {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showAdvanced && (
            <div className="mt-2.5 space-y-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">託送料金 (円/kWh)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={takusoYen}
                    onChange={e => setTakusoYen(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">アグリ手数料 (%)</label>
                  <input
                    type="number"
                    step="1"
                    value={aggregatorFeePct}
                    onChange={e => setAggregatorFeePct(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">工事費負担金 (万円)</label>
                  <input
                    type="number"
                    step="500"
                    value={gridConnectionMan}
                    onChange={e => setGridConnectionMan(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600">保安・地代 (万円/年)</label>
                  <input
                    type="number"
                    step="30"
                    value={fixedSiteManYr}
                    onChange={e => setFixedSiteManYr(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 mt-0.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="text-[10px] text-slate-600">RTE(%)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={rtePct}
                    onChange={e => setRtePct(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-1.5 py-1 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-600">DoD(%)</label>
                  <input
                    type="number"
                    step="1"
                    value={dodPct}
                    onChange={e => setDodPct(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-1.5 py-1 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-600">劣化(%/y)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={degradPct}
                    onChange={e => setDegradPct(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-1.5 py-1 mt-0.5"
                  />
                </div>
              </div>
              <div className="space-y-1.5 pt-1 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={enableCapacity} onChange={e => setEnableCapacity(e.target.checked)} />
                    <span>容量市場 (円/kW)</span>
                  </label>
                  <input
                    type="number"
                    step="200"
                    value={capacityYenPerKw}
                    disabled={!enableCapacity}
                    onChange={e => setCapacityYenPerKw(Number(e.target.value))}
                    className="w-20 text-xs font-mono bg-white border border-slate-200 rounded px-1.5 py-0.5 text-right disabled:opacity-40"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={enableBalancing} onChange={e => setEnableBalancing(e.target.checked)} />
                    <span>需給調整 (万円/年)</span>
                  </label>
                  <input
                    type="number"
                    step="50"
                    value={balancingManYr}
                    disabled={!enableBalancing}
                    onChange={e => setBalancingManYr(Number(e.target.value))}
                    className="w-20 text-xs font-mono bg-white border border-slate-200 rounded px-1.5 py-0.5 text-right disabled:opacity-40"
                  />
                </div>
                <div className="flex flex-wrap gap-3 pt-1">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={enablePropTax} onChange={e => setEnablePropTax(e.target.checked)} />
                    <span>償却資産税1.4%</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={enableAugYr10} onChange={e => setEnableAugYr10(e.target.checked)} />
                    <span>10年目増設15%</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* April 2026 Deposit Notice */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>2026年4月ルール 連系保証金(10%): </strong>
            <span className="font-mono font-bold">¥{Math.round(res.deposit2026Man).toLocaleString()}万円</span>
          </div>
        </div>
      </aside>

      {/* RIGHT FULL-WIDTH ANALYTICS CANVAS */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* Top Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewTab('overview')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                viewTab === 'overview' ? 'bg-[#002B49] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Overview & 24h Curve' : '収支内訳＆24時間曲線'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewTab('sensitivity')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                viewTab === 'sensitivity' ? 'bg-[#002B49] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{isEn ? 'Sensitivity (3×3)' : '感度分析マトリクス'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewTab('cashflow')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                viewTab === 'cashflow' ? 'bg-[#002B49] text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>{isEn ? '20-Year DCF' : '20年キャッシュフロー表'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isEn ? '20Y Excel CSV' : '20年DCF Excel出力'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* 4 Clean KPI Cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500">{isEn ? 'Pre-Tax Project IRR' : '税引前 20年IRR'}</div>
            <div
              className={`text-2xl font-black font-mono mt-1 whitespace-nowrap ${
                res.irr >= 10 ? 'text-emerald-600' : res.irr >= 6 ? 'text-blue-600' : res.irr >= 2 ? 'text-amber-600' : 'text-rose-600'
              }`}
            >
              {res.irr > -9 ? `${res.irr.toFixed(1)}%` : 'N/A'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5">実質値差 +{res.effectiveSpread.toFixed(1)}円/kWh</div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500">{isEn ? 'Year-1 Net CF' : '初年度 ネットCF'}</div>
            <div className="text-2xl font-black font-mono text-slate-900 mt-1 whitespace-nowrap">
              ¥{Math.round(res.yr1.netCashFlowMan).toLocaleString()}
              <span className="text-xs font-normal text-slate-500 ml-0.5">万円</span>
            </div>
            <div className="text-[10.5px] text-emerald-700 mt-0.5">
              総売上 ¥{Math.round(res.yr1.grossRevenueMan).toLocaleString()}万円
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500">{isEn ? 'Payback Period' : '投資回収年数'}</div>
            <div className="text-2xl font-black font-mono text-slate-900 mt-1 whitespace-nowrap">
              {res.payback <= 20 ? `${res.payback.toFixed(1)}${isEn ? ' yrs' : '年'}` : '> 20年'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5">
              実質CAPEX ¥{(res.netCapexMan / 10000).toFixed(2)}億円
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <div className="text-[11px] font-bold text-slate-500">{isEn ? '20-Year Net Profit' : '20年累計純利益'}</div>
            <div
              className={`text-2xl font-black font-mono mt-1 whitespace-nowrap ${
                res.cum20Man >= 0 ? 'text-blue-700' : 'text-rose-600'
              }`}
            >
              {res.cum20Man >= 0 ? '+' : ''}
              {(res.cum20Man / 10000).toFixed(2)}
              <span className="text-xs font-normal text-slate-500 ml-0.5">億円</span>
            </div>
            <div className="text-[10.5px] text-slate-500 mt-0.5">
              {jepxCsv ? `実測CSV (${jepxCsv.daysCount}日)` : 'エリア標準価格モデル'}
            </div>
          </div>
        </div>

        {/* TAB 1: Overview */}
        {viewTab === 'overview' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Revenue & Cost Waterfall */}
            <div className="xl:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
              <h3 className="text-xs font-bold text-slate-900">
                {isEn ? 'Year-1 Revenue & Cost Breakdown' : '初年度 収支ウォーターフォール（万円）'}
              </h3>
              <div className="space-y-1.5 text-xs">
                {project.systemMode === 'FIP_COLOCATED' && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">出力制御回避売電</span>
                    <span className="font-mono font-bold text-sky-700">+¥{Math.round(res.annualCurtRevMan).toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600">JEPXスポット差益</span>
                  <span className="font-mono font-bold text-emerald-700">+¥{Math.round(res.arbGrossMan).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">容量市場 約定金</span>
                  <span className="font-mono font-bold text-blue-700">+¥{Math.round(res.capRevMan).toLocaleString()}</span>
                </div>
                <div className="flex justify-between pb-2 border-b border-slate-100">
                  <span className="text-slate-600">需給調整市場</span>
                  <span className="font-mono font-bold text-purple-700">+¥{Math.round(res.balRevMan).toLocaleString()}</span>
                </div>

                <div className="flex justify-between text-rose-700">
                  <span>託送料金 (充電時)</span>
                  <span className="font-mono">-¥{Math.round(res.yr1.takusoCostMan).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>アグリゲーター手数料 ({aggregatorFeePct}%)</span>
                  <span className="font-mono">-¥{Math.round(res.yr1.aggregatorFeeMan).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>O&amp;M・電気主任技術者・借地</span>
                  <span className="font-mono">-¥{Math.round(res.yr1.fixedOpexMan).toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-700 pb-2 border-b border-slate-200">
                  <span>償却資産税 (初年度)</span>
                  <span className="font-mono">-¥{Math.round(res.yr1.propertyTaxMan).toLocaleString()}</span>
                </div>

                <div className="flex justify-between text-sm font-black text-[#002B49] pt-1">
                  <span>初年度 ネットキャッシュフロー</span>
                  <span className="font-mono">¥{Math.round(res.yr1.netCashFlowMan).toLocaleString()} 万円</span>
                </div>
              </div>
            </div>

            {/* 24h Curve */}
            <div className="xl:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    {isEn ? '24-Hour JEPX Price Curve & Dispatch Windows' : '24時間 JEPX価格推移＆充放電タイムゾーン'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {res.btInfo
                      ? `実測CSV平均: 充電 ¥${res.btInfo.avgCharge.toFixed(1)} → 放電 ¥${res.btInfo.avgDischarge.toFixed(1)}/kWh`
                      : '青：昼間安値充電帯（10〜14時） ／ 緑：夕方高値放電帯（16〜20時）'}
                  </p>
                </div>
              </div>
              <svg viewBox="0 0 640 215" className="w-full h-56">
                {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
                  const y = 180 - f * 150;
                  return (
                    <g key={i}>
                      <line x1="38" y1={y} x2="628" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x="32" y={y + 3} textAnchor="end" fontSize="9.5" fill="#64748b" fontFamily="monospace">
                        ¥{Math.round(f * maxChart)}
                      </text>
                    </g>
                  );
                })}
                <rect x={38 + (10 / 24) * 590} y="30" width={(4 / 24) * 590} height="150" fill="#38bdf8" fillOpacity="0.14" />
                <rect x={38 + (16 / 24) * 590} y="30" width={(4 / 24) * 590} height="150" fill="#10b981" fillOpacity="0.14" />
                {curve24.map((p, h) => {
                  const x = 38 + (h / 24) * 590 + 3;
                  const bw = 590 / 24 - 6;
                  const bh = Math.max(2, (p / maxChart) * 150);
                  const isC = h >= 10 && h < 14;
                  const isD = h >= 16 && h < 20;
                  return (
                    <g key={h}>
                      <rect
                        x={x}
                        y={180 - bh}
                        width={bw}
                        height={bh}
                        rx="3"
                        fill={isC ? '#0284c7' : isD ? '#059669' : '#94a3b8'}
                        fillOpacity={isC || isD ? 0.9 : 0.45}
                      />
                      {h % 2 === 0 && (
                        <text x={x + bw / 2} y="198" textAnchor="middle" fontSize="9" fill="#64748b" fontFamily="monospace">
                          {String(h).padStart(2, '0')}h
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {/* TAB 2: Sensitivity 3x3 */}
        {viewTab === 'sensitivity' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            <h3 className="text-sm font-bold text-slate-900">
              {isEn ? 'IRR & Payback Sensitivity Matrix (Spread × CAPEX)' : '感度分析マトリクス（JEPX値差 × 初期投資CAPEX）'}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="p-3 text-left font-bold text-slate-600">JEPX値差 ＼ CAPEX</th>
                    {sens.cSteps.map((c, i) => (
                      <th key={i} className="p-3 text-center font-bold text-slate-800">{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sens.rows.map((r, ri) => (
                    <tr key={ri}>
                      <td className="p-3 font-bold text-slate-700 bg-slate-50/70">{r.label}</td>
                      {r.cells.map((c, ci) => {
                        const cls =
                          c.irr >= 10 ? 'bg-emerald-50 text-emerald-900' : c.irr >= 6 ? 'bg-blue-50 text-blue-900' : c.irr >= 2 ? 'bg-amber-50 text-amber-900' : 'bg-rose-50 text-rose-900';
                        return (
                          <td key={ci} className={`p-3 text-center font-mono ${cls} ${ri === 1 && ci === 1 ? 'ring-2 ring-inset ring-[#002B49]' : ''}`}>
                            <div className="text-base font-black">{c.irr > -9 ? `${c.irr.toFixed(1)}%` : 'N/A'}</div>
                            <div className="text-[10.5px] opacity-80">
                              {c.payback <= 20 ? `${c.payback.toFixed(1)}年` : '>20年'} ｜ {(c.cum20Man / 10000).toFixed(2)}億
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>金融機関のプロジェクトファイナンス審査では、基準ケースIRR 7〜8%以上かつ値差-20%でも20年黒字維持が一つの目安です。</span>
            </p>
          </div>
        )}

        {/* TAB 3: 20-Year DCF Table */}
        {viewTab === 'cashflow' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-[11px] font-mono text-right">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2 text-center">年次</th>
                    <th className="py-2 px-2">残存%</th>
                    <th className="py-2 px-2">総売上</th>
                    <th className="py-2 px-2">託送</th>
                    <th className="py-2 px-2">アグリ</th>
                    <th className="py-2 px-2">O&amp;M+税+増設</th>
                    <th className="py-2 px-2">単年CF</th>
                    <th className="py-2 px-2">累計CF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res.rows.map(r => (
                    <tr key={r.year} className={r.year === 0 ? 'bg-slate-50 font-bold' : r.year === 10 && enableAugYr10 ? 'bg-amber-50/60' : 'hover:bg-slate-50'}>
                      <td className="py-1.5 px-2 text-center font-bold">{r.year}</td>
                      <td className="py-1.5 px-2 text-slate-500">{r.retentionPct}%</td>
                      <td className="py-1.5 px-2">{Math.round(r.grossRevenueMan).toLocaleString()}</td>
                      <td className="py-1.5 px-2 text-rose-600">{r.takusoCostMan > 0 ? `-${Math.round(r.takusoCostMan).toLocaleString()}` : '0'}</td>
                      <td className="py-1.5 px-2 text-rose-600">{r.aggregatorFeeMan > 0 ? `-${Math.round(r.aggregatorFeeMan).toLocaleString()}` : '0'}</td>
                      <td className="py-1.5 px-2 text-rose-600">
                        {r.fixedOpexMan + r.propertyTaxMan + r.augmentationMan > 0
                          ? `-${Math.round(r.fixedOpexMan + r.propertyTaxMan + r.augmentationMan).toLocaleString()}`
                          : '0'}
                      </td>
                      <td className={`py-1.5 px-2 font-bold ${r.netCashFlowMan >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {Math.round(r.netCashFlowMan).toLocaleString()}
                      </td>
                      <td className={`py-1.5 px-2 font-bold ${r.cumulativeCashFlowMan >= 0 ? 'text-blue-700' : 'text-slate-600'}`}>
                        {Math.round(r.cumulativeCashFlowMan).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
