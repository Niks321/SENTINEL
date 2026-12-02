import { onIdTokenChanged, type User } from 'firebase/auth';
import { AppState, Platform, View, type AppStateStatus } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isFirebaseConfigured } from '../lib/firebase';
import { auth, ensureAuthPersistence } from '../lib/firebaseAuth';
import { logout, refreshEmailVerification as refreshVerification, reserveExistingProfileIdentity } from '../lib/authService';

const INACTIVITY_LIMIT_MS = 24 * 60 * 60 * 1000;

type AuthContextValue = { user: User | null; loading: boolean; configured: boolean; emailVerified: boolean; responderAuthorized: boolean; registrationInProgress: boolean; registrationEmailSent: boolean | null; setRegistrationInProgress: (value: boolean) => void; setRegistrationEmailSent: (value: boolean | null) => void; refreshEmailVerification: () => Promise<boolean> };
const AuthContext = createContext<AuthContextValue>({ user: null, loading: true, configured: false, emailVerified: false, responderAuthorized: false, registrationInProgress: false, registrationEmailSent: null, setRegistrationInProgress: () => undefined, setRegistrationEmailSent: () => undefined, refreshEmailVerification: async () => false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [responderAuthorized, setResponderAuthorized] = useState(false);
  const [registrationInProgress, setRegistrationInProgress] = useState(false);
  const [registrationEmailSent, setRegistrationEmailSent] = useState<boolean | null>(null);
  const registrationInProgressRef = useRef(false);
  const [loading, setLoading] = useState(isFirebaseConfigured);

  const updateRegistrationInProgress = useCallback((value: boolean) => {
    registrationInProgressRef.current = value;
    setRegistrationInProgress(value);
  }, []);

  useEffect(() => {
    const initializedAuth = auth;
    if (!initializedAuth) { setLoading(false); return; }
    let stop: (() => void) | undefined;
    let alive = true;
    let tokenRead = 0;
    let identityUid: string | null = null;
    void ensureAuthPersistence().catch(error => console.warn('Could not apply secure session persistence.', error)).finally(() => {
      if (!alive) return;
      stop = onIdTokenChanged(initializedAuth, currentUser => {
        const readId = ++tokenRead;
        const shouldMigrateIdentity = identityUid !== currentUser?.uid;
        identityUid = currentUser?.uid ?? null;
        if (shouldMigrateIdentity) {
          setResponderAuthorized(false);
          if (!registrationInProgressRef.current) setRegistrationEmailSent(null);
        }
        setUser(currentUser);
        setEmailVerified(Boolean(currentUser?.emailVerified));
        if (!currentUser) {
          setResponderAuthorized(false);
          setLoading(false);
          return;
        }
        if (shouldMigrateIdentity && currentUser && !registrationInProgressRef.current) void reserveExistingProfileIdentity(currentUser);
        // A responder claim may have been granted since this Firebase session
        // last refreshed. Fetch a current token on each signed-in identity so
        // the responder portal and Firebase rules evaluate the same claims.
        void currentUser.getIdTokenResult(shouldMigrateIdentity).then(({ claims }) => {
          if (!alive || readId !== tokenRead) return;
          setEmailVerified(currentUser.emailVerified && claims.email_verified === true);
          setResponderAuthorized(currentUser.emailVerified && claims.email_verified === true && claims.responder === true);
        }).catch(() => {
          if (alive && readId === tokenRead) {
            setEmailVerified(false);
            setResponderAuthorized(false);
          }
        }).finally(() => {
          if (alive && readId === tokenRead) setLoading(false);
        });
      }, () => setLoading(false));
    });
    return () => { alive = false; stop?.(); };
  }, []);

  const refreshEmailVerification = useCallback(async () => {
    if (!auth?.currentUser) return false;
    const verified = await refreshVerification();
    setEmailVerified(verified);
    if (verified) setRegistrationEmailSent(null);
    setUser(auth.currentUser);
    return verified;
  }, []);

  const value = useMemo(() => ({ user, loading, configured: isFirebaseConfigured, emailVerified, responderAuthorized, registrationInProgress, registrationEmailSent, setRegistrationInProgress: updateRegistrationInProgress, setRegistrationEmailSent, refreshEmailVerification }), [user, loading, emailVerified, responderAuthorized, registrationInProgress, registrationEmailSent, updateRegistrationInProgress, refreshEmailVerification]);
  return <AuthContext.Provider value={value}><SessionSecurityGuard user={user}>{children}</SessionSecurityGuard></AuthContext.Provider>;
}

function SessionSecurityGuard({ user, children }: { user: User | null; children: ReactNode }) {
  const lastActivity = useRef(0);
  const signingOut = useRef(false);

  const markActivity = useCallback(() => { lastActivity.current = Date.now(); }, []);
  const signOutForSecurity = useCallback(() => {
    if (signingOut.current) return;
    signingOut.current = true;
    void logout().catch(error => console.warn('Automatic security sign-out failed.', error)).finally(() => { signingOut.current = false; });
  }, []);

  useEffect(() => {
    if (!user) { lastActivity.current = Date.now(); return; }
    lastActivity.current = Date.now();
    const interval = setInterval(() => {
      if (Date.now() - lastActivity.current >= INACTIVITY_LIMIT_MS) signOutForSecurity();
    }, 15_000);
    let appStateSubscription: { remove: () => void } | undefined;
    if (Platform.OS !== 'web') {
      appStateSubscription = AppState.addEventListener('change', (state: AppStateStatus) => {
        if (state === 'active') {
          if (Date.now() - lastActivity.current >= INACTIVITY_LIMIT_MS) signOutForSecurity();
          else markActivity();
        }
      });
    }
    return () => { clearInterval(interval); appStateSubscription?.remove(); };
  }, [user?.uid, signOutForSecurity, markActivity]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !user || typeof window === 'undefined') return;
    const onActivity = () => markActivity();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastActivity.current >= INACTIVITY_LIMIT_MS) signOutForSecurity();
    };
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('pointermove', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('pointermove', onActivity);
      window.removeEventListener('keydown', onActivity);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?.uid, markActivity, signOutForSecurity]);

  return <View style={{ flex: 1 }} onTouchStart={markActivity} onTouchMove={markActivity}>{children}</View>;
}

export function useAuth() { return useContext(AuthContext); }
