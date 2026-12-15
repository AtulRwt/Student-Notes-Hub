import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FaPlus, FaSearch, FaTrash, FaExternalLinkAlt, FaBookOpen } from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import apiClient from '../api/axios';
import { notesAPI } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Note } from '../types';
import NoteCard from '../components/notes/NoteCard';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';

const MyNotesPage = () => {
  const { user } = useAuthStore();
  const [notes, setNotes] = useState<Note[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const fetchMyNotes = async () => {
      if (!user?.id) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);
      try {
        const response = await apiClient.get<Note[]>(`/api/users/${user.id}/notes`);
        setNotes(Array.isArray(response.data) ? response.data : []);
      } catch (err: any) {
        console.error('Error fetching user notes:', err);
        setError(err.response?.data?.error || err.response?.data?.message || 'Failed to load your notes');
        setNotes([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchMyNotes();
  }, [user?.id]);

  const semesters = useMemo(() => {
    const unique = new Set(notes.map((n) => n.semester).filter(Boolean));
    return Array.from(unique).sort();
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return notes.filter((note) => {
      const matchesSemester = !selectedSemester || note.semester === selectedSemester;
      if (!matchesSemester) return false;
      if (!query) return true;

      const inTitle = note.title.toLowerCase().includes(query);
      const inDescription = note.description?.toLowerCase().includes(query);
      const inTags = note.tags?.some((t) => t.tag.name.toLowerCase().includes(query));
      return inTitle || inDescription || inTags;
    });
  }, [notes, searchQuery, selectedSemester]);

  const handleDeleteNote = async (noteId: string) => {
    if (!window.confirm('Are you sure you want to delete this note?')) {
      return;
    }

    setDeletingId(noteId);
    try {
      await notesAPI.deleteNote(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      toast.success('Note deleted successfully');
    } catch (err: any) {
      console.error('Error deleting note:', err);
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Failed to delete note');
    } finally {
      setDeletingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-6">
          <h1 className="gradient-text text-3xl font-bold">My Notes</h1>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <LoadingSkeleton type="card" count={3} />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="gradient-text text-3xl font-bold">My Notes</h1>
          <p className="text-light/70 text-sm mt-1">
            Manage and filter all notes you have uploaded ({notes.length})
          </p>
        </div>

        <Link
          to="/notes/create"
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium inline-flex items-center transition-colors"
        >
          <FaPlus className="mr-2" /> Upload New Note
        </Link>
      </div>

      {error && (
        <div className="bg-red-900/20 text-red-400 p-4 rounded-lg mb-6 border border-red-500/20">
          <p>{error}</p>
        </div>
      )}

      {/* Search & Semester Filter */}
      <div className="glass p-4 rounded-lg mb-6 flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-light/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, description, or tag..."
            className="w-full bg-dark-lighter border border-dark-accent rounded-md pl-9 pr-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <select
          value={selectedSemester}
          onChange={(e) => setSelectedSemester(e.target.value)}
          className="bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500 md:w-52"
        >
          <option value="">All Semesters</option>
          {semesters.map((semester) => (
            <option key={semester} value={semester}>
              {semester}
            </option>
          ))}
        </select>
      </div>

      {/* Notes Grid */}
      {filteredNotes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredNotes.map((note) => (
            <div key={note.id} className="flex flex-col">
              <NoteCard note={note} searchTerm={searchQuery} />
              <div className="glass-light px-4 py-2 rounded-b-lg border-t border-dark-accent/20 flex justify-between items-center text-xs mt-1">
                <Link
                  to={`/notes/${note.id}`}
                  className="text-blue-400 hover:text-blue-300 inline-flex items-center gap-1"
                >
                  <FaExternalLinkAlt /> View Details
                </Link>
                <button
                  onClick={() => handleDeleteNote(note.id)}
                  disabled={deletingId === note.id}
                  className="text-red-400 hover:text-red-300 inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <FaTrash /> {deletingId === note.id ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="glass p-8 rounded-lg text-center">
          <FaBookOpen className="mx-auto text-4xl text-blue-400/60 mb-3" />
          <h2 className="text-lg font-semibold mb-2">
            {notes.length === 0 ? "You haven't uploaded any notes yet" : 'No matching notes found'}
          </h2>
          <p className="text-light/70 text-sm mb-4">
            {notes.length === 0
              ? 'Share your study materials with the community by uploading your first note.'
              : 'Try adjusting your search query or semester filter.'}
          </p>
          {notes.length === 0 ? (
            <Link
              to="/notes/create"
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm inline-flex items-center"
            >
              <FaPlus className="mr-2" /> Upload Your First Note
            </Link>
          ) : (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedSemester('');
              }}
              className="bg-dark-light hover:bg-dark-light/70 text-light px-4 py-2 rounded-md text-sm"
            >
              Clear Filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default MyNotesPage;
