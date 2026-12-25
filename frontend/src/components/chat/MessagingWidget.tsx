import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FaArrowLeft,
  FaChevronDown,
  FaChevronUp,
  FaEdit,
  FaEllipsisH,
  FaExpandAlt,
  FaPaperPlane,
  FaSearch,
  FaTimes,
} from 'react-icons/fa';
import { useAuthStore } from '../../store/authStore';
import { useChatStore, type Chat, type User as ChatUser } from '../../store/chatStore';
import Avatar from '../shared/Avatar';

const MessagingWidget = () => {
  const { isAuthenticated, user, token } = useAuthStore();
  const location = useLocation();
  const {
    chats,
    currentChat,
    messages,
    socket,
    onlineUsers,
    initializeSocket,
    fetchChats,
    fetchMessages,
    setCurrentChat,
    sendMessage,
    createDirectChat,
    markAsRead,
    searchUsers,
  } = useChatStore();

  const [isOpen, setIsOpen] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [userResults, setUserResults] = useState<ChatUser[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isOnChatPage = location.pathname === '/chat' || location.pathname.startsWith('/chat/');

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    if (!socket) {
      initializeSocket(token);
    }
    fetchChats();
  }, [isAuthenticated, token, socket, initializeSocket, fetchChats]);

  useEffect(() => {
    if (isOpen && currentChat) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, currentChat]);

  useEffect(() => {
    if (!isComposing) {
      setUserResults([]);
      return;
    }

    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setUserResults([]);
      return;
    }

    let cancelled = false;
    setIsSearchingUsers(true);
    const timer = setTimeout(async () => {
      const results = await searchUsers(trimmed);
      if (!cancelled) {
        setUserResults(results);
        setIsSearchingUsers(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchTerm, isComposing, searchUsers]);

  const totalUnread = useMemo(
    () => chats.reduce((sum, chat) => sum + (chat.unreadCount || 0), 0),
    [chats]
  );

  const filteredChats = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q || isComposing) return chats;
    return chats.filter((chat) => {
      const title = chat.name || chat.otherMembers?.[0]?.name || '';
      return title.toLowerCase().includes(q);
    });
  }, [chats, searchTerm, isComposing]);

  if (!isAuthenticated || isOnChatPage) {
    return null;
  }

  const getChatPartner = (chat: Chat) => chat.otherMembers?.[0];
  const getChatTitle = (chat: Chat) => chat.name || getChatPartner(chat)?.name || 'Conversation';

  const handleSelectChat = async (chat: Chat) => {
    setCurrentChat(chat);
    setIsComposing(false);
    await fetchMessages(chat.id);
    const unreadIds = (chat.messages || [])
      .filter((m) => m.senderId !== user?.id)
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      markAsRead(chat.id, unreadIds);
    }
  };

  const handleStartDirectChat = async (targetUser: ChatUser) => {
    const chat = await createDirectChat(targetUser.id);
    setIsComposing(false);
    setSearchTerm('');
    setCurrentChat(chat);
    await fetchMessages(chat.id);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || !currentChat) return;
    sendMessage(currentChat.id, trimmed);
    setMessageInput('');
  };

  return (
    <div className="fixed bottom-0 right-2 sm:right-4 z-50 flex flex-col items-end max-w-[calc(100vw-1rem)]">
      {/* Expanded Drawer */}
      {isOpen && (
        <div className="messaging-surface w-[calc(100vw-1rem)] sm:w-96 h-[min(430px,75vh)] bg-[#1b1f23] border border-b-0 border-white/15 rounded-t-xl shadow-2xl flex flex-col overflow-hidden animate-fadeIn">
          {/* Drawer Header */}
          <div className="messaging-surface-alt flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-[#22272c]">
            {currentChat ? (() => {
              const activePartner = getChatPartner(currentChat);
              return (
              <div className="flex items-center min-w-0 gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentChat(null)}
                  className="p-1 rounded-full hover:bg-white/10 text-light/80"
                  title="Back to chats"
                >
                  <FaArrowLeft size={13} />
                </button>
                <div className="relative flex-shrink-0">
                  <Avatar
                    src={activePartner?.profileImage}
                    alt={getChatTitle(currentChat)}
                    size="sm"
                  />
                  {activePartner?.id && onlineUsers.has(activePartner.id) && (
                    <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-green-400 ring-1 ring-[#22272c]" />
                  )}
                </div>
                <span className="text-sm font-semibold text-white truncate">
                  {getChatTitle(currentChat)}
                </span>
              </div>
              );
            })() : (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white">
                  {isComposing ? 'New Message' : 'Messaging'}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1">
              <Link
                to="/chat"
                className="p-1.5 rounded-full hover:bg-white/10 text-light/70 hover:text-white transition-colors"
                title="Open full chat"
              >
                <FaExpandAlt size={12} />
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-light/70 hover:text-white transition-colors"
                title="Minimize"
              >
                <FaChevronDown size={13} />
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          {currentChat ? (
            <>
              <div className="messaging-body flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#15181b]">
                {messages.length === 0 ? (
                  <p className="text-xs text-light/50 text-center mt-10">
                    No messages yet. Say hello!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === user?.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-xl px-3 py-1.5 text-sm break-words ${
                            isMine
                              ? 'bg-indigo text-white rounded-br-none'
                              : 'messaging-bubble-other bg-[#272c33] text-light rounded-bl-none'
                          }`}
                        >
                          <p>{msg.content}</p>
                          <span className="block text-[10px] opacity-65 mt-0.5 text-right">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSendMessage}
                className="p-2.5 border-t border-white/10 bg-[#1b1f23] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 bg-[#272c33] text-sm text-white rounded-full px-3.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo"
                />
                <button
                  type="submit"
                  disabled={!messageInput.trim()}
                  className="p-2 rounded-full bg-indigo text-white hover:bg-indigo-light disabled:opacity-40 transition-colors"
                  aria-label="Send message"
                >
                  <FaPaperPlane size={12} />
                </button>
              </form>
            </>
          ) : (
            <>
              {/* Search / New Message input */}
              <div className="p-2.5 border-b border-white/10">
                <div className="relative">
                  <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-light/50 text-xs" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={isComposing ? 'Search people to message...' : 'Search messages...'}
                    className="w-full bg-[#272c33] text-xs text-white rounded-md pl-8 pr-7 py-2 focus:outline-none focus:ring-1 focus:ring-indigo"
                  />
                  {(searchTerm || isComposing) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setIsComposing(false);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light/50 hover:text-white"
                      aria-label="Clear"
                    >
                      <FaTimes size={11} />
                    </button>
                  )}
                </div>
              </div>

              {/* Chat list or People search results */}
              <div className="flex-1 overflow-y-auto divide-y divide-white/5">
                {isComposing ? (
                  isSearchingUsers ? (
                    <p className="text-xs text-light/60 text-center py-6">Searching people...</p>
                  ) : searchTerm.trim().length < 2 ? (
                    <p className="text-xs text-light/50 text-center py-6">
                      Type at least 2 characters to find someone
                    </p>
                  ) : userResults.length === 0 ? (
                    <p className="text-xs text-light/50 text-center py-6">No matching users found</p>
                  ) : (
                    userResults.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => handleStartDirectChat(person)}
                        className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-white/5 text-left transition-colors"
                      >
                        <Avatar src={person.profileImage} alt={person.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{person.name}</p>
                        </div>
                      </button>
                    ))
                  )
                ) : filteredChats.length === 0 ? (
                  <div className="text-center py-10 px-4">
                    <p className="text-xs text-light/60 mb-3">No conversations yet</p>
                    <button
                      type="button"
                      onClick={() => setIsComposing(true)}
                      className="text-xs px-3 py-1.5 rounded-full bg-indigo text-white hover:bg-indigo-light transition-colors"
                    >
                      Start a conversation
                    </button>
                  </div>
                ) : (
                  filteredChats.map((chat) => {
                    const partner = getChatPartner(chat);
                    const lastMsg = chat.messages?.[0];
                    const isOnline = partner?.id ? onlineUsers.has(partner.id) : false;

                    return (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => handleSelectChat(chat)}
                        className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-white/5 text-left transition-colors"
                      >
                        <div className="relative flex-shrink-0">
                          <Avatar src={partner?.profileImage} alt={getChatTitle(chat)} size="sm" />
                          {isOnline && (
                            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-400 ring-2 ring-[#1b1f23]" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-white truncate">
                              {getChatTitle(chat)}
                            </p>
                            {chat.unreadCount ? (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-indigo text-white">
                                {chat.unreadCount}
                              </span>
                            ) : null}
                          </div>
                          {lastMsg && (
                            <p className="text-xs text-light/60 truncate">{lastMsg.content}</p>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* LinkedIn-style Docked Bottom-Right Messaging Pill */}
      <div className="messaging-surface relative w-64 sm:w-80 max-w-[calc(100vw-1rem)] bg-[#1b1f23] border border-b-0 border-white/15 rounded-t-xl shadow-2xl px-3.5 py-2 flex items-center justify-between select-none">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
        >
          <div className="relative flex-shrink-0">
            <Avatar
              src={user?.profileImage}
              alt={user?.name || 'Messaging'}
              size="sm"
              className="border border-white/20"
            />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-400 ring-2 ring-[#1b1f23]" />
          </div>
          <span className="text-sm font-semibold text-white truncate">Messaging</span>
          {totalUnread > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-red-500 text-white">
              {totalUnread}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1 relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="p-1.5 rounded-full text-light/70 hover:text-white hover:bg-white/10 transition-colors"
            title="Messaging options"
            aria-label="Messaging options"
          >
            <FaEllipsisH size={13} />
          </button>

          {isMenuOpen && (
            <div className="messaging-surface-alt absolute bottom-10 right-8 w-44 bg-[#22272c] border border-white/15 rounded-lg shadow-xl py-1 z-50">
              <Link
                to="/chat"
                onClick={() => setIsMenuOpen(false)}
                className="block px-3 py-2 text-xs text-light hover:bg-white/10"
              >
                Open Full Messaging
              </Link>
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  setIsOpen(true);
                  setCurrentChat(null);
                  setIsComposing(true);
                }}
                className="w-full text-left px-3 py-2 text-xs text-light hover:bg-white/10"
              >
                New Conversation
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setIsOpen(true);
              setCurrentChat(null);
              setIsComposing(true);
            }}
            className="p-1.5 rounded-full text-light/70 hover:text-white hover:bg-white/10 transition-colors"
            title="New message"
            aria-label="New message"
          >
            <FaEdit size={13} />
          </button>

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="p-1.5 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors ml-0.5"
            title={isOpen ? 'Collapse messaging' : 'Expand messaging'}
            aria-label={isOpen ? 'Collapse messaging' : 'Expand messaging'}
          >
            {isOpen ? <FaChevronDown size={12} /> : <FaChevronUp size={12} />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MessagingWidget;
