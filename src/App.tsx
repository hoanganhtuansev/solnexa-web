import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutGrid,
  GitFork,
  TrendingUp,
  FolderOpen,
  Save,
  Plus,
  Trash2,
  Info,
  X,
  Check,
  ArrowLeft,
  FileText
} from 'lucide-react';
import { BessProjectState, createPresetProject } from './types/bessProject';
import { HaichiCadWorkspace } from './components/workspace/HaichiCadWorkspace';
import { TansenCadTab } from './components/workspace/TansenCadTab';
import { BessRoiTab } from './components/workspace/BessRoiTab';

import { CorporateHeader, CorporateTab, CadToolTabId } from './components/corporate/CorporateHeader';
import { CorporateFooter } from './components/corporate/CorporateFooter';
import { CorporateHomeView } from './components/corporate/CorporateHomeView';
import { SolutionsView } from './components/corporate/SolutionsView';
import { ProjectsView } from './components/corporate/ProjectsView';
import { KnowledgeView } from './components/corporate/KnowledgeView';
import { NewsView } from './components/corporate/NewsView';
import { CompanyView, CompanySubTab } from './components/corporate/CompanyView';
import { ContactModal } from './components/corporate/ContactModal';
import { DesignQuotationModal, DesignQuotePrefill } from './components/corporate/DesignQuotationModal';
import { loadPortfolioProjects, PortfolioProject } from './utils/portfolioStorage';

const CAD_STORAGE_KEY = 'solnexa_bess_projects_v3';

