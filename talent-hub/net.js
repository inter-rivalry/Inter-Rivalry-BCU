/* ============================================================
   NEMORIS TALENT HUB — NETWORK LAYER
   Mirrors the game's net.js auth setup so both share the same
   Supabase session in localStorage on the same origin.
   ============================================================ */

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON } from './config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/**
 * Return the current Supabase session, or null.
 * Mirrors Net#init() from the game.
 */
export async function getSession() {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      console.warn('[TALENT] getSession error:', error.message);
      return null;
    }
    return data?.session ?? null;
  } catch (err) {
    console.error('[TALENT] getSession threw:', err);
    return null;
  }
}

/**
 * Fetch the profile row for a user id.
 * Uses public.profiles (full_name, id) — same as the game.
 */
export async function getProfile(userId) {
  if (!userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.warn('[TALENT] profile fetch error:', error.message);
    return null;
  }
  return data;
}
