import { useEffect, useMemo, useState } from 'react';

export type InstallEnvironment = 'hidden' | 'prompt' | 'ios-instructions' | 'unavailable';
export function getInstallEnvironment({ standalone, ios, promptReady }: { standalone: boolean; ios: boolean; promptReady: boolean }): InstallEnvironment {
  if (standalone) return 'hidden';
  if (promptReady) return 'prompt';
  if (ios) return 'ios-instructions';
  return 'unavailable';
}
interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent>();
  const [installed, setInstalled] = useState(false);
  const standalone = installed || window.matchMedia?.('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as Window & { MSStream?: unknown }).MSStream;
  useEffect(() => {
    const before = (event: Event) => { event.preventDefault(); setPromptEvent(event as InstallPromptEvent); };
    const done = () => { setInstalled(true); setPromptEvent(undefined); };
    window.addEventListener('beforeinstallprompt', before);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', before); window.removeEventListener('appinstalled', done); };
  }, []);
  const environment = useMemo(() => getInstallEnvironment({ standalone, ios, promptReady: Boolean(promptEvent) }), [standalone, ios, promptEvent]);
  const install = async () => { if (!promptEvent) return false; await promptEvent.prompt(); const choice = await promptEvent.userChoice; if (choice.outcome === 'accepted') setPromptEvent(undefined); return choice.outcome === 'accepted'; };
  return { environment, install };
}
