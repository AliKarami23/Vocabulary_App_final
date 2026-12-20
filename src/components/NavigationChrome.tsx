import { BarChart3, BookOpen, Compass, Home, Search, Settings } from 'lucide-react';
import { t } from '../core/i18n';
import type { InterfaceLanguage } from '../core/types';
import { PWAInstallButton } from './PWAInstallButton';

export type AppTab = 'home' | 'learn' | 'review' | 'statistics' | 'settings';

interface NavigationChromeProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenSearch: () => void;
  dueCount: number;
  lang: InterfaceLanguage;
}

export function NavigationChrome({
  activeTab,
  onSelectTab,
  onOpenSearch,
  dueCount,
  lang,
}: NavigationChromeProps) {
  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: t(lang, 'navHome'), icon: Home },
    { id: 'learn', label: t(lang, 'navLearn'), icon: BookOpen },
    { id: 'review', label: t(lang, 'navReview'), icon: Compass, badge: dueCount > 0 ? dueCount : undefined },
    { id: 'statistics', label: t(lang, 'navStats'), icon: BarChart3 },
    { id: 'settings', label: t(lang, 'navSettings'), icon: Settings },
  ];

  return (
    <>
      {/* Desktop Sidebar (lg+) */}
      <aside
        aria-label="Primary Navigation"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh border-e border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#0B1122]/85 backdrop-blur-xl px-4 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] justify-between"
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-600 flex items-center justify-center text-white font-display font-bold text-lg shadow-lg shadow-indigo-500/25">
                L
              </div>
              <div>
                <div className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white">
                  LuminaLex
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fa' ? 'استودیو واژگان' : 'Vocabulary Studio'}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200/70 dark:hover:bg-white/[0.09] border border-slate-200/70 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 text-sm transition-colors"
          >
            <Search className="w-4 h-4 shrink-0 text-sky-500" />
            <span className="truncate">{lang === 'fa' ? 'جستجوی پیشرفته لغات...' : 'Global Search...'}</span>
          </button>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/25 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon className={`w-5 h-5 ${isActive ? 'text-sky-500 dark:text-sky-400' : ''}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="text-xs font-mono-tabular font-semibold text-amber-600 dark:text-amber-400">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5">
          <PWAInstallButton lang={lang} variant="sidebar" />
          <div className="px-3 py-3 rounded-xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] text-xs text-slate-500 dark:text-slate-400">
            {t(lang, 'offlineReady')}
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar (<lg) matching Reference Image */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden safe-bottom-nav-pad fixed bottom-0 left-0 right-0 z-40 bg-white/90 dark:bg-[#0B1224]/92 backdrop-blur-xl border-t border-slate-200/80 dark:border-white/[0.08]"
      >
        <div className="max-w-lg mx-auto h-full grid grid-cols-5 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                className="relative h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors"
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-9 h-0.5 rounded-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.85)]"
                  />
                )}
                <div className="relative">
                  <Icon
                    className={`w-5 h-5 transition-transform ${
                      isActive
                        ? 'text-sky-500 dark:text-sky-400 scale-105'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -end-2.5 text-[10px] font-mono-tabular font-bold text-amber-500 dark:text-amber-400">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[11px] font-medium whitespace-nowrap ${
                    isActive
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
