# Agent Dashboard Development Guide

## Overview
Complete guide to build the Agent Dashboard using Next.js, React Query, and Supabase. Agents will use this dashboard to manage tickets, chat with customers, and view analytics.

---

## Environment Variables

Create a `.env.local` file in the project root:

```env
# Public variables (client-side)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key

# Secret variables (server-side only - NEVER expose to client)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**Where to get these values:**
1. Go to your Supabase project dashboard
2. Click on Settings (gear icon)
3. Go to API section
4. Copy `URL` → use as `NEXT_PUBLIC_SUPABASE_URL`
5. Copy `anon public` key → use as `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Copy `service_role` key → use as `SUPABASE_SERVICE_ROLE_KEY` (server-side only!)

**⚠️ IMPORTANT**: Never expose `SUPABASE_SERVICE_ROLE_KEY` in client-side code!

---

## Database Schema

### Additional Tables for Agent Dashboard

Run these SQL commands in Supabase SQL Editor (in addition to widget tables):

#### Table: agents
```sql
CREATE TABLE agents (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  avatar_url TEXT,
  status VARCHAR(20) DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'away', 'busy')),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_seen_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB
);

CREATE INDEX idx_agents_status ON agents(status);
CREATE INDEX idx_agents_is_active ON agents(is_active);
```

#### Table: agent_assignments
```sql
CREATE TABLE agent_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  unassigned_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN DEFAULT TRUE,
  UNIQUE(ticket_id, agent_id, is_active) WHERE is_active = TRUE
);

CREATE INDEX idx_agent_assignments_ticket_id ON agent_assignments(ticket_id);
CREATE INDEX idx_agent_assignments_agent_id ON agent_assignments(agent_id);
```

#### Table: ticket_events
```sql
CREATE TABLE ticket_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,
  user_id VARCHAR(255),
  user_type VARCHAR(20),
  old_value JSONB,
  new_value JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX idx_ticket_events_ticket_id ON ticket_events(ticket_id);
CREATE INDEX idx_ticket_events_created_at ON ticket_events(created_at DESC);
```

### RLS Policies for Agents

```sql
-- Enable RLS
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_events ENABLE ROW LEVEL SECURITY;

-- Agents can read all agents
CREATE POLICY "Agents can read all agents"
ON agents FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM agents a
    WHERE a.id = auth.uid() AND a.is_active = TRUE
  )
);

-- Agents can update their own profile
CREATE POLICY "Agents can update own profile"
ON agents FOR UPDATE
USING (id = auth.uid());

-- Agents can read all tickets
CREATE POLICY "Agents can read all tickets"
ON tickets FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM agents 
    WHERE agents.id = auth.uid() 
    AND agents.is_active = TRUE
  )
);

-- Agents can update tickets
CREATE POLICY "Agents can update tickets"
ON tickets FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM agents 
    WHERE agents.id = auth.uid() 
    AND agents.is_active = TRUE
  )
);

-- Agents can read all messages
CREATE POLICY "Agents can read all messages"
ON messages FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM agents 
    WHERE agents.id = auth.uid() 
    AND agents.is_active = TRUE
  )
);

-- Agents can insert messages
CREATE POLICY "Agents can create messages"
ON messages FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM agents 
    WHERE agents.id = auth.uid() 
    AND agents.is_active = TRUE
  )
);

-- Agents can manage assignments
CREATE POLICY "Agents can manage assignments"
ON agent_assignments FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM agents 
    WHERE agents.id = auth.uid() 
    AND agents.is_active = TRUE
  )
);

-- Agents can read ticket events
CREATE POLICY "Agents can read ticket events"
ON ticket_events FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM agents 
    WHERE agents.id = auth.uid() 
    AND agents.is_active = TRUE
  )
);
```

---

## Phase 1: Project Setup

### 1.1 Create Next.js Project

```bash
npx create-next-app@latest agent-dashboard --typescript --eslint --app --src-dir --tailwind --use-npm

cd agent-dashboard
```

### 1.2 Install Dependencies

```bash
npm install @supabase/supabase-js @supabase/auth-helpers-nextjs
npm install @tanstack/react-query
npm install lucide-react date-fns
npm install @headlessui/react
```

### 1.3 Folder Structure

