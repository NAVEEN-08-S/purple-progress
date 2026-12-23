import { createClient } from '@supabase/supabase-js';
export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
export type Profile = { id: string; full_name: string; email: string; role: 'client' | 'admin'; status: string; theme: string };
export type Task = { id: string; parent_id: string | null; title: string; date: string; start_time: string; end_time: string; kind: string; done: boolean };
