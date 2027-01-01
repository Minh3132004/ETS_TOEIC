import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, KeyRound, Lock, Mail, ShieldCheck, Target, User } from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { DigitRoll, PhationButton, SegmentedPill, StaggerItem } from '@/motion/PhationPrimitives';

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [targetScore, setTargetScore] = useState(750);
  const [loading, setLoading] = useState(false);

  // Forgot password 2-step state
  const [resetStep, setResetStep] = useState<'email' | 'verify'>('email');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, fullName, targetScore });
      setSession(res.accessToken, res.user);
      queryClient.clear();
      pushToast(mode === 'login' ? `Chào mừng ${res.user.fullName}!` : 'Đăng ký tài khoản thành công!', 'success');
      navigate(res.user.role === 'ADMIN' ? '/admin' : '/tests');
    } catch (err: any) {
      pushToast(err.message || 'Xác thực thất bại', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email.trim()) {
      pushToast('Vui lòng nhập email tài khoản', 'error');
      return;
    }
    setLoading(true);
    try {
      await api.forgotPassword({ email: email.trim() });
      setResetStep('verify');
      setCooldown(60);
      pushToast('Nếu email tồn tại, mã xác nhận 6 số đã được gửi tới hộp thư của bạn.', 'success');
    } catch (err: any) {
      pushToast(err.message || 'Không thể gửi mã xác nhận', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.trim().length !== 6) {
      pushToast('Mã xác nhận phải gồm đúng 6 chữ số', 'error');
      return;
    }
    if (newPassword.length < 6) {
      pushToast('Mật khẩu mới phải từ 6 ký tự trở lên', 'error');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      pushToast('Mật khẩu xác nhận không khớp', 'error');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword({
        email: email.trim(),
        code: otpCode.trim(),
        newPassword,
      });
      pushToast('Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.', 'success');
      setPassword('');
      setOtpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResetStep('email');
      setMode('login');
    } catch (err: any) {
      pushToast(err.message || 'Đặt lại mật khẩu thất bại', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center sm:items-center sm:min-h-[calc(100vh-4rem)] px-4 py-6 sm:py-10">
      <StaggerItem className="w-full max-w-md">
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-7 shadow-[0_16px_40px_-28px_rgba(16,24,40,0.2)] space-y-5">
          {mode === 'forgot' ? (
            <>
              <div className="space-y-1.5 text-center">
                <div className="w-11 h-11 rounded-xl bg-[#eef4ff] text-[#1849a9] flex items-center justify-center mx-auto mb-2">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#14161a]">Quên mật khẩu</h1>
                <p className="text-xs text-[#525866]">
                  {resetStep === 'email'
                    ? 'Nhập email đăng ký để nhận mã xác nhận 6 số đặt lại mật khẩu.'
                    : `Nhập mã 6 số đã gửi tới ${email} và đặt mật khẩu mới.`}
                </p>
              </div>

              {resetStep === 'email' ? (
                <form onSubmit={handleSendResetCode} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Email tài khoản</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                      />
                    </div>
                  </div>

                  <PhationButton type="submit" loading={loading} size="lg" className="w-full">
                    <span>Gửi mã xác nhận</span>
                    <ArrowRight className="w-4 h-4" />
                  </PhationButton>
                </form>
              ) : (
                <form onSubmit={handleConfirmReset} className="space-y-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[#14161a]">Mã xác nhận 6 số</label>
                      <button
                        type="button"
                        disabled={cooldown > 0 || loading}
                        onClick={() => handleSendResetCode()}
                        className="text-xs font-semibold text-[#1849a9] hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer tabular-nums"
                      >
                        {cooldown > 0 ? `Gửi lại (${cooldown}s)` : 'Gửi lại mã'}
                      </button>
                    </div>
                    <div className="relative">
                      <ShieldCheck className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tracking-[0.25em] font-bold border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Mật khẩu mới</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Tối thiểu 6 ký tự"
                        className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Nhập lại mật khẩu mới</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới"
                        className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                      />
                    </div>
                  </div>

                  <PhationButton type="submit" loading={loading} size="lg" className="w-full">
                    <span>Đặt lại mật khẩu</span>
                    <ArrowRight className="w-4 h-4" />
                  </PhationButton>
                </form>
              )}

              <div className="pt-2.5 border-t border-[#f0f1f4] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setResetStep('email');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#525866] hover:text-[#14161a] cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại đăng nhập</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#14161a] text-center">
                {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </h1>

              <SegmentedPill
                layoutId="auth-mode-tabs"
                fullWidth
                value={mode}
                onChange={(v) => setMode(v)}
                options={[
                  { value: 'login', label: 'Đăng nhập' },
                  { value: 'register', label: 'Tạo tài khoản' },
                ]}
              />

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Họ và tên</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nguyễn Văn A"
                        className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#14161a] mb-1.5">
                    {mode === 'login' ? 'Email hoặc tài khoản' : 'Email'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={mode === 'login' ? 'text' : 'email'}
                      autoComplete={mode === 'login' ? 'username' : 'email'}
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={mode === 'login' ? 'you@example.com hoặc admin' : 'you@example.com'}
                      className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#14161a]">Mật khẩu</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setResetStep('email');
                        }}
                        className="text-xs font-semibold text-[#1849a9] hover:text-[#143b8a] hover:underline cursor-pointer"
                      >
                        Quên mật khẩu?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#6e7687] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#e6e7eb] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1849a9]"
                    />
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="p-3.5 rounded-xl bg-[#fafafa] border border-[#e6e7eb] space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#14161a]">
                      <span className="inline-flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-[#1849a9]" /> Mục tiêu điểm TOEIC
                      </span>
                      <span className="text-base font-extrabold text-[#1849a9] font-mono">
                        <DigitRoll value={targetScore} />
                      </span>
                    </div>
                    <input
                      type="range"
                      min={450}
                      max={990}
                      step={5}
                      value={targetScore}
                      onChange={(e) => setTargetScore(Number(e.target.value))}
                      className="w-full accent-[#1849a9] cursor-pointer"
                    />
                  </div>
                )}

                <PhationButton type="submit" loading={loading} size="lg" className="w-full">
                  <span>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
                  <ArrowRight className="w-4 h-4" />
                </PhationButton>
              </form>

              <div className="pt-2.5 border-t border-[#f0f1f4] text-center">
                <button
                  type="button"
                  onClick={() => navigate('/tests')}
                  className="text-xs font-medium text-[#525866] hover:text-[#14161a] cursor-pointer transition-colors"
                >
                  Tiếp tục không cần đăng nhập →
                </button>
              </div>
            </>
          )}
        </div>
      </StaggerItem>
    </div>
  );
}