function loadSavedCadProjects(): BessProjectState[] {
  try {
    const raw = localStorage.getItem(CAD_STORAGE_KEY);
    if (!raw) return [createPresetProject('hv_2mw')];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return [createPresetProject('hv_2mw')];
}

/** Strip heavy base64 underlay image before writing to LocalStorage to avoid 5MB quota errors */
function stripHeavyUnderlays(list: BessProjectState[]): BessProjectState[] {
  return list.map(p => {
    if (!p.cadDoc || !p.cadDoc.underlay?.imageUrl || p.cadDoc.underlay.imageUrl.length < 150000) {
      return p;
    }
    return {
      ...p,
      cadDoc: {
        ...p.cadDoc,
        underlay: {
          ...p.cadDoc.underlay,
          kind: 'none',
          imageUrl: '',
          name: ''
        }
      }
    };
  });
}

export default function App() {
  // Dual-identity portal mode:
  // 'corporate' => Main SOLNEXA Website (Home, Services, Portfolio Works, Tech Notes, Quotation)
  // 'tools'     => Full-Screen 3-Tab BESS CAD Studio (Haichi Mini-AutoCAD, Tansen SLD, JEPX ROI)
  const [portalMode, setPortalMode] = useState<'corporate' | 'tools'>('corporate');
  const [corporateTab, setCorporateTab] = useState<CorporateTab>('home');
  const [companySubTab, setCompanySubTab] = useState<CompanySubTab>('overview');
  const [solutionSubTab, setSolutionSubTab] = useState<'bess' | 'solar' | 'ppa' | 'grid' | 'ems'>('grid');
  const [activeCadTab, setActiveCadTab] = useState<CadToolTabId>('haichi');
  const [lang, setLang] = useState<'JP' | 'EN'>('JP');

  // Portfolio Works (shared between Home & ProjectsView)
  const [portfolioProjects, setPortfolioProjects] = useState<PortfolioProject[]>(() => loadPortfolioProjects());

  // CAD Studio Saved Projects
  const [savedProjects, setSavedProjects] = useState<BessProjectState[]>(() => loadSavedCadProjects());
  const [project, setProject] = useState<BessProjectState>(() => loadSavedCadProjects()[0]);

  // Global Modals
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isQuoteOpen, setIsQuoteOpen] = useState(false);
  const [quotePrefill, setQuotePrefill] = useState<DesignQuotePrefill | null>(null);
  const [isDisclaimerOpen, setIsDisclaimerOpen] = useState(false);

  // CAD Topbar UI states
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isEn = lang === 'EN';

  useEffect(() => {
    try {
      localStorage.setItem(CAD_STORAGE_KEY, JSON.stringify(stripHeavyUnderlays(savedProjects)));
    } catch {}
  }, [savedProjects]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsProjectMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleNavigateCorporate = (tab: CorporateTab, subTab?: string) => {
    setPortalMode('corporate');
    setCorporateTab(tab);
    if (tab === 'solutions' && subTab) setSolutionSubTab(subTab as any);
    if (tab === 'company' && subTab) setCompanySubTab(subTab as CompanySubTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCadTool = (tab: CadToolTabId = 'haichi') => {
    setActiveCadTab(tab);
    setPortalMode('tools');
    window.scrollTo({ top: 0 });
  };

  const handleOpenDesignQuotation = (prefill?: DesignQuotePrefill) => {
    setQuotePrefill(prefill || null);
    setIsQuoteOpen(true);
  };

  const handleRequestQuoteFromCad = () => {
    handleOpenDesignQuotation({
      projectType: project.systemMode === 'FIP_COLOCATED' ? 'hybrid' : 'bess',
      capacityMw: Math.max(0.5, Number((project.pcsTotalKw / 1000).toFixed(1))),
      voltageLevel: project.voltageClass === 'EHV_66000' ? 'extra_high' : 'high',
      note: `SOLNEXA CAD作成案件: ${project.projectName} (${project.pcsTotalKw}kW / ${project.bessTotalKwh}kWh / 敷地約${project.siteWidthM}×${project.siteDepthM}m)`
    });
  };

  const handleSaveCurrentProject = () => {
    const stamped = { ...project, updatedAt: Date.now() };
    setProject(stamped);
    setSavedProjects(prev => {
      const exists = prev.some(p => p.id === stamped.id);
      return exists ? prev.map(p => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev];
    });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2000);
  };

  const handleCreateNewProject = () => {
    const fresh = {
      ...createPresetProject('hv_2mw'),
      id: `proj-${Date.now()}`,
      projectName: isEn ? `New BESS Site #${savedProjects.length + 1}` : `新規系統用蓄電所 候補地 #${savedProjects.length + 1}`
    };
    setProject(fresh);
    setSavedProjects(prev => [fresh, ...prev]);
    setIsProjectMenuOpen(false);
  };

  const handleDeleteProject = (id: string) => {
    setSavedProjects(prev => {
      const next = prev.filter(p => p.id !== id);
      if (next.length === 0) {
        const fallback = createPresetProject('hv_2mw');
        setProject(fallback);
        return [fallback];
      }
      if (project.id === id) setProject(next[0]);
      return next;
    });
  };

  const handleLoadPreset = (preset: 'hv_2mw' | 'ehv_10mw' | 'fip_kyushu') => {
    const p = createPresetProject(preset);
    setProject({ ...p, id: `proj-${preset}-${Date.now()}` });
  };

  // =========================================================================
  // MODE A: FULL-SCREEN 3-TAB SOLNEXA BESS CAD STUDIO
  // =========================================================================
  if (portalMode === 'tools') {
    return (
      <div className="min-h-screen h-screen flex flex-col bg-slate-50 text-slate-800 font-sans overflow-hidden">
        {/* Compact 52px CAD Studio Topbar with 1-Click Return to SOLNEXA Website & Quote CTA */}
        <header className="h-[52px] bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 z-30">
          {/* Left: Return to Website + Brand */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigateCorporate('home')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              title="SOLNEXA トップサイトへ戻る"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? 'Back to Site' : 'サイトへ戻る'}</span>
            </button>
            <div className="hidden xl:flex items-center gap-1.5 pl-1 border-l border-slate-200">
              <span className="text-sm font-black tracking-tight text-[#002B49]">SOLNEXA</span>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                CAD STUDIO
              </span>
            </div>
          </div>

          {/* Center: 3 Linked Engineering Tabs */}
          <nav className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/90 gap-1">
            <button
              type="button"
              onClick={() => setActiveCadTab('haichi')}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeCadTab === 'haichi'
                  ? 'bg-[#002B49] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{isEn ? '1. Haichi Mini-CAD' : '① 配置図 Mini-CAD'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCadTab('tansen')}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeCadTab === 'tansen'
                  ? 'bg-[#002B49] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <GitFork className="w-3.5 h-3.5" />
              <span>{isEn ? '2. Single Line (SLD)' : '② 単線結線図 (申請)'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCadTab('roi')}
              className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeCadTab === 'roi'
                  ? 'bg-[#002B49] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{isEn ? '3. JEPX & ROI' : '③ 収支・JEPX試算'}</span>
            </button>
          </nav>

          {/* Right: Save / Projects / Direct Design Quotation CTA / JP-EN / Disclaimer */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSaveCurrentProject}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                saveToast
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
              title="現在の案件をブラウザに保存"
            >
              {saveToast ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5 text-slate-500" />}
              <span className="hidden lg:inline">{saveToast ? '保存済' : '保存'}</span>
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsProjectMenuOpen(v => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden md:inline">案件 ({savedProjects.length})</span>
              </button>

              {isProjectMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-50">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">保存済み案件（ブラウザ保存）</span>
                    <button
                      type="button"
                      onClick={handleCreateNewProject}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>新規</span>
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {savedProjects.map(p => (
                      <div
                        key={p.id}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 ${
                          p.id === project.id ? 'bg-blue-50/70' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setProject(p);
                            setIsProjectMenuOpen(false);
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-semibold text-slate-800 truncate">{p.projectName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {p.pcsTotalKw}kW / {p.bessTotalKwh}kWh
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(p.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleRequestQuoteFromCad}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#d81a28] hover:bg-[#b51420] text-white text-xs font-bold cursor-pointer shadow-2xs whitespace-nowrap"
              title="この案件条件でSOLNEXAへ正式設計・見積を依頼"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? 'Quote' : '設計見積依頼'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'JP' ? 'EN' : 'JP')}
              className="px-2 py-1.5 rounded-lg text-xs font-mono font-bold bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#002B49] cursor-pointer"
            >
              {lang}
            </button>

            <button
              type="button"
              onClick={() => setIsDisclaimerOpen(true)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-[#002B49] hover:bg-slate-100 cursor-pointer"
              title="免責事項"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active Full-Screen CAD Workspace */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {activeCadTab === 'haichi' && (
            <HaichiCadWorkspace
              project={project}
              onUpdateProject={setProject}
              onLoadPreset={handleLoadPreset}
              onRequestDesignQuote={handleRequestQuoteFromCad}
              lang={lang}
            />
          )}
          {activeCadTab === 'tansen' && (
            <TansenCadTab project={project} onUpdateProject={setProject} lang={lang} />
          )}
          {activeCadTab === 'roi' && (
            <BessRoiTab project={project} onUpdateProject={setProject} lang={lang} />
          )}
        </main>

        {/* Modals available inside CAD Studio */}
        <DesignQuotationModal
          isOpen={isQuoteOpen}
          onClose={() => setIsQuoteOpen(false)}
          prefill={quotePrefill}
        />

        {isDisclaimerOpen && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setIsDisclaimerOpen(false)}
          >
            <div
              className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl p-5 space-y-4"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-[#002B49]">SOLNEXA Web CADツール 免責事項</h2>
                <button type="button" onClick={() => setIsDisclaimerOpen(false)} className="p-1 text-slate-500 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ul className="text-xs text-slate-600 list-disc pl-4 space-y-1.5 leading-relaxed">
                <li>配置図・消防保有空地3m判定は初期検討用です。最終配置は所轄消防署との事前協議に従ってください。</li>
                <li>出力DXFはAutoCAD / Jw_cadで1:1 mm編集可能です。正式申請図書・保護協調設計は「設計見積依頼」より承ります。</li>
                <li>入力データ・アップロードされた公図PDFおよびJEPX CSVはすべてブラウザ内で処理され外部サーバーへ送信されません。</li>
              </ul>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsDisclaimerOpen(false)}
                  className="px-4 py-1.5 rounded-lg bg-[#002B49] text-white text-xs font-bold cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE B: MAIN SOLNEXA CORPORATE WEBSITE (PORTFOLIO, SERVICES, QUOTATION & TOOLS)
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-800 font-sans">
      <CorporateHeader
        currentTab={corporateTab}
        lang={lang}
        onChangeLang={setLang}
        onNavigateTab={handleNavigateCorporate}
        onOpenCadTool={handleOpenCadTool}
        onOpenContact={() => setIsContactOpen(true)}
        onOpenDesignQuotation={() => handleOpenDesignQuotation()}
      />

      <main className="flex-1 w-full">
        {corporateTab === 'home' && (
          <CorporateHomeView
            lang={lang}
            portfolioProjects={portfolioProjects}
            onNavigateTab={handleNavigateCorporate}
            onOpenCadTool={handleOpenCadTool}
            onOpenContact={() => setIsContactOpen(true)}
            onOpenDesignQuotation={() => handleOpenDesignQuotation()}
          />
        )}

        {corporateTab === 'projects' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10">
            <ProjectsView
              onOpenContact={() => setIsContactOpen(true)}
              onOpenDesignQuotation={handleOpenDesignQuotation}
              onOpenEngineeringTools={() => handleOpenCadTool('haichi')}
              onPortfolioChanged={setPortfolioProjects}
            />
          </div>
        )}

        {corporateTab === 'solutions' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10">
            <SolutionsView
              initialTab={solutionSubTab}
              onOpenContact={() => handleOpenDesignQuotation()}
              onOpenEngineeringTools={() => handleOpenCadTool('haichi')}
            />
          </div>
        )}

        {corporateTab === 'knowledge' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10">
            <KnowledgeView
              onOpenEngineeringTools={() => handleOpenCadTool('haichi')}
              onOpenContact={() => setIsContactOpen(true)}
            />
          </div>
        )}

        {corporateTab === 'news' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10">
            <NewsView onOpenContact={() => setIsContactOpen(true)} />
          </div>
        )}

        {corporateTab === 'company' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10">
            <CompanyView
              initialTab={companySubTab}
              onOpenContact={() => setIsContactOpen(true)}
              onOpenDesignQuotation={() => handleOpenDesignQuotation()}
              onNavigateTab={handleNavigateCorporate}
            />
          </div>
        )}
      </main>

      <CorporateFooter
        onNavigateTab={handleNavigateCorporate}
        onOpenCadTool={handleOpenCadTool}
        onOpenContact={() => setIsContactOpen(true)}
        onOpenDesignQuotation={() => handleOpenDesignQuotation()}
      />

      {/* Global Inquiry & Design Quotation Modals */}
      <ContactModal isOpen={isContactOpen} onClose={() => setIsContactOpen(false)} />

      <DesignQuotationModal
        isOpen={isQuoteOpen}
        onClose={() => setIsQuoteOpen(false)}
        onOpenEngineeringTools={() => handleOpenCadTool('haichi')}
        prefill={quotePrefill}
      />
    </div>
  );
}
