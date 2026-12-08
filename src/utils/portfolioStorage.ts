import { APP_IMAGES } from '../components/solarAssets';

export type PortfolioCategory = 'bess' | 'hybrid' | 'ppa' | 'solar';

export interface PortfolioProject {
  id: string;
  type: PortfolioCategory;
  typeLabel: string;
  name: string;
  location: string;
  completedYear: string;
  scale: string;
  voltage: string;
  client: string;
  image: string;
  summary: string;
  challenges: string;
  solutions: string;
  results: string;
  specs: { label: string; value: string }[];
  isCustom?: boolean;
}

export const PORTFOLIO_CATEGORY_LABELS: Record<PortfolioCategory, string> = {
  bess: '系統用蓄電所',
  hybrid: 'PV＋BESS FIP併設',
  ppa: '屋根置 自家消費PPA',
  solar: '産業用太陽光'
};

export const PORTFOLIO_STORAGE_KEY = 'solnexa_portfolio_projects_v1';

export const DEFAULT_PORTFOLIO_PROJECTS: PortfolioProject[] = [
  {
    id: 'proj-fukushima-bess',
    type: 'bess',
    typeLabel: '系統用蓄電所',
    name: '福島相馬 系統用特別高圧大型蓄電所',
    location: '福島県相馬市',
    completedYear: '2025年 竣工',
    scale: '40 MW / 160 MWh',
    voltage: '特別高圧 66 kV 連系',
    client: '大手インフラファンド / 東北電力エリア',
    image: APP_IMAGES.cleanBessFacility,
    summary:
      '東北電力エリアにおける再エネ受入拡大と、長期脱炭素電源オークション（容量市場）落札に基づく4時間持続型（160MWh）大型蓄電所の基本設計・配置計画。',
    challenges:
      '冬期の降雪・凍結環境への耐候性と、敷地境界に対する消防法保有空地3mの確保、66kV特高受変電所の一体化設計。',
    solutions:
      '耐塩害・寒冷地仕様の液冷LFPコンテナ40台を採用。全域ガス自動消火設備および特高変電スキッドをプレハブ化し工期を短縮。',
    results:
      '系統連系協議・消防事前協議を円滑にクリア。需給調整市場およびJEPXアービトラージにおいて計画通りの収益性を実現。',
    specs: [
      { label: '蓄電容量', value: '40MW / 160MWh (LFP液冷 40台)' },
      { label: '連系電圧', value: '特別高圧 66kV (架空送電線直結)' },
      { label: 'PCS構成', value: '3,125kVA 双方向インバータ × 13台' },
      { label: '消防法適合', value: '保有空地3m確保、ガス消火設備' }
    ]
  },
  {
    id: 'proj-hokkaido-fip',
    type: 'hybrid',
    typeLabel: 'PV＋BESS FIP併設',
    name: '北海道十勝 FIPメガソーラー ＋ 蓄電池併設プロジェクト',
    location: '北海道十勝郡',
    completedYear: '2025年 竣工',
    scale: '太陽光 15 MWdc ＋ 蓄電池 30 MWh',
    voltage: '特別高圧 22 kV 連系',
    client: '国内総合エネルギー事業者 / 北海道電力エリア',
    image: APP_IMAGES.solarFacility,
    summary:
      '北海道電力のノンファーム型接続（出力制御前提）に対し、30MWhの蓄電池を併設して出力制御ロスを回避し、FIP売電収入を最大化する電気・配置設計。',
    challenges:
      '出力制御指令が頻発する昼間の大電力を高速で蓄電池に退避させ、インバランスペナルティを極小化すること。',
    solutions:
      '過積載150%のアレイ設計と蓄電池DC/AC結合の最適単線結線図を作成。冬季積雪・低温開放電圧（JIS C 8955）を厳密検証。',
    results:
      '年間出力制御損失率を大幅に削減。高値時間帯へのシフト放電により事業IRRを向上。',
    specs: [
      { label: '太陽光直流容量', value: '15.2 MWdc (N型TOPCon 620W)' },
      { label: '蓄電池容量', value: '30 MWh (20ftコンテナ 8台)' },
      { label: '受変電設備', value: '22kV プレハブ変電スキッド' },
      { label: '過積載比率', value: '152%' }
    ]
  },
  {
    id: 'proj-chiba-hv-bess',
    type: 'bess',
    typeLabel: '系統用蓄電所',
    name: '千葉県 高圧 2MW / 8MWh 系統用蓄電所 接続検討・詳細設計',
    location: '千葉県千葉市',
    completedYear: '2025年 設計完了',
    scale: '1.99 MW / 8.15 MWh',
    voltage: '高圧 6.6 kV 連系',
    client: '再エネ開発SPC / 東京電力PGエリア',
    image: APP_IMAGES.cleanWhiteSubstation,
    summary:
      '狭小地における高圧2MW/8MWh系統用蓄電所の公図ベース配置計画、構内1号柱・希望連系柱の引込設計、単線結線図(JEAC 9701準拠)作成。',
    challenges:
      '約800㎡の変形敷地内に20ftコンテナ4台・受変電キュービクル・消防法保有空地3mを収め、かつ東京電力PGの接続検討書類を短納期で仕上げる必要があった。',
    solutions:
      '公図を1:1実縮尺でトレースし最適角度でコンテナを配置。受電点PAS(GR付)・DGR/OVGR/RPR保護協調を網羅した単線図と消防協議図を一式納品。',
    results:
      '2週間以内に電力接続検討申請および消防署事前協議を完了し、スムーズに本設計フェーズへ移行。',
    specs: [
      { label: '出力 / 容量', value: '1,990 kW / 8,146 kWh (4時間型)' },
      { label: '連系電圧', value: '高圧 6.6kV (構内1号柱 PAS/GR)' },
      { label: '変圧器容量', value: '2,500 kVA (6.6kV / 440V)' },
      { label: '担当範囲', value: '配置図・単線結線図・消防離隔図・JEPX試算' }
    ]
  },
  {
    id: 'proj-gunma-ppa',
    type: 'ppa',
    typeLabel: '屋根置 自家消費PPA',
    name: '群馬太田 大型物流センター 屋根置き自家消費PPA',
    location: '群馬県太田市',
    completedYear: '2024年 竣工',
    scale: '2.4 MWdc (屋根置き)',
    voltage: '高圧 6.6 kV 連系',
    client: '大手物流ディベロッパー / 東京電力PGエリア',
    image: APP_IMAGES.rooftopSolarDaylight,
    summary:
      '延床面積60,000㎡の大型物流倉庫屋根を活用したオンサイトPPA。冷凍冷蔵倉庫の昼間空調ピーク電力を再エネで相殺する電気・架台設計。',
    challenges:
      '屋根防水保証を損なわない孔開けレス工法の選定と、無許可逆潮流を100%遮断する高圧保護協調（RPR整定）。',
    solutions:
      'ハゼ締めクランプ無孔工法架台と分散型100kW PCS 20台を最適配置。JIS C 3605準拠で幹線電圧降下を1.5%以下に抑制。',
    results:
      '施設の年間買電電力量の42%を自家消費化。Scope 2 CO2排出量を年間約1,380トン削減。',
    specs: [
      { label: '太陽電池容量', value: '2,420 kWdc (3,900枚)' },
      { label: 'PCS構成', value: '100kW 分散型PCS × 20台' },
      { label: '工法', value: '折板屋根ハゼ締めクランプ無孔工法' },
      { label: '年間発電量', value: '約 2,750,000 kWh' }
    ]
  },
  {
    id: 'proj-kyushu-bess',
    type: 'bess',
    typeLabel: '系統用蓄電所',
    name: '九州 25MW / 50MWh 出力制御対策 系統直結型蓄電所',
    location: '福岡県・熊本県エリア',
    completedYear: '2024年 竣工',
    scale: '25 MW / 50 MWh',
    voltage: '特別高圧 66 kV 連系',
    client: '再エネ発電事業者連合 / 九州電力送配電エリア',
    image: APP_IMAGES.bessContainer,
    summary:
      '国内で最も出力制御が頻発する九州エリアにて、昼間0.01円余剰吸収と夕方放電に特化した2時間放電型系統直結BESS。',
    challenges:
      '真夏の高温環境下での連続高Cレート充放電およびハザードマップ対応の浸水防止基礎設計。',
    solutions:
      '液冷デュアル熱マネジメントLFPコンテナと嵩上げ基礎（GL+1.2m）を採用し、保護継電器協調（87T, 51, 64OV）を完全設計。',
    results:
      '昼間安値充電・夕方高値放電で計画比118%の初年度キャッシュフローを達成。',
    specs: [
      { label: '出力 / 容量', value: '25 MW / 50 MWh (2時間放電型)' },
      { label: '連系電圧', value: '特別高圧 66 kV' },
      { label: '冷却方式', value: '液冷循環 (セル温度差≦1.8℃)' },
      { label: '系統保護', value: '87T, 51, 64OV 完全協調' }
    ]
  },
  {
    id: 'proj-ibaraki-mega',
    type: 'solar',
    typeLabel: '産業用太陽光',
    name: '茨城水戸 10MW 特高メガソーラー（過積載165%）',
    location: '茨城県水戸市郊外',
    completedYear: '2023年 竣工',
    scale: '10.5 MWdc / 6.4 MWac',
    voltage: '特別高圧 22 kV 連系',
    client: '再生可能エネルギー投資法人',
    image: APP_IMAGES.headerBanner,
    summary:
      '起伏のある造成地に対する3D日影解析と長距離自営線（2.2km）の電圧降下・短絡容量解析を含む特別高圧メガソーラー設計。',
    challenges:
      '傾斜地による段差影と、連系点までの長距離CVT幹線ケーブルによる送電損失低減。',
    solutions:
      'JIS C 3605準拠6600V CVT 150sq選定および分散型ストリングPCS構成により全系損失を3.4%に抑制。',
    results:
      '初年度発電量 13,200,000 kWh（シミュレーション比104%）を達成し安定稼働中。',
    specs: [
      { label: '直流容量', value: '10,500 kWdc' },
      { label: '交流容量', value: '6,400 kWac (過積載 164%)' },
      { label: 'ケーブル選定', value: 'JIS C 3605 6600V CVT 150sq' },
      { label: '受変電所', value: '22kV 受電設備（特高変圧器 7.5MVA）' }
    ]
  }
];

export function loadPortfolioProjects(): PortfolioProject[] {
  try {
    const raw = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (!raw) return DEFAULT_PORTFOLIO_PROJECTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return DEFAULT_PORTFOLIO_PROJECTS;
}

export function savePortfolioProjects(list: PortfolioProject[]): void {
  try {
    localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

/** Resize uploaded project photo to crisp 1000px JPEG so LocalStorage never overflows */
export async function compressProjectPhoto(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('画像読込失敗'));
    r.readAsDataURL(file);
  });
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxW = 1000;
      const scale = Math.min(1, maxW / img.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('無効な画像ファイルです'));
    img.src = dataUrl;
  });
}
