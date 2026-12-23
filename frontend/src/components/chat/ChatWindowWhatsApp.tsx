import { useState, useEffect, useRef } from 'react';
import { useChatStore } from '../../store/chatStore';
import type { Chat, Message } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import MessageBubbleWhatsApp from './MessageBubbleWhatsApp';
import Avatar from '../shared/Avatar';
import EmojiPicker from './EmojiPicker';
import ChatSettings from './ChatSettings';
import ForwardMessageModal from './ForwardMessageModal';
import { FaArrowLeft, FaPaperPlane, FaSmile, FaPaperclip, FaArrowDown, FaSearch, FaCog, FaTimes, FaComments } from 'react-icons/fa';
import { toast } from 'react-hot-toast';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';

interface ChatWindowWhatsAppProps {
  chat: Chat;
  onBack?: () => void;
}

const ChatWindowWhatsApp = ({ chat, onBack }: ChatWindowWhatsAppProps) => {
  const { user } = useAuthStore();
  const {
    messages,
    sendMessage,
    markAsRead,
    startTyping,
    stopTyping,
    typingStatus,
    onlineUsers,
    fetchMessages
  } = useChatStore();

  const [messageInput, setMessageInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);

  // Load messages when chat opens
  useEffect(() => {
    if (chat.id) {
      fetchMessages(chat.id);
      setReplyingTo(null);
      setSearchQuery('');
      setShowSearch(false);
      setShowEmojiPicker(false);
    }
  }, [chat.id]);

  // Close emoji picker on outside click
  useEffect(() => {
    if (!showEmojiPicker) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showEmojiPicker]);

  // Auto-resize textarea
  const adjustTextareaHeight = () => {
    const textarea = inputRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 128) + 'px';
    }
  };

  // Scroll to bottom
  const scrollToBottom = (behavior: 'auto' | 'smooth' = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  // Scroll to a specific message (for reply jump)
  const handleScrollToMessage = (messageId: string) => {
    const el = document.getElementById(`message-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMessageId(messageId);
      setTimeout(() => setHighlightedMessageId(null), 1500);
    }
  };

  // Check if should show scroll button
  const handleScroll = () => {
    const container = messagesContainerRef.current;
    if (container) {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 120;
      setShowScrollButton(!isNearBottom);
    }
  };

  // Scroll to bottom when messages change
  useEffect(() => {
    const timeout = setTimeout(() => scrollToBottom('auto'), 80);
    return () => clearTimeout(timeout);
  }, [messages.length]);

  // Mark messages as read
  useEffect(() => {
    if (messages.length > 0 && user) {
      const unreadMessages = messages
        .filter(msg => !msg.readBy?.some(r => r.userId === user.id) && msg.senderId !== user.id)
        .map(msg => msg.id);

      if (unreadMessages.length > 0) {
        markAsRead(chat.id, unreadMessages);
      }
    }
  }, [messages, chat.id, user]);

  const handleInputChange = (value: string) => {
    setMessageInput(value);
    adjustTextareaHeight();

    if (value.trim() && !isTyping) {
      setIsTyping(true);
      startTyping(chat.id);
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      stopTyping(chat.id);
    }, 1000);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!messageInput.trim() && !selectedFile) return;

    let fileUrl = undefined;
    let fileName = undefined;
    let fileType = undefined;

    if (selectedFile) {
      const uploadToast = toast.loading('Uploading file...');
      try {
        const formData = new FormData();
        formData.append('file', selectedFile);

        const token = localStorage.getItem('token');
        const apiUrl = import.meta.env.VITE_API_URL?.replace('/api', '') || 'http://localhost:5000';
        const response = await fetch(`${apiUrl}/api/upload`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          },
          body: formData
        });

        if (response.ok) {
          const data = await response.json();
          fileUrl = data.url;
          fileName = selectedFile.name;
          fileType = selectedFile.type;
          toast.success('File uploaded!', { id: uploadToast });
        } else {
          const errorData = await response.json();
          toast.error(errorData.error || 'Failed to upload file', { id: uploadToast });
          return;
        }
      } catch (error) {
        console.error('Upload error:', error);
        toast.error('Failed to upload file. Check your connection.', { id: uploadToast });
        return;
      }
    }

    sendMessage(chat.id, messageInput.trim(), replyingTo?.id, fileUrl, fileName, fileType);

    setMessageInput('');
    setReplyingTo(null);
    setSelectedFile(null);
    setFilePreview(null);
    setIsTyping(false);
    stopTyping(chat.id);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }

    setTimeout(() => scrollToBottom('smooth'), 80);
  };

  const handleEmojiSelect = (emoji: string) => {
    setMessageInput(prev => prev + emoji);
    inputRef.current?.focus();
    adjustTextareaHeight();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (file.type === 'image/svg+xml' || ext === 'svg' || ext === 'svgz') {
      toast.error('SVG files are not supported');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }

    setSelectedFile(file);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setFilePreview(ev.target?.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      setFilePreview(null);
    }
  };

  const handleReply = (message: Message) => {
    setReplyingTo(message);
    inputRef.current?.focus();
  };

  const handleForward = (message: Message) => {
    setForwardingMessage(message);
  };

  const getChatName = () => {
    if (chat.type === 'group') {
      return chat.name || 'Group Chat';
    }
    const otherMember = chat.otherMembers?.[0];
    return otherMember?.name || 'Unknown User';
  };

  const getChatAvatar = () => {
    if (chat.type === 'group') {
      return undefined;
    }
    const otherMember = chat.otherMembers?.[0];
    return otherMember?.profileImage;
  };

  const getOnlineStatus = () => {
    if (chat.type === 'group') return null;
    const otherMember = chat.otherMembers?.[0];
    if (!otherMember) return null;
    return onlineUsers.has(otherMember.id);
  };

  const isOtherUserTyping = () => {
    if (!user) return false;
    const typing = typingStatus[chat.id];
    if (!typing) return false;
    return Object.entries(typing).some(
      ([userId, typingActive]) => userId !== user.id && typingActive
    );
  };

  const getDateSeparator = (date: string) => {
    const messageDate = new Date(date);
    if (isToday(messageDate)) return 'Today';
    if (isYesterday(messageDate)) return 'Yesterday';
    return format(messageDate, 'MMMM d, yyyy');
  };

  const shouldShowDateSeparator = (currentMsg: Message, previousMsg?: Message) => {
    if (!previousMsg) return true;
    return !isSameDay(new Date(currentMsg.createdAt), new Date(previousMsg.createdAt));
  };

  const filteredMessages = searchQuery
    ? messages.filter(msg =>
        msg.content?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        msg.sender?.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : messages;

  const isOnline = getOnlineStatus();
  const otherUserTyping = isOtherUserTyping();

  return (
    <div className="h-full flex flex-col relative min-w-0 min-h-0 overflow-hidden">
      {/* Chat Header */}
      <div className="flex-shrink-0 px-4 sm:px-6 py-3 border-b border-white/10 backdrop-blur-xl bg-dark/60">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 hover:bg-white/10 rounded-xl transition-all duration-200 text-light hover:text-blue-400"
              aria-label="Back to conversations"
            >
              <FaArrowLeft size={16} />
            </button>
          )}

          <div className="relative flex-shrink-0">
            <Avatar
              src={getChatAvatar()}
              alt={getChatName()}
              size="md"
            />
            {isOnline && (
              <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-dark" />
            )}
          </div>

          <div className="flex-1 min-w-0 cursor-pointer group" onClick={() => setShowSettings(true)}>
            <h2 className="text-base font-semibold text-light truncate group-hover:text-blue-400 transition-colors mb-0">
              {getChatName()}
            </h2>
            <p className="text-xs text-accent leading-tight">
              {otherUserTyping ? (
                <span className="text-blue-400 font-medium animate-pulse">typing...</span>
              ) : isOnline !== null ? (
                isOnline ? <span className="text-green-400">Online</span> : 'Offline'
              ) : (
                `${chat.otherMembers?.length || 0} members`
              )}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setShowSearch(prev => !prev);
                if (showSearch) setSearchQuery('');
              }}
              className={`p-2 transition-all duration-200 rounded-xl hover:bg-white/10 ${
                showSearch ? 'text-blue-400 bg-white/10' : 'text-light hover:text-blue-400'
              }`}
              title="Search messages"
            >
              <FaSearch size={15} />
            </button>

            <button
              onClick={() => setShowSettings(true)}
              className="p-2 text-light hover:text-blue-400 transition-all duration-200 rounded-xl hover:bg-white/10"
              title="Chat settings"
            >
              <FaCog size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Chat Settings Modal */}
      <ChatSettings
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        chatId={chat.id}
        chatName={getChatName()}
      />

      {/* Forward Message Modal */}
      {forwardingMessage && (
        <ForwardMessageModal
          message={forwardingMessage}
          onClose={() => setForwardingMessage(null)}
        />
      )}

      {/* Search Bar */}
      {showSearch && (
        <div className="flex-shrink-0 px-4 sm:px-6 py-2.5 border-b border-white/10 bg-dark/40 backdrop-blur-sm">
          <div className="relative flex items-center">
            <FaSearch className="absolute left-3.5 text-accent pointer-events-none" size={13} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  setShowSearch(false);
                }
              }}
              placeholder="Search in conversation..."
              className="w-full bg-white/5 border border-white/10 focus:border-blue-500/50 rounded-xl pl-9 pr-9 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-light text-sm placeholder-accent transition-all duration-200"
              autoFocus
            />
            <button
              onClick={() => {
                setSearchQuery('');
                setShowSearch(false);
              }}
              className="absolute right-2.5 p-1 text-accent hover:text-light rounded-lg hover:bg-white/10 transition-colors"
              title="Close search"
            >
              <FaTimes size={12} />
            </button>
          </div>
          {searchQuery && (
            <p className="text-[11px] text-accent mt-1.5">
              {filteredMessages.length} message{filteredMessages.length !== 1 ? 's' : ''} found
            </p>
          )}
        </div>
      )}

      {/* Messages Area */}
      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 custom-scrollbar"
        style={{
          backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255, 255, 255, 0.03) 1px, transparent 0)',
          backgroundSize: '28px 28px'
        }}
      >
        {filteredMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-600/15 to-purple-600/15 border border-blue-500/25 flex items-center justify-center">
              <FaComments className="text-2xl text-blue-400" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold text-light mb-1">
                {searchQuery ? 'No messages found' : 'No messages yet'}
              </p>
              <p className="text-xs text-accent max-w-xs">
                {searchQuery
                  ? 'Try searching with different keywords'
                  : 'Say hello to start the conversation'}
              </p>
            </div>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto w-full flex flex-col">
            {filteredMessages.map((message, index) => {
              const previousMsg = filteredMessages[index - 1];
              const isOwn = message.senderId === user?.id;
              const showDateSeparator = shouldShowDateSeparator(message, previousMsg);
              const isSameSender = Boolean(previousMsg && previousMsg.senderId === message.senderId && !showDateSeparator);
              const showAvatar = !isSameSender;

              return (
                <div
                  key={message.id}
                  className={index === 0 ? '' : isSameSender ? 'mt-1' : 'mt-3.5'}
                >
                  {showDateSeparator && (
                    <div className="flex items-center justify-center my-4">
                      <div className="bg-white/5 backdrop-blur-sm px-3.5 py-1 rounded-full text-[11px] text-accent border border-white/10 shadow-sm">
                        {getDateSeparator(message.createdAt)}
                      </div>
                    </div>
                  )}
                  <MessageBubbleWhatsApp
                    message={message}
                    isOwn={isOwn}
                    showAvatar={showAvatar}
                    isGroupChat={chat.type === 'group'}
                    isHighlighted={highlightedMessageId === message.id}
                    onReply={handleReply}
                    onForward={handleForward}
                    onScrollToMessage={handleScrollToMessage}
                  />
                </div>
              );
            })}

            {/* Live Typing Bubble */}
            {otherUserTyping && (
              <div className="flex items-end gap-2 mt-3.5">
                <div className="w-8 flex-shrink-0">
                  <Avatar src={getChatAvatar()} alt={getChatName()} size="sm" />
                </div>
                <div className="glass-light border border-white/10 rounded-2xl rounded-bl-sm px-4 py-2.5 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Scroll to Bottom Button */}
      {showScrollButton && (
        <button
          onClick={() => scrollToBottom('smooth')}
          className="absolute bottom-24 right-5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white p-2.5 rounded-full shadow-xl transition-all duration-200 hover:scale-110 z-10 ring-2 ring-blue-500/30"
          title="Scroll to latest messages"
        >
          <FaArrowDown size={14} />
        </button>
      )}

      {/* Reply Preview */}
      {replyingTo && (
        <div className="flex-shrink-0 px-4 sm:px-6 py-2.5 border-t border-white/10 bg-blue-600/10 backdrop-blur-sm">
          <div className="max-w-4xl mx-auto flex items-center gap-3">
            <div className="flex-1 min-w-0 border-l-4 border-blue-500 pl-3">
              <p className="text-xs text-blue-400 font-semibold mb-0.5">
                Replying to {replyingTo.sender?.name || 'User'}
              </p>
              <p className="text-xs text-light truncate">
                {replyingTo.content || 'Attachment'}
              </p>
            </div>
            <button
              onClick={() => setReplyingTo(null)}
              className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-accent hover:text-light"
              title="Cancel reply"
            >
              <FaTimes size={13} />
            </button>
          </div>
        </div>
      )}

      {/* File Preview */}
      {selectedFile && (
        <div className="flex-shrink-0 px-4 sm:px-6 py-3 border-t border-white/10 bg-blue-600/10 backdrop-blur-sm">
          <div className="max-w-4xl mx-auto flex items-center gap-3 p-2.5 bg-white/5 rounded-xl border border-blue-500/20">
            {filePreview ? (
              <div className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden">
                <img src={filePreview} alt="Preview" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center flex-shrink-0">
                <FaPaperclip className="text-white text-base" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-light truncate mb-0.5">{selectedFile.name}</p>
              <span className="text-[11px] text-blue-400">
                {(selectedFile.size / 1024).toFixed(1)} KB • Ready to send
              </span>
            </div>
            <button
              onClick={() => {
                setSelectedFile(null);
                setFilePreview(null);
              }}
              className="p-1.5 hover:bg-red-500/20 rounded-lg transition-colors group"
              title="Remove file"
            >
              <FaTimes className="text-accent group-hover:text-red-400" size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Message Composer */}
      <div className="flex-shrink-0 px-4 sm:px-6 py-3 border-t border-white/10 backdrop-blur-xl bg-dark/60">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto flex items-end gap-2">
          <div className="relative" ref={emojiPickerRef}>
            {showEmojiPicker && (
              <EmojiPicker
                onEmojiSelect={handleEmojiSelect}
                onClose={() => setShowEmojiPicker(false)}
              />
            )}
            <button
              type="button"
              onClick={() => setShowEmojiPicker(prev => !prev)}
              className={`p-2.5 rounded-xl transition-colors ${
                showEmojiPicker ? 'text-blue-400 bg-white/10' : 'text-accent hover:text-blue-400 hover:bg-white/10'
              }`}
              title="Insert emoji"
            >
              <FaSmile size={18} />
            </button>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            className="hidden"
            accept=".jpg,.jpeg,.png,.gif,.bmp,.webp,.tif,.tiff,.pdf,.doc,.docx,.ppt,.pptx,.txt,.csv,.rtf,.xls,.xlsx,.odt,.odp,.ods,.zip,.rar"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2.5 text-accent hover:text-blue-400 hover:bg-white/10 rounded-xl transition-colors"
            title="Attach file"
          >
            <FaPaperclip size={18} />
          </button>

          <div className="flex-1 min-w-0">
            <textarea
              ref={inputRef}
              value={messageInput}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                } else if (e.key === 'Escape') {
                  if (replyingTo) setReplyingTo(null);
                  if (showEmojiPicker) setShowEmojiPicker(false);
                }
              }}
              placeholder="Type a message..."
              className="w-full bg-white/5 hover:bg-white/10 focus:bg-white/10 border border-white/10 focus:border-blue-500/50 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none text-light placeholder-accent transition-all duration-200"
              rows={1}
              style={{
                minHeight: '42px',
                maxHeight: '128px'
              }}
            />
          </div>

          <button
            type="submit"
            disabled={!messageInput.trim() && !selectedFile}
            className="p-2.5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed text-white rounded-xl transition-all duration-200 hover:shadow-lg disabled:opacity-40 flex-shrink-0"
            title="Send message"
          >
            <FaPaperPlane size={16} />
          </button>
        </form>

        <p className="hidden sm:block text-[10px] text-accent/80 mt-1.5 text-center">
          Press Enter to send • Shift+Enter for new line
        </p>
      </div>
    </div>
  );
};

export default ChatWindowWhatsApp;
