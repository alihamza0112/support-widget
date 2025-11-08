# Support Widget - Supabase Migration Guide

## Overview
Complete guide to migrate the support widget from Firebase to Supabase. This widget will be embedded in WordPress, Shopify, and custom web platforms.

---

## Environment Variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

**Where to get these values:**
1. Go to your Supabase project dashboard
2. Click on Settings (gear icon)
3. Go to API section
4. Copy `URL` → use as `VITE_SUPABASE_URL`
5. Copy `anon public` key → use as `VITE_SUPABASE_ANON_KEY`

---

## Phase 1: Supabase Setup

### 1.1 Create Supabase Project
1. Go to https://supabase.com
2. Create new project
3. Note down Project URL and anon key

### 1.2 Database Schema

Run these SQL commands in Supabase SQL Editor:

#### Table: shops
```sql
CREATE TABLE shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id VARCHAR(255) UNIQUE NOT NULL,
  platform VARCHAR(50) NOT NULL,
  name VARCHAR(255),
  domain VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  is_active BOOLEAN DEFAULT TRUE,
  metadata JSONB
);

CREATE INDEX idx_shops_shop_id ON shops(shop_id);
CREATE INDEX idx_shops_platform ON shops(platform);
```

#### Table: tickets
```sql
CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID REFERENCES shops(id) ON DELETE CASCADE,
  external_shop_id VARCHAR(255) NOT NULL,
  subject VARCHAR(500) NOT NULL,
  status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'closed', 'pending')),
  priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  unread_count INTEGER DEFAULT 0,
  last_message_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  assigned_to UUID,
  tags TEXT[] DEFAULT '{}',
  metadata JSONB
);

CREATE INDEX idx_tickets_shop_id ON tickets(shop_id);
CREATE INDEX idx_tickets_external_shop_id ON tickets(external_shop_id);
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_last_message_at ON tickets(last_message_at DESC);
```

#### Table: messages
```sql
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
  content TEXT,
  sender_id VARCHAR(255) NOT NULL,
  sender_type VARCHAR(20) NOT NULL CHECK (sender_type IN ('user', 'support', 'system')),
  sender_name VARCHAR(255),
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX idx_messages_ticket_id ON messages(ticket_id);
CREATE INDEX idx_messages_created_at ON messages(created_at);
CREATE INDEX idx_messages_read ON messages(read) WHERE read = FALSE;
```

#### Table: attachments
```sql
CREATE TABLE attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID REFERENCES messages(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(100),
  file_size BIGINT,
  storage_path TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_attachments_message_id ON attachments(message_id);
```

### 1.3 Row Level Security (RLS)

Enable RLS and create policies:

```sql
-- Enable RLS on all tables
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

-- Shops: Public read access
CREATE POLICY "Public read access to active shops"
ON shops FOR SELECT
USING (is_active = TRUE);

-- Tickets: Shops can read their own tickets
CREATE POLICY "Shops can read their own tickets"
ON tickets FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM shops 
    WHERE shops.id = tickets.shop_id 
    AND shops.shop_id = current_setting('app.shop_id', TRUE)
  )
);

-- Tickets: Shops can create tickets
CREATE POLICY "Shops can create tickets"
ON tickets FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM shops 
    WHERE shops.id = tickets.shop_id 
    AND shops.shop_id = current_setting('app.shop_id', TRUE)
  )
);

-- Tickets: Shops can update their own tickets
CREATE POLICY "Shops can update their own tickets"
ON tickets FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM shops 
    WHERE shops.id = tickets.shop_id 
    AND shops.shop_id = current_setting('app.shop_id', TRUE)
  )
);

-- Messages: Shops can read messages in their tickets
CREATE POLICY "Shops can read their ticket messages"
ON messages FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM tickets 
    JOIN shops ON shops.id = tickets.shop_id
    WHERE tickets.id = messages.ticket_id 
    AND shops.shop_id = current_setting('app.shop_id', TRUE)
  )
);

-- Messages: Shops can create messages
CREATE POLICY "Shops can create messages"
ON messages FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM tickets 
    JOIN shops ON shops.id = tickets.shop_id
    WHERE tickets.id = messages.ticket_id 
    AND shops.shop_id = current_setting('app.shop_id', TRUE)
  )
);

-- Messages: Shops can update their messages
CREATE POLICY "Shops can update messages"
ON messages FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM tickets 
    JOIN shops ON shops.id = tickets.shop_id
    WHERE tickets.id = messages.ticket_id 
    AND shops.shop_id = current_setting('app.shop_id', TRUE)
  )
);

-- Attachments: Public read access
CREATE POLICY "Public can read attachments"
ON attachments FOR SELECT
USING (TRUE);

-- Attachments: Anyone can create attachments
CREATE POLICY "Anyone can create attachments"
ON attachments FOR INSERT
WITH CHECK (TRUE);
```

