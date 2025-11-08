import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, orderBy, limit, where, Timestamp, QuerySnapshot } from 'firebase/firestore';
import type { DocumentData } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Firebase configuration
const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID || import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: process.env.VITE_FIREBASE_MEASUREMENT_ID || import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Types
export interface Message {
  id: string;
  content: string;
  senderId: string;
  senderType: 'user' | 'support';
  createdAt: Timestamp;
  updatedAt: Timestamp;
  read: boolean;
  imageUrl?: string;
  attachments?: Array<{
    fileUrl: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    storagePath: string;
  }>;
}

export interface Ticket {
  id: string;
  shopId: string;
  subject: string;
  status: 'open' | 'closed';
  createdAt: Timestamp;
  updatedAt: Timestamp;
  unreadCount: number;
}

// Firebase queries
export const getTickets = (shopId: string) => {
  const ticketsRef = collection(db, 'tickets');
  return query(
    ticketsRef,
    where('shopId', '==', shopId),
    orderBy('updatedAt', 'desc')
  );
};

// Helper function to get tickets without ordering (fallback)
export const getTicketsWithoutOrder = (shopId: string) => {
  const ticketsRef = collection(db, 'tickets');
  return query(
    ticketsRef,
    where('shopId', '==', shopId)
  );
};

export const getTicketMessages = (ticketId: string) => {
  const messagesRef = collection(db, 'tickets', ticketId, 'messages');
  return query(
    messagesRef,
    orderBy('createdAt', 'asc')
  );
};

// Real-time listener for tickets
export const onSnapshot = (query: any, callback: (snapshot: QuerySnapshot<DocumentData>) => void) => {
  return import('firebase/firestore').then(({ onSnapshot: realOnSnapshot }) => {
    return realOnSnapshot(query, callback);
  });
};

// TypeScript module declarations for firebase
// Remove if you add @types/firebase or official types
// @ts-ignore
declare module 'firebase/firestore';
// @ts-ignore
declare module 'firebase/storage'; 