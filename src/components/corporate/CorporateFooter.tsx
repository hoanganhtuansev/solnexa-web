import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { CorporateTab, CadToolTabId } from './CorporateHeader';
import { SolnexaLogo } from './SolnexaLogo';

interface CorporateFooterProps {
  onNavigateTab: (tab: CorporateTab, subTab?: string) => void;
  onOpenCadTool: (tab?: CadToolTabId) => void;
  onOpenContact: () => void;
  onOpenDesignQuotation: () => void;
}

export const CorporateFooter: React.FC<CorporateFooterProps> = ({
  onNavigateTab,
  onOpenCadTool,
  onOpenContact,
  onOpenDesignQuotation
}) => {
  return (
    <footer className="bg-white border-t border-slate-200 text-slate-600 text-xs">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-10 border-b border-slate-200">
          {/* Brand Column */}
          <div className="lg:col-span-5 space-y-4">
            <SolnexaLogo size="md" variant="horizontal" showSlogan={false} />
            <p className="text-xs text-slate-500 leading-relaxed max-w-md">
              SOLNEXA（ソルネクサ）<br />
              太陽光発電・系統用蓄電池（BESS）の配置設計、単線結線図、電力接続検討申請支援、および実務向け無料Web CADツールを提供するエンジニアリングスタジオです。
            </p>
            <div className="space-y-1 text-xs text-slate-500">
              <p>〒116-0002 東京都荒川区荒川5-6-7 302号</p>
              <p>
                TEL:{' '}
                <a href="tel:07089821052" className="text-[#002B49] font-mono hover:underline">
                  070-8982-1052
                </a>
                （平日 9:00〜18:00）
              </p>
              <p>
                E-mail: <span className="font-mono text-slate-600">hoanganhtuan.solnexa@gmail.com</span>
              </p>
            </div>
          </div>

          {/* 3 Clean Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#002B49] uppercase tracking-wider font-mono">DESIGN SERVICES</h4>
              <ul className="space-y-2 text-xs text-slate-500">
                <li>
                  <button type="button" onClick={() => onNavigateTab('solutions')} className="hover:text-[#002B49] cursor-pointer text-left">
                    設計・申請サービス一覧
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigateTab('projects')} className="hover:text-[#002B49] cursor-pointer text-left">
                    設計・施工実績 (WORKS)
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigateTab('knowledge')} className="hover:text-[#002B49] cursor-pointer text-left">
                    技術ナレッジ・法令基準
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#002B49] uppercase tracking-wider font-mono">FREE WEB CAD</h4>
              <ul className="space-y-2 text-xs text-slate-500">
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenCadTool('haichi')}
                    className="hover:text-[#002B49] cursor-pointer text-left inline-flex items-center gap-1 font-semibold text-[#002B49]"
                  >
                    <span>① 配置図 Mini-CAD</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenCadTool('tansen')} className="hover:text-[#002B49] cursor-pointer text-left">
                    ② 単線結線図 (SLD・DXF)
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onOpenCadTool('roi')} className="hover:text-[#002B49] cursor-pointer text-left">
                    ③ BESS収支・JEPX試算
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#002B49] uppercase tracking-wider font-mono">CONTACT</h4>
              <ul className="space-y-2 text-xs text-slate-500">
                <li>
                  <button type="button" onClick={() => onNavigateTab('company')} className="hover:text-[#002B49] cursor-pointer text-left">
                    会社概要・代表情報
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigateTab('news')} className="hover:text-[#002B49] cursor-pointer text-left">
                    お知らせ・技術動向
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenDesignQuotation} className="hover:text-[#d81a28] font-bold text-[#d81a28] cursor-pointer text-left">
                    無料 設計見積を依頼
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onOpenContact} className="hover:text-[#002B49] cursor-pointer text-left">
                    一般的なお問い合わせ
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-slate-400">
          <p className="font-mono">&copy; 2026 SOLNEXA. All rights reserved.</p>
          <p>※ 本サイトのWeb CADツールは初期検討用です。最終提出図面・正式設計はお見積りよりご依頼ください。</p>
        </div>
      </div>
    </footer>
  );
};
