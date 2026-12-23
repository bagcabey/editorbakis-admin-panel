'use client';

import { useEffect, useState } from 'react';

export const THEME_STORAGE_KEY = 'editorbakis-theme';
export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
type ResolvedTheme = Exclude<ThemePreference, 'system'>;

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  return preference === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preference;
}

function readStoredPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored && (THEME_PREFERENCES as readonly string[]).includes(stored) ? stored as ThemePreference : 'system';
  } catch {
    return 'system';
  }
}

function applyTheme(preference: ThemePreference, systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches): void {
  const resolved = resolveTheme(preference, systemPrefersDark);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

export function ThemeSelector() {
  const [preference, setPreference] = useState<ThemePreference>('system');
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');

  useEffect(() => {
    setPreference(readStoredPreference());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => applyTheme(preference, media.matches);
    update();
    if (preference !== 'system') return undefined;
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [preference, ready]);

  function changePreference(next: ThemePreference): void {
    setPreference(next);
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      setStorageError('');
    } catch {
      setStorageError('Tema uygulandı ancak bu cihazda kalıcı olarak kaydedilemedi.');
    }
  }

  return <div className="theme-selector"><label htmlFor="theme-preference">Tema</label><select id="theme-preference" value={preference} disabled={!ready} onChange={(event) => changePreference(event.target.value as ThemePreference)}><option value="system">Sistem tercihi</option><option value="light">Açık</option><option value="dark">Koyu</option></select><small>Bu seçim yalnızca bu cihaz ve tarayıcıda tutulur.</small>{storageError && <span className="field-help" role="alert">{storageError}</span>}</div>;
}
