import { Bell, Bus, LogOut } from 'lucide-react';
import type { AppUser, UserRole } from '../types/mvp';

interface TopBarProps {
  user: AppUser;
  demoMode: boolean;
  unreadCount: number;
  switchingRole: boolean;
  onSwitchDemoRole: (role: 'passenger' | 'driver' | 'dispatcher') => void;
  onOpenNotifications: () => void;
  onSignOut: () => void;
}

const ROLE_OPTIONS: Array<{ value: 'passenger' | 'driver' | 'dispatcher'; label: string }> = [
  { value: 'passenger', label: 'Commuter' },
  { value: 'driver', label: 'Driver' },
  { value: 'dispatcher', label: 'Dispatch' },
];

function roleLabel(role: UserRole): string {
  if (role === 'passenger') return 'Commuter';
  if (role === 'driver') return 'Driver';
  return 'Dispatch';
}

export function TopBar({
  user,
  demoMode,
  unreadCount,
  switchingRole,
  onSwitchDemoRole,
  onOpenNotifications,
  onSignOut,
}: TopBarProps) {
  const activeNavValue =
    user.role === 'operator_admin' ? 'dispatcher' : user.role;

  return (
    <header className="sticky top-0 z-30 bg-[#0B132B]/95 backdrop-blur-md border-b border-white/10">
      {demoMode && (
        <div className="bg-amber-500/15 border-b border-amber-400/25 px-4 py-1.5 text-center text-[11px] font-medium text-amber-200">
          DEMO MODE · Seeded trips & legacy unverified stop coordinates. Pay operator
          directly — no payments are processed in Corridora.
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 flex items-center justify-center text-[#00E5FF]">
            <Bus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-sm sm:text-base tracking-tight text-white truncate">
              Corridora
            </p>
            <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400 hidden sm:block">
              Corridor 1 · {roleLabel(user.role)}
            </p>
          </div>
        </div>

        {demoMode ? (
          <nav
            aria-label="Demo workspace switcher"
            className="flex items-center bg-[#131B36] border border-white/10 rounded-xl p-0.5 gap-0.5 shrink-0"
          >
            {ROLE_OPTIONS.map((opt) => {
              const active = activeNavValue === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={switchingRole}
                  onClick={() => onSwitchDemoRole(opt.value)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#00E5FF] text-[#0B132B]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </nav>
        ) : (
          <span className="text-xs font-semibold text-slate-200 px-3 py-1 rounded-lg bg-[#131B36] border border-white/10">
            {roleLabel(user.role)}
          </span>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative w-9 h-9 rounded-lg bg-[#131B36] border border-white/10 text-slate-200 hover:border-[#00E5FF]/50 hover:text-[#00E5FF] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#00E5FF] text-[#0B132B] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className="w-9 h-9 rounded-lg bg-[#131B36] border border-white/10 text-slate-300 hover:border-red-400/50 hover:text-red-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
