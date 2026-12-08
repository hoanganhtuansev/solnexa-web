import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  X,
  ArrowUpRight,
  ChevronRight,
  ArrowRight,
  LayoutGrid,
  GitFork,
  TrendingUp,
  Mail
} from 'lucide-react';
import { motion, AnimatePresence, useScroll, useTransform, useSpring, useReducedMotion } from 'motion/react';
import { SolnexaLogo } from './SolnexaLogo';
import { APP_IMAGES } from '../solarAssets';
import {
  megaMenuPanelVariants,
  megaMenuItemVariants,
  reducedMegaMenuPanelVariants,
  staggerContainer
} from '../../utils/motionConfig';

export type CorporateTab =
  | 'home'
  | 'solutions'
  | 'knowledge'
  | 'products'
  | 'projects'
  | 'news'
  | 'ai-advisor'
  | 'company';

export type CadToolTabId = 'haichi' | 'tansen' | 'roi';

interface CorporateHeaderProps {
  currentTab: CorporateTab | 'tools-workspace';
  lang?: 'JP' | 'EN';
  onChangeLang?: (lang: 'JP' | 'EN') => void;
  onNavigateTab: (tab: CorporateTab, subTab?: string) => void;
  onOpenCadTool: (tab?: CadToolTabId) => void;
  onOpenContact: () => void;
  onOpenDesignQuotation: () => void;
}