```
src/
  app/
    (auth)/
      login/
        page.tsx
    (dashboard)/
      layout.tsx
      dashboard/
        page.tsx
      tickets/
        page.tsx
        [id]/
          page.tsx
      agents/
        page.tsx
      settings/
        page.tsx
    layout.tsx
    page.tsx
    providers.tsx
  components/
    layout/
      Header.tsx
      Sidebar.tsx
    tickets/
      TicketList.tsx
      TicketCard.tsx
    chat/
      ChatInterface.tsx
      MessageBubble.tsx
    agents/
      AgentCard.tsx
  lib/
    supabase.ts
  hooks/
    useAuth.ts
    useTickets.ts
    useMessages.ts
  types/
    index.ts
  utils/
    helpers.ts
```

---

## Phase 2: Supabase & React Query Setup

### 2.1 Create Supabase Client (`src/lib/supabase.ts`)

```typescript
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import { createClient } from '@supabase/supabase-js';

// Client-side Supabase client
export const createBrowserClient = () => {
  return createClientComponentClient();
};

// Server-side admin client (use in API routes or server components only)
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

// Types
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
  assigned_to?: string;
  shops?: {
    name: string;
    platform: string;
  };
}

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

export interface Agent {
  id: string;
  name: string;
  email: string;
  avatar_url?: string;
  status: 'online' | 'offline' | 'away' | 'busy';
  is_active: boolean;
  last_seen_at?: string;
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
```

### 2.2 Create React Query Provider (`src/app/providers.tsx`)

```typescript
'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useState } from 'react';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute
        refetchOnWindowFocus: false,
      },
    },
  }));

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
```

### 2.3 Update Root Layout (`src/app/layout.tsx`)

```typescript
import './globals.css';
import { Providers } from './providers';

export const metadata = {
  title: 'Agent Dashboard',
  description: 'Support ticket management',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
```

---

## Phase 3: Authentication

### 3.1 Create Login Page (`src/app/(auth)/login/page.tsx`)

```typescript
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createBrowserClient();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      router.push('/dashboard');
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full bg-white p-8 rounded-lg shadow">
        <h1 className="text-2xl font-bold mb-6">Agent Dashboard Login</h1>
        
        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="mb-4">
            <label className="block text-sm font-medium mb-2">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border rounded"
              required
            />
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium mb-2">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border rounded"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
```

### 3.2 Create Auth Hook (`src/hooks/useAuth.ts`)

```typescript
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = createBrowserClient();

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    };

    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        if (event === 'SIGNED_OUT') {
          router.push('/login');
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, router]);

  const signOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  return { user, loading, signOut };
}
```

### 3.3 Create Middleware (`middleware.ts` in root)

```typescript
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();
  const supabase = createMiddlewareClient({ req, res });

  const {
    data: { session },
  } = await supabase.auth.getSession();

  // If accessing protected routes without session, redirect to login
  if (!session && !req.nextUrl.pathname.startsWith('/login')) {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = '/login';
    return NextResponse.redirect(redirectUrl);
  }

  // If accessing login with session, redirect to dashboard
  if (session && req.nextUrl.pathname.startsWith('/login')) {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = '/dashboard';
    return NextResponse.redirect(redirectUrl);
  }

  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
```

---

## Phase 4: Dashboard Layout

### 4.1 Create Dashboard Layout (`src/app/(dashboard)/layout.tsx`)

```typescript
'use client';

import { useAuth } from '@/hooks/useAuth';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { loading } = useAuth();

  if (loading) {
    return <div>Loading...</div>;
  }

  return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto bg-gray-50 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
```

### 4.2 Create Header (`src/components/layout/Header.tsx`)

```typescript
'use client';

import { useAuth } from '@/hooks/useAuth';

export default function Header() {
  const { user, signOut } = useAuth();

  return (
    <header className="bg-white border-b px-6 py-4 flex items-center justify-between">
      <div>
        <h2 className="text-xl font-semibold">Agent Dashboard</h2>
      </div>
      
      <div className="flex items-center gap-4">
        <span className="text-sm text-gray-600">{user?.email}</span>
        <button
          onClick={signOut}
          className="text-sm text-red-600 hover:text-red-700"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
```

### 4.3 Create Sidebar (`src/components/layout/Sidebar.tsx`)

```typescript
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Ticket, Users, Settings } from 'lucide-react';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: Home },
  { name: 'Tickets', href: '/tickets', icon: Ticket },
  { name: 'Agents', href: '/agents', icon: Users },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-64 bg-gray-900 text-white">
      <div className="p-6">
        <h1 className="text-2xl font-bold">Support</h1>
      </div>
      
      <nav className="px-3">
        {navigation.map((item) => {
          const isActive = pathname.startsWith(item.href);
          const Icon = item.icon;
          
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg mb-1 ${
                isActive
                  ? 'bg-gray-800 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              }`}
            >
              <Icon size={20} />
              {item.name}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
