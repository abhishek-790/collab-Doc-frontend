import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import { format } from 'date-fns';
import type { Document, Version, ActiveUser, User } from '../types';

const Editor: React.FC = () => {
  const { id: documentId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, isConnected, joinDocument, leaveDocument, sendDocumentChange, saveVersion } = useSocket();
  
  const [document, setDocument] = useState<Document | null>(null);
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [showVersions, setShowVersions] = useState(false);
  const [showCollaborators, setShowCollaborators] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLocalChange = useRef(false);

  // Fetch document data
  useEffect(() => {
    const fetchDocument = async () => {
      try {
        const response = await api.get(`/documents/${documentId}`);
        const doc = response.data.data.document;
        setDocument(doc);
        setContent(doc.content);
        setTitle(doc.title);
      } catch (error: any) {
        console.error('Error fetching document:', error);
        if (error.response?.status === 404 || error.response?.status === 403) {
          navigate('/');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchDocument();
  }, [documentId, navigate]);

  // Join document room when connected
  useEffect(() => {
    if (isConnected && documentId) {
      joinDocument(documentId);
    }

    return () => {
      if (isConnected && documentId) {
        leaveDocument(documentId);
      }
    };
  }, [isConnected, documentId, joinDocument, leaveDocument]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    socket.on('document-loaded', (data: { document: Document }) => {
      setDocument(data.document);
      if (!isLocalChange.current) {
        setContent(data.document.content);
        setTitle(data.document.title);
      }
    });

    socket.on('document-updated', (data: { content: string; title: string; updatedAt: string }) => {
      if (!isLocalChange.current) {
        setContent(data.content);
        setTitle(data.title);
      }
      setLastSaved(new Date(data.updatedAt));
    });

    socket.on('active-users', (data: { users: ActiveUser[] }) => {
      setActiveUsers(data.users);
    });

    socket.on('user-joined', (data: { user: { username: string } }) => {
      console.log(`${data.user.username} joined`);
    });

    socket.on('user-left', (data: { username: string }) => {
      console.log(`${data.username} left`);
    });

    socket.on('version-saved', (data: { version: Version }) => {
      setVersions(prev => [data.version, ...prev]);
    });

    socket.on('error', (error: { message: string }) => {
      console.error('Socket error:', error);
    });

    return () => {
      socket.off('document-loaded');
      socket.off('document-updated');
      socket.off('active-users');
      socket.off('user-joined');
      socket.off('user-left');
      socket.off('version-saved');
      socket.off('error');
    };
  }, [socket]);

  // Auto-save with debounce
  const handleContentChange = useCallback((newContent: string) => {
    isLocalChange.current = true;
    setContent(newContent);
    setSaving(true);

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      if (documentId) {
        sendDocumentChange(documentId, newContent, title);
      }
      setSaving(false);
      setLastSaved(new Date());
      isLocalChange.current = false;
    }, 500);
  }, [documentId, title, sendDocumentChange]);

  const handleTitleChange = useCallback((newTitle: string) => {
    isLocalChange.current = true;
    setTitle(newTitle);
    setSaving(true);

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      if (documentId) {
        sendDocumentChange(documentId, content, newTitle);
      }
      setSaving(false);
      setLastSaved(new Date());
      isLocalChange.current = false;
    }, 500);
  }, [documentId, content, sendDocumentChange]);

  // Fetch versions
  const fetchVersions = async () => {
    try {
      const response = await api.get(`/versions/${documentId}`);
      setVersions(response.data.data.versions);
    } catch (error) {
      console.error('Error fetching versions:', error);
    }
  };

  const handleSaveVersion = () => {
    const description = prompt('Enter version description (optional):');
    if (documentId) {
      saveVersion(documentId, description || `Manual save by ${user?.username}`);
    }
  };

  const restoreVersion = async (versionId: string) => {
    if (!window.confirm('Are you sure you want to restore this version? Current changes will be saved as a new version first.')) {
      return;
    }

    try {
      const response = await api.post(`/versions/${documentId}/${versionId}/restore`);
      const restoredDoc = response.data.data.document;
      setContent(restoredDoc.content);
      setTitle(restoredDoc.title);
      setShowVersions(false);
      fetchVersions();
    } catch (error) {
      console.error('Error restoring version:', error);
      alert('Failed to restore version');
    }
  };

  // Search users for collaboration
  const searchUsers = async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await api.get(`/auth/users/search?q=${encodeURIComponent(query)}`);
      setSearchResults(response.data.data.users);
    } catch (error) {
      console.error('Error searching users:', error);
    }
  };

  const addCollaborator = async (userId: string) => {
    try {
      const response = await api.post(`/documents/${documentId}/collaborators`, {
        userId,
        permission: 'write'
      });
      setDocument(response.data.data.document);
      setSearchQuery('');
      setSearchResults([]);
    } catch (error: any) {
      console.error('Error adding collaborator:', error);
      alert(error.response?.data?.message || 'Failed to add collaborator');
    }
  };

  const removeCollaborator = async (userId: string) => {
    if (!window.confirm('Remove this collaborator?')) return;

    try {
      const response = await api.delete(`/documents/${documentId}/collaborators/${userId}`);
      setDocument(response.data.data.document);
    } catch (error) {
      console.error('Error removing collaborator:', error);
    }
  };

  const isOwner = document?.owner?._id === user?.id || document?.owner?.id === user?.id;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="flex items-center justify-between px-4 h-14 gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <Link 
              to="/" 
              className="text-gray-500 hover:text-gray-700 font-medium flex items-center gap-1 shrink-0"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              <span className="hidden sm:inline">Back</span>
            </Link>
            <input
              type="text"
              className="flex-1 max-w-md px-3 py-1.5 text-lg font-semibold border-0 bg-transparent hover:bg-gray-100 focus:bg-gray-100 rounded-lg outline-none transition-colors"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="Untitled Document"
            />
            <span className="text-sm text-gray-400 shrink-0 hidden sm:block">
              {saving ? 'Saving...' : lastSaved ? `Saved ${format(lastSaved, 'h:mm a')}` : 'All changes saved'}
            </span>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Active Users */}
            <div className="flex -space-x-2">
              {activeUsers.slice(0, 5).map((u) => (
                <img
                  key={u.id}
                  src={u.avatar || `https://ui-avatars.com/api/?name=${u.username}&background=6366f1&color=fff`}
                  alt={u.username}
                  className="w-8 h-8 rounded-full border-2 border-white"
                  title={u.username}
                />
              ))}
              {activeUsers.length > 5 && (
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 text-xs font-medium flex items-center justify-center border-2 border-white">
                  +{activeUsers.length - 5}
                </div>
              )}
            </div>
            
            <button 
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              onClick={handleSaveVersion}
            >
              💾 Save
            </button>
            
            <button 
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              onClick={() => {
                setShowVersions(true);
                fetchVersions();
              }}
            >
              📜 History
            </button>
            
            {isOwner && (
              <button 
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
                onClick={() => setShowCollaborators(true)}
              >
                👥 <span className="hidden sm:inline">Share</span>
              </button>
            )}
            
            {!isOwner && (
              <button 
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                onClick={() => setShowCollaborators(true)}
              >
                👥 <span className="hidden sm:inline">Team</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Editor */}
      <main className="flex-1 flex">
        <textarea
          ref={editorRef}
          className="flex-1 p-6 sm:p-10 text-base leading-relaxed resize-none bg-white border-0 outline-none font-sans"
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          placeholder="Start typing..."
        />
      </main>

      {/* Version History Modal */}
      {showVersions && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowVersions(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h3 className="text-xl font-semibold text-gray-800">Version History</h3>
              <button className="text-gray-400 hover:text-gray-600 text-2xl leading-none" onClick={() => setShowVersions(false)}>×</button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {versions.length === 0 ? (
                <p className="text-gray-500 text-center py-8">No versions saved yet</p>
              ) : (
                <div className="space-y-3">
                  {versions.map(version => (
                    <div key={version._id} className="flex items-start justify-between gap-4 p-4 bg-gray-50 rounded-xl">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1">
                          <span className="font-semibold text-gray-800">Version {version.versionNumber}</span>
                          <span className="text-sm text-gray-400">
                            {format(new Date(version.createdAt), 'MMM d, yyyy h:mm a')}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 truncate">{version.description}</p>
                        <p className="text-xs text-gray-400 mt-1">
                          By {version.createdBy?.username || 'Unknown'}
                        </p>
                      </div>
                      <button 
                        className="shrink-0 px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
                        onClick={() => restoreVersion(version._id)}
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Collaborators Modal */}
      {showCollaborators && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowCollaborators(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h3 className="text-xl font-semibold text-gray-800">{isOwner ? 'Share Document' : 'Collaborators'}</h3>
              <button className="text-gray-400 hover:text-gray-600 text-2xl leading-none" onClick={() => setShowCollaborators(false)}>×</button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {/* Search Users - Only for owner */}
              {isOwner && (
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Add collaborators</label>
                  <input
                    type="text"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all outline-none"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      searchUsers(e.target.value);
                    }}
                    placeholder="Search by username or email"
                  />
                  {searchResults.length > 0 && (
                    <div className="mt-2 border border-gray-200 rounded-lg max-h-40 overflow-y-auto">
                      {searchResults.map(u => (
                        <div 
                          key={u._id || u.id} 
                          className="flex items-center gap-3 p-3 hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => addCollaborator(u._id || u.id)}
                        >
                          <img 
                            src={u.avatar || `https://ui-avatars.com/api/?name=${u.username}&background=6366f1&color=fff`}
                            alt={u.username}
                            className="w-8 h-8 rounded-full"
                          />
                          <div>
                            <div className="font-medium text-gray-800">{u.username}</div>
                            <div className="text-sm text-gray-500">{u.email}</div>
                          </div>
                          <span className="ml-auto text-indigo-600 text-sm font-medium">+ Add</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              
              {/* Online Status */}
              {activeUsers.length > 0 && (
                <div className="mb-6">
                  <h4 className="text-sm font-medium text-gray-500 mb-3 flex items-center gap-2">
                    <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                    Currently online ({activeUsers.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {activeUsers.map(u => (
                      <div key={u.id} className="flex items-center gap-2 px-3 py-1.5 bg-green-50 rounded-full">
                        <img 
                          src={u.avatar || `https://ui-avatars.com/api/?name=${u.username}&background=6366f1&color=fff`}
                          alt={u.username}
                          className="w-6 h-6 rounded-full"
                        />
                        <span className="text-sm font-medium text-green-700">{u.username}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Current Collaborators */}
              <div>
                <h4 className="text-sm font-medium text-gray-500 mb-3">Team members</h4>
                <div className="space-y-2">
                  {/* Owner */}
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <img 
                      src={document?.owner?.avatar || `https://ui-avatars.com/api/?name=${document?.owner?.username}&background=6366f1&color=fff`}
                      alt={document?.owner?.username}
                      className="w-10 h-10 rounded-full"
                    />
                    <div className="flex-1">
                      <div className="font-medium text-gray-800">{document?.owner?.username}</div>
                      <div className="text-sm text-gray-500">Owner</div>
                    </div>
                  </div>
                  
                  {/* Collaborators */}
                  {document?.collaborators?.map(collab => (
                    <div key={collab.user._id || collab.user.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <img 
                        src={collab.user.avatar || `https://ui-avatars.com/api/?name=${collab.user.username}&background=6366f1&color=fff`}
                        alt={collab.user.username}
                        className="w-10 h-10 rounded-full"
                      />
                      <div className="flex-1">
                        <div className="font-medium text-gray-800">{collab.user.username}</div>
                        <div className="text-sm text-gray-500 capitalize">{collab.permission}</div>
                      </div>
                      {isOwner && (
                        <button 
                          className="px-3 py-1.5 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                          onClick={() => removeCollaborator(collab.user._id || collab.user.id)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                  
                  {(!document?.collaborators || document.collaborators.length === 0) && (
                    <p className="text-sm text-gray-400 text-center py-4">
                      {isOwner ? 'No collaborators yet. Search above to add people!' : 'No other collaborators'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Editor;
