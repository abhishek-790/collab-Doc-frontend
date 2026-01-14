import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { format } from 'date-fns';
import type { Document } from '../types';

const Dashboard: React.FC = () => {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      const response = await api.get('/documents');
      setDocuments(response.data.data.documents);
    } catch (error) {
      console.error('Error fetching documents:', error);
    } finally {
      setLoading(false);
    }
  };

  const createDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);

    try {
      const response = await api.post('/documents', {
        title: newTitle || 'Untitled Document'
      });
      const newDoc = response.data.data.document;
      navigate(`/documents/${newDoc._id}`);
    } catch (error) {
      console.error('Error creating document:', error);
    } finally {
      setCreating(false);
      setShowNewModal(false);
      setNewTitle('');
    }
  };

  const deleteDocument = async (docId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!window.confirm('Are you sure you want to delete this document?')) {
      return;
    }

    try {
      await api.delete(`/documents/${docId}`);
      setDocuments(documents.filter(d => d._id !== docId));
    } catch (error: any) {
      console.error('Error deleting document:', error);
      alert(error.response?.data?.message || 'Failed to delete document');
    }
  };

  const myDocuments = documents.filter(d => d.owner._id === user?.id || d.owner.id === user?.id);
  const sharedDocuments = documents.filter(d => d.owner._id !== user?.id && d.owner.id !== user?.id);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <h1 className="text-2xl font-bold text-indigo-600">📝 CollabDocs</h1>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3">
                <img 
                  src={user?.avatar || `https://ui-avatars.com/api/?name=${user?.username}&background=6366f1&color=fff`} 
                  alt={user?.username}
                  className="w-10 h-10 rounded-full"
                />
                <span className="font-medium text-gray-700 hidden sm:block">{user?.username}</span>
              </div>
              <button 
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                onClick={logout}
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <h2 className="text-2xl font-semibold text-gray-800">My Documents</h2>
          <button 
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors"
            onClick={() => setShowNewModal(true)}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Document
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
          </div>
        ) : (
          <>
            {myDocuments.length === 0 && sharedDocuments.length === 0 ? (
              <div className="text-center py-20">
                <div className="text-6xl mb-4">📄</div>
                <h3 className="text-xl font-semibold text-gray-800 mb-2">No documents yet</h3>
                <p className="text-gray-500 mb-6">Create your first document to get started</p>
                <button 
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors"
                  onClick={() => setShowNewModal(true)}
                >
                  Create Document
                </button>
              </div>
            ) : (
              <>
                {/* My Documents */}
                {myDocuments.length > 0 && (
                  <div className="mb-10">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {myDocuments.map(doc => (
                        <Link 
                          to={`/documents/${doc._id}`} 
                          key={doc._id}
                          className="group bg-white rounded-xl shadow-sm border border-gray-200 p-5 hover:shadow-md hover:border-indigo-200 transition-all"
                        >
                          <div className="flex items-start gap-4">
                            <div className="text-3xl">📄</div>
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-gray-800 truncate group-hover:text-indigo-600 transition-colors">
                                {doc.title}
                              </h3>
                              <p className="text-sm text-gray-500 mt-1">
                                Last edited {format(new Date(doc.updatedAt), 'MMM d, yyyy')}
                              </p>
                              <div className="flex items-center gap-2 mt-3">
                                {doc.collaborators?.length > 0 && (
                                  <span className="inline-flex items-center px-2.5 py-1 bg-indigo-50 text-indigo-600 text-xs font-medium rounded-full">
                                    {doc.collaborators.length} collaborator{doc.collaborators.length > 1 ? 's' : ''}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                              onClick={(e) => deleteDocument(doc._id, e)}
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Shared Documents */}
                {sharedDocuments.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-600 mb-4">Shared with me</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {sharedDocuments.map(doc => (
                        <Link 
                          to={`/documents/${doc._id}`} 
                          key={doc._id}
                          className="group bg-white rounded-xl shadow-sm border border-gray-200 p-5 hover:shadow-md hover:border-indigo-200 transition-all"
                        >
                          <div className="flex items-start gap-4">
                            <div className="text-3xl">📄</div>
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-gray-800 truncate group-hover:text-indigo-600 transition-colors">
                                {doc.title}
                              </h3>
                              <p className="text-sm text-gray-500 mt-1">
                                Owner: {doc.owner.username}
                              </p>
                              <p className="text-sm text-gray-400">
                                Last edited {format(new Date(doc.updatedAt), 'MMM d, yyyy')}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      {/* New Document Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowNewModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h3 className="text-xl font-semibold text-gray-800">Create New Document</h3>
              <button 
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
                onClick={() => setShowNewModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={createDocument}>
              <div className="p-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Document Title
                </label>
                <input
                  type="text"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all outline-none"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Enter document title"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-3 p-6 border-t border-gray-200">
                <button 
                  type="button" 
                  className="px-5 py-2.5 text-gray-700 font-medium bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="px-5 py-2.5 bg-indigo-600 text-white font-medium rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
                  disabled={creating}
                >
                  {creating ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
