import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.VITE_SUPABASE_ANON_KEY!
);

async function seedData() {
  try {
    const now = new Date().toISOString();

    // Create shop
    const { data: shop, error: shopError } = await supabase
      .from('shops')
      .insert({
        shop_id: 'shop1',
        platform: 'custom',
        name: 'Test Shop',
        domain: 'test.com',
        created_at: now,
        updated_at: now
      })
      .select()
      .single();

    if (shopError) throw shopError;
    console.log('Shop created:', shop.id);

    // Create ticket
    const { data: ticket, error: ticketError } = await supabase
      .from('tickets')
      .insert({
        shop_id: shop.id,
        external_shop_id: 'shop1',
        subject: 'Test Ticket',
        status: 'open',
        unread_count: 1,
        created_at: now,
        updated_at: now
      })
      .select()
      .single();

    if (ticketError) throw ticketError;
    console.log('Ticket created:', ticket.id);

    // Create message
    const { data: message, error: messageError } = await supabase
      .from('messages')
      .insert({
        ticket_id: ticket.id,
        content: 'This is a test message',
        sender_id: 'shop1',
        sender_type: 'user',
        read: false,
        created_at: now,
        updated_at: now
      })
      .select()
      .single();

    if (messageError) throw messageError;
    console.log('Message created:', message.id);

    console.log('Seed data created successfully!');
  } catch (error) {
    console.error('Error seeding data:', error);
  }
}

seedData();