import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, Target, User } from 'lucide-react';
import { api } from '@/api/client';
import { useAuthStore } from '@/store/useAuthStore';
import { useToastStore } from '@/store/useToastStore';
import { DigitRoll, PhationButton, SegmentedPill, StaggerItem } from '@/motion/PhationPrimitives';

export function AuthPage() {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [targetScore, setTargetScore] = useState(750);
  const [loading, setLoading] = useState(false);

  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useToastStore((s) => s.push);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res =
        tab === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, fullName, targetScore });
      setSession(res.accessToken, res.refreshToken, res.user);
      pushToast(tab === 'login' ? `Chào mừng ${res.user.fullName}!` : 'Đăng ký tài khoản thành công!', 'success');
      navigate(res.user.role === 'ADMIN' ? '/admin' : '/tests');
    } catch (err: any) {
      pushToast(err.message || 'Xác thực thất bại', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex justify-center sm:items-center sm:min-h-[calc(100vh-4rem)] px-4 py-6 sm:py-10">
      <StaggerItem className="w-full max-w-md">
        <div className="bg-white border border-[#e6e7eb] rounded-2xl p-5 sm:p-7 shadow-[0_16px_40px_-28px_rgba(16,24,40,0.2)] space-y-5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#14161a] text-center">
            {tab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </h1>

          <SegmentedPill
            layoutId="auth-mode-tabs"
            fullWidth
            value={tab}
            onChange={setTab}
            options={[
              { value: 'login', label: 'Đăng nhập' },
              { value: 'register', label: 'Tạo tài khoản' },
            ]}
          />

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'register' && (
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
              <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Email</label>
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

            <div>
              <label className="block text-xs font-semibold text-[#14161a] mb-1.5">Mật khẩu</label>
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

            {tab === 'register' && (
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
              <span>{tab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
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
        </div>
      </StaggerItem>
    </div>
  );
}