export const CorporateHeader: React.FC<CorporateHeaderProps> = ({
  currentTab,
  lang = 'JP',
  onChangeLang,
  onNavigateTab,
  onOpenCadTool,
  onOpenContact,
  onOpenDesignQuotation
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const openTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const isEn = lang === 'EN';

  const { scrollY } = useScroll();
  const rawProgress = useTransform(scrollY, [0, 80], [0, 1]);
  const smoothProgress = useSpring(rawProgress, { stiffness: 280, damping: 32, mass: 0.6 });

  const headerBg = useTransform(smoothProgress, [0, 1], ['rgba(255,255,255,1)', 'rgba(255,255,255,0.96)']);
  const headerShadow = useTransform(smoothProgress, [0, 1], ['0 1px 2px rgba(0,0,0,0.02)', '0 4px 20px -2px rgba(0,43,73,0.08)']);
  const logoScale = useTransform(smoothProgress, [0, 1], [1, 0.93]);

  const handleMouseEnter = (itemId: string) => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    if (openTimeoutRef.current) clearTimeout(openTimeoutRef.current);
    openTimeoutRef.current = setTimeout(() => setActiveDropdown(itemId), activeDropdown ? 40 : 60);
  };

  const handleMouseLeave = () => {
    if (openTimeoutRef.current) clearTimeout(openTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(() => setActiveDropdown(null), 200);
  };

  useEffect(() => {
    return () => {
      if (openTimeoutRef.current) clearTimeout(openTimeoutRef.current);
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  const navMenuItems: { id: string; label: string; hasPopup: boolean; isTools?: boolean }[] = isEn
    ? [
        { id: 'solutions', label: 'Services', hasPopup: true },
        { id: 'projects', label: 'Portfolio', hasPopup: false },
        { id: 'knowledge', label: 'Tech Notes', hasPopup: false },
        { id: 'tools', label: 'BESS CAD Tools', hasPopup: true, isTools: true },
        { id: 'company', label: 'Company', hasPopup: false }
      ]
    : [
        { id: 'solutions', label: '設計サービス', hasPopup: true },
        { id: 'projects', label: '設計・施工実績', hasPopup: false },
        { id: 'knowledge', label: '技術ナレッジ', hasPopup: false },
        { id: 'tools', label: '無料CAD・試算ツール', hasPopup: true, isTools: true },
        { id: 'company', label: '会社概要', hasPopup: false }
      ];

  const handleNavClick = (id: string) => {
    setIsMobileMenuOpen(false);
    setActiveDropdown(null);
    if (id === 'tools') {
      onOpenCadTool('haichi');
      return;
    }
    onNavigateTab(id as CorporateTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <motion.header
      style={shouldReduceMotion ? undefined : { backgroundColor: headerBg, boxShadow: headerShadow }}
      className="sticky top-0 z-50 bg-white font-sans backdrop-blur-md border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 flex items-center justify-between py-2.5 sm:py-3">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => {
            onNavigateTab('home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center text-left cursor-pointer shrink-0 mr-4"
          title="SOLNEXA - 太陽光・系統用蓄電池 設計＆Web CAD"
        >
          <motion.div style={shouldReduceMotion ? undefined : { scale: logoScale }} className="origin-left h-[36px] sm:h-[40px] flex items-center">
            <SolnexaLogo size="corporate-header" variant="horizontal" showSlogan={false} />
          </motion.div>
        </button>

        {/* Desktop Nav + Clean CTAs */}
        <div className="hidden lg:flex items-center gap-3 xl:gap-5 flex-1 justify-end">
          <nav className="flex items-center gap-2 xl:gap-4">
            {navMenuItems.map(item => {
              const isActive = currentTab === item.id;
              const isHovered = activeDropdown === item.id;
              return (
                <div
                  key={item.id}
                  className="relative py-1"
                  onMouseEnter={() => (item.hasPopup ? handleMouseEnter(item.id) : setActiveDropdown(null))}
                  onMouseLeave={item.hasPopup ? handleMouseLeave : undefined}
                >
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`text-xs xl:text-[13.5px] font-semibold tracking-tight transition-colors flex items-center gap-1.5 cursor-pointer py-1.5 px-1.5 relative whitespace-nowrap ${
                      isActive || isHovered ? 'text-[#002B49]' : 'text-slate-700 hover:text-[#002B49]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.isTools && (
                      <span className="text-[9px] font-mono font-bold bg-[#002B49] text-amber-300 px-1.5 py-0.5 rounded-xs leading-none">
                        CAD
                      </span>
                    )}
                    <span
                      className={`absolute bottom-0 left-0 h-[2px] bg-[#d81a28] transition-all duration-200 ${
                        isActive || isHovered ? 'w-full' : 'w-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </nav>

          {/* Language + Inquiry + Free Design Quote */}
          <div className="flex items-center gap-2 pl-3 border-l border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => onChangeLang?.(lang === 'JP' ? 'EN' : 'JP')}
              className="px-2 py-1 text-[11px] font-mono text-slate-500 hover:text-[#002B49] cursor-pointer"
              title="Switch JP / EN"
            >
              <span className={lang === 'JP' ? 'font-bold text-[#002B49]' : 'text-slate-400'}>JP</span>
              <span className="mx-0.5 text-slate-300">/</span>
              <span className={lang === 'EN' ? 'font-bold text-[#002B49]' : 'text-slate-400'}>EN</span>
            </button>

            <button
              type="button"
              onClick={onOpenContact}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#002B49] px-2 py-1.5 cursor-pointer whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>{isEn ? 'Contact' : 'お問い合わせ'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenDesignQuotation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#d81a28] hover:bg-[#b91522] text-white text-xs font-bold rounded-md transition-all shadow-xs cursor-pointer whitespace-nowrap group"
            >
              <span className="text-amber-200 text-[10px] font-normal">{isEn ? 'FREE' : '無料'}</span>
              <span>{isEn ? 'Design Quote' : '設計見積依頼'}</span>
              <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* Mobile Actions */}
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => onOpenCadTool('haichi')}
            className="px-2.5 py-1.5 bg-[#002B49] text-white text-[11px] font-bold rounded cursor-pointer"
          >
            CADツール
          </button>
          <button
            type="button"
            onClick={onOpenDesignQuotation}
            className="px-2.5 py-1.5 bg-[#d81a28] text-white text-[11px] font-bold rounded cursor-pointer"
          >
            設計見積
          </button>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(v => !v)}
            className="p-2 text-slate-700 hover:text-[#002B49] cursor-pointer"
            aria-label="メニュー"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* CLEAN MEGA MENU PANEL (ONLY Services & 3 Core CAD Tools) */}
      <AnimatePresence>
        {activeDropdown && (
          <motion.div
            key="mega-menu"
            variants={shouldReduceMotion ? reducedMegaMenuPanelVariants : megaMenuPanelVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onMouseEnter={() => handleMouseEnter(activeDropdown)}
            onMouseLeave={handleMouseLeave}
            className="absolute top-full left-0 w-full bg-white/98 backdrop-blur-md border-b border-slate-200 shadow-xl z-50"
          >
            <div className="max-w-7xl mx-auto px-6 lg:px-10 py-7">
              <motion.div
                key={activeDropdown}
                variants={shouldReduceMotion ? undefined : staggerContainer(0.04, 0.01)}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                {activeDropdown === 'solutions' && (
                  <div>
                    <div className="flex items-center justify-between pb-3 mb-5 border-b border-slate-100">
                      <span className="text-xs font-bold tracking-widest text-[#002B49] uppercase font-mono">
                        SOLNEXA DESIGN SERVICES ｜ 太陽光・系統用蓄電池 設計業務
                      </span>
                      <button
                        type="button"
                        onClick={() => handleNavClick('solutions')}
                        className="text-xs font-semibold text-[#002B49] hover:text-[#d81a28] flex items-center gap-1 cursor-pointer"
                      >
                        <span>設計サービス詳細</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      {[
                        {
                          img: APP_IMAGES.cleanWhiteSubstation,
                          tag: '01 電気・受変電設計',
                          title: '高圧6.6kV / 特高66kV 単線結線図・保護協調',
                          desc: '接続検討・契約申込に必要な単線結線図、受変電計画、JIS C 3605幹線設計を一式作成。'
                        },
                        {
                          img: APP_IMAGES.cleanBessFacility,
                          tag: '02 配置図・消防協議',
                          title: '公図ベース機器配置図・消防保有空地3m検討',
                          desc: '公図・測量図への実縮尺配置、構内1号柱・希望連系柱計画、消防署事前協議資料を作成。'
                        },
                        {
                          img: APP_IMAGES.smartEmsDaylight,
                          tag: '03 収支・FIP/JEPX解析',
                          title: '全国9電力エリア JEPX・BESS 20年収支評価',
                          desc: '投資家・金融機関向けのJEPX30分値バックテスト、発電量PR・出力制御回避シミュレーション。'
                        }
                      ].map(card => (
                        <motion.div
                          key={card.tag}
                          variants={megaMenuItemVariants}
                          onClick={() => handleNavClick('solutions')}
                          className="group cursor-pointer space-y-2.5 p-3 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-all"
                        >
                          <div className="rounded-lg overflow-hidden border border-slate-200 aspect-16/9 bg-slate-100">
                            <img src={card.img} alt={card.title} className="w-full h-full object-cover" />
                          </div>
                          <div className="text-[11px] font-mono font-bold text-[#002B49]">{card.tag}</div>
                          <h4 className="text-sm font-bold text-slate-900 group-hover:text-[#d81a28]">{card.title}</h4>
                          <p className="text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}

                {activeDropdown === 'tools' && (
                  <div>
                    <div className="flex items-center justify-between pb-3 mb-5 border-b border-slate-100">
                      <span className="text-xs font-bold tracking-widest text-[#002B49] uppercase font-mono">
                        SOLNEXA FREE BESS CAD STUDIO ｜ 3つの連動Web設計ツール
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenCadTool('haichi');
                        }}
                        className="text-xs font-bold text-[#002B49] hover:text-[#d81a28] flex items-center gap-1 cursor-pointer"
                      >
                        <span>フルスクリーンCADを開く</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      <motion.div
                        variants={megaMenuItemVariants}
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenCadTool('haichi');
                        }}
                        className="p-4 rounded-xl border-2 border-blue-500/40 bg-blue-50/30 hover:border-blue-600 hover:bg-blue-50/70 transition-all cursor-pointer space-y-2 group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="w-9 h-9 rounded-lg bg-[#002B49] text-white flex items-center justify-center">
                            <LayoutGrid className="w-4 h-4 text-amber-300" />
                          </div>
                          <span className="text-[10px] font-bold bg-[#d81a28] text-white px-2 py-0.5 rounded">Mini-CAD</span>
                        </div>
                        <h4 className="text-sm font-bold text-[#002B49] group-hover:text-[#d81a28]">
                          ① 配置図 Mini-AutoCAD &amp; 消防離隔
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          公図PDF読込＆2点縮尺合わせ・Google Map航空写真・AI自動配置・構内1号柱/希望連系柱・DXF/PDF出力。
                        </p>
                      </motion.div>

                      <motion.div
                        variants={megaMenuItemVariants}
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenCadTool('tansen');
                        }}
                        className="p-4 rounded-xl border border-slate-200 hover:border-[#002B49] hover:bg-slate-50 transition-all cursor-pointer space-y-2 group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                            <GitFork className="w-4 h-4" />
                          </div>
                          <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                            JEAC 9701
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#002B49] group-hover:text-[#d81a28]">
                          ② 電力申請 単線結線図 (SLD)
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          高圧6.6kV／特高66kVの接続検討用単線図を自動作図。変圧器・継電器連動＆AutoCAD/Jw_cad用DXF出力。
                        </p>
                      </motion.div>

                      <motion.div
                        variants={megaMenuItemVariants}
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenCadTool('roi');
                        }}
                        className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/30 hover:border-emerald-600 hover:bg-emerald-50/70 transition-all cursor-pointer space-y-2 group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                            <TrendingUp className="w-4 h-4" />
                          </div>
                          <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                            9電力・CSV
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#002B49] group-hover:text-[#d81a28]">
                          ③ BESS収支・JEPX 30分値試算
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          全国9エリア・JEPX公式CSV実測バックテスト、2026年保証金・補助金・20年DCF＆感度分析マトリクス。
                        </p>
                      </motion.div>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-5 py-4 space-y-2 shadow-lg">
          {navMenuItems.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className="w-full py-2.5 text-left text-sm font-bold text-slate-800 flex items-center justify-between border-b border-slate-100 cursor-pointer"
            >
              <span>{item.label}</span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          ))}
          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenContact();
              }}
              className="flex-1 py-2.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
            >
              お問い合わせ
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenDesignQuotation();
              }}
              className="flex-1 py-2.5 rounded-lg bg-[#d81a28] text-white text-xs font-bold cursor-pointer"
            >
              無料 設計見積依頼
            </button>
          </div>
        </div>
      )}
    </motion.header>
  );
};
