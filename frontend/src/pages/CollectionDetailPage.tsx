import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  FaArrowLeft,
  FaShare,
  FaLock,
  FaEdit,
  FaTrash,
  FaPlus,
  FaSave,
  FaTimes,
  FaBookOpen,
  FaUser,
  FaClock,
  FaSearch,
} from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import apiClient from '../api/axios';
import { notesAPI } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Collection, Note } from '../types';
import { formatDate } from '../utils/formatDate';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';

const CollectionDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const [collection, setCollection] = useState<Collection | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Edit collection state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Delete confirmation state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Add note modal state
  const [showAddNoteModal, setShowAddNoteModal] = useState(false);
  const [availableNotes, setAvailableNotes] = useState<Note[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [noteSearch, setNoteSearch] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState('');
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [removingNoteId, setRemovingNoteId] = useState<string | null>(null);

  useEffect(() => {
    const fetchCollection = async () => {
      if (!id) return;
      setIsLoading(true);
      setErrorStatus(null);
      setErrorMessage(null);

      try {
        const response = await apiClient.get<Collection>(`/api/collections/${id}`);
        setCollection(response.data);
        setEditName(response.data.name);
        setEditDescription(response.data.description || '');
        setEditIsPublic(response.data.isPublic);
      } catch (err: any) {
        const status = err?.response?.status ?? null;
        setErrorStatus(status);
        const msg =
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          (status === 404
            ? 'Collection not found'
            : status === 403
              ? 'You do not have permission to view this collection'
              : 'Failed to load collection');
        setErrorMessage(msg);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCollection();
  }, [id]);

  const isOwner = Boolean(user && collection && collection.userId === user.id);

  const handleOpenEdit = () => {
    if (!collection) return;
    setEditName(collection.name);
    setEditDescription(collection.description || '');
    setEditIsPublic(collection.isPublic);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !editName.trim()) return;

    setIsSaving(true);
    try {
      const response = await apiClient.put<Collection>(`/api/collections/${id}`, {
        name: editName.trim(),
        description: editDescription.trim() || null,
        isPublic: editIsPublic,
      });
      setCollection(response.data);
      setIsEditing(false);
      toast.success('Collection updated successfully');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || 'Failed to update collection');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCollection = async () => {
    if (!id) return;
    setIsDeleting(true);
    try {
      await apiClient.delete(`/api/collections/${id}`);
      toast.success('Collection deleted successfully');
      navigate('/profile');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || 'Failed to delete collection');
      setIsDeleting(false);
    }
  };

  const handleOpenAddNoteModal = async () => {
    setShowAddNoteModal(true);
    setNoteSearch('');
    setSelectedNoteId('');
    setIsLoadingNotes(true);

    try {
      const data = await notesAPI.getNotes();
      const existingIds = new Set((collection?.notes || []).map((entry) => entry.note.id));
      const filtered = (data.results || []).filter((note) => !existingIds.has(note.id));
      setAvailableNotes(filtered);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to load available notes');
      setAvailableNotes([]);
    } finally {
      setIsLoadingNotes(false);
    }
  };

  const handleAddNote = async (noteIdToAdd?: string) => {
    const targetNoteId = noteIdToAdd || selectedNoteId;
    if (!id || !targetNoteId) return;

    setIsAddingNote(true);
    try {
      const response = await apiClient.post<{ id: string; note: Note }>(`/api/collections/${id}/notes`, {
        noteId: targetNoteId,
      });

      setCollection((prev) =>
        prev
          ? {
              ...prev,
              notes: [response.data, ...(prev.notes || [])],
            }
          : prev
      );
      setAvailableNotes((prev) => prev.filter((n) => n.id !== targetNoteId));
      setSelectedNoteId('');
      setShowAddNoteModal(false);
      toast.success('Note added to collection');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || 'Failed to add note to collection');
    } finally {
      setIsAddingNote(false);
    }
  };

  const handleRemoveNote = async (noteId: string) => {
    if (!id) return;
    setRemovingNoteId(noteId);
    try {
      await apiClient.delete(`/api/collections/${id}/notes/${noteId}`);
      setCollection((prev) =>
        prev
          ? {
              ...prev,
              notes: (prev.notes || []).filter((entry) => entry.note.id !== noteId),
            }
          : prev
      );
      toast.success('Note removed from collection');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.response?.data?.message || 'Failed to remove note');
    } finally {
      setRemovingNoteId(null);
    }
  };

  const filteredAvailableNotes = availableNotes.filter((note) => {
    if (!noteSearch.trim()) return true;
    const query = noteSearch.toLowerCase();
    return (
      note.title.toLowerCase().includes(query) ||
      (note.description && note.description.toLowerCase().includes(query)) ||
      (note.semester && note.semester.toLowerCase().includes(query))
    );
  });

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        <div className="glass rounded-lg p-6 mb-6">
          <LoadingSkeleton type="card" count={2} />
        </div>
      </div>
    );
  }

  if (errorMessage || !collection) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="glass rounded-lg p-8 text-center border border-red-500/20">
          <h1 className="text-2xl font-bold gradient-text mb-3">
            {errorStatus === 404
              ? 'Collection Not Found'
              : errorStatus === 403
                ? 'Access Denied'
                : 'Unable to Load Collection'}
          </h1>
          <p className="text-light/70 mb-6">{errorMessage || 'Collection not found'}</p>
          <Link
            to="/profile"
            className="inline-flex items-center px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <FaArrowLeft className="mr-2" /> Back to Profile
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl">
      <div className="mb-4">
        <Link
          to="/profile"
          className="inline-flex items-center text-sm text-light/70 hover:text-light transition-colors"
        >
          <FaArrowLeft className="mr-2" /> Back to Profile
        </Link>
      </div>

      {/* Collection Header */}
      <div className="glass rounded-lg p-6 mb-6">
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <h2 className="text-xl font-bold gradient-text">Edit Collection</h2>
            <div>
              <label className="block text-sm font-medium mb-1">Collection Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={3}
                placeholder="Describe what this collection is about..."
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsPublic}
                  onChange={(e) => setEditIsPublic(e.target.checked)}
                  className="mr-2"
                />
                <span className="text-sm">Make this collection public</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className="bg-dark-light hover:bg-dark-light/70 text-light px-4 py-2 rounded-md text-sm flex items-center"
              >
                <FaTimes className="mr-1" /> Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm flex items-center"
              >
                <FaSave className="mr-1" /> {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-3 mb-2">
                  <h1 className="text-2xl sm:text-3xl font-bold gradient-text">{collection.name}</h1>
                  {collection.isPublic ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-400 border border-green-500/30">
                      <FaShare className="mr-1.5" /> Public
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
                      <FaLock className="mr-1.5" /> Private
                    </span>
                  )}
                </div>

                {collection.description && (
                  <p className="text-light/80 mb-4">{collection.description}</p>
                )}

                <div className="flex flex-wrap items-center gap-4 text-sm text-light/60">
                  <span className="inline-flex items-center">
                    <FaUser className="mr-1.5 text-blue-400" />
                    By{' '}
                    <Link
                      to={`/profile/${collection.user.id}`}
                      className="ml-1 text-light hover:text-blue-400 transition-colors font-medium"
                    >
                      {collection.user.name}
                    </Link>
                  </span>
                  <span className="inline-flex items-center">
                    <FaBookOpen className="mr-1.5 text-purple-400" />
                    {collection.notes?.length || 0} {collection.notes?.length === 1 ? 'note' : 'notes'}
                  </span>
                  <span className="inline-flex items-center">
                    <FaClock className="mr-1.5" />
                    Updated {formatDate(new Date(collection.updatedAt))}
                  </span>
                </div>
              </div>

              {isOwner && (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleOpenAddNoteModal}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-md text-sm flex items-center transition-colors"
                  >
                    <FaPlus className="mr-1.5" /> Add Note
                  </button>
                  <button
                    onClick={handleOpenEdit}
                    className="glass-light hover:bg-dark-light text-blue-400 px-3 py-2 rounded-md text-sm flex items-center border border-blue-500/20 transition-colors"
                  >
                    <FaEdit className="mr-1.5" /> Edit
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="glass-light hover:bg-red-900/30 text-red-400 px-3 py-2 rounded-md text-sm flex items-center border border-red-500/20 transition-colors"
                  >
                    <FaTrash className="mr-1.5" /> Delete
                  </button>
                </div>
              )}
            </div>

            {showDeleteConfirm && (
              <div className="mt-4 p-4 rounded-lg bg-red-900/20 border border-red-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-sm text-red-200">
                  Are you sure you want to delete this collection? Notes inside it will not be deleted.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={isDeleting}
                    className="px-3 py-1.5 rounded-md text-sm bg-dark-light hover:bg-dark-light/70 text-light"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteCollection}
                    disabled={isDeleting}
                    className="px-3 py-1.5 rounded-md text-sm bg-red-600 hover:bg-red-700 text-white"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Notes List */}
      <div className="glass rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold gradient-text">Notes in Collection</h2>
          {isOwner && (
            <button
              onClick={handleOpenAddNoteModal}
              className="text-sm text-blue-400 hover:text-blue-300 flex items-center transition-colors"
            >
              <FaPlus className="mr-1" /> Add Note
            </button>
          )}
        </div>

        {collection.notes && collection.notes.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {collection.notes.map((entry) => {
              const note = entry.note;
              return (
                <div
                  key={entry.id}
                  className="glass-light p-4 rounded-lg border border-blue-500/20 hover:border-blue-500/40 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <Link
                        to={`/notes/${note.id}`}
                        className="text-lg font-semibold text-light hover:text-blue-400 transition-colors"
                      >
                        {note.title}
                      </Link>
                      {isOwner && (
                        <button
                          onClick={() => handleRemoveNote(note.id)}
                          disabled={removingNoteId === note.id}
                          title="Remove note from collection"
                          className="text-red-400 hover:text-red-300 p-1 transition-colors disabled:opacity-50"
                        >
                          <FaTrash size={14} />
                        </button>
                      )}
                    </div>

                    {note.description && (
                      <p className="text-sm text-light/70 mb-3 line-clamp-2">{note.description}</p>
                    )}

                    {note.tags && note.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {note.tags.slice(0, 4).map((noteTag) => (
                          <span
                            key={noteTag.tag.id}
                            className="px-2 py-0.5 text-xs rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20"
                          >
                            {noteTag.tag.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs text-light/60 pt-2 border-t border-white/5">
                    <span>By {note.user?.name || 'Unknown'}</span>
                    <div className="flex items-center gap-3">
                      {note.semester && <span>{note.semester}</span>}
                      <Link
                        to={`/notes/${note.id}`}
                        className="text-blue-400 hover:text-blue-300 font-medium"
                      >
                        Open Note →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="glass-light p-8 rounded-lg text-center">
            <p className="text-light/70 mb-4">No notes have been added to this collection yet.</p>
            {isOwner && (
              <button
                onClick={handleOpenAddNoteModal}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm inline-flex items-center transition-colors"
              >
                <FaPlus className="mr-2" /> Add Your First Note
              </button>
            )}
          </div>
        )}
      </div>

      {/* Add Note Modal */}
      {showAddNoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="glass rounded-lg max-w-lg w-full p-6 border border-blue-500/30 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold gradient-text">Add Note to Collection</h3>
              <button
                onClick={() => setShowAddNoteModal(false)}
                className="text-light/60 hover:text-light p-1"
                aria-label="Close modal"
              >
                <FaTimes size={18} />
              </button>
            </div>

            <div className="relative mb-4">
              <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-light/50" />
              <input
                type="text"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="Search available notes..."
                className="w-full bg-dark-lighter border border-dark-accent rounded-md pl-9 pr-3 py-2 text-sm text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="overflow-y-auto flex-1 space-y-2 mb-4 pr-1">
              {isLoadingNotes ? (
                <p className="text-center text-light/60 py-6">Loading notes...</p>
              ) : filteredAvailableNotes.length > 0 ? (
                filteredAvailableNotes.map((note) => (
                  <div
                    key={note.id}
                    onClick={() => setSelectedNoteId(note.id)}
                    className={`glass-light p-3 rounded-md border cursor-pointer transition-colors ${
                      selectedNoteId === note.id
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-white/10 hover:border-blue-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-medium text-sm text-light">{note.title}</h4>
                      {note.semester && (
                        <span className="text-xs text-blue-400 shrink-0">{note.semester}</span>
                      )}
                    </div>
                    {note.description && (
                      <p className="text-xs text-light/60 mt-1 line-clamp-1">{note.description}</p>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-center text-light/60 py-6">
                  {availableNotes.length === 0
                    ? 'All available notes are already in this collection.'
                    : 'No matching notes found.'}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowAddNoteModal(false)}
                className="bg-dark-light hover:bg-dark-light/70 text-light px-4 py-2 rounded-md text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedNoteId || isAddingNote}
                onClick={() => handleAddNote()}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-md text-sm flex items-center"
              >
                <FaPlus className="mr-1.5" /> {isAddingNote ? 'Adding...' : 'Add Selected Note'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CollectionDetailPage;
