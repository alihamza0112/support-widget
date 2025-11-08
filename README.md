# Support Widget & Agent Dashboard

A complete support system with embedded widget and agent dashboard, powered by Supabase.

## 📚 Documentation

This project consists of two main components:

### 1. **Support Widget** (This Repository)
Embeddable widget for WordPress, Shopify, and custom platforms.

👉 **[Read WIDGET_MIGRATION.md](./WIDGET_MIGRATION.md)** for complete setup guide

**Environment Variables:**
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

### 2. **Agent Dashboard** (Separate Project)
Next.js dashboard for agents to manage tickets and chat with customers.

👉 **[Read AGENT_DASHBOARD.md](./AGENT_DASHBOARD.md)** for complete setup guide

**Environment Variables:**
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key  # Server-side only!
```

## 🚀 Quick Start

### Widget Setup
```bash
# Install dependencies
npm install

# Create .env file
cp .env.example .env
# Add your Supabase credentials

# Run development server
npm run dev

# Build for production
npm run build
```

### Integration Example
```html
<script src="https://your-domain.com/support-widget.umd.js"></script>
<script>
  SupportWidget.init({ 
    shopId: 'your_shop_id',
    theme: 'light',
    position: 'bottom-right'
  });
</script>
```

## 🔑 Get Supabase Credentials

1. Go to https://supabase.com
2. Create a new project
3. Go to Settings → API
4. Copy:
   - Project URL → `VITE_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `VITE_SUPABASE_ANON_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (agent dashboard only, server-side)

## 📦 Tech Stack

### Widget
- React + TypeScript + Vite
- Supabase (database, storage, real-time)
- Embeddable UMD build

### Agent Dashboard
- Next.js 14 (App Router)
- React Query (state management)
- Supabase (database, auth, storage, real-time)
- Tailwind CSS
- Deployed on Vercel

## 📖 Features

### Widget
- ✅ Create support tickets
- ✅ Real-time chat with agents
- ✅ File attachments (via Supabase Storage)
- ✅ Unread message notifications
- ✅ Multi-platform support (WordPress, Shopify, custom)
- ✅ Customizable theme and position

### Agent Dashboard
- ✅ View all tickets
- ✅ Real-time chat with customers
- ✅ Assign tickets to agents
- ✅ Update ticket status and priority
- ✅ File attachments (via Supabase Storage)
- ✅ Agent authentication
- ✅ Real-time notifications

## 📝 Development Approach

**Code-First**: All business logic is handled in application code (no database functions/triggers)
- Always include `created_at` and `updated_at` timestamps manually
- Update ticket `unread_count` in code when messages are sent
- Handle all validations and business rules in TypeScript

## 📄 License

MIT
