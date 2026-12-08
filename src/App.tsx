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
  Zap
} from 'lucide-react';
import { BessProjectState, createPresetProject } from './types/bessProject';
import { HaichiCadTab } from './components/workspace/HaichiCadTab';
import { TansenCadTab } from './components/workspace/TansenCadTab';
import { BessRoiTab } from './components/workspace/BessRoiTab';

const STORAGE_KEY = 'solnexa_bess_projects_v3';

type MainTab = 'haichi' | 'tansen' | 'roi';

function loadSavedProjects(): BessProjectState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createPresetProject('hv_2mw')];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {}
  return [createPresetProject('hv_2mw')];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('haichi');
  const [lang, setLang] = useState<'JP' | 'EN'>('JP');
  const [savedProjects, setSavedProjects] = useState<BessProjectState[]>(() => loadSavedProjects());
  const [project, setProject] = useState<BessProjectState>(() => loadSavedProjects()[0]);

  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [isDisclaimerOpen, setIsDisclaimerOpen] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isEn = lang === 'EN';

  // Auto-persist savedProjects to LocalStorage (zero 404 API calls!)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedProjects));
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
    setProject({ ...p, id: project.id });
  };

  return (
    <div className="min-h-screen h-screen flex flex-col bg-slate-50 text-slate-800 font-sans overflow-hidden">
      {/* SINGLE MINIMALIST 52px JAPANESE WEB APP TOP BAR */}
      <header className="h-[52px] bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 z-30">
        {/* Left: Clean Brand Identity (Honest Independent Engineering Tool) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-[#002B49] text-white flex items-center justify-center shadow-2xs">
            <Zap className="w-4 h-4 text-amber-300" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-black tracking-tight text-[#002B49]">SOLNEXA</span>
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                BESS CAD
              </span>
            </div>
            <span className="text-[10px] text-slate-500 hidden xl:block">
              {isEn ? 'Japan Grid BESS Layout, SLD & ROI Tool' : '系統用蓄電池 配置図・単線図・収支試算'}
            </span>
          </div>
        </div>

        {/* Center: 3 Connected Workflow Tabs */}
        <nav className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/90 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('haichi')}
            className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'haichi'
                ? 'bg-[#002B49] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{isEn ? '1. Site Layout' : '① 配置図・消防離隔'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tansen')}
            className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'tansen'
                ? 'bg-[#002B49] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>{isEn ? '2. Single Line (SLD)' : '② 単線結線図 (申請)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('roi')}
            className={`px-3 sm:px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'roi'
                ? 'bg-[#002B49] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{isEn ? '3. JEPX & ROI' : '③ 収支・JEPX試算'}</span>
          </button>
        </nav>

        {/* Right: LocalStorage Save / Switch + JP/EN + Disclaimer */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Save Current Button */}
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
            <span className="hidden md:inline">{saveToast ? (isEn ? 'Saved' : '保存済') : isEn ? 'Save' : '保存'}</span>
          </button>

          {/* Saved Projects Dropdown */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProjectMenuOpen(!isProjectMenuOpen)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 cursor-pointer"
              title="保存済み案件一覧"
            >
              <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">{isEn ? 'Sites' : '案件'} ({savedProjects.length})</span>
            </button>

            {isProjectMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-72 bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden z-50">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">
                    {isEn ? 'Saved BESS Sites (Local)' : '保存済み案件（ブラウザ保存）'}
                  </span>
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
                          {p.pcsTotalKw}kW / {p.bessTotalKwh}kWh • {p.siteWidthM}×{p.siteDepthM}m
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(p.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="削除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* JP / EN Switch */}
          <button
            type="button"
            onClick={() => setLang(lang === 'JP' ? 'EN' : 'JP')}
            className="px-2 py-1.5 rounded-lg text-xs font-mono font-bold bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#002B49] cursor-pointer"
            title="Switch JP / EN"
          >
            <span className={lang === 'JP' ? 'text-[#002B49]' : 'text-slate-400'}>JP</span>
            <span className="text-slate-300 mx-0.5">/</span>
            <span className={lang === 'EN' ? 'text-[#002B49]' : 'text-slate-400'}>EN</span>
          </button>

          {/* Disclaimer / About Button */}
          <button
            type="button"
            onClick={() => setIsDisclaimerOpen(true)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#002B49] hover:bg-slate-100 cursor-pointer"
            title="本ツールについて・免責事項"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* FULL-SCREEN ACTIVE WORKSPACE */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'haichi' && (
          <HaichiCadTab
            project={project}
            onUpdateProject={setProject}
            onLoadPreset={handleLoadPreset}
            lang={lang}
          />
        )}
        {activeTab === 'tansen' && (
          <TansenCadTab project={project} onUpdateProject={setProject} lang={lang} />
        )}
        {activeTab === 'roi' && (
          <BessRoiTab project={project} onUpdateProject={setProject} lang={lang} />
        )}
      </main>

      {/* HONEST JAPANESE DISCLAIMER MODAL (免責事項) */}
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
              <h2 className="text-sm font-bold text-[#002B49]">
                {isEn ? 'About SOLNEXA BESS CAD & Disclaimer' : 'SOLNEXA BESS 設計・申請ツールについて（免責事項）'}
              </h2>
              <button
                type="button"
                onClick={() => setIsDisclaimerOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
              <p>
                本ツールは、日本国内の系統用蓄電池（BESS）および太陽光併設FIP案件の<strong>初期検討・土地スクリーニング・接続検討事前図面作成</strong>を効率化するための独立系Webエンジニアリングツールです。
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>配置図・消防離隔：</strong>消防法政令第19条および一般的な保有空地3m基準に基づく概略照査です。最終設置要件は所轄消防署との事前協議に従ってください。</li>
                <li><strong>単線結線図 (SLD)：</strong>JEAC 9701（系統連系規程）に基づく基本構成図です。出力したDXFファイルをAutoCAD/Jw_cadで編集し、電気主任技術者または資格者の確認を経てご提出ください。</li>
                <li><strong>収支・JEPX試算：</strong>過去データおよび入力条件に基づくシミュレーションであり、将来の電力市場価格や収益を保証するものではありません。</li>
                <li><strong>データプライバシー：</strong>入力データおよびアップロードされたJEPX CSVはすべてブラウザ内で処理され、外部サーバーへ送信されません。</li>
              </ul>
            </div>
            <div className="flex justify-end pt-1">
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
