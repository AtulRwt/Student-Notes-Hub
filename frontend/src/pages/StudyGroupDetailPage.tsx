import React, { useEffect, useState } from 'react';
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
  FaUserShield
} from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import apiClient from '../api/axios';
import { useAuthStore } from '../store/authStore';
import Avatar from '../components/shared/Avatar';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorMessage from '../components/ui/ErrorMessage';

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

const StudyGroupDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();

  const [group, setGroup] = useState<StudyGroupDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCourse, setEditCourse] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Action states
  const [isJoiningOrLeaving, setIsJoiningOrLeaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (id) {
      fetchGroupDetail();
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

      {/* Members List */}
      <div className="glass rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <FaUserShield className="text-blue-400" />
            Members ({group.members.length})
          </h2>
        </div>

        {group.members.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {group.members.map((member) => {
              const isGroupAdmin = member.role === 'admin' || member.userId === group.createdById;
              return (
                <Link
                  key={member.id}
                  to={`/profile/${member.user.id}`}
                  className="glass-light p-3.5 rounded-lg flex items-center justify-between hover:border-blue-500/30 border border-transparent transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={member.user.profileImage}
                      alt={member.user.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="font-medium text-light truncate">
                        {member.user.name}
                      </p>
                      <p className="text-xs text-light/50">
                        Joined {new Date(member.joinedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`ml-2 shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      isGroupAdmin
                        ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                        : 'bg-blue-500/15 text-blue-300 border border-blue-500/20'
                    }`}
                  >
                    {isGroupAdmin && <FaCrown size={10} />}
                    {isGroupAdmin ? 'Admin' : 'Member'}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="glass-light p-6 rounded-lg text-center text-light/60">
            No members in this study group yet.
          </div>
        )}
      </div>
    </div>
  );
};

export default StudyGroupDetailPage;
