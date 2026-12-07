import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type UserLocationStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable' | 'error';
export interface UserCoordinates { latitude: number; longitude: number; accuracy: number }
export function shouldAutoReadLocation(permission: PermissionState): boolean { return permission === 'granted'; }
export function locationErrorMessage(code: number): string {
  if (code === 1) return 'Location access was denied. You can enable it in browser settings.';
  if (code === 3) return 'Location request timed out. Try again when you have a clearer signal.';
  return 'Your location is unavailable right now.';
}
interface LocationContextValue { status: UserLocationStatus; coordinates?: UserCoordinates; message: string; requestLocation: () => void }
const fallbackLocation: LocationContextValue = { status: 'idle', message: '', requestLocation: () => undefined };
const LocationContext = createContext<LocationContextValue>(fallbackLocation);

export function UserLocationProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UserLocationStatus>('idle');
  const [coordinates, setCoordinates] = useState<UserCoordinates>();
  const [message, setMessage] = useState('');
  const denied = useRef(false);
  const read = useCallback((fromGesture = false) => {
    if (!navigator.geolocation) { setStatus('unavailable'); setMessage('Location is not supported by this browser.'); return; }
    if (denied.current && fromGesture) { setMessage('Location access is denied in browser settings.'); return; }
    setStatus('requesting'); setMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setCoordinates({ latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }); setStatus('granted'); setMessage('Location found. Distances are straight-line air distance.'); },
      (error) => { const next = error.code === 1 ? 'denied' : error.code === 2 ? 'unavailable' : 'error'; denied.current = error.code === 1; setStatus(next); setMessage(locationErrorMessage(error.code)); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10 * 60 * 1000 },
    );
  }, []);
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    navigator.permissions.query({ name: 'geolocation' }).then((permission) => {
      if (shouldAutoReadLocation(permission.state)) read(false);
      if (permission.state === 'denied') { denied.current = true; setStatus('denied'); }
    }).catch(() => undefined);
  }, [read]);
  const value = useMemo(() => ({ status, coordinates, message, requestLocation: () => read(true) }), [status, coordinates, message, read]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}
export function useUserLocation() { return useContext(LocationContext); }
