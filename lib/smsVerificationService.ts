import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { app, db } from './firebase';

const LOCAL_PHONE_VERIFIED_KEY = 'sentinel.phoneVerified.v1';
const configuredApiUrl = process.env.EXPO_PUBLIC_SENTINEL_ASSESSMENT_API_URL?.replace(/\/$/, '');
const apiBaseUrl =
  configuredApiUrl ||
  (Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:8000'
    : '');

async function postBackend<T>(path: string, body: object): Promise<T> {
  if (!apiBaseUrl) {
    throw new Error('Verification backend URL is not configured in .env (EXPO_PUBLIC_SENTINEL_ASSESSMENT_API_URL).');
  }
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(`Could not reach SMS verification server at ${apiBaseUrl}. Start it with: python -m uvicorn backend.main:app --port 8000`);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.detail === 'string' ? payload.detail : `Verification server returned ${response.status}.`);
  }
  return payload as T;
}

export function normalizePhPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '').trim();
  if (digits.startsWith('+639') && digits.length === 13) return digits;
  if (digits.startsWith('639') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('09') && digits.length === 11) return `+63${digits.slice(1)}`;
  if (digits.startsWith('9') && digits.length === 10) return `+63${digits}`;
  return digits;
}

export function isValidPhPhone(raw: string): boolean {
  return /^\+639\d{9}$/.test(normalizePhPhone(raw));
}

export async function requestSmsOtp(phoneRaw: string): Promise<{ normalizedPhone: string }> {
  const normalizedPhone = normalizePhPhone(phoneRaw);
  if (!isValidPhPhone(normalizedPhone)) {
    throw new Error('Enter a valid Philippine mobile number (e.g. 09171234567 or +639171234567).');
  }

  // 1. Try Python backend (Semaphore PH) when EXPO_PUBLIC_SENTINEL_ASSESSMENT_API_URL is set.
  if (apiBaseUrl) {
    const res = await postBackend<{ sent: boolean }>('/v1/verification/sms/send', { phone: normalizedPhone });
    if (res.sent) return { normalizedPhone };
  }

  // 2. Otherwise try Firebase Cloud Functions (Semaphore PH).
  if (app) {
    const sendOtp = httpsCallable<{ phone: string }, { sent: boolean }>(
      getFunctions(app, 'asia-southeast1'),
      'sendSmsVerificationCode',
    );
    const res = await sendOtp({ phone: normalizedPhone });
    if (res.data?.sent) return { normalizedPhone };
  }

  throw new Error('SMS verification server is not configured. Restart Expo after updating .env and start the Python backend.');
}

export async function verifySmsOtp(phoneRaw: string, codeInput: string): Promise<string> {
  const normalizedPhone = normalizePhPhone(phoneRaw);
  const trimmedCode = codeInput.trim();
  if (!/^\d{6}$/.test(trimmedCode)) {
    throw new Error('Enter the 6-digit SMS verification code.');
  }

  if (apiBaseUrl) {
    const res = await postBackend<{ verified: boolean }>('/v1/verification/sms/verify', {
      phone: normalizedPhone,
      code: trimmedCode,
    });
    if (!res.verified) throw new Error('Invalid or expired SMS verification code.');
    return normalizedPhone;
  }

  if (app) {
    const verifyOtp = httpsCallable<{ phone: string; code: string }, { verified: boolean }>(
      getFunctions(app, 'asia-southeast1'),
      'verifySmsVerificationCode',
    );
    const res = await verifyOtp({ phone: normalizedPhone, code: trimmedCode });
    if (!res.data?.verified) throw new Error('Invalid or expired SMS verification code.');
    return normalizedPhone;
  }

  throw new Error('Request an SMS verification code first.');
}

export async function saveVerifiedPhone(user: User, phoneRaw: string): Promise<void> {
  const normalizedPhone = normalizePhPhone(phoneRaw);
  await AsyncStorage.setItem(`${LOCAL_PHONE_VERIFIED_KEY}.${user.uid}`, normalizedPhone).catch(() => undefined);
  if (!db) return;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      phone: normalizedPhone,
      phoneVerified: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Keep local verification status if Firestore rules deploy is pending.
  }
}

export async function isLocalPhoneVerified(uid: string): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(`${LOCAL_PHONE_VERIFIED_KEY}.${uid}`);
    return Boolean(value);
  } catch {
    return false;
  }
}
