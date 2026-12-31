import { useState } from 'react';
import { ArrowRight, MapPin, ShieldCheck, KeyRound, Bus } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

interface SignInScreenProps {
  demoMode: boolean;
}

export function SignInScreen({ demoMode }: SignInScreenProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      setError(
        msg.includes('popup-closed')
          ? 'Sign-in window was closed before completing.'
          : 'Could not complete Google sign-in. Please allow popups and try again.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B132B] text-slate-100 flex flex-col justify-between px-5 py-8 sm:px-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 flex items-center justify-center text-[#00E5FF]">
            <Bus className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-extrabold tracking-tight text-white leading-none">
              Corridora
            </p>
            <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400 mt-1">
              Abuja Corridor 1 Pilot
            </p>
          </div>
        </div>
        {demoMode && (
          <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
            Demo mode
          </span>
        )}
      </header>

      <main className="max-w-5xl w-full mx-auto grid lg:grid-cols-[1.15fr_0.85fr] gap-10 lg:gap-14 items-center my-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00E5FF] mb-4">
            Scheduled mobility coordination
          </p>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]">
            Reserve a real seat. Board with your 4-digit PIN.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
            One dependable loop for Abuja Corridor 1 — discover scheduled departures,
            share your pickup point only when you choose, and verify boarding with the
            assigned driver.
          </p>

          <div className="hidden lg:grid sm:grid-cols-3 gap-4 max-w-xl mt-8">
            <div className="rounded-xl bg-[#131B36] border border-white/10 p-3.5">
              <MapPin className="w-4 h-4 text-[#00E5FF] mb-2" />
              <p className="text-sm font-semibold text-white">Approved stops</p>
              <p className="text-xs text-slate-400 mt-1">
                No unverified roadside routing in live mode.
              </p>
            </div>
            <div className="rounded-xl bg-[#131B36] border border-white/10 p-3.5">
              <KeyRound className="w-4 h-4 text-[#00E5FF] mb-2" />
              <p className="text-sm font-semibold text-white">4-digit PIN</p>
              <p className="text-xs text-slate-400 mt-1">
                Server-hashed pass locked after 5 wrong tries.
              </p>
            </div>
            <div className="rounded-xl bg-[#131B36] border border-white/10 p-3.5">
              <ShieldCheck className="w-4 h-4 text-[#00E5FF] mb-2" />
              <p className="text-sm font-semibold text-white">Traceable trips</p>
              <p className="text-xs text-slate-400 mt-1">
                Every booking, accept, and boarding is recorded.
              </p>
            </div>
          </div>
        </div>

        <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-6 sm:p-8 shadow-2xl shadow-black/40">
          <h2 className="text-xl font-bold text-white">Sign in to continue</h2>
          <p className="text-sm text-slate-300 mt-2">
            Use your Google account to reserve seats, accept pickups, or manage pilot
            departures.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl bg-red-500/15 border border-red-400/35 px-3.5 py-2.5 text-sm text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="mt-6 w-full flex items-center justify-center gap-2.5 rounded-xl bg-[#00E5FF] hover:bg-[#33EAFF] disabled:opacity-60 text-[#0B132B] font-bold py-3.5 px-5 transition-colors cursor-pointer"
          >
            <span>{signingIn ? 'Opening sign-in...' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="mt-6 pt-5 border-t border-white/10 space-y-2 text-xs text-slate-400 leading-relaxed">
            <p className="text-slate-200 font-medium">
              Pay operator directly — Corridora does not process payments in this MVP.
            </p>
            <p>
              This pilot improves coordination and traceability. It does not replace
              physical safety precautions or emergency services.
            </p>
          </div>
        </section>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-slate-500 flex flex-wrap justify-between gap-2 pt-4 border-t border-white/5">
        <span>Corridora MVP v1.0 · Online-first reservation pilot</span>
        <span>Foreground location consent only</span>
      </footer>
    </div>
  );
}