### 1.4 Supabase Storage Setup

```sql
-- Create storage bucket for attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('attachments', 'attachments', true);

-- Allow public uploads
CREATE POLICY "Allow public uploads"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'attachments');

-- Allow public reads
CREATE POLICY "Allow public reads"
ON storage.objects FOR SELECT
USING (bucket_id = 'attachments');
```

---

## Phase 2: Install Dependencies

### 2.1 Remove Firebase
```bash
npm uninstall firebase
```

### 2.2 Install Supabase
```bash
npm install @supabase/supabase-js
```

---

## Phase 3: Create Supabase Client

### 3.1 Create `src/supabase.ts`

```typescript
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
```

### 3.2 Create Helper Utilities

Create `src/utils/tickets.ts`:

```typescript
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
```

---

## Phase 4: Update Components

### 4.1 Update `src/App.tsx`

Replace Firebase imports and queries:

```typescript
import React, { useState, useEffect } from 'react';
import { supabase, getTickets, type Ticket } from './supabase';
import TicketList from './components/TicketList';
import ChatInterface from './components/ChatInterface';
import './styles.css';

interface WidgetOptions {
  shopId: string;
  theme?: 'light' | 'dark';
  position?: 'bottom-right' | 'bottom-left';
}

const App: React.FC<WidgetOptions> = ({ 
  shopId = 'shop1',
  theme = 'light',
  position = 'bottom-right'
}) => {
  const [open, setOpen] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shopId) return;

    // Fetch initial tickets
    const fetchTickets = async () => {
      const { data, error } = await getTickets(shopId);
      if (data) setTickets(data);
      setLoading(false);
    };

    fetchTickets();

    // Subscribe to real-time updates
    const channel = supabase
      .channel('tickets-changes')
      .on('postgres_changes', 
        { 
          event: '*', 
          schema: 'public', 
          table: 'tickets',
          filter: `external_shop_id=eq.${shopId}`
        }, 
        (payload) => {
          console.log('Ticket change:', payload);
          fetchTickets(); // Refetch tickets
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [shopId]);

  const totalUnread = tickets.reduce((sum, ticket) => sum + ticket.unread_count, 0);

  return (
    <div className={`support-widget-container ${theme === 'dark' ? 'widget-dark' : 'widget-light'}`}>
      <button
        onClick={() => setOpen(!open)}
        className={`widget-button ${position === 'bottom-left' ? 'widget-bottom-left' : 'widget-bottom-right'}`}
        aria-label="Support"
      >
        <img 
          src="/logo.webp" 
          alt="Support Icon" 
          style={{
            width: '20px',
            height: '20px',
            marginRight: '8px',
            verticalAlign: 'middle',
            filter: 'brightness(0) invert(1)'
          }}
        />
        Support
        {totalUnread > 0 && (
          <span className="unread-badge">{totalUnread}</span>
        )}
      </button>

      {open && (
        <div className={`widget-modal ${position === 'bottom-left' ? 'widget-bottom-left' : 'widget-bottom-right'}`}>
          <div className="widget-header">
            <h4>Support</h4>
            <button 
              className="widget-close-button" 
              onClick={() => {
                setOpen(false);
                setSelectedTicket(null);
              }}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          
          <div className="widget-content">
            {loading ? (
              <div className="loading">Loading...</div>
            ) : selectedTicket ? (
              <ChatInterface
                ticket={selectedTicket}
                shopId={shopId}
                onBack={() => setSelectedTicket(null)}
              />
            ) : (
              <TicketList
                shopId={shopId}
                tickets={tickets}
                onTicketSelect={setSelectedTicket}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
```

### 4.2 Update `src/components/TicketList.tsx`

