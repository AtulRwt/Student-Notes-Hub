import { useState } from 'react';
import { format, isToday, isYesterday } from 'date-fns';
import { useChatStore } from '../../store/chatStore';
import type { Chat } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import Avatar from '../shared/Avatar';
import { FaSearch, FaTimes, FaInbox, FaPlus, FaCircle } from 'react-icons/fa';

interface ChatListEnhancedProps {
  chats: Chat[];
  currentChat: Chat | null;
  onSelectChat: (chat: Chat) => void;
  isLoading?: boolean;
  isConnected?: boolean;
  onNewChat?: () => void;
}

const ChatListEnhanced = ({
  chats,
  currentChat,
  onSelectChat,
  isLoading = false,
  isConnected = true,
  onNewChat
}: ChatListEnhancedProps) => {
  const { user } = useAuthStore();
  const { onlineUsers, typingStatus } = useChatStore();
  const [searchQuery, setSearchQuery] = useState('');

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    if (isToday(date)) {
      return format(date, 'HH:mm');
    } else if (isYesterday(date)) {
      return 'Yesterday';
    } else {
      return format(date, 'MMM d');
    }
  };

  const getChatName = (chat: Chat) => {
    if (chat.type === 'group') {
      return chat.name || 'Group Chat';
    }

    const otherMember = chat.otherMembers?.[0];
    return otherMember?.name || 'Unknown User';
  };

  const getChatAvatar = (chat: Chat) => {
    if (chat.type === 'group') {
      return undefined;
    }

    const otherMember = chat.otherMembers?.[0];
    return otherMember?.profileImage;
  };

  const isChatOnline = (chat: Chat) => {
    if (chat.type === 'group') return false;
    const otherMember = chat.otherMembers?.[0];
    return otherMember ? onlineUsers.has(otherMember.id) : false;
  };

  const isChatTyping = (chat: Chat) => {
    if (!user) return false;
    const typing = typingStatus[chat.id];
    if (!typing) return false;
    return Object.entries(typing).some(([uid, active]) => uid !== user.id && active);
  };

  const getLastMessage = (chat: Chat) => {
    const lastMsg = chat.messages?.[0];
    if (!lastMsg) return 'No messages yet';

    if (lastMsg.deleted) return 'Message deleted';

    const isOwn = lastMsg.senderId === user?.id;
    const prefix = isOwn ? 'You: ' : '';

    if (lastMsg.content?.startsWith('NOTE_SHARE:')) {
      return `${prefix}Shared a note`;
    }
    if (lastMsg.type === 'image' || lastMsg.fileType?.startsWith('image/')) {
      return `${prefix}Photo`;
    }
    if (lastMsg.type === 'file' || lastMsg.fileUrl) {
      return `${prefix}${lastMsg.fileName || 'Attachment'}`;
    }

    return `${prefix}${lastMsg.content}`;
  };

  // Filter chats based on search query
  const filteredChats = chats.filter(chat => {
    if (!searchQuery.trim()) return true;

    const chatName = getChatName(chat).toLowerCase();
    const lastMessage = getLastMessage(chat).toLowerCase();
    const query = searchQuery.toLowerCase();

    return chatName.includes(query) || lastMessage.includes(query);
  });

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="h-6 w-28 bg-white/5 rounded-lg animate-pulse" />
          <div className="h-8 w-8 bg-white/5 rounded-full animate-pulse" />
        </div>
        <div className="p-3 border-b border-white/5">
          <div className="h-9 bg-white/5 rounded-xl animate-pulse" />
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {[...Array(7)].map((_, i) => (
            <div key={i} className="p-3 flex items-center gap-3 rounded-xl animate-pulse">
              <div className="w-11 h-11 rounded-full bg-white/5 flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-white/5 rounded w-3/4" />
                <div className="h-3 bg-white/5 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
      {/* Sidebar Header */}
      <div className="flex-shrink-0 px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-dark/40">
        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="text-lg font-bold mb-0 bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            Messages
          </h1>
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[11px] text-accent"
            title={isConnected ? 'Connected' : 'Reconnecting...'}
          >
            <FaCircle className={`text-[7px] ${isConnected ? 'text-green-400' : 'text-amber-400 animate-pulse'}`} />
            <span className="hidden sm:inline">{isConnected ? 'Live' : 'Syncing'}</span>
          </span>
        </div>

        {onNewChat && (
          <button
            onClick={onNewChat}
            className="p-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white shadow-md hover:shadow-lg transition-all duration-200 flex items-center gap-1.5 text-xs font-medium"
            title="Start new chat"
          >
            <FaPlus size={12} />
            <span className="hidden sm:inline">New</span>
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="flex-shrink-0 p-3 border-b border-white/5">
        <div className="relative">
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-accent pointer-events-none">
            <FaSearch size={13} />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full bg-white/5 hover:bg-white/10 focus:bg-white/10 border border-white/10 focus:border-blue-500/50 rounded-xl pl-9 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-light placeholder-accent transition-all duration-200"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-accent hover:text-light hover:bg-white/10 p-1 rounded-lg transition-all duration-200"
              aria-label="Clear search"
            >
              <FaTimes size={11} />
            </button>
          )}
        </div>
        {searchQuery && (
          <p className="text-[11px] text-accent mt-1.5 px-1">
            {filteredChats.length} result{filteredChats.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      {/* Chat List */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {filteredChats.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-6 h-full">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-gradient-to-br from-blue-600/10 to-purple-600/10 border border-blue-500/20 flex items-center justify-center">
                <FaInbox className="text-2xl text-accent" />
              </div>
              {searchQuery ? (
                <>
                  <p className="text-sm text-light-darker font-medium mb-1">No conversations found</p>
                  <p className="text-xs text-accent">Try a different search term</p>
                </>
              ) : (
                <>
                  <p className="text-sm text-light-darker font-medium mb-1">No conversations yet</p>
                  <p className="text-xs text-accent">Start a new chat to begin messaging</p>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {filteredChats.map((chat) => {
              const isActive = currentChat?.id === chat.id;
              const hasUnread = (chat.unreadCount || 0) > 0;
              const online = isChatOnline(chat);
              const typing = isChatTyping(chat);

              return (
                <button
                  key={chat.id}
                  onClick={() => onSelectChat(chat)}
                  className={`group w-full p-2.5 flex items-center gap-3 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600/20 to-purple-600/20 border border-blue-500/30 shadow-md'
                      : 'hover:bg-white/5 border border-transparent'
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative flex-shrink-0">
                    <Avatar
                      src={getChatAvatar(chat)}
                      alt={getChatName(chat)}
                      size="md"
                    />
                    {online && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-dark" />
                    )}
                    {hasUnread && (
                      <div className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center shadow ring-2 ring-dark">
                        <span className="text-[10px] text-white font-bold leading-none">
                          {chat.unreadCount! > 99 ? '99+' : chat.unreadCount}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Chat Info */}
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex items-baseline justify-between mb-0.5 gap-2">
                      <h3
                        className={`text-sm font-semibold truncate transition-colors ${
                          hasUnread || isActive ? 'text-light' : 'text-light-darker group-hover:text-light'
                        }`}
                      >
                        {getChatName(chat)}
                      </h3>
                      {chat.messages?.[0] && (
                        <span
                          className={`text-[11px] flex-shrink-0 transition-colors ${
                            hasUnread ? 'text-blue-400 font-semibold' : 'text-accent'
                          }`}
                        >
                          {formatTime(chat.messages[0].createdAt)}
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-xs truncate transition-colors ${
                        typing
                          ? 'text-blue-400 font-medium animate-pulse'
                          : hasUnread
                          ? 'text-light font-medium'
                          : 'text-accent group-hover:text-light-darker'
                      }`}
                    >
                      {typing ? 'typing...' : getLastMessage(chat)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatListEnhanced;
