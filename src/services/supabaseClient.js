import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const hasValidCreds =
  Boolean(supabaseUrl && supabaseAnonKey) &&
  !supabaseUrl.includes('seu-projeto.supabase.co') &&
  !supabaseAnonKey.includes('sua-anon-key');

export const supabase = hasValidCreds
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    })
  : null;

export function isSupabaseAtivo() {
  return Boolean(supabase);
}
