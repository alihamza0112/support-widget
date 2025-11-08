import React, { useState, useEffect, useRef } from 'react';
import { supabase, getTicketMessages, withTimestamps, now, type Message, type Ticket } from '../supabase';
import { markMessagesAsRead } from '../utilss/tickets';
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