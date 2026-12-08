import React, { useState, useRef } from 'react';
import {
  MapPin,
  Filter,
  Plus,
  Pencil,
  Trash2,
  Upload,
  X,
  RotateCcw,
  FileText,
  CheckCircle2,
  Layers
} from 'lucide-react';
import { APP_IMAGES } from '../solarAssets';
import {
  DEFAULT_PORTFOLIO_PROJECTS,
  PORTFOLIO_CATEGORY_LABELS,
  PortfolioCategory,
  PortfolioProject,
  compressProjectPhoto,
  loadPortfolioProjects,
  savePortfolioProjects
} from '../../utils/portfolioStorage';

interface ProjectsViewProps {
  onOpenContact: () => void;
  onOpenDesignQuotation?: (prefill?: { projectType?: 'solar' | 'bess' | 'hybrid' | 'substation'; note?: string }) => void;
  onOpenEngineeringTools: () => void;
  onPortfolioChanged?: (projects: PortfolioProject[]) => void;
}

interface ProjectFormState {
  id?: string;
  type: PortfolioCategory;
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
  specsText: string; // "ラベル: 値" per line
}

const EMPTY_FORM: ProjectFormState = {
  type: 'bess',
  name: '',
  location: '',
  completedYear: '2026年 設計完了',
  scale: '2 MW / 8 MWh',
  voltage: '高圧 6.6 kV 連系',
  client: '国内開発事業者',
  image: APP_IMAGES.cleanBessFacility,
  summary: '',
  challenges: '',
  solutions: '',
  results: '',
  specsText: '出力 / 容量: 1,990 kW / 8,146 kWh\n連系電圧: 高圧 6.6 kV (構内1号柱 PAS)\n担当範囲: 配置図・単線結線図・消防協議図'
};

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  onOpenContact,
  onOpenDesignQuotation,
  onOpenEngineeringTools,
  onPortfolioChanged
}) => {
  const [projects, setProjects] = useState<PortfolioProject[]>(() => loadPortfolioProjects());
  const [filterType, setFilterType] = useState<string>('all');
  const [selectedProject, setSelectedProject] = useState<PortfolioProject | null>(null);
  const [isManageMode, setIsManageMode] = useState<boolean>(false);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [toast, setToast] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const persistList = (next: PortfolioProject[]) => {
    setProjects(next);
    savePortfolioProjects(next);
    onPortfolioChanged?.(next);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(prev => (prev === msg ? null : prev)), 2800);
  };

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setIsEditorOpen(true);
  };

  const openEditModal = (p: PortfolioProject) => {
    setForm({
      id: p.id,
      type: p.type,
      name: p.name,
      location: p.location,
      completedYear: p.completedYear,
      scale: p.scale,
      voltage: p.voltage,
      client: p.client,
      image: p.image,
      summary: p.summary,
      challenges: p.challenges,
      solutions: p.solutions,
      results: p.results,
      specsText: p.specs.map(s => `${s.label}: ${s.value}`).join('\n')
    });
    setIsEditorOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressProjectPhoto(file);
      setForm(prev => ({ ...prev, image: compressed }));
    } catch {
      showToast('画像の読み込みに失敗しました');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.location.trim()) return;

    const specs = form.specsText
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const idx = line.indexOf(':');
        if (idx === -1) return { label: '仕様', value: line };
        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      });

    const item: PortfolioProject = {
      id: form.id || `proj-custom-${Date.now()}`,
      type: form.type,
      typeLabel: PORTFOLIO_CATEGORY_LABELS[form.type],
      name: form.name.trim(),
      location: form.location.trim(),
      completedYear: form.completedYear.trim() || '2026年 設計完了',
      scale: form.scale.trim() || '-',
      voltage: form.voltage.trim() || '高圧 6.6 kV',
      client: form.client.trim() || '事業者様',
      image: form.image || APP_IMAGES.cleanBessFacility,
      summary: form.summary.trim() || '太陽光・系統用蓄電池の基本設計および申請図面作成。',
      challenges: form.challenges.trim() || '敷地制約と法令（消防法・系統連系規程）の両立。',
      solutions: form.solutions.trim() || '最適レイアウト配置・単線結線図作成・保護協調検証を実施。',
      results: form.results.trim() || '電力会社接続検討および関係機関協議をスムーズに完了。',
      specs: specs.length > 0 ? specs : [{ label: '規模', value: form.scale }],
      isCustom: true
    };

    const exists = projects.some(p => p.id === item.id);
    const next = exists ? projects.map(p => (p.id === item.id ? item : p)) : [item, ...projects];
    persistList(next);
    setIsEditorOpen(false);
    showToast(exists ? '実績を更新しました（トップページにも反映）' : '新しい設計実績を登録しました（トップページにも反映）');
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter(p => p.id !== id);
    persistList(next);
    if (selectedProject?.id === id) setSelectedProject(null);
    showToast('実績を削除しました');
  };

  const handleResetDefaults = () => {
    persistList(DEFAULT_PORTFOLIO_PROJECTS);
    showToast('初期サンプル実績に戻しました');
  };

  const filtered = filterType === 'all' ? projects : projects.filter(p => p.type === filterType);

  const requestQuoteFor = (p: PortfolioProject) => {
    if (onOpenDesignQuotation) {
      onOpenDesignQuotation({
        projectType: p.type === 'bess' ? 'bess' : p.type === 'hybrid' ? 'hybrid' : 'solar',
        note: `参考実績: ${p.name} (${p.scale} / ${p.voltage})`
      });
    } else {
      onOpenContact();
    }
  };

  return (
    <div className="space-y-10">
      <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />

      {/* Header Banner */}
      <div className="bg-[#002244] text-white rounded-xl p-7 sm:p-10 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <span className="text-xs font-bold text-amber-400 uppercase tracking-wider font-mono">
              SOLNEXA DESIGN &amp; ENGINEERING TRACK RECORD
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight !text-white">
              設計・導入実績（ポートフォリオ）
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-normal">
              日本全国の系統用蓄電所（高圧6.6kV／特別高圧66kV）、FIP太陽光＋蓄電池併設、自家消費PPAなどの設計・申請実績をご紹介します。同様案件の配置図・単線結線図・接続検討申請のご依頼も承ります。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#002244] text-xs font-extrabold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>実績を新規登録</span>
            </button>
            <button
              type="button"
              onClick={() => setIsManageMode(v => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                isManageMode
                  ? 'bg-white text-[#002244] border-white'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/25'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{isManageMode ? '編集モード終了' : '実績を編集・管理'}</span>
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Filter Tabs + Manage Tools */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            <span>種別:</span>
          </span>
          {[
            { id: 'all', label: `すべて (${projects.length})` },
            { id: 'bess', label: '系統用蓄電所' },
            { id: 'hybrid', label: '太陽光＋BESS併設' },
            { id: 'ppa', label: '自家消費・PPA' },
            { id: 'solar', label: '産業用太陽光' }
          ].map(btn => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilterType(btn.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                filterType === btn.id
                  ? 'bg-[#002B49] text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {isManageMode && (
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>初期データに戻す</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenEngineeringTools}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-blue-50 hover:bg-blue-100 text-[#002B49] border border-blue-200 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-blue-700" />
            <span>無料CADツールで試算</span>
          </button>
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map(proj => (
          <div
            key={proj.id}
            className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <div>
              <div className="h-48 overflow-hidden relative bg-slate-100">
                <img
                  src={proj.image}
                  alt={proj.name}
                  className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                />
                <div className="absolute top-2 right-2 px-2 py-0.5 bg-[#002244]/90 backdrop-blur-xs text-amber-300 text-[10px] font-bold rounded">
                  {proj.typeLabel}
                </div>
                <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/70 backdrop-blur-xs text-white text-[11px] font-medium rounded flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-amber-400" />
                  <span>{proj.location}</span>
                </div>
                {isManageMode && (
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(proj)}
                      className="p-1.5 rounded bg-white/95 hover:bg-blue-50 text-[#002B49] shadow cursor-pointer"
                      title="この実績を編集"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(proj.id)}
                      className="p-1.5 rounded bg-white/95 hover:bg-rose-50 text-rose-600 shadow cursor-pointer"
                      title="この実績を削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="p-5 space-y-2.5">
                <div className="text-xs text-slate-400 font-mono flex items-center justify-between">
                  <span>{proj.completedYear}</span>
                  <span className="font-bold text-slate-800">{proj.scale}</span>
                </div>

                <h3 className="text-base font-bold text-slate-900 group-hover:text-[#002B49] transition-colors leading-snug">
                  {proj.name}
                </h3>

                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{proj.summary}</p>

                <div className="pt-1 text-xs text-slate-500 font-medium">
                  連系規格: <span className="font-bold text-slate-800">{proj.voltage}</span>
                </div>
              </div>
            </div>

            <div className="p-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedProject(proj)}
                className="text-xs font-bold text-[#002B49] hover:underline cursor-pointer"
              >
                設計詳細を見る
              </button>
              <button
                type="button"
                onClick={() => requestQuoteFor(proj)}
                className="px-3 py-1.5 bg-[#d81a28] hover:bg-[#b51420] text-white font-bold text-xs rounded transition-colors cursor-pointer inline-flex items-center gap-1"
              >
                <FileText className="w-3 h-3" />
                <span>同様案件の見積</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Project Detail Modal */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedProject(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-bold text-amber-700">
                  {selectedProject.typeLabel} ｜ {selectedProject.location}
                </span>
                <h3 className="text-xl font-bold text-slate-900 mt-1">{selectedProject.name}</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  規模: {selectedProject.scale} ｜ {selectedProject.voltage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-lg overflow-hidden border border-slate-200">
              <img src={selectedProject.image} alt={selectedProject.name} className="w-full h-56 object-cover" />
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-700">
              <div>
                <h4 className="font-bold text-slate-900 mb-1">【プロジェクト概要】</h4>
                <p className="text-slate-600 leading-relaxed">{selectedProject.summary}</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-900 mb-1">【技術的課題と背景】</h4>
                <p className="text-slate-600 leading-relaxed">{selectedProject.challenges}</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-900 mb-1">【SOLNEXAの設計・エンジニアリング対応】</h4>
                <p className="text-slate-600 leading-relaxed">{selectedProject.solutions}</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-900 mb-1">【成果・納品実績】</h4>
                <p className="text-slate-600 leading-relaxed">{selectedProject.results}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-900 uppercase">主要設備・設計仕様</h4>
              <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 divide-y divide-slate-200 text-xs">
                {selectedProject.specs.map((s, i) => (
                  <div key={i} className="py-1.5 flex justify-between gap-4">
                    <span className="text-slate-500">{s.label}</span>
                    <span className="font-semibold text-slate-900 text-right">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-200 cursor-pointer"
              >
                閉じる
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedProject;
                  setSelectedProject(null);
                  requestQuoteFor(target);
                }}
                className="px-5 py-2 bg-[#d81a28] text-white text-xs font-bold rounded-md hover:bg-[#b51420] cursor-pointer"
              >
                この実績を参考に設計見積を依頼
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Portfolio Project Modal (For Owner to Post Real Works!) */}
      {isEditorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsEditorOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#002B49] text-white flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-base font-bold !text-white">
                {form.id ? '設計実績を編集' : '新しい設計実績を登録（ポートフォリオ追加）'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4 text-xs">
              {/* Photo preview & upload */}
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-48 h-32 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                  <img src={form.image} alt="preview" className="w-full h-full object-cover" />
                </div>
                <div className="space-y-2 flex-1">
                  <label className="block font-bold text-slate-700">案件写真・図面サムネイル</label>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-300" />
                    <span>PCから写真をアップロード</span>
                  </button>
                  <p className="text-[11px] text-slate-500">
                    現場写真や完成パース・配置図PNGをアップロードできます（自動圧縮して保存）。
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">案件名 *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    placeholder="例: 茨城県〇〇市 高圧2MW/8MWh 系統用蓄電所 接続検討設計"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">案件種別</label>
                  <select
                    value={form.type}
                    onChange={e => setForm({ ...form, type: e.target.value as PortfolioCategory })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="bess">系統用蓄電所</option>
                    <option value="hybrid">PV＋BESS FIP併設</option>
                    <option value="ppa">屋根置 自家消費PPA</option>
                    <option value="solar">産業用太陽光</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">所在地 *</label>
                  <input
                    type="text"
                    required
                    value={form.location}
                    onChange={e => setForm({ ...form, location: e.target.value })}
                    placeholder="例: 千葉県千葉市"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">規模（MW / MWh）</label>
                  <input
                    type="text"
                    value={form.scale}
                    onChange={e => setForm({ ...form, scale: e.target.value })}
                    placeholder="例: 1.99 MW / 8.15 MWh"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">連系電圧区分</label>
                  <input
                    type="text"
                    value={form.voltage}
                    onChange={e => setForm({ ...form, voltage: e.target.value })}
                    placeholder="例: 高圧 6.6 kV 連系"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">完了時期</label>
                  <input
                    type="text"
                    value={form.completedYear}
                    onChange={e => setForm({ ...form, completedYear: e.target.value })}
                    placeholder="例: 2026年 設計完了"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">発注元・エリア</label>
                  <input
                    type="text"
                    value={form.client}
                    onChange={e => setForm({ ...form, client: e.target.value })}
                    placeholder="例: 東京電力PGエリア 開発事業者様"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">概要・担当設計内容</label>
                  <textarea
                    rows={2}
                    value={form.summary}
                    onChange={e => setForm({ ...form, summary: e.target.value })}
                    placeholder="公図ベース配置図、単線結線図、消防保有空地3m図面、JEPX収益試算を一括作成..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">技術課題</label>
                  <textarea
                    rows={2}
                    value={form.challenges}
                    onChange={e => setForm({ ...form, challenges: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">SOLNEXAの解決アプローチ</label>
                  <textarea
                    rows={2}
                    value={form.solutions}
                    onChange={e => setForm({ ...form, solutions: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">主要仕様（1行につき「項目: 内容」形式）</label>
                  <textarea
                    rows={3}
                    value={form.specsText}
                    onChange={e => setForm({ ...form, specsText: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#002B49] hover:bg-[#001d32] text-white font-bold cursor-pointer"
                >
                  保存して公開
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
