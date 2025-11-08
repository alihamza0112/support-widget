import { supabase, now } from '../supabase';

export const incrementUnreadCount = async (ticketId: string) => {
  const { data: ticket } = await supabase
    .from('tickets')
    .select('unread_count')
    .eq('id', ticketId)
    .single();
  
  await supabase
    .from('tickets')
    .update({
      unread_count: (ticket?.unread_count || 0) + 1,
      last_message_at: now(),
      updated_at: now()
    })
    .eq('id', ticketId);
};

export const markMessagesAsRead = async (ticketId: string) => {
  // Update all unread support messages
  await supabase
    .from('messages')
    .update({
      read: true,
      read_at: now(),
      updated_at: now()
    })
    .eq('ticket_id', ticketId)
    .eq('sender_type', 'support')
    .eq('read', false);

  // Reset ticket unread count
  await supabase
    .from('tickets')
    .update({
      unread_count: 0,
      updated_at: now()
    })
    .eq('id', ticketId);
};