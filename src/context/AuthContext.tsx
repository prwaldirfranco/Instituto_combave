import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import { UserProfile, UserRole } from '../types/academic';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isAdmin: boolean;
  isProfessor: boolean;
  isStudent: boolean;
  emailUnverified: boolean;
  connectionOk: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    name: string;
    email: string;
    password: string;
    church?: string;
    city?: string;
  }) => Promise<{ verificationSent: boolean }>;
  resendVerification: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  refreshUserProfile: () => Promise<boolean>;
  updateOwnProfile: (data: { displayName: string; phone?: string; church?: string; city?: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function mapAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'A janela de login foi fechada antes da conclusão.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela de login. Permita pop-ups para continuar.';
    case 'auth/operation-not-allowed':
      return 'O login por e-mail e senha ainda não foi ativado no Console do Firebase. Utilize "Entrar com Google" ou ative o provedor "E-mail/senha" em Authentication → Sign-in method.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Acesse pela aba de login.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha inválidos.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
    case 'auth/network-request-failed':
      return 'Sem conexão com o servidor de autenticação. Verifique sua internet.';
    default:
      return error instanceof Error ? error.message : 'Não foi possível concluir a autenticação.';
  }
}

async function ensureFreshVerifiedToken(firebaseUser: User): Promise<string | undefined> {
  if (!firebaseUser.emailVerified) return undefined;
  const tokenResult = await firebaseUser.getIdTokenResult();
  if (tokenResult.claims.email_verified !== true) {
    await firebaseUser.getIdToken(true);
    const refreshed = await firebaseUser.getIdTokenResult();
    return typeof refreshed.claims.email === 'string' ? refreshed.claims.email : undefined;
  }
  return typeof tokenResult.claims.email === 'string' ? tokenResult.claims.email : undefined;
}

function readPendingProfile(uid: string): { displayName?: string; church?: string; city?: string } | undefined {
  try {
    const raw = localStorage.getItem(`combave_pending_profile_${uid}`);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

async function ensureUserProfile(
  firebaseUser: User,
  extra?: { church?: string; city?: string; displayName?: string }
): Promise<UserProfile | null> {
  if (!firebaseUser.email) return null;
  const userRef = doc(db, 'users', firebaseUser.uid);

  // Our hardened Firestore rules require verified email claim in the ID token JWT.
  if (!firebaseUser.emailVerified) {
    return null;
  }

  const tokenEmail = await ensureFreshVerifiedToken(firebaseUser);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
  } catch {
    // Profile may not exist yet or token may still be propagating.
  }

  const effectiveEmail = tokenEmail || firebaseUser.email;
  const isBootstrapAdmin =
    effectiveEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

  const rawName = (extra?.displayName || firebaseUser.displayName || effectiveEmail.split('@')[0] || 'Aluno').trim();
  const safeDisplayName = rawName.length >= 2 ? rawName.slice(0, 120) : 'Aluno COMBAVE';

  const profileData: Record<string, unknown> = {
    uid: firebaseUser.uid,
    displayName: safeDisplayName,
    email: effectiveEmail.slice(0, 180),
    role: isBootstrapAdmin ? 'admin' : 'aluno',
    status: 'ativo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (extra?.church?.trim()) profileData.church = extra.church.trim().slice(0, 140);
  if (extra?.city?.trim()) profileData.city = extra.city.trim().slice(0, 100);

  try {
    await setDoc(userRef, profileData);
    const createdSnap = await getDoc(userRef);
    if (createdSnap.exists()) {
      localStorage.removeItem(`combave_pending_profile_${firebaseUser.uid}`);
      return createdSnap.data() as UserProfile;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${firebaseUser.uid}`);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [connectionOk, setConnectionOk] = useState(true);

  useEffect(() => {
    let active = true;
    testConnection().then((ok) => {
      if (active) setConnectionOk(ok);
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerifiedState(Boolean(firebaseUser?.emailVerified));
      if (firebaseUser) {
        try {
          const loaded = await ensureUserProfile(firebaseUser, readPendingProfile(firebaseUser.uid));
          if (active) setProfile(loaded);
        } catch (err) {
          console.error('Erro ao carregar perfil:', err);
          if (active) setProfile(null);
        }
      } else {
        setProfile(null);
      }
      if (active) setAuthReady(true);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const isBootstrapAdmin =
    emailVerifiedState &&
    user?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

  const role: UserRole = isBootstrapAdmin ? 'admin' : profile?.role ?? 'aluno';
  const isAdmin = role === 'admin';
  const isProfessor = role === 'professor';
  const isStudent = role === 'aluno';
  const emailUnverified = Boolean(user && !emailVerifiedState);

  async function signInWithGoogle() {
    const result = await signInWithPopup(auth, googleProvider);
    setEmailVerifiedState(Boolean(result.user.emailVerified));
    const loaded = await ensureUserProfile(result.user);
    setProfile(loaded);
  }

  async function signInWithEmail(email: string, password: string) {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    await result.user.reload();
    const freshUser = auth.currentUser || result.user;
    if (freshUser.emailVerified) {
      await freshUser.getIdToken(true);
    }
    setUser(freshUser);
    setEmailVerifiedState(Boolean(freshUser.emailVerified));
    const loaded = await ensureUserProfile(freshUser, readPendingProfile(freshUser.uid));
    setProfile(loaded);
  }

  async function registerWithEmail(params: {
    name: string;
    email: string;
    password: string;
    church?: string;
    city?: string;
  }) {
    const result = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    await updateProfile(result.user, { displayName: params.name.trim() });
    let verificationSent = false;
    try {
      await sendEmailVerification(result.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }
    if (params.church || params.city) {
      localStorage.setItem(
        `combave_pending_profile_${result.user.uid}`,
        JSON.stringify({
          displayName: params.name.trim(),
          church: params.church?.trim() || '',
          city: params.city?.trim() || '',
        })
      );
    }
    return { verificationSent };
  }

  async function resendVerification() {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }

  async function sendPasswordReset(targetEmail: string) {
    await sendPasswordResetEmail(auth, targetEmail.trim());
  }

  async function refreshUserProfile(): Promise<boolean> {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const freshUser = auth.currentUser;
    setUser(freshUser);
    setEmailVerifiedState(Boolean(freshUser.emailVerified));
    if (!freshUser.emailVerified) {
      return false;
    }
    // Force-refresh ID token JWT so Firestore rules immediately see email_verified == true
    await freshUser.getIdToken(true);
    const loaded = await ensureUserProfile(freshUser, readPendingProfile(freshUser.uid));
    setProfile(loaded);
    return true;
  }

  async function updateOwnProfile(data: {
    displayName: string;
    phone?: string;
    church?: string;
    city?: string;
  }) {
    if (!auth.currentUser) return;
    const payload: Record<string, unknown> = {
      displayName: data.displayName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    if (data.phone !== undefined) payload.phone = data.phone.trim().slice(0, 30);
    if (data.church !== undefined) payload.church = data.church.trim().slice(0, 140);
    if (data.city !== undefined) payload.city = data.city.trim().slice(0, 100);
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), payload);
      const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
    }
  }

  async function logout() {
    await signOut(auth);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        role,
        isAdmin,
        isProfessor,
        isStudent,
        emailUnverified,
        connectionOk,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerification,
        sendPasswordReset,
        refreshUserProfile,
        updateOwnProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
