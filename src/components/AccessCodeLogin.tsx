import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Fuel, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import type { AppUser } from '../types/fuel';

interface AccessCodeLoginProps {
  users: AppUser[];
  isLoading: boolean;
  dbError: Error | null;
  googleEmail: string | null;
  onGoogleSignOut: () => void;
  onAuthenticated: (user: AppUser) => void;
  onBootstrapDefaultAdmin: () => Promise<AppUser>;
}

export function AccessCodeLogin({
  users,
  isLoading,
  dbError,
  googleEmail,
  onGoogleSignOut,
  onAuthenticated,
  onBootstrapDefaultAdmin,
}: AccessCodeLoginProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isValidating, setIsValidating] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!isLoading) {
      inputRefs.current[0]?.focus();
    }
  }, [isLoading]);

  const validateCode = async (code: string) => {
    if (isValidating || code.length !== 6) return;
    setIsValidating(true);
    setErrorMsg('');

    try {
      const availableUsers = users;

      // Si Firestore aún no tiene usuarios en accessUsers y se ingresa 123456,
      // creamos el usuario administrador inicial real en Firestore.
      if (availableUsers.length === 0 && code === '123456') {
        const createdAdmin = await onBootstrapDefaultAdmin();
        onAuthenticated(createdAdmin);
        return;
      }

      const matched = availableUsers.find((u) => u.accessCode === code);

      if (!matched) {
        setErrorMsg('Código de acceso incorrecto. Verifica los 6 dígitos con el administrador.');
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 40);
        return;
      }

      if (!matched.active) {
        setErrorMsg('Este usuario se encuentra desactivado. Contacta al administrador.');
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 40);
        return;
      }

      onAuthenticated(matched);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo validar el código contra Firestore.'
      );
      setDigits(['', '', '', '', '', '']);
      setTimeout(() => inputRefs.current[0]?.focus(), 40);
    } finally {
      setIsValidating(false);
    }
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      setErrorMsg('');
      return;
    }

    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 - index && i < clean.length; i++) {
        next[index + i] = clean[i];
      }
      setDigits(next);
      setErrorMsg('');
      const joined = next.join('');
      if (joined.length === 6 && next.every((d) => d !== '')) {
        void validateCode(joined);
      } else {
        const nextFocus = Math.min(5, index + clean.length);
        inputRefs.current[nextFocus]?.focus();
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    setErrorMsg('');

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (next.every((d) => d !== '')) {
      void validateCode(next.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index] === '' && index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      } else {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;

    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    setErrorMsg('');

    if (pasted.length === 6) {
      void validateCode(pasted);
    } else {
      inputRefs.current[Math.min(5, pasted.length)]?.focus();
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3 pb-6 border-b border-slate-200">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Fuel className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Control de Combustible
            </h1>
            <p className="text-xs text-slate-500 truncate">
              {googleEmail ? `Conectado: ${googleEmail}` : 'Acceso autorizado mediante código personal'}
            </p>
          </div>
        </div>

        <div className="pt-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 mb-1.5">
            <KeyRound className="h-4 w-4 text-teal-700" />
            <span>Ingresa tu código de 6 dígitos</span>
          </div>
          <p className="text-xs text-slate-500 mb-6">
            Al completar el sexto dígito el sistema validará automáticamente tu perfil en Firestore.
          </p>

          {dbError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Error de conexión con Firestore</p>
                <p className="mt-0.5 break-words">{dbError.message}</p>
              </div>
            </div>
          ) : null}

          <div
            className="grid grid-cols-6 gap-2 sm:gap-3"
            role="group"
            aria-label="Código de acceso de 6 dígitos"
          >
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={6}
                disabled={isLoading || isValidating || Boolean(dbError)}
                value={digit}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={handlePaste}
                aria-label={`Dígito ${index + 1} de 6`}
                className={`h-13 sm:h-14 w-full rounded-lg border text-center font-mono text-xl font-bold tabular-nums transition-colors focus:outline-none focus:ring-2 ${
                  errorMsg
                    ? 'border-red-400 bg-red-50/40 text-red-700 focus:border-red-600 focus:ring-red-600/20'
                    : digit
                    ? 'border-teal-700 bg-teal-50/30 text-slate-900 focus:border-teal-700 focus:ring-teal-700/20'
                    : 'border-slate-300 bg-white text-slate-900 focus:border-teal-700 focus:ring-teal-700/20'
                } disabled:bg-slate-50 disabled:text-slate-400`}
              />
            ))}
          </div>

          <div className="mt-4 min-h-6">
            {isLoading ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
                <span>Conectando con Firestore…</span>
              </div>
            ) : isValidating ? (
              <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Validando código de acceso…</span>
              </div>
            ) : errorMsg ? (
              <div role="alert" className="flex items-start gap-2 text-xs font-medium text-red-600">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0" />
                <span>
                  {users.length === 0
                    ? 'Primer inicio: código inicial de administrador 123456'
                    : 'Solicita tu código personal al administrador del sistema'}
                </span>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={onGoogleSignOut}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Cambiar cuenta de Google</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
