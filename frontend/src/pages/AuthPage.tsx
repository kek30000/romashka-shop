import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound, Lock, Mail, UserPlus } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export const AuthPage: React.FC = () => {
  const { user, login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  // Reset simulator state
  const [resetEmail, setResetEmail] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  if (user) {
    const dest = user.role === 'manager' ? '/manager' : user.role === 'florist' ? '/florist' : '/account';
    return <Navigate to={dest} replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const logged = await login(email, password);
      showToast(`Добро пожаловать, ${logged.first_name}!`);
      navigate(logged.role === 'manager' ? '/manager' : logged.role === 'florist' ? '/florist' : '/account');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка авторизации', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register({
        email,
        password,
        first_name: firstName,
        phone: phone.trim() || undefined,
      });
      showToast('Вы успешно зарегистрированы!');
      navigate('/account');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка регистрации', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; retry_after_seconds: number; demo_code?: string }>(
        '/auth/password-reset/request',
        { method: 'POST', body: { email: resetEmail } },
      );
      setDemoCode(res.demo_code ?? null);
      setResetStep('confirm');
      showToast(res.message, 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ошибка запроса кода', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/auth/password-reset/confirm', {
        method: 'POST',
        body: { email: resetEmail, code: resetCode, new_password: newPassword },
      });
      showToast('Пароль успешно обновлён! Войдите с новым паролем.');
      setEmail(resetEmail);
      setPassword('');
      setResetStep('request');
      setDemoCode(null);
      setTab('login');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Неверный код', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="card space-y-6 p-6 sm:p-8">
        <div className="text-center">
          <h1 className="font-display text-3xl font-bold text-moss-900">Личный кабинет «Ромашки»</h1>
          <p className="mt-1 text-xs text-ink/60">
            Для покупателей доступна быстрая регистрация; кабинеты сотрудников закрыты приватным доступом.
          </p>
        </div>

        <div className="grid grid-cols-3 rounded-full bg-cream p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`rounded-full py-2 transition ${tab === 'login' ? 'bg-moss-700 text-white' : 'text-ink/70'}`}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => setTab('register')}
            className={`rounded-full py-2 transition ${tab === 'register' ? 'bg-moss-700 text-white' : 'text-ink/70'}`}
          >
            Регистрация
          </button>
          <button
            type="button"
            onClick={() => setTab('reset')}
            className={`rounded-full py-2 transition ${tab === 'reset' ? 'bg-moss-700 text-white' : 'text-ink/70'}`}
          >
            Сброс
          </button>
        </div>

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink/40" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="buyer@example.com"
                  className="input-field pl-10"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">Пароль</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ink/40" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field pl-10"
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              {busy ? 'Входим...' : 'Войти в кабинет'}
            </button>
            <button
              type="button"
              onClick={() => setTab('reset')}
              className="w-full text-center text-xs font-semibold text-moss-700 hover:underline"
            >
              Забыли пароль?
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">Имя *</label>
              <input
                required
                minLength={2}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Как к вам обращаться"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">Телефон (опционально)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 (900) 000-00-00"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink/75">Пароль (от 6 символов) *</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="input-field"
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              <UserPlus className="h-4 w-4" />
              {busy ? 'Создаём аккаунт...' : 'Зарегистрироваться'}
            </button>
          </form>
        )}

        {tab === 'reset' && (
          <div className="space-y-4">
            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <p className="text-xs leading-relaxed text-ink/70">
                  Введите email — учебный SMS-симулятор сгенерирует 6-значный одноразовый код с защитой от
                  перебора (до 3 попыток).
                </p>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Ваш email"
                  className="input-field"
                />
                <button type="submit" disabled={busy} className="btn-primary w-full">
                  <KeyRound className="h-4 w-4" /> Получить код
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3.5">
                {demoCode && (
                  <div className="rounded-xl border border-chamomile-500/50 bg-chamomile-100 p-3 text-center text-xs">
                    <span className="text-ink/70">Демо-симулятор SMS — ваш код:</span>
                    <p className="mt-1 font-mono text-2xl font-bold tracking-[0.25em] text-moss-900">{demoCode}</p>
                  </div>
                )}
                <input
                  required
                  maxLength={6}
                  minLength={6}
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-значный код"
                  className="input-field text-center font-mono text-lg tracking-widest"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Новый пароль (от 6 символов)"
                  className="input-field"
                />
                <button type="submit" disabled={busy} className="btn-primary w-full">
                  Сохранить новый пароль
                </button>
                <button
                  type="button"
                  onClick={() => setResetStep('request')}
                  className="w-full text-center text-xs text-ink/60 hover:underline"
                >
                  Запросить код повторно
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
