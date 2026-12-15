import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaUsers, FaPlus, FaChevronRight, FaCrown, FaSearch, FaEdit, FaTrash, FaTimes, FaSave, FaCompass, FaSignInAlt, FaCheck } from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import apiClient from '../../api/axios';
import type { StudyGroup, User } from '../../types';
import LoadingSkeleton from '../ui/LoadingSkeleton';

interface StudyGroupsProps {
  user: User;
  onCreateGroup?: () => void;
}

interface PublicStudyGroup extends StudyGroup {
  isMember?: boolean;
}

const StudyGroups: React.FC<StudyGroupsProps> = ({ user }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'my-groups' | 'discover'>('my-groups');
  const [searchQuery, setSearchQuery] = useState('');
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [publicGroups, setPublicGroups] = useState<PublicStudyGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPublic, setIsLoadingPublic] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupCourse, setGroupCourse] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchStudyGroups();
  }, [user.id]);

  useEffect(() => {
    if (activeTab === 'discover') {
      fetchPublicGroups();
    }
  }, [activeTab]);

  const fetchStudyGroups = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await apiClient.get<StudyGroup[]>(`/api/users/${user.id}/study-groups`);
      setGroups(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      console.error('Error fetching study groups:', err);
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to load study groups');
      setGroups([]);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPublicGroups = async () => {
    setIsLoadingPublic(true);
    setError(null);

    try {
      const response = await apiClient.get<PublicStudyGroup[]>('/api/study-groups');
      setPublicGroups(Array.isArray(response.data) ? response.data : []);
    } catch (err: any) {
      console.error('Error fetching public study groups:', err);
      setError(err.response?.data?.error || err.response?.data?.message || 'Failed to load public study groups');
      setPublicGroups([]);
    } finally {
      setIsLoadingPublic(false);
    }
  };

  const handleCreateNew = () => {
    setEditingId(null);
    setGroupName('');
    setGroupDescription('');
    setGroupCourse('');
    setShowForm(true);
  };

  const handleEdit = (group: StudyGroup) => {
    if (!group.isAdmin) {
      toast.error('You can only edit groups where you are an admin');
      return;
    }
    
    setEditingId(group.id);
    setGroupName(group.name);
    setGroupDescription(group.description);
    setGroupCourse(group.course || '');
    setShowForm(true);
  };

  const handleDelete = async (id: string, isAdmin: boolean) => {
    if (!isAdmin) {
      toast.error('You can only delete groups where you are an admin');
      return;
    }
    
    if (!window.confirm('Are you sure you want to delete this study group?')) {
      return;
    }
    
    try {
      await apiClient.delete(`/api/study-groups/${id}`);
      setGroups(groups.filter(g => g.id !== id));
      toast.success('Study group deleted successfully');
    } catch (err: any) {
      console.error('Error deleting study group:', err);
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Failed to delete study group');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    
    try {
      if (editingId) {
        const response = await apiClient.put<StudyGroup>(`/api/study-groups/${editingId}`, {
          name: groupName,
          description: groupDescription,
          course: groupCourse
        });

        setGroups(groups.map(g =>
          g.id === editingId ? response.data : g
        ));

        toast.success('Study group updated successfully');
      } else {
        const response = await apiClient.post<StudyGroup>('/api/study-groups', {
          name: groupName,
          description: groupDescription,
          course: groupCourse
        });

        setGroups([...groups, response.data]);
        toast.success('Study group created successfully');
      }
      
      // Reset form
      setShowForm(false);
      setEditingId(null);
      setGroupName('');
      setGroupDescription('');
      setGroupCourse('');
    } catch (err: any) {
      console.error('Error saving study group:', err);
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Failed to save study group');
    } finally {
      setIsSaving(false);
    }
  };

  const handleJoinGroup = async (group: PublicStudyGroup, e: React.MouseEvent) => {
    e.stopPropagation();
    setJoiningId(group.id);
    try {
      await apiClient.post(`/api/study-groups/${group.id}/join`);
      const updatedGroup: PublicStudyGroup = {
        ...group,
        isMember: true,
        members: group.members + 1
      };
      setPublicGroups((prev) =>
        prev.map((g) => (g.id === group.id ? updatedGroup : g))
      );
      setGroups((prev) =>
        prev.some((g) => g.id === group.id) ? prev : [...prev, updatedGroup]
      );
      toast.success(`Joined ${group.name}`);
    } catch (err: any) {
      console.error('Error joining study group:', err);
      toast.error(err.response?.data?.error || err.response?.data?.message || 'Failed to join study group');
    } finally {
      setJoiningId(null);
    }
  };

  const handleCardClick = (group: StudyGroup, e: React.MouseEvent) => {
    // Prevent navigation if clicking on edit/delete/join buttons
    if ((e.target as Element).closest('button')) {
      e.stopPropagation();
      return;
    }
    
    navigate(`/study-groups/${group.id}`);
  };

  const displayedSource = activeTab === 'my-groups' ? groups : publicGroups;

  const filteredGroups = searchQuery.trim() 
    ? displayedSource.filter(group => 
        group.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (group.description?.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (group.course?.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : displayedSource;

  if (isLoading) {
    return (
      <div className="glass rounded-lg p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center">
            <FaUsers className="text-blue-400 mr-2" />
            <h2 className="gradient-text text-xl font-bold">Study Circles</h2>
          </div>
        </div>
        <LoadingSkeleton type="card" count={2} />
      </div>
    );
  }

  return (
    <div className="glass rounded-lg p-6 mb-6">
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center">
          <FaUsers className="text-blue-400 mr-2" />
          <h2 className="gradient-text text-xl font-bold">Study Circles</h2>
        </div>
        
        <div className="flex items-center gap-2">
          <Link
            to="/study-groups"
            className="bg-dark-lighter hover:bg-dark-light text-light/80 hover:text-light px-3 py-1 rounded-md text-sm border border-dark-accent transition-colors"
          >
            All Groups
          </Link>
          {!showForm && (
            <button 
              onClick={handleCreateNew}
              className="bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 px-3 py-1 rounded-md text-sm flex items-center"
            >
              <FaPlus className="mr-1" /> Create Group
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-900/20 text-red-400 p-4 rounded-md mb-4">
          <p>{error}</p>
        </div>
      )}

      {/* Group Creation/Edit Form */}
      {showForm && (
        <div className="glass-light p-5 rounded-lg mb-6 border border-blue-500/20">
          <h3 className="text-lg font-semibold mb-3">
            {editingId ? 'Edit Study Group' : 'Create New Study Group'}
          </h3>
          
          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="block text-sm font-medium mb-1">
                Group Name
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
                placeholder="e.g., Machine Learning Study Group"
              />
            </div>
            
            <div className="mb-3">
              <label className="block text-sm font-medium mb-1">
                Description
              </label>
              <textarea
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="What will your group focus on?"
                rows={3}
              />
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">
                Course/Subject (Optional)
              </label>
              <input
                type="text"
                value={groupCourse}
                onChange={(e) => setGroupCourse(e.target.value)}
                className="w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="e.g., Computer Science, Calculus, etc."
              />
            </div>
            
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="bg-dark-light hover:bg-dark-light/70 text-light px-3 py-2 rounded-md text-sm"
                disabled={isSaving}
              >
                <FaTimes className="mr-1 inline-block" /> Cancel
              </button>
              
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-md text-sm flex items-center"
                disabled={isSaving}
              >
                {isSaving ? (
                  <span>Saving...</span>
                ) : (
                  <>
                    <FaSave className="mr-1" /> {editingId ? 'Update' : 'Create'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tabs: My Groups / Discover */}
      <div className="flex gap-2 mb-4 border-b border-dark-accent pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('my-groups')}
          className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-1.5 transition-colors ${
            activeTab === 'my-groups'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
              : 'text-light/70 hover:text-light hover:bg-dark-lighter'
          }`}
        >
          <FaUsers size={12} /> My Groups ({groups.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('discover')}
          className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-1.5 transition-colors ${
            activeTab === 'discover'
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
              : 'text-light/70 hover:text-light hover:bg-dark-lighter'
          }`}
        >
          <FaCompass size={12} /> Discover Groups
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative mb-4">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <FaSearch className="text-light/50" />
        </div>
        <input
          type="text"
          placeholder="Search study groups..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 w-full bg-dark-lighter border border-dark-accent rounded-md px-3 py-2 text-light focus:outline-none focus:ring-1 focus:ring-blue-400"
        />
      </div>

      {/* Groups List */}
      <div className="space-y-3">
        {activeTab === 'discover' && isLoadingPublic ? (
          <LoadingSkeleton type="card" count={2} />
        ) : filteredGroups.length > 0 ? (
          filteredGroups.map((group) => {
            const publicGroup = group as PublicStudyGroup;
            const isMember = activeTab === 'my-groups' || Boolean(publicGroup.isMember) || group.isAdmin;

            return (
              <div 
                key={group.id}
                className="glass-light p-4 rounded-lg cursor-pointer transition-all hover:border-blue-500/30 border border-transparent"
                onClick={(e) => handleCardClick(group, e)}
              >
                <div className="flex justify-between items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center">
                      <h3 className="font-bold truncate">{group.name}</h3>
                      {group.isAdmin && (
                        <span className="ml-2 text-yellow-400 shrink-0" title="You are an admin">
                          <FaCrown size={12} />
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-light/70 mt-1 line-clamp-2">{group.description}</p>
                    
                    <div className="flex items-center text-xs text-light/70 mt-2">
                      <span className="mr-3">{group.members} member{group.members !== 1 ? 's' : ''}</span>
                      {group.course && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300">
                          {group.course}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center shrink-0">
                    {activeTab === 'discover' && (
                      isMember ? (
                        <span className="mr-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-green-500/15 text-green-400 border border-green-500/20">
                          <FaCheck size={10} /> Joined
                        </span>
                      ) : (
                        <button
                          onClick={(e) => handleJoinGroup(publicGroup, e)}
                          disabled={joiningId === group.id}
                          className="mr-2 bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1"
                        >
                          <FaSignInAlt size={10} />
                          {joiningId === group.id ? 'Joining...' : 'Join'}
                        </button>
                      )
                    )}
                    {group.isAdmin && (
                      <div className="flex mr-2">
                        <button 
                          onClick={() => handleEdit(group)}
                          className="text-blue-400 hover:text-blue-300 mr-2"
                          title="Edit group"
                        >
                          <FaEdit />
                        </button>
                        <button 
                          onClick={() => handleDelete(group.id, group.isAdmin)}
                          className="text-red-400 hover:text-red-300"
                          title="Delete group"
                        >
                          <FaTrash />
                        </button>
                      </div>
                    )}
                    <FaChevronRight className="text-light/50" />
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="glass-light p-6 rounded-lg text-center">
            <p className="text-light/70 mb-4">
              {searchQuery ? 
                'No study groups match your search' : 
                activeTab === 'discover'
                  ? 'No public study groups available yet'
                  : 'You are not part of any study groups yet'}
            </p>
            {!searchQuery && (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  onClick={handleCreateNew}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md transition-colors inline-flex items-center"
                >
                  <FaPlus className="mr-2" /> Create Your First Study Group
                </button>
                {activeTab === 'my-groups' && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('discover')}
                    className="bg-dark-lighter hover:bg-dark-light text-light border border-dark-accent px-4 py-2 rounded-md transition-colors inline-flex items-center"
                  >
                    <FaCompass className="mr-2" /> Browse Public Groups
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StudyGroups; 