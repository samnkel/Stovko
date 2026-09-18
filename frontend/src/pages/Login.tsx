import { useState, useEffect, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { authApi } from '../lib/api';
import { Package, Eye, EyeOff, Loader2, ShieldAlert, X } from 'lucide-react';
import warehouseImg from '../assets/warehouse.jpg';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [adminError, setAdminError] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [showSuspendedModal, setShowSuspendedModal] = useState(false);
  const [suspendedMessage, setSuspendedMessage] = useState('');

  useEffect(() => {
    const msg = sessionStorage.getItem('stovko_suspend_msg');
    if (msg) {
      sessionStorage.removeItem('stovko_suspend_msg');
      setSuspendedMessage(msg);
      setShowSuspendedModal(true);
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      setNeedsVerification(false);
      setResendMessage('');
      setShowSuspendedModal(false);
      if (err.response?.status === 429) {
        setError(detail || 'Too many attempts. Please wait and try again.');
      } else if (typeof detail === 'string' && detail.toLowerCase().includes('suspended')) {
        setSuspendedMessage(
          detail || "Your account has been suspended. Contact stock'O administrator for more info."
        );
        setShowSuspendedModal(true);
        setError('');
      } else if (typeof detail === 'string' && detail.toLowerCase().includes('not verified')) {
        setError(detail);
        setNeedsVerification(true);
      } else {
        setError(detail || 'Login failed. Check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError('');
    setAdminMessage('');
    setAdminLoading(true);
    try {
      await authApi.setupAdmin(adminEmail, adminPassword, adminName);
      setAdminMessage('Admin account created. You can sign in now.');
      setEmail(adminEmail);
      setPassword('');
      setShowAdminSetup(false);
      setAdminName('');
      setAdminEmail('');
      setAdminPassword('');
    } catch (err: any) {
      setAdminError(err.response?.data?.detail || 'Could not create the admin account.');
    } finally {
      setAdminLoading(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotMessage('');
    setForgotLoading(true);
    try {
      const response = await authApi.forgotPassword(email);
      setForgotMessage(response.data.message);
    } catch (err: any) {
      setForgotError(err.response?.data?.detail || 'Password reset email is currently unavailable.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email) {
      setResendMessage('Enter your email above first.');
      return;
    }
    setResendLoading(true);
    setResendMessage('');
    try {
      const res = await authApi.resendVerification(email);
      setResendMessage(res.data.message);
    } catch (err: any) {
      setResendMessage(err.response?.data?.detail || 'Could not resend verification email.');
    } finally {
      setResendLoading(false);
    }
  };

  const showLogin = () => {

    setShowAdminSetup(false);
    setShowForgotPassword(false);
    setError('');
    setAdminError('');
    setForgotError('');
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      background: `linear-gradient(135deg, rgba(168,85,247,0.85) 0%, rgba(236,72,153,0.75) 100%), url(${warehouseImg}) center/cover no-repeat`,
    }}>
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}>
        <div style={{
          background: 'rgba(255,255,255,0.97)',
          borderRadius: 24,
          padding: '48px 40px',
          width: '100%',
          maxWidth: 420,
          boxShadow: '0 25px 50px rgba(0,0,0,0.25)',
        }}>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 8,
            }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12,
                background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Package color="#fff" size={24} />
              </div>
              <span style={{ fontSize: 28, fontWeight: 700, background: 'linear-gradient(135deg, #a855f7, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                stock'O
              </span>
            </div>
            <p style={{ color: '#6b7280', fontSize: 14 }}>Stock management for local businesses</p>
          </div>

          {adminMessage && (
            <div style={{ background: '#ecfdf5', color: '#047857', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 }}>
              {adminMessage}
            </div>
          )}

          {showForgotPassword ? <form onSubmit={handleForgotPassword}>
            {forgotError && (
              <div style={{ background: '#fef2f2', color: '#dc2626', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 }}>
                {forgotError}
              </div>
            )}
            {forgotMessage && (
              <div style={{ background: '#ecfdf5', color: '#047857', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 }}>
                {forgotMessage}
              </div>
            )}
            <p style={{ color: '#6b7280', fontSize: 14, lineHeight: 1.5, marginTop: 0 }}>Enter your registered email and we will send you a temporary password.</p>
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#374151' }}>Registered email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@company.co.za" style={{ width: '100%', padding: '12px 16px', borderRadius: 12, border: '1.5px solid #e9d5ff', fontSize: 15, outline: 'none' }} />
            </div>
            <button type="submit" disabled={forgotLoading} style={{ width: '100%', padding: '14px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff', fontSize: 16, fontWeight: 600, opacity: forgotLoading ? 0.7 : 1 }}>
              {forgotLoading ? 'Sending...' : 'Send temporary password'}
            </button>
            <button type="button" onClick={showLogin} style={{ width: '100%', marginTop: 12, padding: '10px', border: 'none', background: 'transparent', color: '#7c3aed', fontSize: 14 }}>Back to sign in</button>
          </form> : !showAdminSetup ? <form onSubmit={handleSubmit}>
            {error && (
              <div style={{
                background: '#fef2f2', color: '#dc2626', padding: '12px 16px',
                borderRadius: 12, marginBottom: 12, fontSize: 14,
              }}>
                {error}
              </div>
            )}
            {needsVerification && (
              <div style={{ marginBottom: 20 }}>
                <button
                  type="button"
                  disabled={resendLoading}
                  onClick={handleResendVerification}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: 10,
                    border: '1.5px solid #e9d5ff', background: '#faf5ff',
                    color: '#7c3aed', fontWeight: 600, cursor: 'pointer', fontSize: 14,
                  }}
                >
                  {resendLoading ? 'Sending verification email…' : 'Resend verification email'}
                </button>
                {resendMessage && (
                  <p style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>{resendMessage}</p>
                )}
              </div>
            )}

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#374151' }}>
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@company.co.za"
                style={{
                  width: '100%', padding: '12px 16px', borderRadius: 12,
                  border: '1.5px solid #e9d5ff', fontSize: 15, outline: 'none',
                  transition: 'border 0.2s',
                }}
                onFocus={(e) => e.target.style.borderColor = '#a855f7'}
                onBlur={(e) => e.target.style.borderColor = '#e9d5ff'}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#374151' }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  style={{
                    width: '100%', padding: '12px 44px 12px 16px', borderRadius: 12,
                    border: '1.5px solid #e9d5ff', fontSize: 15, outline: 'none',
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#a855f7'}
                  onBlur={(e) => e.target.style.borderColor = '#e9d5ff'}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  style={{
                    position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: '#9ca3af',
                  }}
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%', padding: '14px', borderRadius: 12, border: 'none',
                background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                color: '#fff', fontSize: 16, fontWeight: 600,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading && <Loader2 size={18} className="spin" style={{ animation: 'spin 1s linear infinite' }} />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
            <button type="button" onClick={() => { setShowForgotPassword(true); setError(''); setForgotMessage(''); }} style={{ width: '100%', marginTop: 12, padding: '8px', border: 'none', background: 'transparent', color: '#7c3aed', fontSize: 14 }}>
              Forgot password?
            </button>
          </form> : <form onSubmit={handleAdminSetup}>
            {adminError && (
              <div style={{ background: '#fef2f2', color: '#dc2626', padding: '12px 16px', borderRadius: 12, marginBottom: 20, fontSize: 14 }}>
                {adminError}
              </div>
            )}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#374151' }}>Full name</label>
              <input type="text" value={adminName} onChange={(e) => setAdminName(e.target.value)} required placeholder="Admin name" style={{ width: '100%', padding: '12px 16px', borderRadius: 12, border: '1.5px solid #e9d5ff', fontSize: 15, outline: 'none' }} />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#374151' }}>Admin email</label>
              <input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} required placeholder="admin@company.co.za" style={{ width: '100%', padding: '12px 16px', borderRadius: 12, border: '1.5px solid #e9d5ff', fontSize: 15, outline: 'none' }} />
            </div>
            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: '#374151' }}>Create password</label>
              <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters" style={{ width: '100%', padding: '12px 16px', borderRadius: 12, border: '1.5px solid #e9d5ff', fontSize: 15, outline: 'none' }} />
            </div>
            <button type="submit" disabled={adminLoading} style={{ width: '100%', padding: '14px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff', fontSize: 16, fontWeight: 600, opacity: adminLoading ? 0.7 : 1 }}>
              {adminLoading ? 'Creating admin...' : 'Create Admin Account'}
            </button>
            <button type="button" onClick={showLogin} style={{ width: '100%', marginTop: 12, padding: '10px', border: 'none', background: 'transparent', color: '#7c3aed', fontSize: 14 }}>Back to sign in</button>
          </form>}

          {!showAdminSetup && !showForgotPassword && (
            <button type="button" onClick={() => { setShowAdminSetup(true); setError(''); }} style={{ width: '100%', marginTop: 20, padding: '10px', border: 'none', background: 'transparent', color: '#7c3aed', fontSize: 14, fontWeight: 600 }}>
              Create admin password
            </button>
          )}
        </div>
      </div>

      {showSuspendedModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(17, 24, 39, 0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}>
          <div style={{
            width: '100%', maxWidth: 420, background: '#fff', borderRadius: 18,
            border: '1px solid #fecaca', boxShadow: '0 24px 60px rgba(0,0,0,0.25)', padding: 28,
            position: 'relative',
          }}>
            <button
              type="button"
              onClick={() => setShowSuspendedModal(false)}
              style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer' }}
              aria-label="Close"
            >
              <X size={18} />
            </button>
            <div style={{
              width: 56, height: 56, borderRadius: 16, margin: '0 auto 16px',
              background: 'linear-gradient(135deg, #ef4444, #dc2626)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 8px 20px rgba(220,38,38,0.35)',
            }}>
              <ShieldAlert size={28} color="#fff" />
            </div>
            <h2 style={{ textAlign: 'center', fontSize: 18, fontWeight: 700, marginBottom: 10, color: '#991b1b' }}>
              Account suspended
            </h2>
            <p style={{ textAlign: 'center', fontSize: 14, color: '#4b5563', lineHeight: 1.55, marginBottom: 20 }}>
              {suspendedMessage || "Your account has been suspended. Contact stock'O administrator for more info."}
            </p>
            <p style={{ textAlign: 'center', fontSize: 12, color: '#9ca3af', marginBottom: 18 }}>
              You cannot access your organisation until an administrator activates it again.
            </p>
            <button
              type="button"
              onClick={() => setShowSuspendedModal(false)}
              style={{
                width: '100%', padding: 12, borderRadius: 12, border: 'none',
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                color: '#fff', fontWeight: 600, fontSize: 14, cursor: 'pointer',
              }}
            >
              Understood
            </button>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
