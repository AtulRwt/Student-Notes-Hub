import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  FaUsers,
  FaCrown,
  FaEdit,
  FaTrash,
  FaSave,
  FaTimes,
  FaArrowLeft,
  FaSignInAlt,
  FaSignOutAlt,
  FaBook,
  FaCalendarAlt,
  FaUserShield,
  FaComments,
  FaFileAlt,
  FaPlus,
  FaSearch,
  FaExternalLinkAlt,
  FaMapMarkerAlt,
  FaClock,
  FaUserMinus,
  FaUserCog
} from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import apiClient from '../api/axios';
import { notesAPI } from '../services/api';
import { useAuthStore } from '../store/authStore';
import type { Note } from '../types';
import Avatar from '../components/shared/Avatar';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorMessage from '../components/ui/ErrorMessage';
import { sanitizeHttpUrl } from '../utils/urlValidation';

interface StudyGroupMember {
  id: string;
  groupId: string;
  userId: string;
  role: string;
  joinedAt: string;
  user: {
    id: string;
    name: string;
    profileImage: string | null;
  };
}

interface StudyGroupDetail {
  id: string;
  name: string;
  description: string;
  course?: string;
  chatId?: string | null;
  createdById: string;
  createdBy: {
    id: string;
    name: string;
    profileImage: string | null;
  };
  memberCount: number;
  members: StudyGroupMember[];
  isMember: boolean;
  isAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SharedGroupNote {
  id: string;
  groupId: string;
  noteId: string;
  addedById: string;
  addedAt: string;
  addedBy: {
    id: string;
    name: string;
    profileImage: string | null;
  };
  note: {
    id: string;
    title: string;
    description: string;
    semester?: string;
    fileUrl?: string | null;
    externalUrl?: string | null;
    user: {
      id: string;
      name: string;
      profileImage?: string | null;
    };
    tags?: Array<{
      tag: { id: string; name: string };
    }>;
    _count?: {
      favorites: number;
      comments: number;
    };
  };
}

interface StudySession {
  id: string;
  groupId: string;
  createdById: string;
  title: string;
  description?: string | null;
  scheduledAt: string;
  meetingUrl?: string | null;
  location?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    id: string;
    name: string;
    profileImage: string | null;
  };
}

type DetailTab = 'notes' | 'sessions' | 'members';

const StudyGroupDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();

  const [group, setGroup] = useState<StudyGroupDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DetailTab>('notes');

  // Edit group state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCourse, setEditCourse] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Join/leave/delete group states
  const [isJoiningOrLeaving, setIsJoiningOrLeaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Shared notes state
  const [sharedNotes, setSharedNotes] = useState<SharedGroupNote[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [availableNotes, setAvailableNotes] = useState<Note[]>([]);
  const [isLoadingAvailableNotes, setIsLoadingAvailableNotes] = useState(false);
  const [noteSearch, setNoteSearch] = useState('');
  const [sharingNoteId, setSharingNoteId] = useState<string | null>(null);
  const [removingNoteId, setRemovingNoteId] = useState<string | null>(null);

  // Sessions state
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [showSessionForm, setShowSessionForm] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDescription, setSessionDescription] = useState('');
  const [sessionScheduledAt, setSessionScheduledAt] = useState('');
  const [sessionMeetingUrl, setSessionMeetingUrl] = useState('');
  const [sessionLocation, setSessionLocation] = useState('');
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);

  // Member management state
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (id) {
      fetchGroupDetail();
      fetchSharedNotes();
      fetchSessions();
    }
  }, [id]);

  const fetchGroupDetail = async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.get<StudyGroupDetail>(`/api/study-groups/${id}`);
      setGroup(response.data);
      setEditName(response.data.name);
      setEditDescription(response.data.description || '');
      setEditCourse(response.data.course || '');
    } catch (err: any) {
      console.error('Error fetching study group:', err);
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to load study group details'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSharedNotes = async () => {
    if (!id) return;
    setIsLoadingNotes(true);
    try {
      const response = await apiClient.get<SharedGroupNote[]>(`/api/study-groups/${id}/notes`);
      setSharedNotes(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error('Error fetching shared notes:', err);
    } finally {
      setIsLoadingNotes(false);
    }
  };

  const fetchSessions = async () => {
    if (!id) return;
    setIsLoadingSessions(true);
    try {
      const response = await apiClient.get<StudySession[]>(`/api/study-groups/${id}/sessions`);
      setSessions(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error('Error fetching study sessions:', err);
    } finally {
      setIsLoadingSessions(false);
    }
  };

  const canManageGroup = Boolean(
    group && (group.isAdmin || (user && group.createdById === user.id))
  );

  const handleJoinGroup = async () => {
    if (!id || !isAuthenticated || !user) {
      toast.error('Please log in to join this study group');
      return;
    }

    setIsJoiningOrLeaving(true);
    try {
      const response = await apiClient.post<{
        message: string;
        membership: StudyGroupMember;
      }>(`/api/study-groups/${id}/join`);

      setGroup((prev) => {
        if (!prev) return prev;
        const alreadyListed = prev.members.some((m) => m.userId === user.id);
        const updatedMembers = alreadyListed
          ? prev.members
          : [...prev.members, response.data.membership];

        return {
          ...prev,
          isMember: true,
          memberCount: alreadyListed ? prev.memberCount : prev.memberCount + 1,
          members: updatedMembers
        };
      });

      toast.success('Joined study group successfully');
    } catch (err: any) {
      console.error('Error joining study group:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to join study group'
      );
    } finally {
      setIsJoiningOrLeaving(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (!id || !isAuthenticated || !user) return;

    setIsJoiningOrLeaving(true);
    try {
      await apiClient.delete(`/api/study-groups/${id}/leave`);

      setGroup((prev) => {
        if (!prev) return prev;
        const updatedMembers = prev.members.filter((m) => m.userId !== user.id);
        return {
          ...prev,
          isMember: prev.createdById === user.id,
          isAdmin: prev.createdById === user.id,
          memberCount: Math.max(0, prev.memberCount - 1),
          members: updatedMembers
        };
      });

      toast.success('Left study group');
    } catch (err: any) {
      console.error('Error leaving study group:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to leave study group'
      );
    } finally {
      setIsJoiningOrLeaving(false);
    }
  };

  const handleStartEdit = () => {
    if (!group) return;
    setEditName(group.name);
    setEditDescription(group.description || '');
    setEditCourse(group.course || '');
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !editName.trim()) return;

    setIsSaving(true);
    try {
      const response = await apiClient.put(`/api/study-groups/${id}`, {
        name: editName.trim(),
        description: editDescription.trim(),
        course: editCourse.trim()
      });

      setGroup((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          name: response.data.name,
          description: response.data.description ?? '',
          course: response.data.course,
          updatedAt: response.data.updatedAt
        };
      });

      setIsEditing(false);
      toast.success('Study group updated successfully');
    } catch (err: any) {
      console.error('Error updating study group:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to update study group'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!id) return;

    setIsDeleting(true);
    try {
      await apiClient.delete(`/api/study-groups/${id}`);
      toast.success('Study group deleted successfully');
      navigate('/profile');
    } catch (err: any) {
      console.error('Error deleting study group:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to delete study group'
      );
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  // Share Note Modal handlers
  const handleOpenShareModal = async () => {
    setShowShareModal(true);
    setNoteSearch('');
    setIsLoadingAvailableNotes(true);
    try {
      const data = await notesAPI.getNotes();
      setAvailableNotes(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      console.error('Error loading notes:', err);
      toast.error('Failed to load notes');
    } finally {
      setIsLoadingAvailableNotes(false);
    }
  };

  const sharedNoteIds = useMemo(
    () => new Set(sharedNotes.map((sn) => sn.noteId)),
    [sharedNotes]
  );

  const filteredAvailableNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return availableNotes.filter((n) => {
      if (sharedNoteIds.has(n.id)) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.description?.toLowerCase().includes(q) ||
        n.semester?.toLowerCase().includes(q)
      );
    });
  }, [availableNotes, sharedNoteIds, noteSearch]);

  const handleShareNote = async (noteId: string) => {
    if (!id) return;
    setSharingNoteId(noteId);
    try {
      const response = await apiClient.post<SharedGroupNote>(
        `/api/study-groups/${id}/notes`,
        { noteId }
      );
      setSharedNotes((prev) => [response.data, ...prev]);
      toast.success('Note shared to study group');
    } catch (err: any) {
      console.error('Error sharing note:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to share note'
      );
    } finally {
      setSharingNoteId(null);
    }
  };

  const handleRemoveSharedNote = async (noteId: string) => {
    if (!id) return;
    setRemovingNoteId(noteId);
    try {
      await apiClient.delete(`/api/study-groups/${id}/notes/${noteId}`);
      setSharedNotes((prev) => prev.filter((sn) => sn.noteId !== noteId));
      toast.success('Note removed from study group');
    } catch (err: any) {
      console.error('Error removing shared note:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to remove note'
      );
    } finally {
      setRemovingNoteId(null);
    }
  };

  // Study Session handlers
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !sessionTitle.trim() || !sessionScheduledAt) return;

    setIsCreatingSession(true);
    try {
      const response = await apiClient.post<StudySession>(
        `/api/study-groups/${id}/sessions`,
        {
          title: sessionTitle.trim(),
          description: sessionDescription.trim() || undefined,
          scheduledAt: new Date(sessionScheduledAt).toISOString(),
          meetingUrl: sessionMeetingUrl.trim() || undefined,
          location: sessionLocation.trim() || undefined
        }
      );

      setSessions((prev) =>
        [...prev, response.data].sort(
          (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
        )
      );

      setSessionTitle('');
      setSessionDescription('');
      setSessionScheduledAt('');
      setSessionMeetingUrl('');
      setSessionLocation('');
      setShowSessionForm(false);
      toast.success('Study session scheduled');
    } catch (err: any) {
      console.error('Error creating study session:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to schedule study session'
      );
    } finally {
      setIsCreatingSession(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!id) return;
    setDeletingSessionId(sessionId);
    try {
      await apiClient.delete(`/api/study-groups/${id}/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success('Study session deleted');
    } catch (err: any) {
      console.error('Error deleting study session:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to delete study session'
      );
    } finally {
      setDeletingSessionId(null);
    }
  };

  // Member management handlers
  const handleToggleMemberRole = async (member: StudyGroupMember) => {
    if (!id) return;
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    setUpdatingMemberId(member.userId);
    try {
      const response = await apiClient.patch<StudyGroupMember>(
        `/api/study-groups/${id}/members/${member.userId}`,
        { role: nextRole }
      );
      setGroup((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.userId === member.userId ? { ...m, role: response.data.role } : m
          )
        };
      });
      toast.success(
        nextRole === 'admin'
          ? `${member.user.name} promoted to Admin`
          : `${member.user.name} changed to Member`
      );
    } catch (err: any) {
      console.error('Error updating member role:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to update member role'
      );
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleRemoveMember = async (member: StudyGroupMember) => {
    if (!id) return;
    setUpdatingMemberId(member.userId);
    try {
      await apiClient.delete(`/api/study-groups/${id}/members/${member.userId}`);
      setGroup((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          memberCount: Math.max(0, prev.memberCount - 1),
          members: prev.members.filter((m) => m.userId !== member.userId)
        };
      });
      toast.success(`${member.user.name} removed from study group`);
    } catch (err: any) {
      console.error('Error removing member:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to remove member'
      );
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const { upcomingSessions, pastSessions } = useMemo(() => {
    const now = Date.now();
    const upcoming: StudySession[] = [];
    const past: StudySession[] = [];
    sessions.forEach((s) => {
      if (new Date(s.scheduledAt).getTime() >= now) {
        upcoming.push(s);
      } else {
        past.push(s);
      }
    });
    return { upcomingSessions: upcoming, pastSessions: past.reverse() };
  }, [sessions]);

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <LoadingSkeleton type="profile" />
        <LoadingSkeleton type="list" count={3} />
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <ErrorMessage
          title="Study Group Not Found"
          message={error || 'The requested study group could not be found.'}
          showBackButton={true}
        />
      </div>
    );
  }

  const formattedCreatedAt = new Date(group.createdAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Back navigation */}
      <button
        onClick={() => navigate(-1)}
        className="inline-flex items-center text-sm text-light/70 hover:text-light mb-6 transition-colors"
      >
        <FaArrowLeft className="mr-2" /> Back
      </button>

      {/* Group Header Card */}
      <div className="glass rounded-xl p-6 mb-6">
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-bold gradient-text">Edit Study Group</h2>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Group Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="e.g., Machine Learning Study Group"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={3}
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="What will your group focus on?"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Course/Subject (Optional)</label>
              <input
                type="text"
                value={editCourse}
                onChange={(e) => setEditCourse(e.target.value)}
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="e.g., Computer Science, Calculus, etc."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className="bg-dark-light hover:bg-dark-light/70 text-light px-4 py-2 rounded-md text-sm flex items-center"
              >
                <FaTimes className="mr-1.5" /> Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm flex items-center"
              >
                <FaSave className="mr-1.5" /> {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-3 mb-2">
                  <div className="p-2.5 rounded-lg bg-blue-600/20 text-blue-400">
                    <FaUsers size={22} />
                  </div>
                  <h1 className="text-2xl md:text-3xl font-bold gradient-text">
                    {group.name}
                  </h1>
                  {group.isAdmin && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
                      <FaCrown size={10} /> Admin
                    </span>
                  )}
                </div>

                {group.course && (
                  <div className="mb-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      <FaBook size={10} /> {group.course}
                    </span>
                  </div>
                )}

                <p className="text-light/80 leading-relaxed mb-4">
                  {group.description || 'No description provided for this study group.'}
                </p>

                <div className="flex flex-wrap items-center gap-4 text-sm text-light/60">
                  <span className="inline-flex items-center gap-1.5">
                    <FaUsers className="text-blue-400" />
                    {group.memberCount} {group.memberCount === 1 ? 'member' : 'members'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FaCalendarAlt className="text-blue-400" />
                    Created {formattedCreatedAt}
                  </span>
                  {group.createdBy && (
                    <span className="inline-flex items-center gap-1.5">
                      Created by{' '}
                      <Link
                        to={`/profile/${group.createdBy.id}`}
                        className="text-blue-400 hover:underline font-medium"
                      >
                        {group.createdBy.name}
                      </Link>
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {group.chatId && (
                  <button
                    onClick={() => navigate('/chat')}
                    className="px-4 py-2 rounded-md text-sm font-medium bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 transition-colors flex items-center gap-2"
                  >
                    <FaComments /> Open Group Chat
                  </button>
                )}

                {isAuthenticated && (
                  group.isMember ? (
                    <button
                      onClick={handleLeaveGroup}
                      disabled={isJoiningOrLeaving}
                      className="px-4 py-2 rounded-md text-sm font-medium bg-dark-lighter hover:bg-red-900/30 text-light hover:text-red-300 border border-dark-accent hover:border-red-500/30 transition-colors flex items-center gap-2"
                    >
                      <FaSignOutAlt />
                      {isJoiningOrLeaving ? 'Leaving...' : 'Leave Group'}
                    </button>
                  ) : (
                    <button
                      onClick={handleJoinGroup}
                      disabled={isJoiningOrLeaving}
                      className="px-4 py-2 rounded-md text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-2"
                    >
                      <FaSignInAlt />
                      {isJoiningOrLeaving ? 'Joining...' : 'Join Group'}
                    </button>
                  )
                )}

                {canManageGroup && (
                  <>
                    <button
                      onClick={handleStartEdit}
                      className="px-3 py-2 rounded-md text-sm font-medium bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 transition-colors flex items-center gap-1.5"
                    >
                      <FaEdit /> Edit
                    </button>
                    <button
                      onClick={() => setShowDeleteConfirm(true)}
                      className="px-3 py-2 rounded-md text-sm font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400 transition-colors flex items-center gap-1.5"
                    >
                      <FaTrash /> Delete
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Delete Confirmation Banner */}
            {showDeleteConfirm && (
              <div className="mt-5 p-4 rounded-lg bg-red-900/20 border border-red-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-sm text-red-300">
                  Are you sure you want to delete <strong>{group.name}</strong>? This action cannot be undone.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={isDeleting}
                    className="px-3 py-1.5 rounded-md text-xs font-medium bg-dark-light hover:bg-dark-light/70 text-light"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteGroup}
                    disabled={isDeleting}
                    className="px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 hover:bg-red-700 text-white"
                  >
                    {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-2 mb-6 border-b border-dark-accent pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('notes')}
          className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
            activeTab === 'notes'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
              : 'text-light/70 hover:text-light hover:bg-dark-lighter'
          }`}
        >
          <FaFileAlt /> Resources (Notes) ({sharedNotes.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
            activeTab === 'sessions'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
              : 'text-light/70 hover:text-light hover:bg-dark-lighter'
          }`}
        >
          <FaCalendarAlt /> Sessions ({sessions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('members')}
          className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
            activeTab === 'members'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
              : 'text-light/70 hover:text-light hover:bg-dark-lighter'
          }`}
        >
          <FaUserShield /> Members ({group.members.length})
        </button>
      </div>

      {/* Tab 1: Resources (Notes) */}
      {activeTab === 'notes' && (
        <div className="glass rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <FaFileAlt className="text-blue-400" />
              Shared Resources
            </h2>

            {group.isMember && (
              <button
                type="button"
                onClick={handleOpenShareModal}
                className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 transition-colors"
              >
                <FaPlus size={12} /> Share a Note
              </button>
            )}
          </div>

          {isLoadingNotes ? (
            <LoadingSkeleton type="list" count={3} />
          ) : sharedNotes.length > 0 ? (
            <div className="space-y-3">
              {sharedNotes.map((item) => {
                const canRemove = Boolean(
                  user && (item.addedById === user.id || canManageGroup)
                );

                return (
                  <div
                    key={item.id}
                    className="glass-light p-4 rounded-lg border border-transparent hover:border-blue-500/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/notes/${item.note.id}`}
                        className="font-semibold text-light hover:text-blue-400 transition-colors block truncate"
                      >
                        {item.note.title}
                      </Link>
                      {item.note.description && (
                        <p className="text-sm text-light/70 line-clamp-2 mt-1">
                          {item.note.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 text-xs text-light/50 mt-2">
                        {item.note.semester && (
                          <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300">
                            {item.note.semester}
                          </span>
                        )}
                        <span>By {item.note.user?.name || 'Unknown'}</span>
                        <span>Shared by {item.addedBy?.name || 'Member'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to={`/notes/${item.note.id}`}
                        className="px-3 py-1.5 rounded-md text-xs font-medium bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 transition-colors"
                      >
                        View Note
                      </Link>
                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSharedNote(item.noteId)}
                          disabled={removingNoteId === item.noteId}
                          className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400 transition-colors flex items-center gap-1"
                          title="Remove note from group"
                        >
                          <FaTrash size={11} />
                          {removingNoteId === item.noteId ? 'Removing...' : 'Remove'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="glass-light p-8 rounded-lg text-center text-light/60">
              <FaFileAlt className="text-3xl mx-auto mb-2 text-blue-400/50" />
              <p>No notes have been shared in this study group yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Sessions */}
      {activeTab === 'sessions' && (
        <div className="glass rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <FaCalendarAlt className="text-blue-400" />
              Study Sessions
            </h2>

            {group.isMember && !showSessionForm && (
              <button
                type="button"
                onClick={() => setShowSessionForm(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 transition-colors"
              >
                <FaPlus size={12} /> Schedule Session
              </button>
            )}
          </div>

          {/* Schedule Session Inline Form */}
          {showSessionForm && (
            <form
              onSubmit={handleCreateSession}
              className="glass-light p-5 rounded-lg mb-6 border border-blue-500/30 space-y-3"
            >
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-semibold text-light">Schedule New Study Session</h3>
                <button
                  type="button"
                  onClick={() => setShowSessionForm(false)}
                  className="text-light/60 hover:text-light"
                >
                  <FaTimes />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Title</label>
                  <input
                    type="text"
                    value={sessionTitle}
                    onChange={(e) => setSessionTitle(e.target.value)}
                    required
                    placeholder="e.g., Midterm Review Session"
                    className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Date & Time</label>
                  <input
                    type="datetime-local"
                    value={sessionScheduledAt}
                    onChange={(e) => setSessionScheduledAt(e.target.value)}
                    required
                    className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Description (Optional)</label>
                <textarea
                  value={sessionDescription}
                  onChange={(e) => setSessionDescription(e.target.value)}
                  rows={2}
                  placeholder="Topics to cover, materials to bring..."
                  className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Meeting URL (Optional)</label>
                  <input
                    type="url"
                    value={sessionMeetingUrl}
                    onChange={(e) => setSessionMeetingUrl(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Location (Optional)</label>
                  <input
                    type="text"
                    value={sessionLocation}
                    onChange={(e) => setSessionLocation(e.target.value)}
                    placeholder="e.g., Library Room 204 or Online"
                    className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSessionForm(false)}
                  disabled={isCreatingSession}
                  className="bg-dark-light hover:bg-dark-light/70 text-light px-3 py-2 rounded-md text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingSession}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm flex items-center gap-1.5"
                >
                  <FaSave /> {isCreatingSession ? 'Scheduling...' : 'Schedule Session'}
                </button>
              </div>
            </form>
          )}

          {isLoadingSessions ? (
            <LoadingSkeleton type="list" count={2} />
          ) : sessions.length > 0 ? (
            <div className="space-y-6">
              {upcomingSessions.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-blue-400 mb-3">
                    Upcoming Sessions
                  </h3>
                  <div className="space-y-3">
                    {upcomingSessions.map((session) => {
                      const canDelete = Boolean(
                        user && (session.createdById === user.id || canManageGroup)
                      );
                      return (
                        <div
                          key={session.id}
                          className="glass-light p-4 rounded-lg border border-blue-500/20 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <h4 className="font-bold text-light">{session.title}</h4>
                            {session.description && (
                              <p className="text-sm text-light/70">{session.description}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-4 text-xs text-light/60 pt-1">
                              <span className="inline-flex items-center gap-1.5 text-blue-300">
                                <FaClock />
                                {new Date(session.scheduledAt).toLocaleString()}
                              </span>
                              {session.location && (
                                <span className="inline-flex items-center gap-1.5">
                                  <FaMapMarkerAlt /> {session.location}
                                </span>
                              )}
                              <span>Scheduled by {session.createdBy?.name || 'Member'}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {(() => {
                              const safeMeetingUrl = sanitizeHttpUrl(session.meetingUrl);
                              return safeMeetingUrl ? (
                                <a
                                  href={safeMeetingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5"
                                >
                                  <FaExternalLinkAlt size={10} /> Join Meeting
                                </a>
                              ) : null;
                            })()}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSession(session.id)}
                                disabled={deletingSessionId === session.id}
                                className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400"
                                title="Delete session"
                              >
                                <FaTrash />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {pastSessions.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-light/50 mb-3">
                    Past Sessions
                  </h3>
                  <div className="space-y-3 opacity-80">
                    {pastSessions.map((session) => {
                      const canDelete = Boolean(
                        user && (session.createdById === user.id || canManageGroup)
                      );
                      return (
                        <div
                          key={session.id}
                          className="glass-light p-4 rounded-lg flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <h4 className="font-semibold text-light">{session.title}</h4>
                            {session.description && (
                              <p className="text-sm text-light/60">{session.description}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-4 text-xs text-light/50">
                              <span className="inline-flex items-center gap-1.5">
                                <FaClock />
                                {new Date(session.scheduledAt).toLocaleString()}
                              </span>
                              {session.location && (
                                <span className="inline-flex items-center gap-1.5">
                                  <FaMapMarkerAlt /> {session.location}
                                </span>
                              )}
                            </div>
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(session.id)}
                              disabled={deletingSessionId === session.id}
                              className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400 self-start"
                              title="Delete session"
                            >
                              <FaTrash />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="glass-light p-8 rounded-lg text-center text-light/60">
              <FaCalendarAlt className="text-3xl mx-auto mb-2 text-blue-400/50" />
              <p>No study sessions scheduled yet.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Members */}
      {activeTab === 'members' && (
        <div className="glass rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <FaUserShield className="text-blue-400" />
              Members ({group.members.length})
            </h2>
          </div>

          {group.members.length > 0 ? (
            <div className="grid grid-cols-1 gap-3">
              {group.members.map((member) => {
                const isCreator = member.userId === group.createdById;
                const isGroupAdmin = member.role === 'admin' || isCreator;
                const showAdminControls = canManageGroup && !isCreator;

                return (
                  <div
                    key={member.id}
                    className="glass-light p-3.5 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-transparent hover:border-blue-500/20 transition-all"
                  >
                    <Link
                      to={`/profile/${member.user.id}`}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <Avatar
                        src={member.user.profileImage}
                        alt={member.user.name}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-light truncate hover:text-blue-400 transition-colors">
                          {member.user.name}
                          {isCreator && (
                            <span className="ml-2 text-xs text-light/50">(Creator)</span>
                          )}
                        </p>
                        <p className="text-xs text-light/50">
                          Joined {new Date(member.joinedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          isGroupAdmin
                            ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                            : 'bg-blue-500/15 text-blue-300 border border-blue-500/20'
                        }`}
                      >
                        {isGroupAdmin && <FaCrown size={10} />}
                        {isGroupAdmin ? 'Admin' : 'Member'}
                      </span>

                      {showAdminControls && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleMemberRole(member)}
                            disabled={updatingMemberId === member.userId}
                            className="px-2.5 py-1 rounded-md text-xs font-medium bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 flex items-center gap-1"
                            title={
                              member.role === 'admin'
                                ? 'Demote to Member'
                                : 'Promote to Admin'
                            }
                          >
                            <FaUserCog size={11} />
                            {member.role === 'admin' ? 'Demote' : 'Promote'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member)}
                            disabled={updatingMemberId === member.userId}
                            className="px-2.5 py-1 rounded-md text-xs font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400 flex items-center gap-1"
                            title="Remove member"
                          >
                            <FaUserMinus size={11} /> Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="glass-light p-6 rounded-lg text-center text-light/60">
              No members in this study group yet.
            </div>
          )}
        </div>
      )}

      {/* Share Note Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass rounded-xl max-w-2xl w-full max-h-[80vh] flex flex-col border border-blue-500/30">
            <div className="flex items-center justify-between p-5 border-b border-dark-accent">
              <h3 className="text-lg font-bold gradient-text">Share a Note to Group</h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="text-light/60 hover:text-light"
              >
                <FaTimes />
              </button>
            </div>

            <div className="p-4 border-b border-dark-accent">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <FaSearch className="text-light/50" />
                </div>
                <input
                  type="text"
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Search notes by title, description, or semester..."
                  className="pl-10 w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-400"
                />
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              {isLoadingAvailableNotes ? (
                <LoadingSkeleton type="list" count={3} />
              ) : filteredAvailableNotes.length > 0 ? (
                filteredAvailableNotes.map((note) => (
                  <div
                    key={note.id}
                    className="glass-light p-3.5 rounded-lg flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-light truncate">{note.title}</p>
                      <p className="text-xs text-light/60 truncate">
                        {note.semester} • By {note.user?.name || 'Unknown'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleShareNote(note.id)}
                      disabled={sharingNoteId === note.id}
                      className="px-3 py-1.5 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                    >
                      {sharingNoteId === note.id ? 'Sharing...' : 'Share'}
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-center text-light/60 py-6 text-sm">
                  {noteSearch
                    ? 'No matching notes available to share.'
                    : 'All available notes are already shared in this group.'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudyGroupDetailPage;
