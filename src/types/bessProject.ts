import { HaichiCadDocument } from './cadTypes';

export type EpcoAreaId =
  | 'hokkaido'
  | 'tohoku'
  | 'tokyo'
  | 'chubu'
  | 'hokuriku'
  | 'kansai'
  | 'chugoku'
  | 'shikoku'
  | 'kyushu';

export interface EpcoInfo {
  id: EpcoAreaId;
  ja: string;
  en: string;
  jepxColHints: string[];
  curtailmentRatePct: number;
  defaultChargeYen: number;
  defaultDischargeYen: number;
  takusoYenPerKwh: number;
  solarYield: number;
  noteJa: string;
  noteEn: string;
}

export const EPCO_AREAS: Record<EpcoAreaId, EpcoInfo> = {
  hokkaido: {
    id: 'hokkaido',
    ja: '北海道電力NW',
    en: 'Hokkaido EPCO',
    jepxColHints: ['北海道', 'hokkaido'],
    curtailmentRatePct: 11.8,
    defaultChargeYen: 6.0,
    defaultDischargeYen: 27.5,
    takusoYenPerKwh: 3.2,
    solarYield: 1150,
    noteJa: '冬季暖房ピークによる値差大。寒冷地仕様・チラー凍結対策が必須。',
    noteEn: 'Wide winter evening spreads. Cold-climate thermal management required.'
  },
  tohoku: {
    id: 'tohoku',
    ja: '東北電力NW',
    en: 'Tohoku EPCO',
    jepxColHints: ['東北', 'tohoku'],
    curtailmentRatePct: 12.5,
    defaultChargeYen: 5.6,
    defaultDischargeYen: 25.4,
    takusoYenPerKwh: 2.9,
    solarYield: 1180,
    noteJa: '出力制御率拡大中。冬季夕方高値狙いのアービトラージが有効。',
    noteEn: 'Rising curtailment and strong winter evening JEPX peaks.'
  },
  tokyo: {
    id: 'tokyo',
    ja: '東京電力PG',
    en: 'TEPCO PG',
    jepxColHints: ['東京', 'tokyo'],
    curtailmentRatePct: 2.1,
    defaultChargeYen: 7.7,
    defaultDischargeYen: 26.5,
    takusoYenPerKwh: 2.6,
    solarYield: 1200,
    noteJa: '国内最大需要地。3市場スタッキング＋東京都独自補助金が強力。',
    noteEn: 'Largest demand zone. Strong 3-market stacking + Tokyo subsidies.'
  },
  chubu: {
    id: 'chubu',
    ja: '中部電力PG',
    en: 'Chubu EPCO',
    jepxColHints: ['中部', 'chubu'],
    curtailmentRatePct: 5.8,
    defaultChargeYen: 6.6,
    defaultDischargeYen: 23.1,
    takusoYenPerKwh: 2.5,
    solarYield: 1220,
    noteJa: '土日昼間安値充電＋夕方放電が中心（2026年接続検討上限数ルール注意）。',
    noteEn: 'Weekend low-price charge + evening discharge (note 2026 study cap).'
  },
  hokuriku: {
    id: 'hokuriku',
    ja: '北陸電力送配電',
    en: 'Hokuriku EPCO',
    jepxColHints: ['北陸', 'hokuriku'],
    curtailmentRatePct: 7.4,
    defaultChargeYen: 6.7,
    defaultDischargeYen: 22.9,
    takusoYenPerKwh: 2.8,
    solarYield: 1120,
    noteJa: '冬季積雪・系統空き容量確認が重要。春秋の余剰吸収＋調整力市場併用。',
    noteEn: 'Verify snow load and substation capacity. Combine spring/autumn arbitrage.'
  },
  kansai: {
    id: 'kansai',
    ja: '関西電力送配電',
    en: 'Kansai T&D',
    jepxColHints: ['関西', 'kansai'],
    curtailmentRatePct: 4.2,
    defaultChargeYen: 6.4,
    defaultDischargeYen: 22.8,
    takusoYenPerKwh: 2.4,
    solarYield: 1210,
    noteJa: '託送料金が比較的低く、高圧系統用蓄電所の計画が増加中。',
    noteEn: 'Relatively low wheeling fees; growing HV standalone BESS pipeline.'
  },
  chugoku: {
    id: 'chugoku',
    ja: '中国電力NW',
    en: 'Chugoku EPCO',
    jepxColHints: ['中国', 'chugoku'],
    curtailmentRatePct: 10.4,
    defaultChargeYen: 5.8,
    defaultDischargeYen: 23.9,
    takusoYenPerKwh: 2.8,
    solarYield: 1250,
    noteJa: '瀬戸内メガソーラー集積。昼間0.01円余剰吸収と夕方需要が好相性。',
    noteEn: 'High solar penetration with frequent midday ¥0.01 opportunities.'
  },
  shikoku: {
    id: 'shikoku',
    ja: '四国電力送配電',
    en: 'Shikoku EPCO',
    jepxColHints: ['四国', 'shikoku'],
    curtailmentRatePct: 14.1,
    defaultChargeYen: 5.6,
    defaultDischargeYen: 24.2,
    takusoYenPerKwh: 2.9,
    solarYield: 1260,
    noteJa: '春季の出力制御頻発。FIP蓄電池併設の回避効果が極めて大きい。',
    noteEn: 'Frequent spring curtailment; strong FIP co-located storage economics.'
  },
  kyushu: {
    id: 'kyushu',
    ja: '九州電力送配電',
    en: 'Kyushu EPCO',
    jepxColHints: ['九州', 'kyushu'],
    curtailmentRatePct: 18.2,
    defaultChargeYen: 4.0,
    defaultDischargeYen: 26.8,
    takusoYenPerKwh: 2.7,
    solarYield: 1280,
    noteJa: '国内最大の出力制御エリア。昼間0.01円〜夕方高値で値差が最大級。',
    noteEn: 'Highest curtailment in Japan; widest midday-to-evening spreads.'
  }
};

