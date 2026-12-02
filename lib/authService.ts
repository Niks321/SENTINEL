 import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  reload,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import * as Crypto from 'expo-crypto';
import { db, isFirebaseConfigured } from './firebase';
import { auth, ensureAuthPersistence } from './firebaseAuth';
import { endLiveLocation } from './liveLocationService';

export type CitizenProfile = {
  fullName: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  nameExtension?: string;
  email: string;
  phone: string;
  phoneVerified?: boolean;
  address: string;
  municipality: string;
  barangay: string;
  street: string;
  supportNeeds?: string[];
};

function requireServices() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw new Error('Account services are temporarily unavailable. Please try again later.');
  }
  return { auth, db };
}

export async function login(email: string, password: string) {
  const { auth: firebaseAuth } = requireServices();
  await ensureAuthPersistence();
  const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  return credential.user;
}

export async function register(profile: CitizenProfile, password: string) {
  const { auth: firebaseAuth, db: firestore } = requireServices();
  const normalize = (value?: string) => (value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  const identity = [profile.firstName, profile.middleName, profile.lastName, profile.nameExtension].map(normalize).join('|');
  const identityKey = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, identity);
  const credential = await createUserWithEmailAndPassword(firebaseAuth, profile.email.trim().toLowerCase(), password);
  const identityRef = doc(firestore, 'registrationIdentityClaims', identityKey);
  try {
    const batch = writeBatch(firestore);
    batch.set(identityRef, { uid: credential.user.uid, createdAt: serverTimestamp() });
    batch.set(doc(firestore, 'users', credential.user.uid), {
      ...profile,
      email: profile.email.trim().toLowerCase(),
      fullName: profile.fullName.trim(),
      role: 'citizen',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    const cleanup = writeBatch(firestore);
    cleanup.delete(identityRef);
    cleanup.delete(doc(firestore, 'users', credential.user.uid));
    await cleanup.commit().catch(() => undefined);
    const deleted = await credential.user.delete().then(() => true).catch(() => false);
    if (!deleted) await signOut(firebaseAuth).catch(() => undefined);
    const code = (error as { code?: string })?.code;
    if (code === 'permission-denied') throw new Error('We could not save your information. Contact support for help.');
    if (code === 'unavailable' || code === 'deadline-exceeded' || code === 'cancelled') throw new Error('Could not save your information. Check your internet connection and try again.');
    throw error;
  }
  await updateProfile(credential.user, { displayName: profile.fullName.trim() }).catch(() => undefined);
  let verificationEmailSent = true;
  try {
    await sendEmailVerification(credential.user);
  } catch {
    verificationEmailSent = false;
  }
  return { verificationEmailSent };
}

export async function resendVerificationEmail() {
  const firebaseAuth = auth;
  if (!firebaseAuth?.currentUser) throw new Error('Sign in to resend your verification email.');
  await sendEmailVerification(firebaseAuth.currentUser);
}

export async function refreshEmailVerification() {
  const firebaseAuth = auth;
  if (!firebaseAuth?.currentUser) return false;
  const currentUser = firebaseAuth.currentUser;
  await reload(currentUser);
  if (currentUser.emailVerified) await currentUser.getIdToken(true);
  return currentUser.emailVerified;
}

export async function reserveExistingProfileIdentity(user: User) {
  if (!db) return;
  try {
    const profileSnapshot = await getDoc(doc(db, 'users', user.uid));
    if (!profileSnapshot.exists()) return;
    const profile = profileSnapshot.data();
    const normalize = (value?: unknown) => (typeof value === 'string' ? value : '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    const identity = [profile.firstName, profile.middleName, profile.lastName, profile.nameExtension].map(normalize).join('|');
    if (!normalize(profile.firstName) || !normalize(profile.lastName)) return;
    const identityKey = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, identity);
    await setDoc(doc(db, 'registrationIdentityClaims', identityKey), { uid: user.uid, createdAt: serverTimestamp() });
  } catch {
    // Existing accounts remain usable if their identity was already claimed or a rules deploy is pending.
  }
}

export async function getCitizenProfile(user: User): Promise<CitizenProfile> {
  const { db: firestore } = requireServices();
  const snapshot = await getDoc(doc(firestore, 'users', user.uid));
  if (!snapshot.exists()) throw new Error('Your account profile was not found. Please contact support.');
  const data = snapshot.data();
  return {
    fullName: data.fullName ?? user.displayName ?? '',
    firstName: data.firstName ?? '',
    lastName: data.lastName ?? '',
    middleName: data.middleName ?? '',
    nameExtension: data.nameExtension ?? '',
    email: data.email ?? user.email ?? '',
    phone: data.phone ?? '',
    phoneVerified: Boolean(data.phoneVerified),
    address: data.address ?? '',
    municipality: data.municipality ?? '',
    barangay: data.barangay ?? '',
    street: data.street ?? '',
    supportNeeds: Array.isArray(data.supportNeeds) ? data.supportNeeds.filter((item): item is string => typeof item === 'string') : [],
  };
}

export async function saveCitizenProfile(user: User, profile: CitizenProfile) {
  const { db: firestore } = requireServices();
  const name = [profile.firstName, profile.middleName, profile.lastName, profile.nameExtension].map(value => value?.trim() ?? '').filter(Boolean).join(' ') || profile.fullName.trim();
  const address = profile.street.trim() && profile.barangay.trim() && profile.municipality.trim()
    ? `${profile.street.trim()}, Barangay ${profile.barangay.trim()}, ${profile.municipality.trim()}, Misamis Occidental, Philippines`
    : profile.address.trim();
  const changes: Record<string, string | object> = {
    fullName: name,
    phone: profile.phone.trim(),
    address,
    updatedAt: serverTimestamp(),
    supportNeeds: profile.supportNeeds ?? [],
  };
  for (const field of ['firstName', 'lastName', 'middleName', 'nameExtension', 'municipality', 'barangay', 'street'] as const) {
    if (typeof profile[field] === 'string') changes[field] = (profile[field] ?? '').trim();
  }
  await updateDoc(doc(firestore, 'users', user.uid), changes);
  await updateProfile(user, { displayName: name });
}

export async function logout() {
  const firebaseAuth = auth;
  if (!isFirebaseConfigured || !firebaseAuth) {
    throw new Error('Sign-in is temporarily unavailable. Please try again later.');
  }

  const uid = firebaseAuth.currentUser?.uid;
  if (uid) {
    await Promise.race([
      endLiveLocation(uid).catch(() => undefined),
      new Promise<void>(resolve => setTimeout(resolve, 1000)),
    ]);
  }

  await signOut(firebaseAuth);
}

export function getAuthErrorMessage(error: unknown) {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case 'auth/configuration-not-found':
    case 'auth/operation-not-allowed': return 'Sign-in is temporarily unavailable. Contact support for help.';
    case 'auth/invalid-login-credentials':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return 'Email or password is incorrect.';
    case 'auth/email-already-in-use': return 'An account already exists with this email. Sign in or use a different email.';
    case 'auth/invalid-email': return 'Enter a valid email address.';
    case 'auth/missing-email': return 'Enter your email address.';
    case 'auth/missing-password': return 'Enter your password.';
    case 'auth/weak-password': return 'Choose a stronger password (at least 8 characters).';
    case 'auth/user-disabled': return 'This account is disabled. Contact the app administrator for help.';
    case 'auth/email-not-verified':
    case 'auth/unverified-email': return 'Verify your email using the link we sent, then try again.';
    case 'auth/expired-action-code': return 'This verification link has expired. Request a new link and try again.';
    case 'auth/invalid-action-code': return 'This verification link is invalid or has already been used. Request a new link if needed.';
    case 'auth/network-request-failed': return 'Could not connect to the sign-in service. Check your internet connection and try again.';
    case 'unavailable':
    case 'deadline-exceeded': return 'Could not complete your request. Check your internet connection and try again.';
    case 'permission-denied': return 'We could not save your information. Contact support for help.';
    case 'auth/too-many-requests': return 'Too many attempts. Wait a little while and try again.';
    default:
      if (typeof code === 'string' && code.startsWith('auth/')) return 'We could not complete that authentication request. Check your details and try again.';
      if (error instanceof Error && !/firebase|firestore|backend|server|cloud function|permission-denied|auth\//i.test(error.message)) return error.message;
      return 'Something went wrong. Please try again.';
  }
}
