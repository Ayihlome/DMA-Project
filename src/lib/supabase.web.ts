// Web uses the browser's own localStorage; native gets it from expo-sqlite in supabase.ts
import { createClient } from '@supabase/supabase-js';

import { DEMO_MODE } from './demoMode';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Supabase renamed the anon key to the publishable key; either name works here
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!DEMO_MODE && (!supabaseUrl || !supabasePublishableKey)) {
  throw new Error(
    'Missing Supabase config. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or EXPO_PUBLIC_SUPABASE_ANON_KEY) in .env, then restart with `npx expo start -c`.'
  );
}

// Demo mode never signs in or syncs, so the client only has to exist. It points at an
// address that can't resolve so a stray call fails quietly instead of reaching a real project.
export const supabase = createClient(
  DEMO_MODE ? 'https://demo.stockevo.invalid' : supabaseUrl!,
  DEMO_MODE ? 'demo' : supabasePublishableKey!,
  {
  auth: {
    // localStorage doesn't exist during web static rendering (Node), only in the app/browser
    storage: typeof window === 'undefined' ? undefined : localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  }
);
