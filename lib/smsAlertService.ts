import { Linking, Platform } from 'react-native';
import { getLocalHotlineDirectory } from '../data/localHotlines';

export const DEFAULT_MDRRMO_SMS_NUMBER =
  process.env.EXPO_PUBLIC_MDRRMO_SMS_NUMBER?.trim() || '911';

export function resolveMdrrmoSmsNumber(municipalityName?: string | null): string {
  const directory = getLocalHotlineDirectory(municipalityName ?? undefined);
  const disaster = directory?.contacts.find(c => c.group === 'disaster');
  if (disaster?.dialNumber) return disaster.dialNumber;
  return DEFAULT_MDRRMO_SMS_NUMBER;
}

export function buildCitizenSosSmsBody(params: {
  name?: string | null;
  needType: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  details?: string;
}): string {
  const sender = params.name?.trim() || 'Citizen';
  const coords =
    typeof params.latitude === 'number' && typeof params.longitude === 'number'
      ? `${params.latitude.toFixed(5)},${params.longitude.toFixed(5)}`
      : 'GPS unavailable';
  const acc =
    typeof params.accuracyMeters === 'number' && Number.isFinite(params.accuracyMeters) && params.accuracyMeters >= 0
      ? ` (±${Math.round(params.accuracyMeters)}m)`
      : '';
  const note = params.details?.trim() ? ` | Note: ${params.details.trim().slice(0, 120)}` : '';
  return `SENTINEL MDRRMO SOS | ${sender} | ${params.needType} | GPS: ${coords}${acc}${note}`;
}

export function buildResponderBroadcastSmsBody(params: {
  warningLevel: string;
  disasterType: string;
  title: string;
  message: string;
}): string {
  const level = params.warningLevel.toUpperCase();
  return `[SENTINEL MDRRMO · ${level} WARNING · ${params.disasterType}] ${params.title}: ${params.message}`;
}

export async function openSmsComposer(phoneNumber: string, body: string): Promise<void> {
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const cleanNumber = phoneNumber.replace(/[^+\d]/g, '');
  const url = cleanNumber
    ? `sms:${cleanNumber}${separator}body=${encodeURIComponent(body)}`
    : `sms:${separator}body=${encodeURIComponent(body)}`;
  const supported = await Linking.canOpenURL(url);
  if (!supported && Platform.OS !== 'web') {
    throw new Error('SMS composer is not available on this device.');
  }
  await Linking.openURL(url);
}
