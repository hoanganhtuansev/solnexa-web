import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Phone,
  Mail,
  LayoutGrid,
  GitFork,
  TrendingUp,
  Building2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { APP_IMAGES } from '../solarAssets';
import { CorporateTab, CadToolTabId } from './CorporateHeader';
import { ScrollReveal, ScrollRevealItem } from './ScrollReveal';
import {
  CORPORATE_EASE,
  heroSlideVariants,
  heroChildVariants,
  reducedHeroSlideVariants,
  reducedHeroChildVariants
} from '../../utils/motionConfig';
import { PortfolioProject } from '../../utils/portfolioStorage';

interface CorporateHomeViewProps {
  lang?: 'JP' | 'EN';
  portfolioProjects: PortfolioProject[];
  onNavigateTab: (tab: CorporateTab, subTab?: string) => void;
  onOpenCadTool: (tab?: CadToolTabId) => void;
  onOpenContact: () => void;
  onOpenDesignQuotation: () => void;
}

export const CorporateHomeView: React.FC<CorporateHomeViewProps> = ({
  lang = 'JP',
  portfolioProjects,
  onNavigateTab,
  onOpenCadTool,
  onOpenContact,
  onOpenDesignQuotation
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHoveringHero, setIsHoveringHero] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const isEn = lang === 'EN';

  const heroSlides = [
    {
      id: 0,
      image: APP_IMAGES.solarFrontierDaylight,
      tag: '01 ｜ JAPAN SOLAR & GRID BESS ENGINEERING',
      headline: isEn
        ? 'Solar & Grid-Scale BESS\nDesign + Free Web CAD.'
        : '太陽光・系統用蓄電池の\n設計実務とWeb CADを、\nひとつの基盤で。',
      subhead: isEn
        ? 'From 6.6kV/66kV Single Line Diagrams and Fire-Code 3m Site Layouts to 9-Area JEPX ROI — try our free CAD tools or request formal engineering design.'
        : '高圧6.6kV・特別高圧66kVの配置図・単線結線図作成から電力接続検討・消防法事前協議まで。無料Web CADツールでの初期検討と正式設計・お見積りをワンストップで支援します。',
      facility: isEn
        ? 'HV 6.6kV / EHV 66kV Design & Grid Interconnection'
        : '全国9電力エリア対応 ｜ 系統用蓄電所・FIP太陽光 設計受託＆無料CAD'
    },
    {
      id: 1,
      image: APP_IMAGES.cleanBessFacility,
      tag: '02 ｜ GRID-SCALE BESS LAYOUT & FIRE CODE',
      headline: isEn
        ? 'Kouzu PDF & Satellite\nBESS Layout Studio.'
        : '公図PDF・航空写真から、\n消防離隔3m配置図を即座に。',
      subhead: isEn
        ? 'Upload Kouzu PDF with 2-point true scaling or load real coordinates, then auto-layout BESS, PCS, Cubicle, and utility poles with DXF export.'
        : '公図PDFの2点縮尺合わせやGoogleマップ座標からの航空写真読込に対応。BESS・変圧器・構内1号柱・希望連系柱のAI自動配置からAutoCAD/Jw_cad用DXF出力まで完結。',
      facility: '消防法政令19条 保有空地3m照査・DXF出力対応'
    },
    {
      id: 2,
      image: APP_IMAGES.cleanWhiteSubstation,
      tag: '03 ｜ SUBSTATION & SINGLE LINE DIAGRAM',
      headline: isEn
        ? 'JEAC 9701 Grid Application\nSingle Line Diagrams.'
        : '電力接続検討を通す、\n確かな単線結線図と技術設計。',
      subhead: isEn
        ? 'Protection relay coordination (OVR/UVR/OFR/UFR/RPR/DGR/OVGR), transformer sizing, and JIS C 3605 cable engineering.'
        : 'JEAC 9701準拠の保護継電器構成、受変電設備設計、JIS C 3605幹線設計まで。現場経験豊富なエンジニアが確かな設計図書を作成します。',
      facility: '高圧6.6kV PAS/GR・特高66kV GIS受変電設計'
    }
  ];

  useEffect(() => {
    if (isPaused || isHoveringHero) return;
    const timer = setInterval(() => {
      setCurrentSlide(prev => (prev + 1) % heroSlides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [isPaused, isHoveringHero, heroSlides.length]);

  const activeSlideData = heroSlides[currentSlide];
  const featuredWorks = portfolioProjects.slice(0, 3);

  return (
    <div className="w-full text-slate-800 bg-white">
      {/* 1. HERO SECTION */}
      <section
        className="relative min-h-[76vh] lg:min-h-[82vh] flex items-center overflow-hidden border-b border-slate-200"
        onMouseEnter={() => setIsHoveringHero(true)}
        onMouseLeave={() => setIsHoveringHero(false)}
      >
        <div className="absolute inset-0 z-0 overflow-hidden bg-slate-900">
          <AnimatePresence initial={false}>
            <motion.div
              key={currentSlide}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: shouldReduceMotion ? 0.15 : 0.8, ease: CORPORATE_EASE }}
              className="absolute inset-0 z-1"
            >
              <motion.img
                src={activeSlideData.image}
                alt={activeSlideData.headline}
                initial={{ scale: 1.0 }}
                animate={{ scale: shouldReduceMotion ? 1.0 : 1.025 }}
                transition={shouldReduceMotion ? { duration: 0.1 } : { duration: 6.2, ease: 'easeOut' }}
                className="w-full h-full object-cover object-center"
              />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-0 z-2 bg-gradient-to-r from-white/92 via-white/75 to-transparent lg:w-[62%] pointer-events-none" />
          <div className="absolute inset-0 z-2 bg-gradient-to-t from-white/60 via-transparent to-transparent pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-10 py-16 lg:py-20 w-full">
          <div className="relative min-h-[340px] max-w-2xl">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={currentSlide}
                variants={shouldReduceMotion ? reducedHeroSlideVariants : heroSlideVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="space-y-6 w-full"
              >
                <motion.div variants={shouldReduceMotion ? reducedHeroChildVariants : heroChildVariants} className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#d81a28]" />
                    <p className="text-xs font-semibold tracking-[0.22em] text-[#002B49] uppercase font-mono">
                      {activeSlideData.tag}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-600 bg-white/85 px-2.5 py-0.5 rounded-full border border-slate-200">
                    {activeSlideData.facility}
                  </span>
                </motion.div>

                <motion.h1
                  variants={shouldReduceMotion ? reducedHeroChildVariants : heroChildVariants}
                  className="text-3xl sm:text-5xl font-bold text-[#002B49] tracking-tight leading-[1.22]"
                >
                  {activeSlideData.headline.split('\n').map((line, idx) => (
                    <span key={idx} className="block">
                      {line}
                    </span>
                  ))}
                </motion.h1>

                <motion.p
                  variants={shouldReduceMotion ? reducedHeroChildVariants : heroChildVariants}
                  className="text-sm sm:text-base text-slate-700 leading-[1.85] max-w-xl"
                >
                  {activeSlideData.subhead}
                </motion.p>

                <motion.div variants={shouldReduceMotion ? reducedHeroChildVariants : heroChildVariants} className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenCadTool('haichi')}
                    className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#002B49] hover:bg-[#001D33] text-white text-xs sm:text-[13px] font-bold rounded-md transition-colors shadow-sm cursor-pointer group"
                  >
                    <LayoutGrid className="w-4 h-4 text-amber-300" />
                    <span>{isEn ? 'Launch Free CAD Studio' : '無料Web CADツールを起動'}</span>
                    <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenDesignQuotation}
                    className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#d81a28] hover:bg-[#b51420] text-white text-xs sm:text-[13px] font-bold rounded-md transition-colors shadow-sm cursor-pointer group"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{isEn ? 'Request Design Quote' : '設計のご依頼・無料見積'}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('projects')}
                    className="inline-flex items-center gap-1.5 px-5 py-3.5 bg-white/90 hover:bg-white text-[#002B49] border border-slate-300 text-xs sm:text-[13px] font-semibold rounded-md transition-colors cursor-pointer"
                  >
                    <span>{isEn ? 'View Portfolio' : '設計実績を見る'}</span>
                  </button>
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Minimal Carousel Controller */}
        <div className="absolute bottom-5 right-6 lg:right-10 z-20 flex items-center gap-2.5 bg-white/90 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-slate-200 shadow-xs">
          <div className="flex items-center gap-1.5">
            {heroSlides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setCurrentSlide(idx)}
                className={`transition-all font-mono text-[11px] cursor-pointer ${
                  idx === currentSlide ? 'w-7 h-5 bg-[#002B49] text-white font-bold rounded-full' : 'w-5 h-5 text-slate-500 hover:text-slate-900'
                }`}
              >
                0{idx + 1}
              </button>
            ))}
          </div>
          <span className="w-px h-3.5 bg-slate-300" />
          <button type="button" onClick={() => setIsPaused(p => !p)} className="p-1 text-slate-500 hover:text-[#002B49] cursor-pointer" title="再生/停止">
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setCurrentSlide(prev => (prev - 1 + heroSlides.length) % heroSlides.length)}
            className="p-1 text-slate-500 hover:text-[#002B49] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentSlide(prev => (prev + 1) % heroSlides.length)}
            className="p-1 text-slate-500 hover:text-[#002B49] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* 2. SOLNEXA FREE BESS CAD STUDIO (3 CORE LINKED TOOLS) */}
      <section id="tools" className="py-20 bg-[#f8fafc] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-semibold tracking-[0.2em] text-[#002B49] uppercase font-mono">
                01 ｜ FREE ENGINEERING WEB CAD
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#002B49] tracking-tight">
                {isEn ? '3 Linked BESS Design & Application Tools' : '実務直結の無料Web CAD・試算ツール'}
              </h2>
              <p className="text-slate-600 text-sm leading-relaxed">
                配置図・単線結線図・JEPX収支試算の3ツールが案件データを自動連動。ログイン不要・ブラウザ完結でAutoCAD/Jw_cad用DXF出力まで行えます。
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenCadTool('haichi')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#002B49] hover:bg-[#001D33] text-white text-xs font-bold rounded-md cursor-pointer shrink-0"
            >
              <span>フルスクリーンCADを開く</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <ScrollReveal variant="stagger" className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Tool 1: Haichi Mini-AutoCAD */}
            <ScrollRevealItem>
              <div
                onClick={() => onOpenCadTool('haichi')}
                className="bg-white rounded-xl border-2 border-blue-500/40 hover:border-[#002B49] p-6 transition-all cursor-pointer flex flex-col justify-between group h-full shadow-xs hover:shadow-md"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-lg bg-[#002B49] text-white flex items-center justify-center">
                      <LayoutGrid className="w-5 h-5 text-amber-300" />
                    </div>
                    <span className="text-[10px] font-bold bg-[#d81a28] text-white px-2 py-0.5 rounded">Mini-AutoCAD</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#002B49] group-hover:text-[#d81a28] transition-colors">
                    ① 配置図 Mini-CAD &amp; 消防離隔
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    公図PDFの2点縮尺合わせ・Googleマップ座標からの航空写真読込・敷地ポリゴンAI自動配置・構内1号柱/希望連系柱・右クリック作図（線/円/円弧/ハッチ/引出線）・DXF/PDF出力。
                  </p>
                </div>
                <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#002B49]">
                  <span>配置図CADを起動</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </ScrollRevealItem>

            {/* Tool 2: Tansen SLD */}
            <ScrollRevealItem delayMs={60}>
              <div
                onClick={() => onOpenCadTool('tansen')}
                className="bg-white rounded-xl border border-slate-200 hover:border-[#002B49] p-6 transition-all cursor-pointer flex flex-col justify-between group h-full shadow-xs hover:shadow-md"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                      <GitFork className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded">
                      JEAC 9701
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#002B49] group-hover:text-[#d81a28] transition-colors">
                    ② 電力申請 単線結線図 (SLD)
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    高圧6.6kV (PAS/GR)・特高66kV (GIS/VCB)の接続検討用単線図を自動生成。変圧器推奨容量、保護継電器(OVR/UVR/DGR/OVGR/RPR)連動、DXF/SVG/PDF出力。
                  </p>
                </div>
                <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#002B49]">
                  <span>単線結線図を起動</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </ScrollRevealItem>

            {/* Tool 3: JEPX ROI */}
            <ScrollRevealItem delayMs={120}>
              <div
                onClick={() => onOpenCadTool('roi')}
                className="bg-white rounded-xl border border-emerald-200 hover:border-emerald-600 p-6 transition-all cursor-pointer flex flex-col justify-between group h-full shadow-xs hover:shadow-md"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                      <TrendingUp className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded">
                      全国9エリア
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#002B49] group-hover:text-[#d81a28] transition-colors">
                    ③ BESS収支・JEPX 30分値試算
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    全国9電力エリア対応。JEPX公式30分スポットCSV読込バックテスト、2026年連系保証金(10%)・補助金・託送料金・3×3感度分析・20年DCF＆Excel CSV出力。
                  </p>
                </div>
                <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#002B49]">
                  <span>収支試算を起動</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </ScrollRevealItem>
          </ScrollReveal>
        </div>
      </section>

      {/* 3. WORKS / TRACK RECORD (Dynamically synced with Portfolio Projects!) */}
      <section id="works" className="py-20 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-semibold tracking-[0.2em] text-[#002B49] uppercase font-mono">
                02 ｜ DESIGN &amp; PROJECT PORTFOLIO
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#002B49] tracking-tight">
                設計・導入実績（ポートフォリオ）
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                高圧・特別高圧の系統用蓄電所および太陽光発電所の設計実績。同様案件の図面作成・接続検討支援も承ります。
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigateTab('projects');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#002B49] hover:text-[#d81a28] transition-colors cursor-pointer group shrink-0"
            >
              <span>すべての実績を見る・登録する ({portfolioProjects.length}件)</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          <ScrollReveal variant="stagger" className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {featuredWorks.map((proj, idx) => (
              <ScrollRevealItem key={proj.id} delayMs={idx * 60}>
                <div
                  onClick={() => {
                    onNavigateTab('projects');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="group cursor-pointer space-y-3.5"
                >
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-16/10 relative">
                    <img
                      src={proj.image}
                      alt={proj.name}
                      className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#002B49]/90 text-amber-300 text-[10px] font-bold">
                      {proj.typeLabel}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 font-mono flex items-center justify-between">
                      <span>{proj.voltage}</span>
                      <span className="font-bold text-slate-700">{proj.scale}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#002B49] group-hover:text-[#d81a28] transition-colors">
                      {proj.name}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{proj.summary}</p>
                  </div>
                </div>
              </ScrollRevealItem>
            ))}
          </ScrollReveal>
        </div>
      </section>

      {/* 4. SERVICES / DESIGN SCOPE (Compact 3-Column Overview) */}
      <section id="business" className="py-20 bg-[#f8fafc] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-semibold tracking-[0.2em] text-[#002B49] uppercase font-mono">
                03 ｜ ENGINEERING SERVICES
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-[#002B49] tracking-tight">
                受託設計・申請サポート領域
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                onNavigateTab('solutions');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#002B49] hover:text-[#d81a28] cursor-pointer"
            >
              <span>サービス詳細を見る</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                num: '01 DESIGN',
                img: APP_IMAGES.cleanWhiteSubstation,
                title: '高圧・特高 電気基本設計＆単線図',
                desc: '電力系統接続検討用の単線結線図(SLD)、受変電キュービクル選定、JIS C 3605ケーブル許容電流・電圧降下計算書を作成します。'
              },
              {
                num: '02 SITE & FIRE CODE',
                img: APP_IMAGES.cleanBessFacility,
                title: '公図配置図・消防法3m協議図面',
                desc: '公図・測量図に基づく実縮尺レイアウト、構内1号柱・希望連系柱計画、消防法政令19条保有空地3m・防火壁緩和の協議資料を作成します。'
              },
              {
                num: '03 SIMULATION',
                img: APP_IMAGES.smartEmsDaylight,
                title: '発電量PR・BESS収益20年解析',
                desc: 'JEPXスポット市場バックテスト、出力制御回避効果、FIP＋蓄電池併設の20年キャッシュフロー試算レポートをご提供します。'
              }
            ].map(svc => (
              <div key={svc.num} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs flex flex-col">
                <div className="aspect-16/10 bg-slate-100 overflow-hidden">
                  <img src={svc.img} alt={svc.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-5 space-y-2 flex-1">
                  <span className="text-[11px] font-mono font-bold text-slate-400">{svc.num}</span>
                  <h3 className="text-base font-bold text-[#002B49]">{svc.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{svc.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. COMPANY SUMMARY */}
      <section id="company" className="py-18 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="text-xs font-semibold tracking-[0.2em] text-[#002B49] uppercase font-mono">
                04 ｜ ABOUT SOLNEXA
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#002B49] tracking-tight leading-snug">
                現場を知る電気設計エンジニアが、スピードと精度で応える。
              </h2>
              <p className="text-slate-600 text-sm leading-[1.85] max-w-2xl">
                SOLNEXAは、東京都を拠点に日本全国の太陽光発電および系統用蓄電池（BESS）の設計・電力系統連系協議支援・実務Web CADツール開発を行っています。1案件ごとのスポット図面作成から継続的な開発パートナーシップまで柔軟に対応します。
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateTab('company');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-[#002B49] text-xs font-bold rounded-md cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-slate-500" />
                  <span>会社概要を見る</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigateTab('knowledge');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-md cursor-pointer"
                >
                  <span>技術ナレッジ・法令基準</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative rounded-xl overflow-hidden border border-slate-200 aspect-16/10 bg-slate-100">
                <img src={APP_IMAGES.headerBanner} alt="SOLNEXA Engineering" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#002B49]/90 via-transparent to-transparent flex flex-col justify-end p-5 text-white">
                  <p className="text-xs font-mono text-amber-300 font-bold">SOLNEXA TOKYO</p>
                  <p className="text-xs text-slate-200 mt-0.5">東京都荒川区荒川5-6-7 302号 ｜ TEL: 070-8982-1052</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. CONTACT & DESIGN QUOTATION CTA */}
      <section id="contact" className="py-20 bg-[#002B49] text-white">
        <div className="max-w-4xl mx-auto px-6 text-center space-y-6">
          <span className="text-xs font-semibold tracking-[0.25em] text-amber-300 uppercase font-mono">
            CONTACT &amp; DESIGN QUOTATION
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold !text-white tracking-tight leading-tight">
            設計のご依頼・概算お見積りはこちら。
          </h2>
          <p className="text-slate-200 text-sm leading-relaxed max-w-2xl mx-auto">
            配置図・単線結線図(DXF/PDF)の作成、消防事前協議、電力会社への接続検討申請サポートまで、まずはお気軽にご相談ください。
          </p>
          <div className="pt-2 flex flex-wrap justify-center items-center gap-3.5">
            <button
              type="button"
              onClick={onOpenDesignQuotation}
              className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#d81a28] hover:bg-[#b91522] text-white text-xs sm:text-sm font-bold rounded-md shadow-md cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>無料 設計見積シミュレーター</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenContact}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-white text-[#002B49] hover:bg-slate-100 text-xs sm:text-sm font-bold rounded-md cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>お問い合わせフォーム</span>
            </button>

            <a
              href="tel:07089821052"
              className="inline-flex items-center gap-2 px-5 py-3.5 bg-white/10 hover:bg-white/15 text-white border border-white/25 text-xs sm:text-sm font-mono rounded-md"
            >
              <Phone className="w-4 h-4 text-amber-300" />
              <span>070-8982-1052</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
