import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';
import { ResponderDistressMonitor } from '../components/ResponderDistressMonitor';
import {
  subscribeCitizens, subscribeStatuses, subscribeLocations, subscribeDistressSignals,
  subscribeMapFeatures, subscribePrivateMapFeatures, subscribeResponseReports,
  RESPONDER_FEED_LIMIT, type CitizenRecord, type CitizenStatus, type DistressReport, type LivePoint, type MapFeature, type ResponderReport,
} from '../lib/responderService';

type ResponderData = { citizens: CitizenRecord[]; statuses: Record<string, CitizenStatus>; locations: Record<string, LivePoint>; signals: DistressReport[]; features: MapFeature[]; reports: ResponderReport[]; error: string | null; feedLimits: string[] };
const empty: ResponderData = { citizens: [], statuses: {}, locations: {}, signals: [], features: [], reports: [], error: null, feedLimits: [] };
const Context = createContext<ResponderData>(empty);

const feedLimitLabels: Record<string, string> = {
  citizens: `Showing the ${RESPONDER_FEED_LIMIT} most recently registered citizens. Older records are outside this live view.`,
  signals: `Showing up to ${RESPONDER_FEED_LIMIT} newest distress signals.`,
  features: `Showing up to ${RESPONDER_FEED_LIMIT} most recently updated map markers.`,
  reports: `Showing up to ${RESPONDER_FEED_LIMIT} newest response reports.`,
};

export function ResponderDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [citizens, setCitizens] = useState<CitizenRecord[]>([]);
  const [statuses, setStatuses] = useState<Record<string, CitizenStatus>>({});
  const [locationSnapshot, setLocationSnapshot] = useState<Record<string, LivePoint>>({});
  const [locationClock, setLocationClock] = useState(() => Date.now());
  const [signals, setSignals] = useState<DistressReport[]>([]);
  const [publicFeatures, setPublicFeatures] = useState<MapFeature[]>([]);
  const [privateFeatures, setPrivateFeatures] = useState<MapFeature[]>([]);
  const [reports, setReports] = useState<ResponderReport[]>([]);
  const features = useMemo(() => [...publicFeatures, ...privateFeatures], [publicFeatures, privateFeatures]);
  const [error, setError] = useState<string | null>(null);
  const [feedLimits, setFeedLimits] = useState<string[]>([]);
  const locations = useMemo(() => Object.fromEntries(Object.entries(locationSnapshot).filter(([, point]) =>
    typeof point.updatedAt === 'number' && locationClock - point.updatedAt <= 120_000 && locationClock - point.updatedAt >= -30_000,
  )), [locationSnapshot, locationClock]);

  useEffect(() => {
    const timer = setInterval(() => setLocationClock(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const updateFeedLimit = useCallback((feed: string, count: number) => setFeedLimits(current => {
    const next = new Set(current);
    if (count >= RESPONDER_FEED_LIMIT) next.add(feed);
    else next.delete(feed);
    return [...next];
  }), []);

  useEffect(() => {
    if (!user) return;
    const stops = [
      subscribeCitizens(setCitizens, feedError(setError, 'citizen profiles', 'Firestore')),
      subscribeStatuses(setStatuses, feedError(setError, 'citizen safety status', 'Realtime Database')),
      subscribeLocations(setLocationSnapshot, feedError(setError, 'shared locations', 'Realtime Database')),
      subscribeDistressSignals(value => { updateFeedLimit('signals', Object.keys(value).length); setSignals(Object.entries(value).map(([id, item]) => ({ ...item, signalId: item.signalId || id })).sort((a, b) => b.createdAt - a.createdAt)); }, feedError(setError, 'distress signals', 'Realtime Database')),
      subscribeMapFeatures(value => { updateFeedLimit('features', Object.keys(value).length); setPublicFeatures(Object.entries(value).map(([id, item]) => ({ ...item, id }))); }, feedError(setError, 'map features', 'Realtime Database')),
      subscribePrivateMapFeatures(
        value => { setPrivateFeatures(Object.entries(value).map(([id, item]) => ({ ...item, id }))); },
        reason => {
          const code = (reason as Error & { code?: string }).code;
          if (code === 'permission-denied' || code === 'PERMISSION_DENIED') {
            setPrivateFeatures([]);
            console.warn('[Responder data] privateMapFeatures read denied; deploy database.rules.json to enable private vulnerable markers.');
            return;
          }
          feedError(setError, 'vulnerable map markers', 'Realtime Database')(reason);
        },
      ),
      subscribeResponseReports(value => { updateFeedLimit('reports', Object.keys(value).length); setReports(Object.entries(value).map(([id, item]) => ({ ...item, id })).sort((a, b) => b.createdAt - a.createdAt)); }, feedError(setError, 'response reports', 'Realtime Database')),
    ];
    return () => stops.forEach(stop => stop());
  }, [updateFeedLimit, user]);

  const value = useMemo(() => ({ citizens, statuses, locations, signals, features, reports, error, feedLimits }), [citizens, statuses, locations, signals, features, reports, error, feedLimits]);
  return <Context.Provider value={value}><View style={{ flex: 1 }}><ResponderFeedLimitNotice feeds={feedLimits} /><ResponderDistressMonitor signals={signals} citizens={citizens} />{children}</View></Context.Provider>;
}

function feedError(setError: (error: string) => void, feed: string, service: 'Firestore' | 'Realtime Database') {
  return (reason: Error) => {
    const code = (reason as Error & { code?: string }).code;
    const details = code === 'permission-denied' || code === 'PERMISSION_DENIED'
      ? `Access to ${feed} was denied. Confirm this signed-in account has the verified responder=true Firebase token claim and that the ${service} rules are deployed to the same Firebase project as the app.`
      : `${feed} could not be loaded: ${reason.message || 'Check the connection and Firebase configuration.'}`;
    // Keep the first failure visible while allowing listeners to report errors.
    setError(details);
    console.warn(`[Responder data] ${details}`, reason);
    return details;
  };
}

export function useResponderData() { return useContext(Context); }

function ResponderFeedLimitNotice({ feeds }: { feeds: string[] }) {
  const { colors } = useTheme();
  if (!feeds.length) return null;
  return <View accessibilityRole="alert" style={{ backgroundColor: colors.surfaceAlt, borderBottomColor: colors.border, borderBottomWidth: 1, paddingHorizontal: 12, paddingVertical: 7, gap: 3 }}>
    {feeds.map(feed => <Text key={feed} style={{ color: colors.text, fontSize: 11, lineHeight: 15 }}>{feedLimitLabels[feed]}</Text>)}
  </View>;
}