export type ContainerKind = 'ft20' | 'ft40' | 'cubicle';

export const CONTAINER_SPECS: Record<
  ContainerKind,
  { labelJa: string; labelEn: string; w: number; d: number; kwhEach: number }
> = {
  ft20: { labelJa: '20ft コンテナ (6.06×2.44m / 約2.0MWh)', labelEn: '20ft Container (6.06×2.44m / ~2MWh)', w: 6.06, d: 2.44, kwhEach: 2036 },
  ft40: { labelJa: '40ft コンテナ (12.19×2.44m / 約5.0MWh)', labelEn: '40ft Container (12.19×2.44m / ~5MWh)', w: 12.19, d: 2.44, kwhEach: 5000 },
  cubicle: { labelJa: '屋外キャビネット (2.50×1.80m / 500kWh)', labelEn: 'Outdoor Cabinet (2.50×1.80m / 500kWh)', w: 2.5, d: 1.8, kwhEach: 500 }
};

export type PlacedItemKind = 'bess' | 'pcs' | 'cubicle' | 'pole';

export interface PlacedItem {
  id: string;
  kind: PlacedItemKind;
  label: string;
  x: number; // meters from site left edge
  y: number; // meters from site top edge
  w: number; // width in meters
  d: number; // depth in meters
  rotated?: boolean;
}

export interface BessProjectState {
  id: string;
  updatedAt: number;
  // Shared Project Info
  projectName: string;
  siteAddress: string;
  applicantName: string;
  epcoArea: EpcoAreaId;
  voltageClass: 'HV_6600' | 'EHV_66000';
  systemMode: 'STANDALONE_BESS' | 'FIP_COLOCATED';

  // Core Equipment Capacity (synced across all 3 tabs!)
  pcsTotalKw: number;
  pcsUnits: number;
  bessTotalKwh: number;
  pvDcKw: number;

  // Haichi (Tab 1)
  siteWidthM: number;
  siteDepthM: number;
  containerKind: ContainerKind;
  containerCount: number;
  containerRows: 1 | 2;
  boundarySetbackM: number;
  interContainerGapM: number;
  hasFirewall: boolean;
  separatePcsSkid: boolean;
  gateWidthM: number;
  showFence: boolean;
  items: PlacedItem[];
  cadDoc?: HaichiCadDocument;

  // Tansen / SLD (Tab 2)
  incomingType: 'PAS_GR' | 'UGS' | 'GIS_VCB';
  secondaryVoltageV: number;
  trKvaOverride: number | null;
  trImpedancePct: number;
  trVectorGroup: 'Δ-Y' | 'Y-Δ' | 'Δ-Δ';
  relays: {
    OVR: boolean;
    UVR: boolean;
    OFR: boolean;
    UFR: boolean;
    RPR: boolean;
    DGR: boolean;
    OVGR: boolean;
    OCR: boolean;
    ISLANDING: boolean;
  };
}

