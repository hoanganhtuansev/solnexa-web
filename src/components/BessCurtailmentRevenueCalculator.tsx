import React, { useState, useMemo, useRef } from 'react';
import {
  TrendingUp,
  Printer,
  BookmarkCheck,
  Sliders,
  Upload,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  X,
  Table,
  BarChart3,
  Globe,
  ShieldCheck,
  Info
} from 'lucide-react';

export type EpcoRegionKey =
  | 'hokkaido'
  | 'tohoku'
  | 'tokyo'
  | 'chubu'
  | 'hokuriku'
  | 'kansai'
  | 'chugoku'
  | 'shikoku'
  | 'kyushu';

interface BessCurtailmentRevenueCalculatorProps {
  onOpenContact?: () => void;
  isLoggedIn?: boolean;
  lang?: 'JP' | 'EN';
}

interface RegionProfile {
  nameJa: string;
  nameEn: string;
  jepxColHints: string[];
  curtailmentRatePct: number;
  defaultSpread: number;
  defaultChargeYen: number;
  defaultDischargeYen: number;
  takusoYenPerKwh: number;
  solarYield: number;
  noteJa: string;
  noteEn: string;
}

const REGIONAL_PROFILES: Record<EpcoRegionKey, RegionProfile> = {
  hokkaido: {
    nameJa: '北海道電力ネットワークエリア',
    nameEn: 'Hokkaido EPCO Area',
    jepxColHints: ['北海道', 'hokkaido'],
    curtailmentRatePct: 11.8,
    defaultSpread: 21.5,
    defaultChargeYen: 6.0,
    defaultDischargeYen: 27.5,
    takusoYenPerKwh: 3.2,
    solarYield: 1150,
    noteJa: '風力・太陽光の急増と冬季暖房ピークにより昼夕の値差が大きい。寒冷地仕様・チラー凍結対策が必須。',
    noteEn: 'High wind/solar growth and winter heating peaks create wide intraday spreads. Cold-climate thermal management required.'
  },
  tohoku: {
    nameJa: '東北電力ネットワークエリア',
    nameEn: 'Tohoku EPCO Area',
    jepxColHints: ['東北', 'tohoku'],
    curtailmentRatePct: 12.5,
    defaultSpread: 19.8,
    defaultChargeYen: 5.6,
    defaultDischargeYen: 25.4,
    takusoYenPerKwh: 2.9,
    solarYield: 1180,
    noteJa: '再エネ連系急増に伴い制御率が年々拡大。冬季夕方の高騰価格帯を狙ったアービトラージが有効。',
    noteEn: 'Rising curtailment rate with renewable expansion. Strong winter evening price spikes for arbitrage.'
  },
  tokyo: {
    nameJa: '東京電力パワーグリッドエリア',
    nameEn: 'Tokyo EPCO (TEPCO PG) Area',
    jepxColHints: ['東京', 'tokyo'],
    curtailmentRatePct: 2.1,
    defaultSpread: 18.8,
    defaultChargeYen: 7.7,
    defaultDischargeYen: 26.5,
    takusoYenPerKwh: 2.6,
    solarYield: 1200,
    noteJa: '国内最大の需要地。系統用単独BESSによるJEPX値差益・容量市場・需給調整市場の3市場スタッキング＋東京都補助金が強力。',
    noteEn: 'Largest load center in Japan. Prime for standalone grid BESS 3-market stacking and Tokyo metropolitan subsidies.'
  },
  chubu: {
    nameJa: '中部電力パワーグリッドエリア',
    nameEn: 'Chubu EPCO Area',
    jepxColHints: ['中部', 'chubu'],
    curtailmentRatePct: 5.8,
    defaultSpread: 16.5,
    defaultChargeYen: 6.6,
    defaultDischargeYen: 23.1,
    takusoYenPerKwh: 2.5,
    solarYield: 1220,
    noteJa: '製造業需要が厚く平日価格が安定。土日祝の昼間安値充電と夕方放電の組み合わせが中心（2026年接続検討上限ルールに注意）。',
    noteEn: 'Strong industrial base load; weekend midday low-price charging pairs well with evening peaks (note 2026 study cap rules).'
  },
  hokuriku: {
    nameJa: '北陸電力送配電エリア',
    nameEn: 'Hokuriku EPCO Area',
    jepxColHints: ['北陸', 'hokuriku'],
    curtailmentRatePct: 7.4,
    defaultSpread: 16.2,
    defaultChargeYen: 6.7,
    defaultDischargeYen: 22.9,
    takusoYenPerKwh: 2.8,
    solarYield: 1120,
    noteJa: '冬季積雪対策と系統空き容量の確認が重要。春秋の昼間余剰電力吸収＋調整力市場の併用が鍵。',
    noteEn: 'Snow load design and substation headroom check are critical. Combine spring/autumn arbitrage with balancing market.'
  },
  kansai: {
    nameJa: '関西電力送配電エリア',
    nameEn: 'Kansai EPCO Area',
    jepxColHints: ['関西', 'kansai'],
    curtailmentRatePct: 4.2,
    defaultSpread: 16.4,
    defaultChargeYen: 6.4,
    defaultDischargeYen: 22.8,
    takusoYenPerKwh: 2.4,
    solarYield: 1210,
    noteJa: '原子力稼働による夜間ベースロード安定。託送料金が比較的低く、系統用蓄電所の計画が増加中。',
    noteEn: 'Stable nuclear baseload and relatively low wheeling fees make standalone grid BESS increasingly attractive.'
  },
  chugoku: {
    nameJa: '中国電力ネットワークエリア',
    nameEn: 'Chugoku EPCO Area',
    jepxColHints: ['中国', 'chugoku'],
    curtailmentRatePct: 10.4,
    defaultSpread: 18.1,
    defaultChargeYen: 5.8,
    defaultDischargeYen: 23.9,
    takusoYenPerKwh: 2.8,
    solarYield: 1250,
    noteJa: '瀬戸内メガソーラー集積地域。昼間の0.01円余剰電力吸収と山陽工業地帯の夕方ピーク需要が好相性。',
    noteEn: 'High solar density in Setouchi; frequent midday low prices align well with industrial evening demand.'
  },
  shikoku: {
    nameJa: '四国電力送配電エリア',
    nameEn: 'Shikoku EPCO Area',
    jepxColHints: ['四国', 'shikoku'],
    curtailmentRatePct: 14.1,
    defaultSpread: 18.6,
    defaultChargeYen: 5.6,
    defaultDischargeYen: 24.2,
    takusoYenPerKwh: 2.9,
    solarYield: 1260,
    noteJa: '系統規模が小さく再エネ比率が高いため春季の出力制御が頻発。FIP蓄電池併設による回避効果が大きい。',
    noteEn: 'Compact grid with high solar ratio drives frequent spring curtailment; strong value for FIP co-located storage.'
  },
  kyushu: {
    nameJa: '九州電力送配電エリア',
    nameEn: 'Kyushu EPCO Area',
    jepxColHints: ['九州', 'kyushu'],
    curtailmentRatePct: 18.2,
    defaultSpread: 22.8,
    defaultChargeYen: 4.0,
    defaultDischargeYen: 26.8,
    takusoYenPerKwh: 2.7,
    solarYield: 1280,
    noteJa: '国内最大の出力制御発生エリア。春・秋の昼間にJEPX価格が0.01円に急落し、蓄電池のアービトラージ収益性が極めて高い。',
    noteEn: 'Highest curtailment rate in Japan. Frequent ¥0.01/kWh midday JEPX prices deliver top-tier arbitrage spreads.'
  }
};

interface JepxBacktestData {
  fileName: string;
  daysCount: number;
  slotsCount: number;
  detectedColumn: string;
  dailyPrices: number[][]; // Array of days, each 48 slots (JPY/kWh)
  avgHourly24: number[]; // 24-hour average price curve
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

function parseJepxCsvText(
  text: string,
  regionHints: string[]
): { dailyPrices: number[][]; detectedColumn: string; slotsCount: number; avgHourly24: number[] } | null {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  if (lines.length < 49) return null;

  const splitCsvLine = (line: string) =>
    line.split(',').map(cell => cell.replace(/^"|"$/g, '').trim());

  const header = splitCsvLine(lines[0]);
  let priceColIdx = -1;

  // 1. Try matching region hints in header (official JEPX spot_summary CSV)
  for (let i = 0; i < header.length; i++) {
    const hLower = header[i].toLowerCase();
    if (regionHints.some(hint => hLower.includes(hint.toLowerCase()))) {
      priceColIdx = i;
      break;
    }
  }
  // 2. Fallback to System Price or generic "price" column
  if (priceColIdx === -1) {
    for (let i = 0; i < header.length; i++) {
      const hLower = header[i].toLowerCase();
      if (hLower.includes('システムプライス') || hLower.includes('price') || hLower.includes('円/kwh')) {
        priceColIdx = i;
        break;
      }
    }
  }
  // 3. Fallback to last numeric column
  if (priceColIdx === -1) {
    const sampleRow = splitCsvLine(lines[1]);
    for (let i = sampleRow.length - 1; i >= 0; i--) {
      if (!isNaN(Number(sampleRow[i])) && sampleRow[i] !== '') {
        priceColIdx = i;
        break;
      }
    }
  }
  if (priceColIdx === -1) return null;

  const detectedColumn = header[priceColIdx] || `Col #${priceColIdx + 1}`;
  const dayMap = new Map<string, number[]>();
  const flatPrices: number[] = [];

  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    if (cols.length <= priceColIdx) continue;
    const val = Number(cols[priceColIdx]);
    if (isNaN(val)) continue;
    flatPrices.push(val);

    const dateKey = cols[0] || `day-${Math.floor((r - 1) / 48)}`;
    const arr = dayMap.get(dateKey) || [];
    arr.push(val);
    dayMap.set(dateKey, arr);
  }

