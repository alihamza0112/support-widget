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