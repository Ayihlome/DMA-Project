import { Platform } from 'react-native'

/**
 * Demo mode: the web build runs with no Supabase at all, for a hosted test link.
 *
 * On web it switches on by itself when the Supabase URL or key is missing from the build,
 * or when EXPO_PUBLIC_DEMO_MODE=1 (to keep it off a paused or real project even if the keys
 * are set). Phones never use it: a phone build without Supabase config still stops loudly.
 *
 * In demo mode nobody signs in. Every browser gets one test shop whose data stays in that
 * browser's own storage, and backup, telemetry and the profile sync are skipped.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

export const SUPABASE_CONFIGURED = !!(url && key)

export const DEMO_MODE =
  Platform.OS === 'web' && (!SUPABASE_CONFIGURED || process.env.EXPO_PUBLIC_DEMO_MODE === '1')
