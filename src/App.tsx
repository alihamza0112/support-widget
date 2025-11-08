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