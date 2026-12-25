import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FaSignInAlt,
  FaUserPlus,
  FaSignOutAlt,
  FaUser,
  FaBars,
  FaChevronDown,
  FaSearch,
  FaTimes,
  FaFileAlt,
} from 'react-icons/fa';
import { useAuthStore } from '../../store/authStore';
import { notesAPI } from '../../services/api';
import apiClient from '../../api/axios';
import type { Note } from '../../types';
import NotificationsButton from './NotificationsButton';
import Avatar from '../shared/Avatar';

interface SearchPerson {
  id: string;
  name: string;
  profileImage?: string | null;
}

interface NavbarProps {
  onOpenMobileSidebar?: () => void;
}

const Navbar = ({ onOpenMobileSidebar }: NavbarProps) => {
  const { isAuthenticated, user, logout } = useAuthStore();
  const navigate = useNavigate();

  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  // Unified search (people + notes)
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [peopleResults, setPeopleResults] = useState<SearchPerson[]>([]);
  const [noteResults, setNoteResults] = useState<Note[]>([]);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setIsProfileDropdownOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setPeopleResults([]);
      setNoteResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const [notesRes, peopleRes] = await Promise.all([
          isAuthenticated
            ? notesAPI.getNotes({ search: trimmed }).catch(() => ({ results: [] as Note[] }))
            : Promise.resolve({ results: [] as Note[] }),
          isAuthenticated
            ? apiClient
                .get<SearchPerson[]>('/api/chat/users/search', { params: { query: trimmed } })
                .then((res) => res.data)
                .catch(() => [] as SearchPerson[])
            : Promise.resolve([] as SearchPerson[]),
        ]);

        if (!cancelled) {
          setNoteResults((notesRes.results || []).slice(0, 5));
          setPeopleResults((peopleRes || []).slice(0, 5));
          setIsSearchOpen(true);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, isAuthenticated]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setIsSearchOpen(false);
    navigate(`/notes?search=${encodeURIComponent(trimmed)}`);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setPeopleResults([]);
    setNoteResults([]);
    setIsSearchOpen(false);
  };

  return (
    <nav className="glass sticky top-0 z-30 border-b border-line/30">
      <div className="px-4 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Left: Mobile sidebar toggle (authenticated), or Brand Logo (logged out) */}
          <div className="flex items-center gap-3 min-w-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onOpenMobileSidebar}
                className="md:hidden p-2 rounded-md text-light hover:text-indigo-light hover:bg-ink-light transition-colors flex-shrink-0"
                aria-label="Open navigation menu"
              >
                <FaBars />
              </button>
            ) : (
              <Link to="/" className="flex items-center group">
                <svg width="28" height="28" viewBox="0 0 32 32" className="mr-2.5" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <rect x="5" y="3" width="22" height="26" rx="2" stroke="currentColor" strokeWidth="1.8" className="text-indigo" />
                  <path d="M5 9h11" stroke="currentColor" strokeWidth="1.8" className="text-indigo" />
                  <path d="M5 15h8" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
                  <path d="M5 21h13" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
                </svg>
                <span className="font-display font-semibold text-xl text-paper tracking-tight group-hover:text-gold transition-colors">
                  Student Notes Hub
                </span>
              </Link>
            )}
          </div>

          {/* Right: Search + Notifications & Profile Dropdown (or Login/Register) */}
          <div className="flex items-center gap-3 flex-shrink-0">
            {isAuthenticated ? (
              <>
                <div className="relative w-40 sm:w-72 md:w-80" ref={searchContainerRef}>
                  <form onSubmit={handleSearchSubmit} className="relative">
                    <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-paperdim text-sm pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onFocus={() => {
                        if (searchQuery.trim().length >= 2) setIsSearchOpen(true);
                      }}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (e.target.value.trim().length >= 2) {
                          setIsSearchOpen(true);
                        } else {
                          setIsSearchOpen(false);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setIsSearchOpen(false);
                      }}
                      placeholder="Search people and notes..."
                      className="w-full bg-dark-lighter/80 border border-line/40 rounded-full pl-10 pr-9 py-2 text-sm text-light placeholder:text-paperdim/70 focus:outline-none focus:ring-1 focus:ring-indigo focus:border-indigo transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={clearSearch}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-paperdim hover:text-white"
                        aria-label="Clear search"
                      >
                        <FaTimes size={12} />
                      </button>
                    )}
                  </form>

                  {/* Unified Search Results Dropdown */}
                  {isSearchOpen && searchQuery.trim().length >= 2 && (
                    <div className="absolute -right-20 sm:right-0 w-[calc(100vw-2rem)] max-w-sm sm:w-96 mt-2 glass-light rounded-xl shadow-2xl border border-line/50 overflow-hidden z-50 max-h-[70vh] overflow-y-auto animate-fadeIn">
                      {isSearching ? (
                        <div className="p-4 text-sm text-paperdim text-center">
                          Searching people and notes...
                        </div>
                      ) : peopleResults.length === 0 && noteResults.length === 0 ? (
                        <div className="p-4 text-sm text-paperdim text-center">
                          No people or notes matched &ldquo;{searchQuery.trim()}&rdquo;
                        </div>
                      ) : (
                        <div className="divide-y divide-line/30">
                          {peopleResults.length > 0 && (
                            <div className="py-2">
                              <div className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-paperdim">
                                People
                              </div>
                              {peopleResults.map((person) => (
                                <Link
                                  key={person.id}
                                  to={`/users/${person.id}`}
                                  onClick={() => setIsSearchOpen(false)}
                                  className="flex items-center gap-3 px-4 py-2 hover:bg-ink-light/80 transition-colors"
                                >
                                  <Avatar src={person.profileImage} alt={person.name} size="sm" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium text-light truncate">{person.name}</p>
                                    <p className="text-xs text-paperdim">View profile</p>
                                  </div>
                                </Link>
                              ))}
                            </div>
                          )}

                          {noteResults.length > 0 && (
                            <div className="py-2">
                              <div className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-paperdim">
                                Notes
                              </div>
                              {noteResults.map((note) => (
                                <Link
                                  key={note.id}
                                  to={`/notes/${note.id}`}
                                  onClick={() => setIsSearchOpen(false)}
                                  className="flex items-center gap-3 px-4 py-2 hover:bg-ink-light/80 transition-colors"
                                >
                                  <div className="w-8 h-8 rounded-lg bg-indigo/20 text-indigo-light flex items-center justify-center flex-shrink-0">
                                    <FaFileAlt size={13} />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-light truncate">{note.title}</p>
                                    <p className="text-xs text-paperdim truncate">
                                      {[note.course?.name || note.semester, note.user?.name].filter(Boolean).join(' • ') || 'Note'}
                                    </p>
                                  </div>
                                </Link>
                              ))}
                            </div>
                          )}

                          <Link
                            to={`/notes?search=${encodeURIComponent(searchQuery.trim())}`}
                            onClick={() => setIsSearchOpen(false)}
                            className="block px-4 py-2.5 text-xs font-medium text-center text-indigo-light hover:bg-ink-light/60 transition-colors"
                          >
                            See all note results for &ldquo;{searchQuery.trim()}&rdquo;
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="relative flex items-center" ref={profileDropdownRef}>
                <NotificationsButton />

                <button
                  type="button"
                  onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
                  className="flex items-center space-x-2 ml-2 p-1 rounded-md hover:bg-ink-light transition-colors"
                  aria-expanded={isProfileDropdownOpen}
                  aria-haspopup="true"
                >
                  <div className="relative">
                    <Avatar
                      src={user?.profileImage}
                      alt={user?.name || ''}
                      size="sm"
                      className="border-2 border-indigo shadow-md"
                    />
                    <span className="absolute bottom-0 right-0 block h-2 w-2 rounded-full bg-green-400 ring-1 ring-ink"></span>
                  </div>
                  <span className="hidden sm:inline text-sm font-medium max-w-[110px] truncate">
                    {user?.name}
                  </span>
                  <FaChevronDown
                    className={`text-xs opacity-70 transition-transform duration-200 ${
                      isProfileDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isProfileDropdownOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 glass-light rounded-md shadow-lg py-1 z-50 border border-line/50 animate-fadeIn">
                    <div className="px-4 py-3 border-b border-line/30">
                      <div className="flex items-center">
                        <Avatar
                          src={user?.profileImage}
                          alt={user?.name || ''}
                          size="md"
                          className="border-2 border-indigo"
                        />
                        <div className="ml-3 min-w-0">
                          <p className="text-sm font-medium truncate">{user?.name}</p>
                          <p className="text-xs text-paperdim truncate">{user?.email}</p>
                          <div className="flex items-center mt-1">
                            <span className="inline-block h-2 w-2 rounded-full bg-green-400"></span>
                            <span className="text-xs text-gold ml-1">Online</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="py-1">
                      <Link
                        to="/profile"
                        className="block px-4 py-2 text-sm hover:bg-ink-light flex items-center space-x-2"
                        onClick={() => setIsProfileDropdownOpen(false)}
                      >
                        <FaUser className="text-indigo" />
                        <span>My Profile</span>
                      </Link>
                    </div>

                    <div className="border-t border-line/30 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          handleLogout();
                          setIsProfileDropdownOpen(false);
                        }}
                        className="w-full text-left block px-4 py-2 text-sm hover:bg-ink-light flex items-center space-x-2"
                      >
                        <FaSignOutAlt className="text-indigo" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3 py-2 rounded-md text-sm font-medium hover:text-indigo-light transition-colors flex items-center"
                >
                  <FaSignInAlt className="mr-1 text-indigo" /> Login
                </Link>
                <Link
                  to="/register"
                  className="gradient-border px-3 py-2 rounded-md text-sm font-medium bg-dark hover:bg-ink-light transition-all flex items-center"
                >
                  <FaUserPlus className="mr-1 text-indigo" /> Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
