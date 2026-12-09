import type { Mode } from '@briefready/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type CopyFormat = 'text' | 'whatsapp' | 'markdown';

export interface Profile {
  name: string;
  role: string;
  businessName: string;
  email: string;
  phone: string;
}

/**
 * Profile and preferences (docs/04 §5.8), kept in this browser's localStorage only. The profile appears on
 * briefs the user exports; nothing here is sent anywhere.
 */
export interface Settings {
  profile: Profile;
  defaultMode: Mode;
  copyFormat: CopyFormat;
  includeOriginal: boolean;
  hideContactsInShares: boolean;
  motion: 'system' | 'reduced';
  setProfile: (profile: Partial<Profile>) => void;
  set: (
    patch: Partial<
      Pick<
        Settings,
        'defaultMode' | 'copyFormat' | 'includeOriginal' | 'hideContactsInShares' | 'motion'
      >
    >,
  ) => void;
  reset: () => void;
}

const DEFAULTS = {
  profile: { name: '', role: '', businessName: '', email: '', phone: '' },
  defaultMode: 'freelancer' as Mode,
  copyFormat: 'text' as CopyFormat,
  includeOriginal: true,
  hideContactsInShares: true,
  motion: 'system' as const,
};

export const SETTINGS_KEY = 'briefready-settings';

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      setProfile: (profile) => set((s) => ({ profile: { ...s.profile, ...profile } })),
      set: (patch) => set(patch),
      reset: () => set(DEFAULTS),
    }),
    { name: SETTINGS_KEY, version: 1 },
  ),
);

/** "Prepared by Riya Sharma, Freelance web developer · Riya Designs" pieces for the brief composer. */
export function composeProfile(profile: Profile) {
  return {
    ...(profile.name.trim() ? { name: profile.name.trim() } : {}),
    ...(profile.role.trim() ? { role: profile.role.trim() } : {}),
    ...(profile.businessName.trim() ? { businessName: profile.businessName.trim() } : {}),
  };
}
