import React, { useState } from 'react';
import { useAuth } from '../services/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Activity, Lock, User, ArrowLeft, ShieldCheck, ChevronRight, Copy, Check } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { getHomeRoute } from '../config/routePermissions';

export default function Login() {
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaNotice, setMfaNotice] = useState('');
  const [totpSetupUri, setTotpSetupUri] = useState('');
  const [totpManualKey, setTotpManualKey] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);
  const [error, setError] = useState('');
  const { login, verifyMfa, loading } = useAuth();
  const navigate = useNavigate();



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (mfaStep) {
      const res = await verifyMfa(userName, mfaCode);
      if (res.success) {
        const hasPendingBooking = Boolean(sessionStorage.getItem('smartcare_pending_booking'));
        navigate(hasPendingBooking ? '/public-booking' : getHomeRoute(res.user), { replace: true });
      } else {
        setError(res.message);
      }
      return;
    }

    const res = await login(userName, password);
    if (res.success) {
      const hasPendingBooking = Boolean(sessionStorage.getItem('smartcare_pending_booking'));
      navigate(hasPendingBooking ? '/public-booking' : getHomeRoute(res.user), {
        replace: true,
      });
    } else if (res.mfaRequired) {
      setMfaStep(true);
      setMfaCode('');
      setMfaNotice(res.message);
      setTotpSetupUri(res.totpSetupUri || '');
      setTotpManualKey(res.totpManualKey || '');
      setCopiedKey(false);
    } else {
      setError(res.message);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 via-slate-50 to-brand-100/40 flex flex-col items-center justify-center p-4 selection:bg-brand-600 selection:text-white">
      {/* Return to Public Portal link */}
      <div className="max-w-md w-full mb-4">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-brand-600 bg-white/80 hover:bg-white px-3.5 py-2 rounded-xl border border-slate-200 transition shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Hospital Website</span>
        </button>
      </div>

      <div className="max-w-md w-full bg-white rounded-3xl shadow-card p-7 sm:p-9 border border-slate-200/80">
        <div className="text-center mb-7">
          <img src={`${import.meta.env.BASE_URL}smartcare-logo.svg`} alt="SmartCare logo" className="w-16 h-16 mb-3 object-contain rounded-lg bg-white shrink-0" />
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">SmartCare Hospital</h1>
          <p className="text-xs text-slate-500 font-medium mt-1">Patient, Clinical & Administrative Access</p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-2xl flex items-center gap-2 font-medium">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <button className="text-brand-600 mb-4 font-semibold" onClick={()=>navigate('/register')}>Create Patient Account</button><form onSubmit={handleSubmit} className="space-y-4">
          {mfaStep ? (
            <>
              <div className="p-3.5 bg-brand-50 border border-brand-200 text-brand-900 text-xs rounded-2xl flex items-start gap-2 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-brand-600" />
                <span>{mfaNotice || 'Privileged accounts require a one-time verification code.'}</span>
              </div>
              {(totpSetupUri || totpManualKey) && (
                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">One-Time Authenticator Setup</p>
                  <p>
                    Open <strong>Microsoft Authenticator</strong> or <strong>Google Authenticator</strong>, tap <strong>+</strong>, and scan this QR code (or enter the setup key below):
                  </p>
                  {totpSetupUri && (
                    <div className="flex justify-center py-2">
                      <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs">
                        <QRCodeSVG value={totpSetupUri} size={160} level="M" includeMargin />
                      </div>
                    </div>
                  )}
                  {totpManualKey && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2">
                      <code className="font-mono text-xs font-bold tracking-wider text-slate-900 break-all">
                        {totpManualKey.replace(/(.{4})/g, '$1 ').trim()}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(totpManualKey);
                          setCopiedKey(true);
                          setTimeout(() => setCopiedKey(false), 2000);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                      >
                        {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Authenticator 6-Digit Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm tracking-widest font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-2xl shadow-md transition disabled:opacity-50 text-sm flex items-center justify-center gap-2"
              >
                <span>{loading ? 'Verifying...' : 'Verify & Sign In'}</span>
                {!loading && <ChevronRight className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => { setMfaStep(false); setMfaCode(''); setTotpSetupUri(''); setTotpManualKey(''); setError(''); }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                Use a different account
              </button>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="Enter your username"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-sm transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-sm transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold rounded-2xl shadow-md shadow-brand-600/30 transition disabled:opacity-50 text-sm flex items-center justify-center gap-2"
              >
                <span>{loading ? 'Authenticating...' : 'Sign In to Workstation'}</span>
                {!loading && <ChevronRight className="w-4 h-4" />}
              </button>
            </>
          )}
        </form>


      </div>
    </div>
  );
}
