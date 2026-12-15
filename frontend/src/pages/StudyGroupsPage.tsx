import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FaUsers,
  FaPlus,
  FaSearch,
  FaCrown,
  FaChevronRight,
  FaSignInAlt,
  FaCheck,
  FaTimes,
  FaSave,
  FaCompass,
  FaBook
} from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import apiClient from '../api/axios';
import { useAuthStore } from '../store/authStore';
import LoadingSkeleton from '../components/ui/LoadingSkeleton';
import ErrorMessage from '../components/ui/ErrorMessage';

interface StudyGroupListItem {
  id: string;
  name: string;
  description: string;
  course?: string;
  createdById: string;
  createdBy?: {
    id: string;
    name: string;
    profileImage: string | null;
  };
  members: number;
  isMember: boolean;
  isAdmin: boolean;
  chatId?: string | null;
  createdAt: string;
  updatedAt: string;
}

const StudyGroupsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();

  const [groups, setGroups] = useState<StudyGroupListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & tabs
  const [activeTab, setActiveTab] = useState<'all' | 'mine'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCourse, setNewCourse] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Join action state
  const [joiningId, setJoiningId] = useState<string | null>(null);

  useEffect(() => {
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.get<StudyGroupListItem[]>('/api/study-groups');
      setGroups(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      console.error('Error fetching study groups:', err);
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to load study groups'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const availableCourses = useMemo(() => {
    const courseSet = new Set<string>();
    groups.forEach((g) => {
      if (g.course && g.course.trim()) {
        courseSet.add(g.course.trim());
      }
    });
    return Array.from(courseSet).sort((a, b) => a.localeCompare(b));
  }, [groups]);

  const myGroupsCount = useMemo(
    () =>
      groups.filter(
        (g) => g.isMember || g.isAdmin || (user && g.createdById === user.id)
      ).length,
    [groups, user]
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groups.filter((group) => {
      if (activeTab === 'mine') {
        const isMine =
          group.isMember || group.isAdmin || (user && group.createdById === user.id);
        if (!isMine) return false;
      }

      if (selectedCourse && group.course?.trim() !== selectedCourse) {
        return false;
      }

      if (q) {
        const matchesName = group.name.toLowerCase().includes(q);
        const matchesDesc = group.description?.toLowerCase().includes(q);
        const matchesCourse = group.course?.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesCourse) {
          return false;
        }
      }

      return true;
    });
  }, [groups, activeTab, selectedCourse, searchQuery, user]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setIsCreating(true);
    try {
      const response = await apiClient.post<StudyGroupListItem>('/api/study-groups', {
        name: newName.trim(),
        description: newDescription.trim(),
        course: newCourse.trim() || undefined
      });

      setGroups((prev) => [response.data, ...prev]);
      setNewName('');
      setNewDescription('');
      setNewCourse('');
      setShowCreateForm(false);
      toast.success('Study group created successfully');
    } catch (err: any) {
      console.error('Error creating study group:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to create study group'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinGroup = async (group: StudyGroupListItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      toast.error('Please log in to join a study group');
      return;
    }

    setJoiningId(group.id);
    try {
      await apiClient.post(`/api/study-groups/${group.id}/join`);
      setGroups((prev) =>
        prev.map((g) =>
          g.id === group.id
            ? { ...g, isMember: true, members: g.members + 1 }
            : g
        )
      );
      toast.success(`Joined ${group.name}`);
    } catch (err: any) {
      console.error('Error joining study group:', err);
      toast.error(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Failed to join study group'
      );
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold gradient-text flex items-center gap-3">
            <FaUsers className="text-blue-400" />
            Study Groups
          </h1>
          <p className="text-light/70 mt-1">
            Collaborate with peers, share notes, and schedule study sessions.
          </p>
        </div>

        {!showCreateForm && (
          <button
            onClick={() => setShowCreateForm(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors self-start sm:self-auto"
          >
            <FaPlus /> Create Study Group
          </button>
        )}
      </div>

      {/* Inline Create Form */}
      {showCreateForm && (
        <div className="glass rounded-xl p-6 mb-6 border border-blue-500/30">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold gradient-text">Create New Study Group</h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-light/60 hover:text-light"
              aria-label="Close create form"
            >
              <FaTimes />
            </button>
          </div>

          <form onSubmit={handleCreateGroup} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Group Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  placeholder="e.g., Machine Learning Study Circle"
                  className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">
                  Course / Subject (Optional)
                </label>
                <input
                  type="text"
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value)}
                  placeholder="e.g., CS-401, Calculus II"
                  className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                rows={3}
                placeholder="What topics will your group cover?"
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                disabled={isCreating}
                className="bg-dark-light hover:bg-dark-light/70 text-light px-4 py-2 rounded-md text-sm flex items-center gap-1.5"
              >
                <FaTimes /> Cancel
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm flex items-center gap-1.5"
              >
                <FaSave /> {isCreating ? 'Creating...' : 'Create Group'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tabs + Search + Course Filter */}
      <div className="glass rounded-xl p-4 mb-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-dark-accent pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${
              activeTab === 'all'
                ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                : 'text-light/70 hover:text-light hover:bg-dark-lighter'
            }`}
          >
            <FaCompass size={12} /> All Groups ({groups.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mine')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${
              activeTab === 'mine'
                ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                : 'text-light/70 hover:text-light hover:bg-dark-lighter'
            }`}
          >
            <FaUsers size={12} /> My Groups ({myGroupsCount})
          </button>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <FaSearch className="text-light/50" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search study groups by name, course, or description..."
              className="pl-10 w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
          </div>

          <div className="md:w-64">
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-400"
            >
              <option value="">All Courses</option>
              {availableCourses.map((course) => (
                <option key={course} value={course}>
                  {course}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <LoadingSkeleton type="card" count={6} />
      ) : error ? (
        <ErrorMessage
          title="Unable to Load Study Groups"
          message={error}
          showBackButton={false}
        />
      ) : filteredGroups.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGroups.map((group) => {
            const isMember =
              group.isMember || group.isAdmin || (user && group.createdById === user.id);

            return (
              <div
                key={group.id}
                onClick={() => navigate(`/study-groups/${group.id}`)}
                className="glass-light p-5 rounded-xl cursor-pointer transition-all hover:border-blue-500/40 border border-transparent flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="font-bold text-lg text-light truncate">
                        {group.name}
                      </h3>
                      {group.isAdmin && (
                        <span className="text-yellow-400 shrink-0" title="Admin">
                          <FaCrown size={13} />
                        </span>
                      )}
                    </div>
                    <FaChevronRight className="text-light/40 shrink-0 mt-1" />
                  </div>

                  {group.course && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/20 mb-2">
                      <FaBook size={10} /> {group.course}
                    </span>
                  )}

                  <p className="text-sm text-light/70 line-clamp-3">
                    {group.description || 'No description provided.'}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-dark-accent/60">
                  <span className="text-xs text-light/60 flex items-center gap-1.5">
                    <FaUsers className="text-blue-400" />
                    {group.members} {group.members === 1 ? 'member' : 'members'}
                  </span>

                  {isMember ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-green-500/15 text-green-400 border border-green-500/20">
                      <FaCheck size={10} /> Joined
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => handleJoinGroup(group, e)}
                      disabled={joiningId === group.id}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <FaSignInAlt size={11} />
                      {joiningId === group.id ? 'Joining...' : 'Join'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="glass p-10 rounded-xl text-center">
          <FaUsers className="text-4xl text-blue-400/50 mx-auto mb-3" />
          <h3 className="text-lg font-semibold mb-1">
            {searchQuery || selectedCourse
              ? 'No matching study groups'
              : activeTab === 'mine'
              ? 'You have not joined any study groups yet'
              : 'No study groups created yet'}
          </h3>
          <p className="text-sm text-light/60 mb-4">
            {searchQuery || selectedCourse
              ? 'Try adjusting your search or course filter.'
              : 'Create a study group to collaborate with classmates.'}
          </p>
          {!showCreateForm && (
            <button
              onClick={() => setShowCreateForm(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm inline-flex items-center gap-2"
            >
              <FaPlus /> Create Study Group
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default StudyGroupsPage;
