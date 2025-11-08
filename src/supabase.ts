import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Types
export interface Message {
  id: string;
  ticket_id: string;
  content: string;
  sender_id: string;
  sender_type: 'user' | 'support' | 'system';
  sender_name?: string;
  read: boolean;
  read_at?: string;
  created_at: string;
  updated_at: string;
  attachments?: Attachment[];
}

export interface Attachment {
  id: string;
  message_id: string;
  file_url: string;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
}

export interface Ticket {
  id: string;
  shop_id: string;
  external_shop_id: string;
  subject: string;
  status: 'open' | 'closed' | 'pending';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  unread_count: number;
  last_message_at?: string;
  created_at: string;
  updated_at: string;
}

// Helper functions
export const now = () => new Date().toISOString();

export const withTimestamps = (data: any) => ({
  ...data,
  created_at: now(),
  updated_at: now()
});

export const withUpdatedAt = (data: any) => ({
  ...data,
  updated_at: now()
});

// Queries
export const getTickets = (shopId: string) => {
  return supabase
    .from('tickets')
    .select('*')
    .eq('external_shop_id', shopId)
    .order('last_message_at', { ascending: false, nullsFirst: false });
};

export const getTicketMessages = (ticketId: string) => {
  return supabase
    .from('messages')
    .select(`
      *,
      attachments (*)
    `)
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true });
};