  let dailyPrices: number[][] = [];
  for (const arr of dayMap.values()) {
    if (arr.length >= 24) {
      // Normalize to 48 slots if hourly (24) was uploaded
      if (arr.length === 24) {
        const expanded: number[] = [];
        for (const p of arr) {
          expanded.push(p, p);
        }
        dailyPrices.push(expanded);
      } else {
        dailyPrices.push(arr.slice(0, 48));
      }
    }
  }

  // Fallback grouping every 48 rows if date key didn't group cleanly
  if (dailyPrices.length === 0 && flatPrices.length >= 48) {
    for (let i = 0; i + 48 <= flatPrices.length; i += 48) {
      dailyPrices.push(flatPrices.slice(i, i + 48));
    }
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
  const avgHourly24 = hourSums.map((sum, h) =>
    hourCounts[h] > 0 ? Number((sum / hourCounts[h]).toFixed(2)) : 12
  );

  return {
    dailyPrices,
    detectedColumn,
    slotsCount: dailyPrices.reduce((acc, d) => acc + d.length, 0),
    avgHourly24
  };
}

function runJepxDailyBacktest(
  dailyPrices: number[][],
  pcsMw: number,
  usableMwh: number,
  rte: number,
  takusoYenPerKwh: number,
  dailyCycles: number
) {
  if (dailyPrices.length === 0 || pcsMw <= 0 || usableMwh <= 0) {
    return {
      annualArbitrageGrossYen: 0,
      annualTakusoCostYen: 0,
      annualDischargedMwh: 0,
      avgChargeYen: 0,
      avgDischargeYen: 0,
      avgEffectiveSpreadYen: 0
    };
  }

  const slotEnergyMwh = pcsMw * 0.5; // 30-min energy per slot
  const maxChargeSlotsPerCycle = Math.min(20, Math.max(1, Math.ceil((usableMwh * dailyCycles) / slotEnergyMwh)));

  let totalGrossProfitYen = 0;
  let totalTakusoYen = 0;
  let totalChargedMwh = 0;
  let totalDischargedMwh = 0;
  let weightedChargeSum = 0;
  let weightedDischargeSum = 0;

  for (const day of dailyPrices) {
    const indexed = day.map((price, slot) => ({ price, slot }));
    const sortedAsc = [...indexed].sort((a, b) => a.price - b.price);
    const sortedDesc = [...indexed].sort((a, b) => b.price - a.price);

    let remainingEnergyMwh = usableMwh * dailyCycles;
    const pairs = Math.min(maxChargeSlotsPerCycle, Math.floor(day.length / 2));

    for (let k = 0; k < pairs && remainingEnergyMwh > 0.001; k++) {
      const buy = sortedAsc[k];
      const sell = sortedDesc[k];
      if (!buy || !sell || buy.slot === sell.slot) break;

      const chargeMwh = Math.min(slotEnergyMwh, remainingEnergyMwh);
      const dischargeMwh = chargeMwh * rte;

      const buyCostYen = chargeMwh * 1000 * buy.price;
      const takusoYen = chargeMwh * 1000 * takusoYenPerKwh;
      const sellRevYen = dischargeMwh * 1000 * sell.price;

      // Only dispatch if profitable after RTE & Takuso wheeling cost
      if (sellRevYen > buyCostYen + takusoYen) {
        totalGrossProfitYen += sellRevYen - buyCostYen;
        totalTakusoYen += takusoYen;
        totalChargedMwh += chargeMwh;
        totalDischargedMwh += dischargeMwh;
        weightedChargeSum += buy.price * chargeMwh;
        weightedDischargeSum += sell.price * dischargeMwh;
        remainingEnergyMwh -= chargeMwh;
      } else {
        break;
      }
    }
  }

  // Annualize to 365 days
  const scale = 365 / dailyPrices.length;
  const avgChargeYen = totalChargedMwh > 0 ? weightedChargeSum / totalChargedMwh : 0;
  const avgDischargeYen = totalDischargedMwh > 0 ? weightedDischargeSum / totalDischargedMwh : 0;

  return {
    annualArbitrageGrossYen: totalGrossProfitYen * scale,
    annualTakusoCostYen: totalTakusoYen * scale,
    annualDischargedMwh: totalDischargedMwh * scale,
    avgChargeYen,
    avgDischargeYen,
    avgEffectiveSpreadYen: Math.max(0, avgDischargeYen - (avgChargeYen + takusoYenPerKwh) / rte)
  };
}

function solveIrr(cashFlows: number[]): number {
  if (cashFlows.length < 2 || cashFlows[0] >= 0) return 0;
  const totalPos = cashFlows.slice(1).reduce((a, b) => a + b, 0);
  if (totalPos <= -cashFlows[0] * 0.2) return -10;

  let low = -0.25;
  let high = 0.65;
  for (let iter = 0; iter < 50; iter++) {
    const mid = (low + high) / 2;
    let npv = cashFlows[0];
    for (let t = 1; t < cashFlows.length; t++) {
      npv += cashFlows[t] / Math.pow(1 + mid, t);
    }
    if (npv > 0) low = mid;
    else high = mid;
  }
  return ((low + high) / 2) * 100;
}

export const BessCurtailmentRevenueCalculator: React.FC<BessCurtailmentRevenueCalculatorProps> = ({
  lang: propLang
}) => {
  const [localLang, setLocalLang] = useState<'JP' | 'EN'>(propLang || 'JP');
  const activeLang = propLang || localLang;
  const isEn = activeLang === 'EN';

  // 1. Area & System Mode
  const [selectedRegion, setSelectedRegion] = useState<EpcoRegionKey>('tokyo');
  const [systemType, setSystemType] = useState<'STANDALONE_BESS' | 'FIP_COLOCATED'>('STANDALONE_BESS');

  // Solar (only for FIP co-located)
  const [solarDcMw, setSolarDcMw] = useState<number>(5.0);
  const [solarAcMw, setSolarAcMw] = useState<number>(4.0);
  const [annualSolarYieldKwhPerKw, setAnnualSolarYieldKwhPerKw] = useState<number>(1250);

  // BESS Specs (Default: Japan's #1 most popular 2MW / 8MWh High-Voltage Grid BESS)
  const [bessPcsMw, setBessPcsMw] = useState<number>(2.0);
  const [bessCapacityMwh, setBessCapacityMwh] = useState<number>(8.0);
  const [roundTripEfficiency, setRoundTripEfficiency] = useState<number>(86.5);
  const [annualDegradationPct, setAnnualDegradationPct] = useState<number>(2.0);
  const [dodPct, setDodPct] = useState<number>(90);
  const [dailyCycles, setDailyCycles] = useState<number>(1.0);

  // Market & Pricing
  const [fipTariffYen, setFipTariffYen] = useState<number>(9.5);
  const [middayChargePriceYen, setMiddayChargePriceYen] = useState<number>(7.7);
  const [eveningPeakPriceYen, setEveningPeakPriceYen] = useState<number>(26.5);
  const [enableCapacityMarket, setEnableCapacityMarket] = useState<boolean>(true);
  const [capacityMarketYenPerKwYear, setCapacityMarketYenPerKwYear] = useState<number>(7200);
  const [enableBalancingMarket, setEnableBalancingMarket] = useState<boolean>(true);
  const [balancingMarketRevenueManYear, setBalancingMarketRevenueManYear] = useState<number>(480);

  // 2026 Japan Financial & Regulatory Costs
  const [bessCapexManPerKwh, setBessCapexManPerKwh] = useState<number>(4.8); // 4.8万円/kWh
  const [gridConnectionCostMan, setGridConnectionCostMan] = useState<number>(3500); // 工事費負担金 3,500万円
  const [subsidyRatePct, setSubsidyRatePct] = useState<number>(0); // SII / Cool-Net Tokyo subsidy %
  const [takusoYenPerKwh, setTakusoYenPerKwh] = useState<number>(2.6); // 託送料金 (円/kWh)
  const [aggregatorFeePct, setAggregatorFeePct] = useState<number>(15); // アグリゲーター手数料 (%)
  const [bessOpexPctOfCapex, setBessOpexPctOfCapex] = useState<number>(1.5); // O&M %
  const [fixedSiteCostManYear, setFixedSiteCostManYear] = useState<number>(360); // 電気主任技術者+借地+保険 (万円/年)
  const [enablePropertyTax, setEnablePropertyTax] = useState<boolean>(true); // 償却資産税 1.4%
  const [enableAugmentationYr10, setEnableAugmentationYr10] = useState<boolean>(true); // 10年目セル増設 (15% CAPEX)
  const [projectLifeYears, setProjectLifeYears] = useState<number>(20);

  // JEPX CSV Upload State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [jepxCsvData, setJepxCsvData] = useState<JepxBacktestData | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  // UI tabs for right-hand detailed analytics
  const [activeOutputTab, setActiveOutputTab] = useState<'overview' | 'cashflow' | 'sensitivity'>('overview');
  const [savedToDossier, setSavedToDossier] = useState<boolean>(false);

  const handleRegionChange = (newRegion: EpcoRegionKey) => {
    setSelectedRegion(newRegion);
    const prof = REGIONAL_PROFILES[newRegion];
    setMiddayChargePriceYen(systemType === 'FIP_COLOCATED' ? 0.01 : prof.defaultChargeYen);
    setEveningPeakPriceYen(prof.defaultDischargeYen);
    setTakusoYenPerKwh(prof.takusoYenPerKwh);
    setAnnualSolarYieldKwhPerKw(prof.solarYield);
  };

  const handleSelectPreset = (
    preset: 'tokyo_2mw_hv' | 'kyushu_5mw_fip' | 'hokkaido_10mw_ehv' | 'tohoku_2mw_subsidy'
  ) => {
    setJepxCsvData(null);
    if (preset === 'tokyo_2mw_hv') {
      setSelectedRegion('tokyo');
      setSystemType('STANDALONE_BESS');
      setBessPcsMw(2.0);
      setBessCapacityMwh(8.0);
      setMiddayChargePriceYen(7.7);
      setEveningPeakPriceYen(26.5);
      setTakusoYenPerKwh(2.6);
      setEnableCapacityMarket(true);
      setCapacityMarketYenPerKwYear(7200);
      setEnableBalancingMarket(true);
      setBalancingMarketRevenueManYear(480);
      setBessCapexManPerKwh(4.8);
      setGridConnectionCostMan(3500);
      setSubsidyRatePct(0);
      setAggregatorFeePct(15);
      setFixedSiteCostManYear(360);
      setDailyCycles(1.0);
    } else if (preset === 'kyushu_5mw_fip') {
      setSelectedRegion('kyushu');
      setSystemType('FIP_COLOCATED');
      setSolarDcMw(5.0);
      setSolarAcMw(4.0);
      setAnnualSolarYieldKwhPerKw(1280);
      setBessPcsMw(2.0);
      setBessCapacityMwh(8.0);
      setFipTariffYen(9.5);
      setMiddayChargePriceYen(0.01);
      setEveningPeakPriceYen(26.8);
      setTakusoYenPerKwh(2.7);
      setEnableCapacityMarket(true);
      setCapacityMarketYenPerKwYear(6800);
      setEnableBalancingMarket(false);
      setBessCapexManPerKwh(4.5);
      setGridConnectionCostMan(2500);
      setSubsidyRatePct(0);
      setAggregatorFeePct(12);
      setFixedSiteCostManYear(300);
      setDailyCycles(1.0);
    } else if (preset === 'hokkaido_10mw_ehv') {
      setSelectedRegion('hokkaido');
      setSystemType('STANDALONE_BESS');
      setBessPcsMw(10.0);
      setBessCapacityMwh(40.0);
      setMiddayChargePriceYen(6.0);
      setEveningPeakPriceYen(27.5);
      setTakusoYenPerKwh(3.2);
      setEnableCapacityMarket(true);
      setCapacityMarketYenPerKwYear(7800);
      setEnableBalancingMarket(true);
      setBalancingMarketRevenueManYear(2200);
      setBessCapexManPerKwh(4.2);
      setGridConnectionCostMan(18000);
      setSubsidyRatePct(33);
      setAggregatorFeePct(12);
      setFixedSiteCostManYear(1200);
      setDailyCycles(1.0);
    } else {
      setSelectedRegion('tohoku');
      setSystemType('STANDALONE_BESS');
      setBessPcsMw(2.0);
      setBessCapacityMwh(8.0);
      setMiddayChargePriceYen(5.6);
      setEveningPeakPriceYen(25.4);
      setTakusoYenPerKwh(2.9);
      setEnableCapacityMarket(true);
      setCapacityMarketYenPerKwYear(7000);
      setEnableBalancingMarket(true);
      setBalancingMarketRevenueManYear(450);
      setBessCapexManPerKwh(4.7);
      setGridConnectionCostMan(3200);
      setSubsidyRatePct(50);
      setAggregatorFeePct(15);
      setFixedSiteCostManYear(340);
      setDailyCycles(1.0);
    }
  };

  // Generate & download realistic 365-day x 48-slot JEPX sample CSV for testing
  const handleDownloadSampleJepxCsv = () => {
    const prof = REGIONAL_PROFILES[selectedRegion];
    const colName = `エリアプライス${prof.nameJa.slice(0, 2)}(円/kWh)`;
    const rows: string[] = [`受渡日,時刻コード,システムプライス(円/kWh),${colName}`];

    // Base 24-hour duck-curve multipliers
    const hourShape = [
      0.52, 0.48, 0.46, 0.45, 0.47, 0.54, 0.68, 0.85, 0.78, 0.55, 0.30, 0.14,
      0.08, 0.12, 0.25, 0.62, 1.08, 1.48, 1.62, 1.45, 1.18, 0.92, 0.72, 0.58
    ];

    const startDate = new Date(2025, 3, 1); // FY2025 start (Apr 1)
    for (let d = 0; d < 365; d++) {
      const dt = new Date(startDate.getTime() + d * 86400000);
      const dateStr = `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`;
      const month = dt.getMonth() + 1;
      const seasonal =
        month === 1 || month === 2 || month === 7 || month === 8
          ? 1.22
          : month === 4 || month === 5 || month === 10
          ? 0.82
          : 1.0;

      for (let slot = 1; slot <= 48; slot++) {
        const hour = Math.floor((slot - 1) / 2);
        const noise = 0.88 + ((d * 17 + slot * 31) % 25) / 100;
        let price = prof.defaultDischargeYen * 0.62 * hourShape[hour] * seasonal * noise;
        // Simulate ¥0.01 midday curtailment in spring/autumn for high-curtailment areas
        if (
          (month === 4 || month === 5 || month === 10) &&
          hour >= 10 &&
          hour <= 14 &&
          (d % Math.max(2, Math.round(35 / Math.max(2, prof.curtailmentRatePct))) === 0)
        ) {
          price = 0.01;
        }
        price = Math.max(0.01, Number(price.toFixed(2)));
        rows.push(`${dateStr},${slot},${price},${price}`);
      }
    }

    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `JEPX_Sample_FY2025_${selectedRegion}_17520slots.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Upload & Parse Official JEPX CSV
  const handleJepxFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);

    try {
      const buffer = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buffer);
      // Detect Shift-JIS if UTF-8 produced replacement chars
      if (text.includes('\uFFFD')) {
        try {
          text = new TextDecoder('shift-jis').decode(buffer);
        } catch {
          // keep utf-8 fallback
        }
      }

      const prof = REGIONAL_PROFILES[selectedRegion];
      const parsed = parseJepxCsvText(text, prof.jepxColHints);
      if (!parsed) {
        setCsvError(
          isEn
            ? 'Could not parse JEPX CSV. Ensure at least 48 rows with numeric price column.'
            : 'JEPX CSVの解析に失敗しました。価格列（円/kWh）を含む48コマ以上のCSVファイルを選択してください。'
        );
        return;
      }

      setJepxCsvData({
        fileName: file.name,
        daysCount: parsed.dailyPrices.length,
        slotsCount: parsed.slotsCount,
        detectedColumn: parsed.detectedColumn,
        dailyPrices: parsed.dailyPrices,
        avgHourly24: parsed.avgHourly24
      });
    } catch {
      setCsvError(isEn ? 'Failed to read CSV file.' : 'CSVファイルの読み込みに失敗しました。');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Core 20-Year Financial Engine (reusable for sensitivity matrix!)
  const runFinancialModel = (spreadMultiplier: number, capexMultiplier: number) => {
    const regionInfo = REGIONAL_PROFILES[selectedRegion];
    const curtailmentRatePct = regionInfo.curtailmentRatePct;

    const annualSolarGenMwh = (solarDcMw * 1000 * annualSolarYieldKwhPerKw) / 1000;
    const annualCurtailedEnergyMwh =
      systemType === 'FIP_COLOCATED' ? annualSolarGenMwh * (curtailmentRatePct / 100) : 0;

    const usableDailyCapacityMwh = bessCapacityMwh * (dodPct / 100);
    const rteFactor = roundTripEfficiency / 100;

    const estimatedCurtailmentDays =
      systemType === 'FIP_COLOCATED' ? Math.min(180, Math.round(curtailmentRatePct * 6.5)) : 0;
    const normalArbitrageDays = 365 - estimatedCurtailmentDays;

    // 1. Curtailment Recovery (FIP co-located only)
    const dailyCurtailedAvgMwh =
      estimatedCurtailmentDays > 0 ? annualCurtailedEnergyMwh / estimatedCurtailmentDays : 0;
    const dailyAbsorbedMwh = Math.min(usableDailyCapacityMwh, dailyCurtailedAvgMwh);
    const annualRecoveredCurtailmentMwh = dailyAbsorbedMwh * estimatedCurtailmentDays;
    const curtailmentAvoidanceRate =
      annualCurtailedEnergyMwh > 0
        ? Math.min(100, (annualRecoveredCurtailmentMwh / annualCurtailedEnergyMwh) * 100)
        : 0;
    const annualDischargedFromCurtailmentMwh = annualRecoveredCurtailmentMwh * rteFactor;
    const dischargePriceYen = Math.max(fipTariffYen, eveningPeakPriceYen * spreadMultiplier);
    const annualCurtailmentRevenueMan =
      (annualDischargedFromCurtailmentMwh * 1000 * dischargePriceYen) / 10000;

    // 2. JEPX Arbitrage (Real CSV Backtest if uploaded, else Parametric Model)
    let annualArbitrageGrossMan = 0;
    let annualTakusoCostMan = 0;
    let effectiveSpreadYen = 0;
    let backtestSummary: { avgCharge: number; avgDischarge: number; annualDischargedMwh: number } | null = null;

    if (jepxCsvData && systemType === 'STANDALONE_BESS') {
      const scaledDays =
        spreadMultiplier === 1
          ? jepxCsvData.dailyPrices
          : jepxCsvData.dailyPrices.map(day => {
              const mean = day.reduce((a, b) => a + b, 0) / day.length;
              return day.map(p => Math.max(0.01, mean + (p - mean) * spreadMultiplier));
            });
      const bt = runJepxDailyBacktest(
        scaledDays,
        bessPcsMw,
        usableDailyCapacityMwh,
        rteFactor,
        takusoYenPerKwh,
        dailyCycles
      );
      annualArbitrageGrossMan = bt.annualArbitrageGrossYen / 10000;
      annualTakusoCostMan = bt.annualTakusoCostYen / 10000;
      effectiveSpreadYen = bt.avgEffectiveSpreadYen;
      backtestSummary = {
        avgCharge: bt.avgChargeYen,
        avgDischarge: bt.avgDischargeYen,
        annualDischargedMwh: bt.annualDischargedMwh
      };
    } else {
      const arbitrageDaysCount = systemType === 'STANDALONE_BESS' ? 365 : normalArbitrageDays;
      const dailyChargeMwh = usableDailyCapacityMwh * dailyCycles;
      const dailyDischargeMwh = dailyChargeMwh * rteFactor;
      const rawSpread = Math.max(0, eveningPeakPriceYen - middayChargePriceYen) * spreadMultiplier;
      const effectiveDischargePrice = middayChargePriceYen + rawSpread;
      const grossUnitMargin = Math.max(0, effectiveDischargePrice - middayChargePriceYen / rteFactor);
      const annualDischargedMwh = dailyDischargeMwh * arbitrageDaysCount;
      const annualChargedMwh = dailyChargeMwh * arbitrageDaysCount;

      annualArbitrageGrossMan = (annualDischargedMwh * 1000 * grossUnitMargin) / 10000;
      // Takuso applies on grid charging (Standalone BESS or non-curtailment grid charge)
      annualTakusoCostMan = (annualChargedMwh * 1000 * takusoYenPerKwh) / 10000;
      effectiveSpreadYen = Math.max(
        0,
        effectiveDischargePrice - (middayChargePriceYen + takusoYenPerKwh) / rteFactor
      );
    }

    // 3. Capacity Market (容量市場)
    const durationHrs = bessPcsMw > 0 ? bessCapacityMwh / bessPcsMw : 0;
    const capacityFactor = durationHrs >= 4 ? 0.84 : durationHrs >= 2 ? 0.65 : 0.4;
    const annualCapacityMarketRevenueMan = enableCapacityMarket
      ? (bessPcsMw * 1000 * capacityFactor * capacityMarketYenPerKwYear) / 10000
      : 0;

    // 4. Balancing Market (需給調整市場)
    const annualBalancingRevenueMan = enableBalancingMarket ? balancingMarketRevenueManYear : 0;

    // 5. CAPEX & 2026 Deposit / Subsidy
    const bessHardwareCapexMan = bessCapacityMwh * 1000 * bessCapexManPerKwh * capexMultiplier;
    const grossTotalCapexMan = bessHardwareCapexMan + gridConnectionCostMan;
    const subsidyAmountMan = bessHardwareCapexMan * (subsidyRatePct / 100);
    const netInitialCapexMan = Math.max(100, grossTotalCapexMan - subsidyAmountMan);
    const deposit2026Man = gridConnectionCostMan * 0.1; // April 2026 10% security deposit rule

    // 6. 20-Year Cashflow Loop
    const annualOmMan = bessHardwareCapexMan * (bessOpexPctOfCapex / 100);
    const fixedOpexMan = annualOmMan + fixedSiteCostManYear;
    const augmentationCostMan = enableAugmentationYr10 ? bessHardwareCapexMan * 0.15 : 0;

    const rows: CashFlowRow[] = [];
    const irrSeries: number[] = [-netInitialCapexMan];
    let cumulative = -netInitialCapexMan;
    let paybackYears = 99;

    // Year 0 row
    rows.push({
      year: 0,
      retentionPct: 100,
      grossRevenueMan: 0,
      takusoCostMan: 0,
      aggregatorFeeMan: 0,
      fixedOpexMan: 0,
      propertyTaxMan: 0,
      augmentationMan: 0,
      netCashFlowMan: -netInitialCapexMan,
      cumulativeCashFlowMan: -netInitialCapexMan
    });

    let bookValueForTax = bessHardwareCapexMan; // Declining balance 17-yr life (~12.7%/yr)

    for (let yr = 1; yr <= projectLifeYears; yr++) {
      // Capacity retention with optional Year-10 augmentation reset
      const effectiveAge = enableAugmentationYr10 && yr > 10 ? yr - 10 : yr - 1;
      const retention = Math.max(0.6, Math.pow(1 - annualDegradationPct / 100, effectiveAge));
      const energyRev = (annualCurtailmentRevenueMan + annualArbitrageGrossMan) * retention;
      const marketRev = energyRev + annualCapacityMarketRevenueMan + annualBalancingRevenueMan;

      const yrTakuso = annualTakusoCostMan * retention;
      const yrAggregator = Math.max(0, marketRev - yrTakuso) * (aggregatorFeePct / 100);
      const yrTax = enablePropertyTax ? Math.max(bessHardwareCapexMan * 0.05, bookValueForTax) * 0.014 : 0;
      bookValueForTax = bookValueForTax * (1 - 0.127);

      const yrAug = enableAugmentationYr10 && yr === 10 ? augmentationCostMan : 0;
      const yrNet = marketRev - yrTakuso - yrAggregator - fixedOpexMan - yrTax - yrAug;

      const prevCum = cumulative;
      cumulative += yrNet;
      if (paybackYears === 99 && prevCum < 0 && cumulative >= 0 && yrNet > 0) {
        paybackYears = yr - 1 + -prevCum / yrNet;
      }

      irrSeries.push(yrNet);
      rows.push({
        year: yr,
        retentionPct: Number((retention * 100).toFixed(1)),
        grossRevenueMan: marketRev,
        takusoCostMan: yrTakuso,
        aggregatorFeeMan: yrAggregator,
        fixedOpexMan,
        propertyTaxMan: yrTax,
        augmentationMan: yrAug,
        netCashFlowMan: yrNet,
        cumulativeCashFlowMan: cumulative
      });
    }

    const irr = solveIrr(irrSeries);
    const yr1 = rows[1];

    return {
      annualSolarGenMwh,
      annualCurtailedEnergyMwh,
      annualRecoveredCurtailmentMwh,
      curtailmentAvoidanceRate,
      annualCurtailmentRevenueMan,
      annualArbitrageGrossMan,
      annualCapacityMarketRevenueMan,
      annualBalancingRevenueMan,
      annualTotalGrossRevenueMan: yr1 ? yr1.grossRevenueMan : 0,
      year1TakusoMan: yr1 ? yr1.takusoCostMan : 0,
      year1AggregatorFeeMan: yr1 ? yr1.aggregatorFeeMan : 0,
      year1FixedOpexMan: yr1 ? yr1.fixedOpexMan : 0,
      year1PropertyTaxMan: yr1 ? yr1.propertyTaxMan : 0,
      annualNetCashFlowYear1Man: yr1 ? yr1.netCashFlowMan : 0,
      bessHardwareCapexMan,
      grossTotalCapexMan,
      subsidyAmountMan,
      netInitialCapexMan,
      deposit2026Man,
      paybackYears,
      irr,
      cumulative20YrNetProfitMan: cumulative,
      effectiveSpreadYen,
      rows,
      backtestSummary
    };
  };

  const calcResults = useMemo(
    () => runFinancialModel(1.0, 1.0),
    [
      selectedRegion,
      systemType,
      solarDcMw,
      solarAcMw,
      annualSolarYieldKwhPerKw,
      bessPcsMw,
      bessCapacityMwh,
      roundTripEfficiency,
      annualDegradationPct,
      dodPct,
      dailyCycles,
      fipTariffYen,
      middayChargePriceYen,
      eveningPeakPriceYen,
      enableCapacityMarket,
      capacityMarketYenPerKwYear,
      enableBalancingMarket,
      balancingMarketRevenueManYear,
      bessCapexManPerKwh,
      gridConnectionCostMan,
      subsidyRatePct,
      takusoYenPerKwh,
      aggregatorFeePct,
      bessOpexPctOfCapex,
      fixedSiteCostManYear,
      enablePropertyTax,
      enableAugmentationYr10,
      projectLifeYears,
      jepxCsvData
    ]
  );

  // 3x3 Sensitivity Matrix: Spread (-20%, Base, +20%) x CAPEX (-10%, Base, +10%)
  const sensitivityMatrix = useMemo(() => {
    const spreadSteps = [
      { labelJa: '値差 -20% (厳格)', labelEn: 'Spread -20%', mult: 0.8 },
      { labelJa: '基準ケース (Base)', labelEn: 'Base Case', mult: 1.0 },
      { labelJa: '値差 +20% (強気)', labelEn: 'Spread +20%', mult: 1.2 }
    ];
    const capexSteps = [
      { labelJa: 'CAPEX -10%', labelEn: 'CAPEX -10%', mult: 0.9 },
      { labelJa: '基準 CAPEX', labelEn: 'Base CAPEX', mult: 1.0 },
      { labelJa: 'CAPEX +10%', labelEn: 'CAPEX +10%', mult: 1.1 }
    ];

    return {
      capexSteps,
      rows: spreadSteps.map(s => ({
        ...s,
        cells: capexSteps.map(c => {
          const res = runFinancialModel(s.mult, c.mult);
          return {
            irr: res.irr,
            payback: res.paybackYears,
            net20YrOku: res.cumulative20YrNetProfitMan / 10000
          };
        })
      }))
    };
  }, [calcResults]);

  // 24-hour chart curve (real CSV average or realistic parametric duck curve)
  const chartCurve24 = useMemo(() => {
    if (jepxCsvData) return jepxCsvData.avgHourly24;
    const low = middayChargePriceYen;
    const high = eveningPeakPriceYen;
    const mid = (low + high) * 0.45;
    return [
      mid * 0.72, mid * 0.65, mid * 0.62, mid * 0.6, mid * 0.65, mid * 0.75,
      mid * 0.92, mid * 1.05, mid * 0.9, low * 1.4, low * 1.1, low,
      low, low * 1.05, low * 1.25, mid * 0.95, high * 0.82, high * 0.96,
      high, high * 0.94, high * 0.78, mid * 0.95, mid * 0.82, mid * 0.74
    ].map(v => Number(Math.max(0.01, v).toFixed(1)));
  }, [jepxCsvData, middayChargePriceYen, eveningPeakPriceYen]);

  // Export 20-Year DCF Cashflow to Excel-ready CSV (UTF-8 BOM)
  const handleExportCashflowCsv = () => {
    const headers = isEn
      ? ['Year', 'Retention(%)', 'Gross Revenue(10k JPY)', 'Takuso Fee', 'Aggregator Fee', 'Fixed O&M', 'Property Tax', 'Augmentation', 'Net Cashflow', 'Cumulative CF']
      : ['年次', '残存容量(%)', '総売上(万円)', '託送料金(万円)', 'アグリゲーター費(万円)', '固定O&M・保安・借地(万円)', '償却資産税(万円)', 'セル増設費(万円)', '年間ネットCF(万円)', '累計CF(万円)'];

    const lines = [headers.join(',')];
    for (const r of calcResults.rows) {
      lines.push(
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
      );
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOLNEXA_BESS_20Yr_DCF_${selectedRegion}_${bessPcsMw}MW_${bessCapacityMwh}MWh.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToDossier = () => {
    try {
      const existing = localStorage.getItem('solnexa_engineering_dossier');
      const dossierList = existing ? JSON.parse(existing) : [];
      const regionName = REGIONAL_PROFILES[selectedRegion].nameJa;
      const item = {
        id: `bess-curtailment-${Date.now()}`,
        toolId: 'bess-curtailment',
        toolTitle: '系統用・FIP 蓄電池 JEPXアービトラージ＆20年事業性シミュレーション (2026年ルール対応)',
        timestamp: Date.now(),
        dateStr: new Date().toLocaleString('ja-JP'),
        summary: `${regionName} ｜ ${bessPcsMw}MW / ${bessCapacityMwh}MWh ｜ 年間純CF: ¥${Math.round(calcResults.annualNetCashFlowYear1Man).toLocaleString()}万円 ｜ 税引前IRR: ${calcResults.irr.toFixed(1)}%`,
        data: {
          area: regionName,
          dataSource: jepxCsvData ? `実測JEPX CSV (${jepxCsvData.fileName} / ${jepxCsvData.daysCount}日)` : 'エリア標準価格モデル',
          bessSpec: `PCS ${bessPcsMw}MW / 容量 ${bessCapacityMwh}MWh (${(bessCapacityMwh / Math.max(0.1, bessPcsMw)).toFixed(1)}h)`,
          netCapex: `¥${Math.round(calcResults.netInitialCapexMan).toLocaleString()}万円 (補助金率 ${subsidyRatePct}%, 連系負担金 ${gridConnectionCostMan}万円 / 2026年4月10%保証金目安 ${Math.round(calcResults.deposit2026Man)}万円)`,
          year1Gross: `¥${Math.round(calcResults.annualTotalGrossRevenueMan).toLocaleString()}万円/年`,
          year1NetCf: `¥${Math.round(calcResults.annualNetCashFlowYear1Man).toLocaleString()}万円/年 (託送・アグリ・O&M・償却資産税控除後)`,
          payback: calcResults.paybackYears < 30 ? `${calcResults.paybackYears.toFixed(1)} 年` : '> 20年',
          projectIrr: `${calcResults.irr.toFixed(1)}% (20年税引前)`
        }
      };
      const updated = [item, ...dossierList.filter((d: any) => d.toolId !== 'bess-curtailment')];
      localStorage.setItem('solnexa_engineering_dossier', JSON.stringify(updated));
      window.dispatchEvent(new Event('solnexa-dossier-updated'));
      setSavedToDossier(true);
      setTimeout(() => setSavedToDossier(false), 3000);
    } catch (e) {
      console.warn('Failed to save to dossier:', e);
    }
  };

  const regionProfile = REGIONAL_PROFILES[selectedRegion];
  const maxChartPrice = Math.max(30, ...chartCurve24);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 font-sans">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#002B49] via-[#09416a] to-[#0f4c75] rounded-2xl p-5 sm:p-6 text-white shadow-lg relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="p-1.5 bg-emerald-500/20 border border-emerald-400/30 rounded-lg text-emerald-300">
                <TrendingUp className="w-4 h-4 text-emerald-300" />
              </span>
              <span className="text-[10px] font-mono font-bold tracking-widest text-emerald-300 uppercase bg-emerald-400/10 px-2.5 py-0.5 rounded-full border border-emerald-400/20">
                JAPAN 9-AREA JEPX BACKTEST &amp; 2026 GRID BESS FINANCIAL ENGINE
              </span>
              {jepxCsvData && (
                <span className="text-[10px] font-mono font-bold bg-amber-400/20 text-amber-200 border border-amber-400/30 px-2 py-0.5 rounded-full">
                  CSV BACKTEST ACTIVE ({jepxCsvData.slotsCount.toLocaleString()} SLOTS)
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight !text-white">
              {isEn
                ? 'Japan Grid-Scale BESS ROI & JEPX Arbitrage Simulator (2026 Edition)'
                : '系統用・FIP蓄電池 収益＆JEPXアービトラージ試算（2026年制度対応 Pro）'}
            </h1>
            <p className="text-xs text-blue-100 max-w-3xl leading-relaxed">
              {isEn
                ? 'Full 9-EPCO Japan BESS feasibility engine: upload official 30-min JEPX spot CSV (17,520 slots/yr), stack JEPX + Capacity + Balancing markets, and model SII subsidies, Takuso wheeling fees, Aggregator fees, April 2026 10% deposit, and 20-year DCF.'
                : '全国9電力エリア対応。JEPX公式30分スポットCSV（年間17,520コマ）のブラウザ即時バックテストに加え、3市場スタッキング、託送料金、アグリゲーター手数料、SII/東京都補助金、2026年4月10%保証金ルール、償却資産税・10年目増設費まで網羅した20年DCFモデル。'}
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
              onClick={handleExportCashflowCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition-all shadow-sm cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{isEn ? 'Export 20Y Excel CSV' : '20年DCF Excel出力'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveToDossier}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer ${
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white text-[#002B49] hover:bg-slate-100 transition-colors shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{isEn ? 'Print / PDF' : '印刷 / PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Presets + Official JEPX CSV Upload Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 4 Presets */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-bold text-slate-800">
                {isEn ? 'Japan Benchmark Presets (1-Click)' : '国内代表ベンチマーク案件（ワンクリック読込）'}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">2026 Market Std</span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-3">
            <button
              type="button"
              onClick={() => handleSelectPreset('tokyo_2mw_hv')}
              className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-left transition-all cursor-pointer"
            >
              <div className="text-[11px] font-bold text-slate-800">
                {isEn ? 'Tokyo HV 2MW / 8MWh (Standalone)' : '東京 高圧 2MW/8MWh（系統用単独）'}
              </div>
              <div className="text-[10px] text-slate-500">
                {isEn ? '3-Market Stack • Standard 4h HV deal' : '高圧系統用の王道モデル・3市場併用'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset('kyushu_5mw_fip')}
              className="p-2.5 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-left transition-all cursor-pointer"
            >
              <div className="text-[11px] font-bold text-slate-800">
                {isEn ? 'Kyushu 5MW PV + 2MW/8MWh FIP' : '九州 5MW太陽光 + 8MWh（FIP併設）'}
              </div>
              <div className="text-[10px] text-slate-500">
                {isEn ? '18.2% curtailment capture + peak shift' : '制御率18.2%吸収＋夕方高値売電'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset('hokkaido_10mw_ehv')}
              className="p-2.5 rounded-xl border border-slate-200 hover:border-sky-500 hover:bg-sky-50/50 text-left transition-all cursor-pointer"
            >
              <div className="text-[11px] font-bold text-slate-800">
                {isEn ? 'Hokkaido EHV 10MW / 40MWh' : '北海道 特高 10MW/40MWh（補助33%）'}
              </div>
              <div className="text-[10px] text-slate-500">
                {isEn ? 'Utility-scale winter peak spread' : '大型蓄電所・冬季夕方高騰狙い'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset('tohoku_2mw_subsidy')}
              className="p-2.5 rounded-xl border border-slate-200 hover:border-amber-500 hover:bg-amber-50/50 text-left transition-all cursor-pointer"
            >
              <div className="text-[11px] font-bold text-slate-800">
                {isEn ? 'Tohoku HV 2MW/8MWh (SII 50%)' : '東北 高圧 2MW/8MWh（SII補助50%）'}
              </div>
              <div className="text-[10px] text-slate-500">
                {isEn ? 'METI/SII 50% CAPEX grant scenario' : '国庫補助金採択時の高IRRケース'}
              </div>
            </button>
          </div>
        </div>

        {/* Real JEPX CSV Upload Dropzone */}
        <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 to-[#002B49] rounded-2xl p-4 text-white shadow-sm flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5 text-emerald-300">
                <Upload className="w-4 h-4" />
                {isEn ? 'JEPX 30-Min Spot CSV Backtester' : 'JEPX公式30分CSV 実データバックテスト'}
              </span>
              <button
                type="button"
                onClick={handleDownloadSampleJepxCsv}
                className="text-[10px] text-sky-300 hover:text-white underline flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>{isEn ? 'Sample CSV' : 'サンプルCSV取得'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {isEn
                ? 'Upload official JEPX spot_summary CSV (17,520 half-hour slots). Runs 100% locally in your browser with zero server upload.'
                : 'jepx.jpから取得したスポット市場CSV（年間17,520コマ・Shift-JIS/UTF-8対応）を読込。ブラウザ内で日別最適充放電を厳密計算します。'}
            </p>
          </div>

          <div className="pt-3 space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleJepxFileUpload}
              className="hidden"
            />
            {jepxCsvData ? (
              <div className="bg-emerald-500/15 border border-emerald-400/40 rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-200 truncate flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{jepxCsvData.fileName}</span>
                  </div>
                  <div className="text-[10px] text-emerald-100/80 font-mono">
                    {jepxCsvData.daysCount} days • {jepxCsvData.slotsCount.toLocaleString()} slots • Col: {jepxCsvData.detectedColumn}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJepxCsvData(null)}
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  title="Clear CSV"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-sky-400/60 bg-white/5 hover:bg-white/10 text-xs font-bold text-sky-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{isEn ? 'Upload JEPX Spot CSV (30-min)' : 'JEPX スポットCSVを読み込む (17,520コマ)'}</span>
              </button>
            )}
            {csvError && (
              <div className="text-[10px] text-rose-300 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{csvError}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 12-Col Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: Inputs (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Area & Type */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3.5">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              {isEn ? '1. Utility Area (9 EPCOs) & Business Model' : '1. 連系電力エリア（全国9エリア）＆事業形態'}
            </h2>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 flex justify-between">
                <span>{isEn ? 'EPCO Transmission Area' : '一般送配電エリア'}</span>
                <span className="text-blue-600 font-mono text-[11px]">
                  {isEn ? 'Curtailment:' : '制御率:'} {regionProfile.curtailmentRatePct}%
                </span>
              </label>
              <select
                value={selectedRegion}
                onChange={e => handleRegionChange(e.target.value as EpcoRegionKey)}
                className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 outline-hidden"
              >
                {(Object.keys(REGIONAL_PROFILES) as EpcoRegionKey[]).map(key => {
                  const p = REGIONAL_PROFILES[key];
                  return (
                    <option key={key} value={key}>
                      {isEn
                        ? `${p.nameEn} (Curtailment ${p.curtailmentRatePct}% | Takuso ¥${p.takusoYenPerKwh})`
                        : `${p.nameJa}（制御率 ${p.curtailmentRatePct}% ｜ 託送目安 ¥${p.takusoYenPerKwh}）`}
                    </option>
                  );
                })}
              </select>
              <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                {isEn ? regionProfile.noteEn : regionProfile.noteJa}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSystemType('STANDALONE_BESS');
                  setMiddayChargePriceYen(regionProfile.defaultChargeYen);
                }}
                className={`p-2 text-xs rounded-xl border text-center font-bold transition-all cursor-pointer ${
                  systemType === 'STANDALONE_BESS'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50/50 text-slate-600'
                }`}
              >
                {isEn ? 'Standalone Grid BESS' : '系統用単独 BESS'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSystemType('FIP_COLOCATED');
                  setMiddayChargePriceYen(0.01);
                }}
                className={`p-2 text-xs rounded-xl border text-center font-bold transition-all cursor-pointer ${
                  systemType === 'FIP_COLOCATED'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50/50 text-slate-600'
                }`}
              >
                {isEn ? 'FIP Solar + BESS' : '太陽光併設 FIP'}
              </button>
            </div>

            {systemType === 'FIP_COLOCATED' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[11px] font-medium text-slate-700">{isEn ? 'Solar DC (MW)' : '太陽光 DC (MW)'}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={solarDcMw}
                    onChange={e => setSolarDcMw(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-700">{isEn ? 'FIP Tariff (¥/kWh)' : 'FIP基準価格 (円/kWh)'}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    value={fipTariffYen}
                    onChange={e => setFipTariffYen(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. BESS Specs */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-600" />
              {isEn ? '2. BESS Rating & Operations' : '2. 蓄電池システム定格・運用条件'}
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-700">PCS (MW)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  value={bessPcsMw}
                  onChange={e => setBessPcsMw(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'Energy (MWh)' : '容量 (MWh)'}</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={bessCapacityMwh}
                  onChange={e => setBessCapacityMwh(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700">{isEn ? 'Cycles/Day' : '日サイクル'}</label>
                <select
                  value={dailyCycles}
                  onChange={e => setDailyCycles(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                >
                  <option value={1.0}>1.0</option>
                  <option value={1.5}>1.5</option>
                  <option value={2.0}>2.0</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-slate-600">RTE (%)</label>
                <input
                  type="number"
                  step="0.5"
                  min="70"
                  max="96"
                  value={roundTripEfficiency}
                  onChange={e => setRoundTripEfficiency(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">DoD (%)</label>
                <input
                  type="number"
                  step="1"
                  min="60"
                  max="100"
                  value={dodPct}
                  onChange={e => setDodPct(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-600">{isEn ? 'Degrad (%/y)' : '劣化 (%/年)'}</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="4"
                  value={annualDegradationPct}
                  onChange={e => setAnnualDegradationPct(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
            </div>
          </div>

          {/* 3. Market & 3-Revenue Stack */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              {isEn ? '3. JEPX & 3-Market Revenue Stacking' : '3. JEPX市場価格＆3市場スタッキング'}
            </h2>

            {!jepxCsvData && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">
                    {isEn ? 'Avg Charge Price (¥/kWh)' : '昼間充電価格 (円/kWh)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.01"
                    value={middayChargePriceYen}
                    onChange={e => setMiddayChargePriceYen(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700">
                    {isEn ? 'Avg Peak Discharge (¥/kWh)' : '夕方放電価格 (円/kWh)'}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    value={eveningPeakPriceYen}
                    onChange={e => setEveningPeakPriceYen(Number(e.target.value))}
                    className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-[11px] font-semibold text-slate-700">
                  {isEn ? 'Takuso Wheeling (¥/kWh)' : '託送料金 (円/kWh)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={takusoYenPerKwh}
                  onChange={e => setTakusoYenPerKwh(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700">
                  {isEn ? 'Aggregator Fee (%)' : 'アグリゲーター手数料 (%)'}
                </label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="35"
                  value={aggregatorFeePct}
                  onChange={e => setAggregatorFeePct(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={enableCapacityMarket}
                    onChange={e => setEnableCapacityMarket(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>{isEn ? 'Capacity Market (¥/kW/y)' : '容量市場 (円/kW/年)'}</span>
                </label>
                <input
                  type="number"
                  step="200"
                  value={capacityMarketYenPerKwYear}
                  disabled={!enableCapacityMarket}
                  onChange={e => setCapacityMarketYenPerKwYear(Number(e.target.value))}
                  className="w-24 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-right disabled:opacity-40"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={enableBalancingMarket}
                    onChange={e => setEnableBalancingMarket(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>{isEn ? 'Balancing Market (10k ¥/y)' : '需給調整市場 (万円/年)'}</span>
                </label>
                <input
                  type="number"
                  step="50"
                  value={balancingMarketRevenueManYear}
                  disabled={!enableBalancingMarket}
                  onChange={e => setBalancingMarketRevenueManYear(Number(e.target.value))}
                  className="w-24 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-right disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          {/* 4. 2026 Japan CAPEX, Subsidy, Grid Deposit & Tax */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 space-y-3">
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-600" />
              {isEn ? '4. 2026 CAPEX, SII Subsidy, Grid Cost & Tax' : '4. 設備投資・補助金・連系負担金・税務（2026基準）'}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-slate-700">
                  {isEn ? 'BESS Unit CAPEX (10k¥/kWh)' : 'BESS単価 (万円/kWh)'}
                </label>
                <input
                  type="number"
                  step="0.2"
                  min="2"
                  value={bessCapexManPerKwh}
                  onChange={e => setBessCapexManPerKwh(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-700">
                  {isEn ? 'Grid Connection Cost (10k¥)' : '工事費負担金 (万円)'}
                </label>
                <input
                  type="number"
                  step="500"
                  min="0"
                  value={gridConnectionCostMan}
                  onChange={e => setGridConnectionCostMan(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 mt-0.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-slate-700">
                  {isEn ? 'SII Subsidy (%)' : '補助金率 (%)'}
                </label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  max="66"
                  value={subsidyRatePct}
                  onChange={e => setSubsidyRatePct(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-700">O&amp;M (%/y)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  value={bessOpexPctOfCapex}
                  onChange={e => setBessOpexPctOfCapex(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-700">
                  {isEn ? 'Site/Denken (10k¥)' : '保安/地代(万/年)'}
                </label>
                <input
                  type="number"
                  step="30"
                  min="0"
                  value={fixedSiteCostManYear}
                  onChange={e => setFixedSiteCostManYear(Number(e.target.value))}
                  className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 mt-0.5"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={enablePropertyTax}
                  onChange={e => setEnablePropertyTax(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span>{isEn ? 'Property Tax (1.4%)' : '償却資産税 (1.4%)'}</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={enableAugmentationYr10}
                  onChange={e => setEnableAugmentationYr10(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span>{isEn ? 'Yr-10 Augmentation (15%)' : '10年目セル増設 (15%)'}</span>
              </label>
            </div>

            {/* 2026 Deposit Compliance Note */}
            <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">
                  {isEn ? 'April 2026 Rule — 10% Connection Deposit:' : '2026年4月新ルール 連系保証金(10%)目安:'}{' '}
                </span>
                <span className="font-mono font-bold">¥{Math.round(calcResults.deposit2026Man).toLocaleString()}万円</span>
                <span className="text-amber-800 block text-[10px]">
                  {isEn
                    ? 'Required upfront upon grid connection contract application.'
                    : '契約申込時に概算工事費負担金の10%保証金および土地使用権原証明が必要。'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Outputs, Tabs, Charts & Sensitivity (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* 4 Executive KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? 'Project IRR (20Y)' : 'プロジェクトIRR (20年)'}
              </div>
              <div
                className={`text-2xl font-black font-mono mt-1 ${
                  calcResults.irr >= 10
                    ? 'text-emerald-600'
                    : calcResults.irr >= 6
                    ? 'text-blue-600'
                    : calcResults.irr >= 2
                    ? 'text-amber-600'
                    : 'text-rose-600'
                }`}
              >
                {calcResults.irr > -9 ? `${calcResults.irr.toFixed(1)}%` : 'N/A'}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {isEn ? 'Pre-tax Unlevered' : '税引前・全額自己資金'}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? 'Year-1 Net CF' : '初年度 ネットCF'}
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-1 whitespace-nowrap">
                ¥{Math.round(calcResults.annualNetCashFlowYear1Man).toLocaleString()}
                <span className="text-xs font-normal text-slate-500 ml-0.5">万</span>
              </div>
              <div className="text-[10px] text-emerald-700 font-medium mt-1">
                {isEn ? 'Gross:' : '総売上:'} ¥{Math.round(calcResults.annualTotalGrossRevenueMan).toLocaleString()}万
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? 'Payback Period' : '投資回収年数'}
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono mt-1">
                {calcResults.paybackYears <= 20 ? `${calcResults.paybackYears.toFixed(1)}${isEn ? 'y' : '年'}` : '> 20年'}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {isEn ? 'Net CAPEX:' : '実質投資:'} ¥{(calcResults.netInitialCapexMan / 10000).toFixed(2)}億
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold text-slate-500 uppercase">
                {isEn ? '20Y Net Profit' : '20年累計純利益'}
              </div>
              <div
                className={`text-xl sm:text-2xl font-black font-mono mt-1 whitespace-nowrap ${
                  calcResults.cumulative20YrNetProfitMan >= 0 ? 'text-blue-700' : 'text-rose-600'
                }`}
              >
                {calcResults.cumulative20YrNetProfitMan >= 0 ? '+' : ''}
                {(calcResults.cumulative20YrNetProfitMan / 10000).toFixed(2)}
                <span className="text-xs font-normal text-slate-500 ml-0.5">{isEn ? '00M¥' : '億円'}</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                {isEn ? 'Net Spread:' : '実質値差:'} +{calcResults.effectiveSpreadYen.toFixed(1)}円/kWh
              </div>
            </div>
          </div>

          {/* Analytics View Switcher */}
          <div className="bg-white rounded-2xl border border-slate-200 p-1.5 flex items-center gap-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveOutputTab('overview')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeOutputTab === 'overview' ? 'bg-[#002B49] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Revenue & Dispatch' : '収支内訳＆24時間曲線'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveOutputTab('sensitivity')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeOutputTab === 'sensitivity' ? 'bg-[#002B49] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{isEn ? 'Sensitivity Matrix (3×3)' : '感度分析マトリクス'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveOutputTab('cashflow')}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeOutputTab === 'cashflow' ? 'bg-[#002B49] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>{isEn ? '20-Year DCF Table' : '20年キャッシュフロー表'}</span>
            </button>
          </div>

          {/* TAB 1: Revenue Waterfall + 24h Curve */}
          {activeOutputTab === 'overview' && (
            <div className="space-y-4">
              {/* Revenue Stacking & Cost Waterfall */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {isEn ? 'Year-1 Revenue Stacking & Cost Waterfall' : '初年度 収益スタッキング＆コスト控除内訳'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {calcResults.backtestSummary
                        ? `JEPX CSV Backtest: Avg Buy ¥${calcResults.backtestSummary.avgCharge.toFixed(1)} → Avg Sell ¥${calcResults.backtestSummary.avgDischarge.toFixed(1)}/kWh`
                        : isEn
                        ? 'Multi-market revenue minus Takuso, Aggregator, O&M & Property Tax'
                        : '3市場売上から託送料金・アグリゲーター費・保守費・償却資産税を控除'}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    Net: ¥{Math.round(calcResults.annualNetCashFlowYear1Man).toLocaleString()}万円
                  </span>
                </div>

                {/* Stacked Bar */}
                <div className="h-5 w-full bg-slate-100 rounded-xl overflow-hidden flex">
                  {calcResults.annualTotalGrossRevenueMan > 0 && (
                    <>
                      <div
                        style={{
                          width: `${(calcResults.annualCurtailmentRevenueMan / calcResults.annualTotalGrossRevenueMan) * 100}%`
                        }}
                        className="bg-sky-500 h-full"
                      />
                      <div
                        style={{
                          width: `${(calcResults.annualArbitrageGrossMan / calcResults.annualTotalGrossRevenueMan) * 100}%`
                        }}
                        className="bg-emerald-500 h-full"
                      />
                      <div
                        style={{
                          width: `${(calcResults.annualCapacityMarketRevenueMan / calcResults.annualTotalGrossRevenueMan) * 100}%`
                        }}
                        className="bg-blue-600 h-full"
                      />
                      <div
                        style={{
                          width: `${(calcResults.annualBalancingRevenueMan / calcResults.annualTotalGrossRevenueMan) * 100}%`
                        }}
                        className="bg-purple-500 h-full"
                      />
                    </>
                  )}
                </div>

                {/* 2-Col Income vs Cost Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/70 space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 pb-1 border-b border-slate-200">
                      {isEn ? 'Gross Revenue (+) / Year 1' : '年間総売上（プラス項目）'}
                    </div>
                    {systemType === 'FIP_COLOCATED' && (
                      <div className="flex justify-between">
                        <span className="text-slate-600 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-sky-500" />
                          {isEn ? 'Curtailment Recovery' : '出力制御回避売電'}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          +¥{Math.round(calcResults.annualCurtailmentRevenueMan).toLocaleString()}万
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-600 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {isEn ? 'JEPX Spot Arbitrage' : 'JEPXスポット差益'}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        +¥{Math.round(calcResults.annualArbitrageGrossMan).toLocaleString()}万
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                        {isEn ? 'Capacity Market' : '容量市場 約定金'}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        +¥{Math.round(calcResults.annualCapacityMarketRevenueMan).toLocaleString()}万
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-purple-500" />
                        {isEn ? 'Balancing Market' : '需給調整市場'}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        +¥{Math.round(calcResults.annualBalancingRevenueMan).toLocaleString()}万
                      </span>
                    </div>
                  </div>

                  <div className="bg-rose-50/40 rounded-xl p-3.5 border border-rose-200/70 space-y-1.5">
                    <div className="text-[11px] font-bold text-rose-900 pb-1 border-b border-rose-200/70">
                      {isEn ? 'Operating Costs (-) / Year 1' : '年間運営コスト（控除項目）'}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{isEn ? 'Takuso Wheeling' : '託送料金 (充電時)'}</span>
                      <span className="font-mono font-semibold text-rose-700">
                        -¥{Math.round(calcResults.year1TakusoMan).toLocaleString()}万
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        {isEn ? `Aggregator (${aggregatorFeePct}%)` : `アグリゲーター (${aggregatorFeePct}%)`}
                      </span>
                      <span className="font-mono font-semibold text-rose-700">
                        -¥{Math.round(calcResults.year1AggregatorFeeMan).toLocaleString()}万
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{isEn ? 'O&M + Denken + Lease' : 'O&M・保安・借地料'}</span>
                      <span className="font-mono font-semibold text-rose-700">
                        -¥{Math.round(calcResults.year1FixedOpexMan).toLocaleString()}万
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">{isEn ? 'Property Tax (1.4%)' : '償却資産税 (初年度)'}</span>
                      <span className="font-mono font-semibold text-rose-700">
                        -¥{Math.round(calcResults.year1PropertyTaxMan).toLocaleString()}万
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 24-Hour JEPX Price & Optimal Charge/Discharge Curve SVG */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {isEn ? '24-Hour JEPX Price Profile & Dispatch Window' : '24時間 JEPX価格推移＆最適充放電タイムゾーン'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {jepxCsvData
                        ? `Uploaded CSV Average Curve (${jepxCsvData.daysCount} days)`
                        : isEn
                        ? 'Midday low-price charge (Blue) vs Evening peak discharge (Emerald)'
                        : '昼間安値充電（青）〜夕方ピーク放電（緑）の典型的アービトラージ曲線'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] font-semibold">
                    <span className="flex items-center gap-1 text-sky-600">
                      <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" />
                      {isEn ? 'Charge' : '充電帯'}
                    </span>
                    <span className="flex items-center gap-1 text-emerald-600">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                      {isEn ? 'Discharge' : '放電帯'}
                    </span>
                  </div>
                </div>

                <div className="w-full overflow-x-auto">
                  <svg viewBox="0 0 640 190" className="w-full h-44">
                    {/* Grid lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                      const y = 155 - frac * 130;
                      return (
                        <g key={idx}>
                          <line x1="36" y1={y} x2="628" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                          <text x="30" y={y + 3} textAnchor="end" fontSize="9" fill="#64748b" fontFamily="monospace">
                            ¥{Math.round(frac * maxChartPrice)}
                          </text>
                        </g>
                      );
                    })}

                    {/* Charge / Discharge highlight zones */}
                    <rect x={36 + (10 / 24) * 592} y="25" width={(4 / 24) * 592} height="130" fill="#38bdf8" fillOpacity="0.14" />
                    <rect x={36 + (16 / 24) * 592} y="25" width={(4 / 24) * 592} height="130" fill="#10b981" fillOpacity="0.14" />

                    {/* Price Bars + Polyline */}
                    {chartCurve24.map((price, h) => {
                      const x = 36 + (h / 24) * 592 + 3;
                      const barW = 592 / 24 - 6;
                      const barH = Math.max(2, (price / maxChartPrice) * 130);
                      const isCharge = h >= 10 && h < 14;
                      const isDischarge = h >= 16 && h < 20;
                      return (
                        <g key={h}>
                          <rect
                            x={x}
                            y={155 - barH}
                            width={barW}
                            height={barH}
                            rx="3"
                            fill={isCharge ? '#0284c7' : isDischarge ? '#059669' : '#94a3b8'}
                            fillOpacity={isCharge || isDischarge ? 0.9 : 0.45}
                          />
                          {h % 2 === 0 && (
                            <text
                              x={x + barW / 2}
                              y="172"
                              textAnchor="middle"
                              fontSize="9"
                              fill="#64748b"
                              fontFamily="monospace"
                            >
                              {String(h).padStart(2, '0')}h
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 3x3 Sensitivity Matrix */}
          {activeOutputTab === 'sensitivity' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isEn ? 'IRR & Payback Sensitivity Stress-Test (Spread × CAPEX)' : '事業性ストレステスト：JEPX値差 × CAPEX 感度分析マトリクス'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isEn
                    ? 'Evaluates downside resilience if JEPX spreads compress -20% or EPC/connection costs overrun +10%.'
                    : '将来のJEPX価格差縮小（-20%）や連系・EPCコスト上振れ（+10%）に対するIRR・回収年数の耐性を一覧評価します。'}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="p-3 text-left font-bold text-slate-600">
                        {isEn ? 'JEPX Spread \\ CAPEX' : 'JEPX値差 ＼ 初期投資'}
                      </th>
                      {sensitivityMatrix.capexSteps.map((c, idx) => (
                        <th key={idx} className="p-3 text-center font-bold text-slate-800">
                          {isEn ? c.labelEn : c.labelJa}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sensitivityMatrix.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="p-3 font-bold text-slate-700 bg-slate-50/70">
                          {isEn ? row.labelEn : row.labelJa}
                        </td>
                        {row.cells.map((cell, cIdx) => {
                          const isBase = rIdx === 1 && cIdx === 1;
                          const bgClass =
                            cell.irr >= 10
                              ? 'bg-emerald-50 text-emerald-900'
                              : cell.irr >= 6
                              ? 'bg-blue-50 text-blue-900'
                              : cell.irr >= 2
                              ? 'bg-amber-50 text-amber-900'
                              : 'bg-rose-50 text-rose-900';
                          return (
                            <td
                              key={cIdx}
                              className={`p-3 text-center font-mono ${bgClass} ${
                                isBase ? 'ring-2 ring-inset ring-[#002B49]' : ''
                              }`}
                            >
                              <div className="text-base font-black">
                                {cell.irr > -9 ? `${cell.irr.toFixed(1)}%` : 'N/A'}
                              </div>
                              <div className="text-[10px] opacity-80">
                                {cell.payback <= 20 ? `${cell.payback.toFixed(1)}y` : '>20y'} |{' '}
                                {cell.net20YrOku >= 0 ? '+' : ''}
                                {cell.net20YrOku.toFixed(2)}億
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  {isEn
                    ? 'Bankability benchmark in Japan: Project finance lenders typically require Pre-tax IRR ≥ 7–8% in Base Case and positive cumulative CF even under -20% spread stress.'
                    : '金融機関（プロジェクトファイナンス）の審査目安：基準ケースで税引前IRR 7〜8%以上、かつ値差-20%ストレス時でも20年累計黒字維持が望ましいとされます。'}
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: Full 20-Year DCF Cashflow Table */}
          {activeOutputTab === 'cashflow' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {isEn ? '20-Year Project Cashflow Schedule (10k JPY)' : '20年間 事業収支キャッシュフロー表（単位：万円）'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isEn
                      ? 'Includes annual capacity degradation, Year-10 augmentation, declining-balance property tax.'
                      : '年次劣化・10年目セル増設・定率法による償却資産税逓減を反映。'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCashflowCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>CSV出力</span>
                </button>
              </div>

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full text-[11px] font-mono text-right">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                    <tr>
                      <th className="py-2 px-2 text-center">{isEn ? 'Yr' : '年'}</th>
                      <th className="py-2 px-2">{isEn ? 'SOH%' : '残存%'}</th>
                      <th className="py-2 px-2">{isEn ? 'Gross' : '総売上'}</th>
                      <th className="py-2 px-2">{isEn ? 'Takuso' : '託送'}</th>
                      <th className="py-2 px-2">{isEn ? 'Aggr.' : 'アグリ'}</th>
                      <th className="py-2 px-2">{isEn ? 'O&M+Tax' : 'O&M+税'}</th>
                      <th className="py-2 px-2">{isEn ? 'Net CF' : '単年CF'}</th>
                      <th className="py-2 px-2">{isEn ? 'Cumul. CF' : '累計CF'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {calcResults.rows.map(r => (
                      <tr
                        key={r.year}
                        className={
                          r.year === 0
                            ? 'bg-slate-50 font-bold'
                            : r.year === 10 && enableAugmentationYr10
                            ? 'bg-amber-50/60'
                            : 'hover:bg-slate-50'
                        }
                      >
                        <td className="py-1.5 px-2 text-center font-bold text-slate-700">{r.year}</td>
                        <td className="py-1.5 px-2 text-slate-500">{r.retentionPct}%</td>
                        <td className="py-1.5 px-2 text-slate-800">{Math.round(r.grossRevenueMan).toLocaleString()}</td>
                        <td className="py-1.5 px-2 text-rose-600">
                          {r.takusoCostMan > 0 ? `-${Math.round(r.takusoCostMan).toLocaleString()}` : '0'}
                        </td>
                        <td className="py-1.5 px-2 text-rose-600">
                          {r.aggregatorFeeMan > 0 ? `-${Math.round(r.aggregatorFeeMan).toLocaleString()}` : '0'}
                        </td>
                        <td className="py-1.5 px-2 text-rose-600">
                          {r.fixedOpexMan + r.propertyTaxMan + r.augmentationMan > 0
                            ? `-${Math.round(r.fixedOpexMan + r.propertyTaxMan + r.augmentationMan).toLocaleString()}`
                            : '0'}
                        </td>
                        <td
                          className={`py-1.5 px-2 font-bold ${
                            r.netCashFlowMan >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {Math.round(r.netCashFlowMan).toLocaleString()}
                        </td>
                        <td
                          className={`py-1.5 px-2 font-bold ${
                            r.cumulativeCashFlowMan >= 0 ? 'text-blue-700' : 'text-slate-600'
                          }`}
                        >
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
    </div>
  );
};