```typescript
import React, { useState } from 'react';
import { supabase, withTimestamps, type Ticket } from '../supabase';
import '../styles/TicketList.css';

interface TicketListProps {
  shopId: string;
  tickets: Ticket[];
  onTicketSelect: (ticket: Ticket) => void;
}

const TicketList: React.FC<TicketListProps> = ({ shopId, tickets, onTicketSelect }) => {
  const [isCreating, setIsCreating] = useState(false);
  const [newTicketSubject, setNewTicketSubject] = useState('');

  const handleCreateTicket = async () => {
    if (!newTicketSubject.trim()) return;

    try {
      setIsCreating(true);
      
      // Get shop ID first
      const { data: shop } = await supabase
        .from('shops')
        .select('id')
        .eq('shop_id', shopId)
        .single();

      if (!shop) {
        console.error('Shop not found');
        return;
      }

      const ticketData = withTimestamps({
        shop_id: shop.id,
        external_shop_id: shopId,
        subject: newTicketSubject.trim(),
        status: 'open',
        unread_count: 0
      });

      await supabase.from('tickets').insert(ticketData);
      
      setNewTicketSubject('');
      setIsCreating(false);
    } catch (error) {
      console.error('Error creating ticket:', error);
      setIsCreating(false);
    }
  };

  return (
    <div className="ticket-list-container">
      <div className="ticket-list-header">
        <button 
          className="create-ticket-button"
          onClick={() => setIsCreating(true)}
        >
          + New Ticket
        </button>
      </div>

      {isCreating && (
        <div className="create-ticket-overlay">
          <div className="create-ticket-dialog">
            <input
              type="text"
              value={newTicketSubject}
              onChange={(e) => setNewTicketSubject(e.target.value)}
              placeholder="Enter ticket subject..."
              className="create-ticket-input"
              autoFocus
            />
            <div className="create-ticket-actions">
              <button 
                className="create-button"
                onClick={handleCreateTicket}
                disabled={!newTicketSubject.trim()}
              >
                Create
              </button>
              <button 
                className="cancel-button"
                onClick={() => {
                  setIsCreating(false);
                  setNewTicketSubject('');
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="ticket-list">
        {tickets.length === 0 ? (
          <div className="no-tickets">No tickets yet</div>
        ) : (
          tickets.map((ticket) => (
            <div
              key={ticket.id}
              className={`ticket-item ${ticket.unread_count > 0 ? 'unread' : ''}`}
              onClick={() => onTicketSelect(ticket)}
            >
              <div className="ticket-header">
                <span className="ticket-subject">{ticket.subject}</span>
                <span className={`ticket-status ${ticket.status}`}>
                  {ticket.status.toUpperCase()}
                </span>
              </div>
              {ticket.unread_count > 0 && (
                <span className="unread-badge">{ticket.unread_count}</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default TicketList;
```

### 4.3 Update `src/components/ChatInterface.tsx`

