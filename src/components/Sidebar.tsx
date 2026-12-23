import { memo, useEffect } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  CloudUpload,
  Eye,
  FileCode2,
  Inbox,
  Layers,
  LayoutList,
  X,
} from 'lucide-react';
import type { ActiveWorkspaceView } from '../types/forms';
import { APP_VERSION, WP_PLUGIN_VERSION, WP_TESTED_UP_TO } from '../utils/seedData';

interface SidebarProps {
  activeView: ActiveWorkspaceView;
  onNavigate: (view: ActiveWorkspaceView) => void;
  onPrefetchView?: (view: ActiveWorkspaceView) => void;
  onPrefetchHelp?: () => void;
  formsCount: number;
  unreadEntriesCount: number;
  activeFormTitle?: string;
  onOpenHelp: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: ActiveWorkspaceView;
  label: string;
  icon: typeof LayoutList;
}> = [
  { id: 'forms', label: 'Forms Library', icon: LayoutList },
  { id: 'builder', label: 'Form Builder', icon: Layers },
  { id: 'preview', label: 'Live Simulator', icon: Eye },
  { id: 'import', label: 'Import / Export', icon: ArrowLeftRight },
  { id: 'entries', label: 'Entries Ledger', icon: Inbox },
  { id: 'plugin', label: 'WP Plugin Bundle', icon: FileCode2 },
  { id: 'drive', label: 'Releases & Updates', icon: CloudUpload },
];

export const Sidebar = memo(function Sidebar({
  activeView,
  onNavigate,
  onPrefetchView,
  onPrefetchHelp,
  formsCount,
  unreadEntriesCount,
  activeFormTitle,
  onOpenHelp,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (view: ActiveWorkspaceView) => {
    onNavigate(view);
    onCloseMobile();
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const navContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <button
          type="button"
          onClick={() => handleSelect('forms')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 font-display text-sm font-bold text-white">
            FF
          </span>
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            FormaForge
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {activeFormTitle && (
        <div className="border-b border-slate-800 px-5 py-3.5">
          <p className="text-xs text-slate-400">Active Form</p>
          <p className="mt-0.5 truncate text-sm font-medium text-white" title={activeFormTitle}>
            {activeFormTitle}
          </p>
        </div>
      )}

      <nav aria-label="Workspace navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          const count =
            item.id === 'forms'
              ? formsCount
              : item.id === 'entries' && unreadEntriesCount > 0
                ? unreadEntriesCount
                : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              onMouseEnter={() => onPrefetchView?.(item.id)}
              onFocus={() => onPrefetchView?.(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {count !== null && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-blue-100' : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4 space-y-3">
        <button
          type="button"
          onClick={() => {
            onOpenHelp();
            onCloseMobile();
          }}
          onMouseEnter={() => onPrefetchHelp?.()}
          onFocus={() => onPrefetchHelp?.()}
          className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
        >
          <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Help &amp; WP Docs</span>
        </button>

        <div className="px-3 text-xs text-slate-400 tabular-nums space-y-0.5">
          <div>Studio v{APP_VERSION} · Plugin v{WP_PLUGIN_VERSION}</div>
          <div>WordPress {WP_TESTED_UP_TO} Compatible</div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <button
            type="button"
            aria-label="Dismiss navigation overlay"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/60"
          />
          <div className="relative z-10 w-72 max-w-[85vw] shadow-xl">{navContent}</div>
        </div>
      )}
    </>
  );
});
