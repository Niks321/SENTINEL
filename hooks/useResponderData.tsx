import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../providers/AuthProvider';
import {
  subscribeCitizens, subscribeStatuses, subscribeLocations, subscribeDistressSignals,
  subscribeMapFeatures, subscribeResponseReports,
  type CitizenRecord, type CitizenStatus, type DistressReport, type LivePoint, type MapFeature, type ResponderReport,
} from '../lib/responderService';

type ResponderData = { citizens: CitizenRecord[]; statuses: Record<string, CitizenStatus>; locations: Record<string, LivePoint>; signals: DistressReport[]; features: MapFeature[]; reports: ResponderReport[]; error: string | null };
const empty: ResponderData = { citizens: [], statuses: {}, locations: {}, signals: [], features: [], reports: [], error: null };
const Context = createContext<ResponderData>(empty);

export function ResponderDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [citizens, setCitizens] = useState<CitizenRecord[]>([]);
  const [statuses, setStatuses] = useState<Record<string, CitizenStatus>>({});
  const [locations, setLocations] = useState<Record<string, LivePoint>>({});
  const [signals, setSignals] = useState<DistressReport[]>([]);
  const [features, setFeatures] = useState<MapFeature[]>([]);
  const [reports, setReports] = useState<ResponderReport[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const onError = (reason: Error) => setError(reason.message || 'Could not load response data.');
    const stops = [
      subscribeCitizens(setCitizens, onError),
      subscribeStatuses(setStatuses, onError),
      subscribeLocations(setLocations, onError),
      subscribeDistressSignals(value => setSignals(Object.entries(value).map(([id, item]) => ({ ...item, signalId: item.signalId || id })).sort((a, b) => b.createdAt - a.createdAt)), onError),
      subscribeMapFeatures(value => setFeatures(Object.entries(value).map(([id, item]) => ({ ...item, id }))), onError),
      subscribeResponseReports(value => setReports(Object.entries(value).map(([id, item]) => ({ ...item, id })).sort((a, b) => b.createdAt - a.createdAt)), onError),
    ];
    return () => stops.forEach(stop => stop());
  }, [user]);

  const value = useMemo(() => ({ citizens, statuses, locations, signals, features, reports, error }), [citizens, statuses, locations, signals, features, reports, error]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useResponderData() { return useContext(Context); }
