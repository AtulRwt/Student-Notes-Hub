import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FaHome,
  FaBookOpen,
  FaPlusCircle,
  FaBookmark,
  FaUserFriends,
  FaNetworkWired,
  FaUsers,
  FaRss,
  FaSlidersH,
  FaTimes,
} from 'react-icons/fa';
import { useAuthStore } from '../../store/authStore';

interface SidebarProps {
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

const Sidebar = ({ isMobileOpen, onCloseMobile }: SidebarProps) => {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  const [isHovered, setIsHovered] = useState(false);

  const isCollapsed = !isHovered;

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const primaryLinks = [
    { to: '/', label: 'Home', icon: FaHome, public: true },
    { to: '/notes', label: 'Browse Notes', icon: FaBookOpen, public: false },
    { to: '/feed', label: 'Feed', icon: FaRss, public: false },
    { to: '/notes/create', label: 'Upload Note', icon: FaPlusCircle, public: false },
    { to: '/notes/my-notes', label: 'My Notes', icon: FaBookmark, public: false },
    { to: '/network', label: 'Network', icon: FaUserFriends, public: false },
    { to: '/connections', label: 'Connections', icon: FaNetworkWired, public: false },
    { to: '/study-groups', label: 'Study Groups', icon: FaUsers, public: false },
  ];

  const visibleLinks = primaryLinks.filter((item) => item.public || isAuthenticated);

  const secondaryLinks = isAuthenticated
    ? [{ to: '/settings', label: 'Settings', icon: FaSlidersH }]
    : [];

const renderSidebarContent = (mobile = false) => (
  <div className="flex flex-col h-full">
    {/* Brand header */}
    <div
      className={`flex items-center h-16 border-b border-line/30 flex-shrink-0 ${
        isCollapsed && !mobile ? 'justify-center px-2' : 'justify-between px-4'
      }`}
    >
      <Link
        to="/"
        onClick={mobile ? onCloseMobile : undefined}
        className="flex items-center group min-w-0"
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 32 32"
          className="flex-shrink-0"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <rect x="5" y="3" width="22" height="26" rx="2" stroke="currentColor" strokeWidth="1.8" className="text-indigo" />
          <path d="M5 9h11" stroke="currentColor" strokeWidth="1.8" className="text-indigo" />
          <path d="M5 15h8" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
          <path d="M5 21h13" stroke="currentColor" strokeWidth="1.8" className="text-gold" />
        </svg>
        {(!isCollapsed || mobile) && (
          <span className="ml-2.5 font-display font-semibold text-base text-paper tracking-tight truncate group-hover:text-gold transition-colors">
            Student Notes Hub
          </span>
        )}
      </Link>

      {mobile && (
        <button
          type="button"
          onClick={onCloseMobile}
          className="p-2 rounded-md text-light/70 hover:text-white hover:bg-ink-light transition-colors"
          aria-label="Close navigation"
        >
          <FaTimes />
        </button>
      )}
    </div>

    {/* Primary navigation */}
    <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
      {visibleLinks.map(({ to, label, icon: Icon }) => {
        const active = isActive(to);
        return (
          <Link
            key={to}
            to={to}
            onClick={mobile ? onCloseMobile : undefined}
            title={isCollapsed && !mobile ? label : undefined}
            className={`flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${active
              ? 'bg-indigo/20 text-indigo-light border border-indigo/30'
              : 'text-light/80 hover:text-white hover:bg-ink-light/70'
              } ${isCollapsed && !mobile ? 'justify-center' : ''}`}
          >
            <Icon className={`flex-shrink-0 ${active ? 'text-indigo-light' : 'text-light/70'} ${isCollapsed && !mobile ? 'text-base' : 'mr-3 text-base'}`} />
            {(!isCollapsed || mobile) && <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>

    {/* Secondary footer */}
    {secondaryLinks.length > 0 && (
      <div className="px-2.5 py-3 border-t border-line/30 space-y-1 flex-shrink-0">
        {secondaryLinks.map(({ to, label, icon: Icon }) => {
          const active = isActive(to);
          return (
            <Link
              key={to}
              to={to}
              onClick={mobile ? onCloseMobile : undefined}
              title={isCollapsed && !mobile ? label : undefined}
              className={`flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors ${active
                ? 'bg-indigo/20 text-indigo-light'
                : 'text-light/70 hover:text-white hover:bg-ink-light/70'
                } ${isCollapsed && !mobile ? 'justify-center' : ''}`}
            >
              <Icon className={`flex-shrink-0 ${isCollapsed && !mobile ? 'text-base' : 'mr-3 text-sm'}`} />
              {(!isCollapsed || mobile) && <span className="truncate">{label}</span>}
            </Link>
          );
        })}
      </div>
    )}
  </div>
);

return (
  <>
    {/* Desktop Sticky Sidebar */}
    <aside
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`hidden md:flex flex-col sticky top-0 h-screen glass border-r border-line/30 transition-all duration-200 flex-shrink-0 z-40 ${isCollapsed ? 'w-16' : 'w-64'
        }`}
    >
      {renderSidebarContent(false)}
    </aside>

    {/* Mobile Slide-Over Sidebar */}
    {isMobileOpen && (
      <div className="fixed inset-0 z-50 md:hidden flex">
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
        <aside className="relative w-64 max-w-[80vw] h-full glass border-r border-line/30 z-10 animate-fadeIn">
          {renderSidebarContent(true)}
        </aside>
      </div>
    )}
  </>
);
};

export default Sidebar;