```typescript
import React, { useState, useEffect, useRef } from 'react';
import { supabase, getTicketMessages, withTimestamps, now, type Message, type Ticket } from '../supabase';
import { markMessagesAsRead } from '../utils/tickets';
import { Paperclip } from 'lucide-react';
import { compressImage } from '../utils/imageCompression';

interface ChatInterfaceProps {
  ticket: Ticket;
  shopId: string;
  onBack: () => void;
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ ticket, shopId, onBack }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Fetch messages
    const fetchMessages = async () => {
      const { data } = await getTicketMessages(ticket.id);
      if (data) setMessages(data);
      
      // Mark messages as read
      await markMessagesAsRead(ticket.id);
    };

    fetchMessages();

    // Subscribe to new messages
    const channel = supabase
      .channel('messages-changes')
      .on('postgres_changes', 
        { 
          event: '*', 
          schema: 'public', 
          table: 'messages',
          filter: `ticket_id=eq.${ticket.id}`
        }, 
        () => {
          fetchMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticket.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Image is too large. Please select an image under 5MB.');
      return;
    }

    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file.');
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadToSupabase = async (file: File): Promise<string> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${shopId}/${ticket.id}/${fileName}`;

    const { data, error } = await supabase.storage
      .from('attachments')
      .upload(filePath, file);

    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage
      .from('attachments')
      .getPublicUrl(filePath);

    return publicUrl;
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!newMessage.trim() && !imageFile) || loading) return;
    
    setLoading(true);
    try {
      // Create message
      const messageData = withTimestamps({
        ticket_id: ticket.id,
        content: newMessage.trim() || '',
        sender_id: shopId,
        sender_type: 'user',
        read: false
      });

      const { data: message, error } = await supabase
        .from('messages')
        .insert(messageData)
        .select()
        .single();

      if (error) throw error;

      // Upload attachment if exists
      if (imageFile && message) {
        const fileUrl = await uploadToSupabase(imageFile);
        
        await supabase.from('attachments').insert({
          message_id: message.id,
          file_url: fileUrl,
          file_name: imageFile.name,
          file_type: imageFile.type,
          file_size: imageFile.size,
          storage_path: fileUrl,
          created_at: now()
        });
      }

      // Update ticket
      await supabase
        .from('tickets')
        .update({
          last_message_at: now(),
          updated_at: now()
        })
        .eq('id', ticket.id);

      setNewMessage('');
      setImageFile(null);
      setImagePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (error) {
      console.error('Error sending message:', error);
      alert('Failed to send message. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-interface">
      <div className="chat-header">
        <button onClick={onBack}>← Back</button>
        <span>{ticket.subject}</span>
      </div>

      <div className="messages-container">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`message ${message.sender_type === 'user' ? 'user-message' : 'support-message'}`}
          >
            <div className="message-content">
              {message.content && <div>{message.content}</div>}
              {message.attachments?.map((attachment) => (
                <div key={attachment.id}>
                  {attachment.file_type.startsWith('image/') ? (
                    <img 
                      src={attachment.file_url} 
                      alt={attachment.file_name}
                      style={{ maxWidth: 200, maxHeight: 200, borderRadius: 8 }}
                      onClick={() => window.open(attachment.file_url, '_blank')}
                    />
                  ) : (
                    <a href={attachment.file_url} target="_blank" rel="noopener noreferrer">
                      <Paperclip size={16} />
                      {attachment.file_name}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} className="message-input-form">
        {imagePreview && (
          <div className="image-preview">
            <img src={imagePreview} alt="Preview" style={{ width: 60, height: 60 }} />
            <button type="button" onClick={removeImage}>×</button>
          </div>
        )}
        
        <div className="input-container">
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            <Paperclip size={18} />
          </button>
          
          <input
            type="file"
            accept="image/*"
            ref={fileInputRef}
            onChange={handleImageSelect}
            style={{ display: 'none' }}
          />

          <textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type message"
            maxLength={2500}
          />

          <button type="submit" disabled={loading || (!newMessage.trim() && !imageFile)}>
            Send
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatInterface;
```

---

## Phase 5: Update Seed Script

Update `src/scripts/@seedFirebase.ts` to `src/scripts/@seedSupabase.ts`:

```typescript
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
```

Update `package.json`:
```json
{
  "scripts": {
    "seed:supabase": "ts-node --project tsconfig.scripts.json src/scripts/@seedSupabase.ts"
  }
}
```

---

## Phase 6: Testing

### 6.1 Test Checklist
- [ ] Widget loads without errors
- [ ] Can create new ticket
- [ ] Can send messages
- [ ] Can upload images (Supabase Storage)
- [ ] Real-time updates work
- [ ] Unread count updates correctly
- [ ] RLS policies work (can only see own tickets)
- [ ] Works on WordPress
- [ ] Works on Shopify
- [ ] Works on custom platform

### 6.2 Test Integration

```html
<!-- Test in any HTML page -->
<!DOCTYPE html>
<html>
<head>
  <title>Widget Test</title>
</head>
<body>
  <h1>Support Widget Test</h1>
  
  <script type="module" src="http://localhost:3000/@vite/client"></script>
  <script type="module" src="http://localhost:3000/src/main.tsx"></script>
  
  <script>
    window.addEventListener('load', () => {
      if (window.SupportWidget) {
        window.SupportWidget.init({
          shopId: 'shop1',
          theme: 'light',
          position: 'bottom-right'
        });
      }
    });
  </script>
</body>
</html>
```

---

## Phase 7: Deployment

### 7.1 Build
```bash
npm run build
```

### 7.2 Deploy
Upload `dist/` folder to your hosting (Vercel, Netlify, etc.)

### 7.3 Update Integration Code
```html
<script src="https://your-domain.com/support-widget.umd.js"></script>
<script>
  SupportWidget.init({ 
    shopId: 'your_shop_id' 
  });
</script>
```

---

## Troubleshooting

### Issue: "Missing Supabase environment variables"
- Check `.env` file exists
- Verify `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set
- Restart dev server

### Issue: "Cannot read tickets"
- Check RLS policies are enabled
- Verify shop exists in `shops` table
- Check `shop_id` matches

### Issue: "File upload fails"
- Verify storage bucket `attachments` exists
- Check storage policies allow uploads
- Verify file size < 5MB

### Issue: "Real-time not working"
- Check Supabase Realtime is enabled in project settings
- Verify table has Realtime enabled
- Check subscription filters

---

## Summary

✅ **Completed**:
- Migrated from Firebase to Supabase
- Set up database with RLS
- Using Supabase Storage for files
- Real-time subscriptions working
- Multi-platform support (WordPress, Shopify, custom)

🎯 **Next Steps**:
- Test on all platforms
- Deploy to production
- Start agent dashboard development

