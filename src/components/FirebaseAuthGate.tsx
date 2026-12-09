import { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertCircle, Check, Copy, Fuel, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { auth } from '../lib/firebase';

interface FirebaseAuthGateProps {
  authReady: boolean;
  firebaseUser: User | null;
  isAuthorizedMember: boolean | null; // null while checking membership
  membershipError: string | null;
}

export function FirebaseAuthGate({
  authReady,
  firebaseUser,
  isAuthorizedMember,
  membershipError,
}: FirebaseAuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el inicio de sesión con Google.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!authReady || (firebaseUser && isAuthorizedMember === null && !membershipError)) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          <span>Conectando con Firebase…</span>
        </div>
      </div>
    );
  }

  if (firebaseUser && isAuthorizedMember === false) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">Cuenta pendiente de autorización</h1>
              <p className="text-xs text-slate-500">
                Sesión Google verificada, pero sin acceso habilitado a la empresa
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <p>
              Para proteger los registros en Firestore, el administrador debe habilitar tu identificador de usuario en el módulo <strong>Usuarios</strong>.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold text-slate-500 mb-1">Tu UID de Firebase:</p>
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono text-xs text-slate-900 break-all">
                  {firebaseUser.uid}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyUid(firebaseUser.uid)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedUid ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {membershipError ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{membershipError}</span>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Cerrar sesión de Google</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3 pb-5 border-b border-slate-200">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Fuel className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Control de Combustible
            </h1>
            <p className="text-xs text-slate-500">
              Conexión segura con Firebase Firestore
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Inicia sesión con la cuenta de Google autorizada para conectar la estación con la base de datos en tiempo real. Luego podrás ingresar con tu código personal de 6 dígitos.
          </p>

          {authError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={signingIn}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {signingIn ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            <span>{signingIn ? 'Conectando…' : 'Conectar con Google'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
