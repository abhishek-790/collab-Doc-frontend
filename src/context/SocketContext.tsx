import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  joinDocument: (documentId: string) => void;
  leaveDocument: (documentId: string) => void;
  sendDocumentChange: (documentId: string, content: string, title: string) => void;
  sendCursorChange: (documentId: string, position: { line: number; column: number }) => void;
  sendSelectionChange: (documentId: string, selection: { start: number; end: number }) => void;
  saveVersion: (documentId: string, description?: string) => void;
}

const SocketContext = createContext<SocketContextType | null>(null);

export const useSocket = (): SocketContextType => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

interface SocketProviderProps {
  children: ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { token, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    const newSocket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    newSocket.on('connect', () => {
      console.log('Socket connected');
      setIsConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
    });

    newSocket.on('error', (error) => {
      console.error('Socket error:', error);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [isAuthenticated, token]);

  const joinDocument = useCallback((documentId: string) => {
    if (socket && isConnected) {
      socket.emit('join-document', documentId);
    }
  }, [socket, isConnected]);

  const leaveDocument = useCallback((documentId: string) => {
    if (socket && isConnected) {
      socket.emit('leave-document', documentId);
    }
  }, [socket, isConnected]);

  const sendDocumentChange = useCallback((documentId: string, content: string, title: string) => {
    if (socket && isConnected) {
      socket.emit('document-change', { documentId, content, title });
    }
  }, [socket, isConnected]);

  const sendCursorChange = useCallback((documentId: string, position: { line: number; column: number }) => {
    if (socket && isConnected) {
      socket.emit('cursor-change', { documentId, position });
    }
  }, [socket, isConnected]);

  const sendSelectionChange = useCallback((documentId: string, selection: { start: number; end: number }) => {
    if (socket && isConnected) {
      socket.emit('selection-change', { documentId, selection });
    }
  }, [socket, isConnected]);

  const saveVersion = useCallback((documentId: string, description?: string) => {
    if (socket && isConnected) {
      socket.emit('save-version', { documentId, description });
    }
  }, [socket, isConnected]);

  const value: SocketContextType = {
    socket,
    isConnected,
    joinDocument,
    leaveDocument,
    sendDocumentChange,
    sendCursorChange,
    sendSelectionChange,
    saveVersion
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

export default SocketContext;
