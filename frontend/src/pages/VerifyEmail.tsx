import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { authApi } from '../lib/api';
import { Package, CheckCircle2, XCircle, Loader2, Mail } from 'lucide-react';

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email...');
  const [resendEmail, setResendEmail] = useState('');
  const [resendMsg, setResendMsg] = useState('');
  const [resendLoading, setResendLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token. Please use the link from your email.');
      return;
    }
    authApi
      .verifyEmail(token)
      .then((res) => {
        setStatus('success');
        setMessage(res.data.message || 'Email verified successfully.');
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err.response?.data?.detail || 'Verification failed. The link may be invalid or expired.');
      });
  }, [token]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResendMsg('');
    setResendLoading(true);
    try {
      const res = await authApi.resendVerification(resendEmail);
      setResendMsg(res.data.message);
    } catch (err: any) {
      setResendMsg(err.response?.data?.detail || 'Could not resend verification email.');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)',
      padding: 24,
    }}>
      <div style={{
        background: '#fff',
        borderRadius: 20,
        padding: '40px 36px',
        maxWidth: 440,
        width: '100%',
        boxShadow: '0 25px 50px rgba(0,0,0,0.2)',
        textAlign: 'center',
      }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 24,
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: 'linear-gradient(135deg, #a855f7, #ec4899)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Package color="#fff" size={22} />
          </div>
          <span style={{ fontWeight: 700, fontSize: 20, color: '#1f2937' }}>stock'O</span>
        </div>

        {status === 'loading' && (
          <>
            <Loader2 size={48} color="#a855f7" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
            <h1 style={{ fontSize: 20, marginBottom: 8 }}>Verifying email</h1>
            <p style={{ color: '#6b7280' }}>{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 size={48} color="#10b981" style={{ margin: '0 auto 16px' }} />
            <h1 style={{ fontSize: 20, marginBottom: 8 }}>Email verified</h1>
            <p style={{ color: '#6b7280', marginBottom: 24 }}>{message}</p>
            <button
              onClick={() => navigate('/login')}
              style={{
                width: '100%', padding: '12px 16px', borderRadius: 10, border: 'none',
                background: 'linear-gradient(135deg, #a855f7, #ec4899)', color: '#fff',
                fontWeight: 600, cursor: 'pointer', fontSize: 15,
              }}
            >
              Continue to sign in
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle size={48} color="#ef4444" style={{ margin: '0 auto 16px' }} />
            <h1 style={{ fontSize: 20, marginBottom: 8 }}>Verification failed</h1>
            <p style={{ color: '#6b7280', marginBottom: 20 }}>{message}</p>

            <div style={{
              textAlign: 'left', background: '#faf5ff', borderRadius: 12, padding: 16, marginBottom: 16,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontWeight: 600, color: '#6b21a8' }}>
                <Mail size={16} /> Resend verification email
              </div>
              <form onSubmit={handleResend}>
                <input
                  type="email"
                  required
                  placeholder="Your email address"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #e9d5ff',
                    marginBottom: 10, boxSizing: 'border-box',
                  }}
                />
                <button
                  type="submit"
                  disabled={resendLoading}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: 8, border: 'none',
                    background: '#a855f7', color: '#fff', fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  {resendLoading ? 'Sending…' : 'Send new link'}
                </button>
              </form>
              {resendMsg && (
                <p style={{ fontSize: 13, color: '#6b7280', marginTop: 10 }}>{resendMsg}</p>
              )}
            </div>

            <Link to="/login" style={{ color: '#a855f7', fontWeight: 600, fontSize: 14 }}>
              Back to login
            </Link>
          </>
        )}
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
