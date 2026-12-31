import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut } from './lib/firebase';
import type { AppUser, CorridorStopDTO, NotificationDTO } from './types/mvp';
import { SignInScreen } from './components/SignInScreen';
import { TopBar } from './components/TopBar';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { CommuterView } from './components/CommuterView';
import { DriverHudView } from './components/DriverHudView';
import { DispatchView } from './components/DispatchView';

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [demoMode, setDemoMode] = useState(true);
  const [stops, setStops] = useState<CorridorStopDTO[]>([]);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.demoMode === 'boolean') {
          setDemoMode(data.demoMode);
        }
      })
      .catch(() => {
        // Default demoMode remains until authenticated /api/me resolves
      });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setAppUser(null);
        setStops([]);
        setNotifications([]);
      }
    });
    return () => unsubscribe();
  }, []);

  const loadStops = useCallback(async () => {
    try {
      const res = await authFetch('/api/stops');
      if (!res.ok) return;
      const data = await res.json();
      setStops(data.stops ?? []);
      if (typeof data.demoMode === 'boolean') {
        setDemoMode(data.demoMode);
      }
    } catch {
      // Transient fetch issue
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await authFetch('/api/notifications');
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
    } catch {
      // Transient fetch issue
    }
  }, []);

  const bootstrapSession = useCallback(async () => {
    setBootError(null);
    try {
      const res = await authFetch('/api/me');
      const data = await res.json();
      if (!res.ok) {
        setBootError(data.error ?? 'Unable to load your Corridora account.');
        return;
      }
      setAppUser(data.user);
      if (typeof data.demoMode === 'boolean') {
        setDemoMode(data.demoMode);
      }
      await Promise.all([loadStops(), loadNotifications()]);
    } catch {
      setBootError('Could not reach the Corridora server. Please refresh and try again.');
    }
  }, [loadStops, loadNotifications]);

  useEffect(() => {
    if (firebaseUser) {
      void bootstrapSession();
    }
  }, [firebaseUser, bootstrapSession]);

  useEffect(() => {
    if (!appUser) return;
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [appUser, loadNotifications]);

  const handleSwitchDemoRole = async (role: 'passenger' | 'driver' | 'dispatcher') => {
    setSwitchingRole(true);
    setBootError(null);
    try {
      const res = await authFetch('/api/demo/switch-role', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBootError(data.error ?? 'Could not switch workspace.');
        return;
      }
      setAppUser(data.user);
      await loadNotifications();
    } catch {
      setBootError('Network error while switching workspace.');
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    try {
      await authFetch(`/api/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
    } catch {
      // Next poll will reconcile
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setNotifOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B132B] flex items-center justify-center text-sm text-slate-400">
        Loading Corridora...
      </div>
    );
  }

  if (!firebaseUser) {
    return <SignInScreen demoMode={demoMode} />;
  }

  if (!appUser) {
    return (
      <div className="min-h-screen bg-[#0B132B] flex flex-col items-center justify-center px-4 text-center gap-4">
        {bootError ? (
          <>
            <p className="text-sm text-red-200 max-w-md">{bootError}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void bootstrapSession()}
                className="rounded-xl bg-[#00E5FF] text-[#0B132B] text-xs font-bold px-4 py-2 cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-xl bg-white/10 text-white text-xs font-semibold px-4 py-2 cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-400">Signing in to Corridora...</p>
        )}
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="min-h-screen bg-[#0B132B] text-slate-100 flex flex-col overflow-x-clip">
      <TopBar
        user={appUser}
        demoMode={demoMode}
        unreadCount={unreadCount}
        switchingRole={switchingRole}
        onSwitchDemoRole={handleSwitchDemoRole}
        onOpenNotifications={() => setNotifOpen(true)}
        onSignOut={handleSignOut}
      />

      {bootError && (
        <div
          role="alert"
          className="max-w-7xl w-full mx-auto px-4 mt-3"
        >
          <div className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-2.5 text-sm text-red-200">
            {bootError}
          </div>
        </div>
      )}

      <main className="flex-1">
        {appUser.role === 'passenger' && (
          <CommuterView stops={stops} demoMode={demoMode} />
        )}
        {appUser.role === 'driver' && <DriverHudView />}
        {(appUser.role === 'dispatcher' || appUser.role === 'operator_admin') && (
          <DispatchView onStopsUpdated={() => void loadStops()} />
        )}
      </main>

      <NotificationsDrawer
        open={notifOpen}
        notifications={notifications}
        onClose={() => setNotifOpen(false)}
        onMarkRead={handleMarkNotificationRead}
      />
    </div>
  );
}

export default App;