```

---

## Phase 5: Ticket Management

### 5.1 Create Tickets Hook (`src/hooks/useTickets.ts`)

```typescript
'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient, withUpdatedAt, now, type Ticket } from '@/lib/supabase';

export function useTickets(agentId?: string) {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const ticketsQuery = useQuery({
    queryKey: ['tickets', agentId],
    queryFn: async () => {
      let query = supabase
        .from('tickets')
        .select(`
          *,
          shops (
            name,
            platform
          )
        `)
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (agentId) {
        query = query.eq('assigned_to', agentId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Ticket[];
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: async ({ ticketId, updates }: { ticketId: string; updates: any }) => {
      const { data, error } = await supabase
        .from('tickets')
        .update(withUpdatedAt(updates))
        .eq('id', ticketId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  const assignTicketMutation = useMutation({
    mutationFn: async ({ ticketId, agentId }: { ticketId: string; agentId: string }) => {
      const { error } = await supabase
        .from('tickets')
        .update(withUpdatedAt({ assigned_to: agentId }))
        .eq('id', ticketId);

      if (error) throw error;

      // Create assignment record
      await supabase.from('agent_assignments').insert({
        ticket_id: ticketId,
        agent_id: agentId,
        assigned_at: now(),
        is_active: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  return {
    tickets: ticketsQuery.data ?? [],
    isLoading: ticketsQuery.isLoading,
    updateTicket: updateTicketMutation.mutate,
    assignTicket: assignTicketMutation.mutate,
  };
}
```

### 5.2 Create Tickets Page (`src/app/(dashboard)/tickets/page.tsx`)

```typescript
'use client';

import { useTickets } from '@/hooks/useTickets';
import Link from 'next/link';

export default function TicketsPage() {
  const { tickets, isLoading } = useTickets();

  if (isLoading) {
    return <div>Loading tickets...</div>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">All Tickets</h1>
      
      <div className="bg-white rounded-lg shadow">
        <div className="divide-y">
          {tickets.map((ticket) => (
            <Link
              key={ticket.id}
              href={`/tickets/${ticket.id}`}
              className="block p-4 hover:bg-gray-50"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium">{ticket.subject}</h3>
                  <p className="text-sm text-gray-600">
                    {ticket.shops?.name} • {ticket.shops?.platform}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {ticket.unread_count > 0 && (
                    <span className="bg-blue-600 text-white px-2 py-1 rounded-full text-xs">
                      {ticket.unread_count}
                    </span>
                  )}
                  <span className={`px-3 py-1 rounded text-sm ${
                    ticket.status === 'open' ? 'bg-green-100 text-green-800' :
                    ticket.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {ticket.status}
                  </span>
                  <span className={`px-3 py-1 rounded text-sm ${
                    ticket.priority === 'urgent' ? 'bg-red-100 text-red-800' :
                    ticket.priority === 'high' ? 'bg-orange-100 text-orange-800' :
                    ticket.priority === 'medium' ? 'bg-blue-100 text-blue-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {ticket.priority}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
```

---

## Phase 6: Chat Interface

### 6.1 Create Messages Hook (`src/hooks/useMessages.ts`)

```typescript
'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient, withTimestamps, now, type Message } from '@/lib/supabase';
import { useEffect } from 'react';

export function useMessages(ticketId: string, agentId: string) {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const messagesQuery = useQuery({
    queryKey: ['messages', ticketId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('messages')
        .select(`
          *,
          attachments (*)
        `)
        .eq('ticket_id', ticketId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return data as Message[];
    },
  });

  // Real-time subscription
  useEffect(() => {
    const channel = supabase
      .channel('messages-changes')
      .on('postgres_changes', 
        { 
          event: '*', 
          schema: 'public', 
          table: 'messages',
          filter: `ticket_id=eq.${ticketId}`
        }, 
        () => {
          queryClient.invalidateQueries({ queryKey: ['messages', ticketId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticketId, supabase, queryClient]);

  const sendMessageMutation = useMutation({
    mutationFn: async ({ content, file }: { content: string; file?: File }) => {
      // Insert message
      const { data: message, error } = await supabase
        .from('messages')
        .insert(withTimestamps({
          ticket_id: ticketId,
          content,
          sender_id: agentId,
          sender_type: 'support',
          read: false,
        }))
        .select()
        .single();

      if (error) throw error;

      // Upload file if provided
      if (file && message) {
        const fileExt = file.name.split('.').pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
        const filePath = `tickets/${ticketId}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('attachments')
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('attachments')
          .getPublicUrl(filePath);

        await supabase.from('attachments').insert({
          message_id: message.id,
          file_url: publicUrl,
          file_name: file.name,
          file_type: file.type,
          file_size: file.size,
          storage_path: filePath,
          created_at: now(),
        });
      }

      // Update ticket
      await supabase
        .from('tickets')
        .update({
          last_message_at: now(),
          updated_at: now(),
        })
        .eq('id', ticketId);

      return message;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', ticketId] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  return {
    messages: messagesQuery.data ?? [],
    isLoading: messagesQuery.isLoading,
    sendMessage: sendMessageMutation.mutate,
    isSending: sendMessageMutation.isPending,
  };
}
```

### 6.2 Create Ticket Detail Page (`src/app/(dashboard)/tickets/[id]/page.tsx`)

```typescript
'use client';

import { useAuth } from '@/hooks/useAuth';
import { useMessages } from '@/hooks/useMessages';
import { useState, useRef, useEffect } from 'react';
import { Paperclip, Send } from 'lucide-react';

export default function TicketDetailPage({ params }: { params: { id: string } }) {
  const { user } = useAuth();
  const { messages, sendMessage, isSending } = useMessages(params.id, user?.id || '');
  const [newMessage, setNewMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() && !file) return;

    sendMessage({ content: newMessage, file: file || undefined });
    setNewMessage('');
    setFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="h-full flex flex-col bg-white rounded-lg shadow">
      <div className="p-4 border-b">
        <h2 className="text-xl font-semibold">Ticket #{params.id.slice(0, 8)}</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.sender_type === 'support' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`max-w-md rounded-lg p-3 ${
              message.sender_type === 'support'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-900'
            }`}>
              {message.content && <p>{message.content}</p>}
              {message.attachments?.map((attachment) => (
                <div key={attachment.id} className="mt-2">
                  {attachment.file_type.startsWith('image/') ? (
                    <img
                      src={attachment.file_url}
                      alt={attachment.file_name}
                      className="max-w-full rounded"
                    />
                  ) : (
                    <a
                      href={attachment.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 underline"
                    >
                      <Paperclip size={16} />
                      {attachment.file_name}
                    </a>
                  )}
                </div>
              ))}
              <p className="text-xs mt-2 opacity-70">
                {new Date(message.created_at).toLocaleTimeString()}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSend} className="p-4 border-t">
        {file && (
          <div className="mb-2 text-sm text-gray-600">
            Selected: {file.name}
            <button
              type="button"
              onClick={() => {
                setFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="ml-2 text-red-600"
            >
              Remove
            </button>
          </div>
        )}
        
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-gray-600 hover:text-gray-900"
          >
            <Paperclip size={20} />
          </button>
          
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="hidden"
          />

          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 border rounded-lg"
          />

          <button
            type="submit"
            disabled={isSending || (!newMessage.trim() && !file)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
          >
            <Send size={20} />
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
```

---

## Phase 7: Deployment to Vercel

### 7.1 Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/your-username/agent-dashboard.git
git push -u origin main
```

### 7.2 Deploy to Vercel

1. Go to https://vercel.com
2. Click "New Project"
3. Import your GitHub repository
4. Configure environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (mark as sensitive)
5. Click "Deploy"

---

## Phase 8: Create First Agent

### 8.1 Create Agent User in Supabase

1. Go to Supabase Dashboard → Authentication → Users
2. Click "Add user" → Create new user
3. Enter email and password
4. Copy the user ID

### 8.2 Create Agent Record

Run in Supabase SQL Editor:

```sql
INSERT INTO agents (id, name, email, status, is_active)
VALUES (
  'user-id-from-step-1',
  'Agent Name',
  'agent@example.com',
  'online',
  true
);
```

### 8.3 Login

Use the credentials to login to your dashboard!

---

## Summary

✅ **Completed**:
- Next.js dashboard with App Router
- React Query for state management
- Supabase authentication
- Real-time ticket updates
- Chat interface with file uploads
- Supabase Storage for attachments
- Vercel deployment

🎯 **Key Features**:
- Agents can view all tickets
- Agents can chat with customers
- Real-time message updates
- File attachments via Supabase Storage
- Ticket assignment
- Status and priority management

📚 **Next Steps**:
- Add analytics and reports
- Add agent management UI
- Add notification system
- Add search and filters
- Add keyboard shortcuts