export function buildAutoLayoutItems(params: {
  siteWidthM: number;
  siteDepthM: number;
  containerKind: ContainerKind;
  containerCount: number;
  containerRows: 1 | 2;
  boundarySetbackM: number;
  interContainerGapM: number;
  separatePcsSkid: boolean;
  pcsTotalKw: number;
  trKva: number;
}): PlacedItem[] {
  const spec = CONTAINER_SPECS[params.containerKind];
  const cols = Math.ceil(params.containerCount / params.containerRows);
  const blockW = cols * spec.w + Math.max(0, cols - 1) * params.interContainerGapM;
  const blockD = params.containerRows * spec.d + Math.max(0, params.containerRows - 1) * params.interContainerGapM;

  const startX = Number(Math.max(params.boundarySetbackM, (params.siteWidthM - blockW) / 2).toFixed(2));
  const startY = Number(params.boundarySetbackM.toFixed(2));

  const items: PlacedItem[] = [];
  for (let i = 0; i < params.containerCount; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    items.push({
      id: `bess-${i + 1}`,
      kind: 'bess',
      label: `BESS-${i + 1}`,
      x: Number((startX + c * (spec.w + params.interContainerGapM)).toFixed(2)),
      y: Number((startY + r * (spec.d + params.interContainerGapM)).toFixed(2)),
      w: spec.w,
      d: spec.d
    });
  }

  const auxY = Number(Math.min(params.siteDepthM - 4.0, startY + blockD + 3.5).toFixed(2));
  const cubW = 4.2;
  const cubD = 2.5;
  const cubX = Number(Math.max(params.boundarySetbackM, params.siteWidthM - params.boundarySetbackM - cubW - 1.5).toFixed(2));

  if (params.separatePcsSkid) {
    const pcsW = 3.6;
    const pcsD = 2.2;
    items.push({
      id: 'pcs-1',
      kind: 'pcs',
      label: `PCS (${params.pcsTotalKw}kW)`,
      x: Number(Math.max(params.boundarySetbackM, cubX - pcsW - 2.0).toFixed(2)),
      y: auxY,
      w: pcsW,
      d: pcsD
    });
  }

  items.push({
    id: 'cubicle-1',
    kind: 'cubicle',
    label: `受変電キュービクル`,
    x: cubX,
    y: auxY,
    w: cubW,
    d: cubD
  });

  items.push({
    id: 'pole-1',
    kind: 'pole',
    label: '引込柱(PAS)',
    x: Number(Math.min(params.siteWidthM - 1.2, cubX + cubW + 0.8).toFixed(2)),
    y: Number((params.siteDepthM - 1.2).toFixed(2)),
    w: 1.0,
    d: 1.0
  });

  return items;
}

export const STANDARD_TR_KVA = [
  300, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 30000
];

export function recommendTrKva(pcsTotalKw: number, pvDcKw: number, mode: 'STANDALONE_BESS' | 'FIP_COLOCATED'): number {
  const activeKw = mode === 'FIP_COLOCATED' ? Math.max(pcsTotalKw, pvDcKw * 0.8) : pcsTotalKw;
  const minKva = (activeKw / 0.95) * 1.1;
  return STANDARD_TR_KVA.find(v => v >= minKva) || 20000;
}

export function createPresetProject(preset: 'hv_2mw' | 'ehv_10mw' | 'fip_kyushu'): BessProjectState {
  if (preset === 'ehv_10mw') {
    const trKva = recommendTrKva(10000, 0, 'STANDALONE_BESS');
    return {
      id: `proj-${Date.now()}`,
      updatedAt: Date.now(),
      projectName: '東北エリア 特高66kV 10MW/40MWh 系統用蓄電所',
      siteAddress: '宮城県仙台市〇〇区〇〇番地',
      applicantName: 'SOLNEXA 設計作成',
      epcoArea: 'tohoku',
      voltageClass: 'EHV_66000',
      systemMode: 'STANDALONE_BESS',
      pcsTotalKw: 10000,
      pcsUnits: 4,
      bessTotalKwh: 40000,
      pvDcKw: 0,
      siteWidthM: 68,
      siteDepthM: 32,
      containerKind: 'ft40',
      containerCount: 8,
      containerRows: 2,
      boundarySetbackM: 3.0,
      interContainerGapM: 3.0,
      hasFirewall: false,
      separatePcsSkid: true,
      gateWidthM: 7.0,
      showFence: true,
      items: buildAutoLayoutItems({
        siteWidthM: 68,
        siteDepthM: 32,
        containerKind: 'ft40',
        containerCount: 8,
        containerRows: 2,
        boundarySetbackM: 3.0,
        interContainerGapM: 3.0,
        separatePcsSkid: true,
        pcsTotalKw: 10000,
        trKva
      }),
      incomingType: 'GIS_VCB',
      secondaryVoltageV: 690,
      trKvaOverride: null,
      trImpedancePct: 7.5,
      trVectorGroup: 'Δ-Y',
      relays: { OVR: true, UVR: true, OFR: true, UFR: true, RPR: true, DGR: true, OVGR: true, OCR: true, ISLANDING: true }
    };
  }

  if (preset === 'fip_kyushu') {
    const trKva = recommendTrKva(1990, 2500, 'FIP_COLOCATED');
    return {
      id: `proj-${Date.now()}`,
      updatedAt: Date.now(),
      projectName: '九州エリア FIP太陽光2.5MW + 蓄電池8MWh 併設',
      siteAddress: '熊本県〇〇市〇〇番地',
      applicantName: 'SOLNEXA 設計作成',
      epcoArea: 'kyushu',
      voltageClass: 'HV_6600',
      systemMode: 'FIP_COLOCATED',
      pcsTotalKw: 1990,
      pcsUnits: 4,
      bessTotalKwh: 8146,
      pvDcKw: 2500,
      siteWidthM: 28,
      siteDepthM: 24,
      containerKind: 'ft20',
      containerCount: 4,
      containerRows: 2,
      boundarySetbackM: 3.0,
      interContainerGapM: 3.0,
      hasFirewall: false,
      separatePcsSkid: true,
      gateWidthM: 6.0,
      showFence: true,
      items: buildAutoLayoutItems({
        siteWidthM: 28,
        siteDepthM: 24,
        containerKind: 'ft20',
        containerCount: 4,
        containerRows: 2,
        boundarySetbackM: 3.0,
        interContainerGapM: 3.0,
        separatePcsSkid: true,
        pcsTotalKw: 1990,
        trKva
      }),
      incomingType: 'PAS_GR',
      secondaryVoltageV: 440,
      trKvaOverride: null,
      trImpedancePct: 6.0,
      trVectorGroup: 'Δ-Y',
      relays: { OVR: true, UVR: true, OFR: true, UFR: true, RPR: true, DGR: true, OVGR: true, OCR: true, ISLANDING: true }
    };
  }

  // Default: Japan #1 popular High-Voltage 2MW / 8MWh Standalone BESS
  const trKva = recommendTrKva(1990, 0, 'STANDALONE_BESS');
  return {
    id: `proj-default-hv2mw`,
    updatedAt: Date.now(),
    projectName: '千葉市 高圧2MW/8MWh 系統用蓄電所 接続検討',
    siteAddress: '千葉県千葉市若葉区〇〇番地',
    applicantName: 'SOLNEXA 設計作成',
    epcoArea: 'tokyo',
    voltageClass: 'HV_6600',
    systemMode: 'STANDALONE_BESS',
    pcsTotalKw: 1990,
    pcsUnits: 4,
    bessTotalKwh: 8146,
    pvDcKw: 0,
    siteWidthM: 40,
    siteDepthM: 20,
    containerKind: 'ft20',
    containerCount: 4,
    containerRows: 1,
    boundarySetbackM: 3.0,
    interContainerGapM: 3.0,
    hasFirewall: false,
    separatePcsSkid: true,
    gateWidthM: 6.0,
    showFence: true,
    items: buildAutoLayoutItems({
      siteWidthM: 40,
      siteDepthM: 20,
      containerKind: 'ft20',
      containerCount: 4,
      containerRows: 1,
      boundarySetbackM: 3.0,
      interContainerGapM: 3.0,
      separatePcsSkid: true,
      pcsTotalKw: 1990,
      trKva
    }),
    incomingType: 'PAS_GR',
    secondaryVoltageV: 440,
    trKvaOverride: null,
    trImpedancePct: 6.0,
    trVectorGroup: 'Δ-Y',
    relays: { OVR: true, UVR: true, OFR: true, UFR: true, RPR: true, DGR: true, OVGR: true, OCR: true, ISLANDING: true }
  };
}
