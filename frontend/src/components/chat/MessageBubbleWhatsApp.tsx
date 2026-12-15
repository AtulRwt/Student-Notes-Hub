import { format } from 'date-fns';
import { useChatStore } from '../../store/chatStore';
import type { Message } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import Avatar from '../shared/Avatar';
import {
  FaCheck,
  FaCheckDouble,
  FaTrash,
  FaReply,
  FaCopy,
  FaShare,
  FaFile,
  FaDownload,
  FaFileAlt,
  FaExternalLinkAlt,
  FaSmile,
  FaEllipsisV
} from 'react-icons/fa';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🎉'];

interface MessageBubbleWhatsAppProps {
  message: Message;
  isOwn: boolean;
  showAvatar: boolean;
  isGroupChat?: boolean;
  isHighlighted?: boolean;
  onReply?: (message: Message) => void;
  onForward?: (message: Message) => void;
  onScrollToMessage?: (messageId: string) => void;
}

const MessageBubbleWhatsApp = ({
  message,
  isOwn,
  showAvatar,
  isGroupChat = false,
  isHighlighted = false,
  onReply,
  onForward,
  onScrollToMessage
}: MessageBubbleWhatsAppProps) => {
  const { user } = useAuthStore();
  const { deleteMessage, addReaction, removeReaction } = useChatStore();
  const navigate = useNavigate();

  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 });
  const reactionPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showReactionPicker) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (reactionPickerRef.current && !reactionPickerRef.current.contains(e.target as Node)) {
        setShowReactionPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showReactionPicker]);

  const formatTime = (dateString: string) => {
    return format(new Date(dateString), 'HH:mm');
  };

  const handleDelete = () => {
    if (window.confirm('Delete this message?')) {
      deleteMessage(message.id);
      toast.success('Message deleted');
    }
    setShowContextMenu(false);
  };

  const handleCopy = () => {
    if (message.content) {
      navigator.clipboard.writeText(message.content);
      toast.success('Message copied');
    }
    setShowContextMenu(false);
  };

  const handleReply = () => {
    onReply?.(message);
    setShowContextMenu(false);
  };

  const handleForward = () => {
    onForward?.(message);
    setShowContextMenu(false);
  };

  const handleReaction = (emoji: string) => {
    const userReaction = message.reactions?.find(r => r.userId === user?.id);
    if (userReaction?.emoji === emoji) {
      removeReaction(message.id, emoji);
    } else {
      addReaction(message.id, emoji);
    }
    setShowReactionPicker(false);
  };

  const openMenuAt = (clientX: number, clientY: number) => {
    const x = Math.min(Math.max(clientX, 16), window.innerWidth - 216);
    const y = Math.min(Math.max(clientY, 16), window.innerHeight - 200);
    setContextMenuPos({ x, y });
    setShowContextMenu(true);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (message.deleted) return;
    e.preventDefault();
    openMenuAt(e.clientX, e.clientY);
  };

  const isRead = message.readBy?.some(r => r.userId !== user?.id) ?? false;
  const reactions = message.reactions || [];
  const userReactionEmoji = reactions.find(r => r.userId === user?.id)?.emoji;
  const reactionGroups = reactions.reduce((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Check if message is a note share
  const isNoteShare = message.content?.startsWith('NOTE_SHARE:');

  // Parse note data if it's a note share
  const getNoteData = () => {
    if (!isNoteShare || !message.content) return null;
    try {
      const jsonStr = message.content.replace('NOTE_SHARE:', '');
      return JSON.parse(jsonStr);
    } catch {
      return null;
    }
  };

  const noteData = getNoteData();

  // Render note card
  const renderNoteCard = () => {
    if (!noteData) return null;

    return (
      <div
        onClick={() => navigate(noteData.url)}
        className="mb-2 p-3 bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/30 rounded-xl cursor-pointer hover:border-blue-400 transition-all group/note"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <FaFileAlt className="text-white text-base" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-sm text-light mb-0.5 line-clamp-1">{noteData.title}</h4>
            <p className="text-xs text-accent line-clamp-2 mb-1.5">{noteData.preview}...</p>
            <div className="flex items-center gap-1.5 text-[11px] text-blue-400">
              <FaExternalLinkAlt size={10} />
              <span className="font-medium">Click to view note</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render file attachment if present
  const renderAttachment = () => {
    if (!message.fileUrl) return null;

    const backendUrl = import.meta.env.VITE_WS_URL || 'http://localhost:5000';
    const absoluteUrl = message.fileUrl.startsWith('http')
      ? message.fileUrl
      : `${backendUrl}${message.fileUrl.startsWith('/') ? message.fileUrl : `/${message.fileUrl}`}`;

    const detectTypeFromUrl = (url: string): string => {
      const ext = url.split('?')[0].split('#')[0].split('.').pop()?.toLowerCase();
      if (!ext) return 'application/octet-stream';
      if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'].includes(ext)) return `image/${ext}`;
      if (ext === 'pdf') return 'application/pdf';
      if (['doc', 'docx'].includes(ext)) return 'application/msword';
      if (['xls', 'xlsx'].includes(ext)) return 'application/vnd.ms-excel';
      if (ext === 'txt') return 'text/plain';
      return 'application/octet-stream';
    };

    const fileType = message.fileType || detectTypeFromUrl(absoluteUrl);

    if (fileType.startsWith('image/')) {
      return (
        <div className="mb-1.5 rounded-xl overflow-hidden shadow-md">
          <img
            src={absoluteUrl}
            alt="Attachment"
            className="max-w-full sm:max-w-xs max-h-80 object-cover cursor-pointer hover:opacity-95 transition-opacity"
            onClick={() => window.open(absoluteUrl, '_blank')}
          />
        </div>
      );
    }

    const isPdf = fileType === 'application/pdf' || fileType.includes('pdf');
    const isWord = fileType.includes('document') || fileType.includes('word') || fileType.includes('msword');
    const isExcel = fileType.includes('excel') || fileType.includes('spreadsheet');

    const badgeColor = isPdf ? 'bg-red-600' : isWord ? 'bg-blue-600' : isExcel ? 'bg-green-600' : 'bg-gray-600';
    const typeLabel = isPdf ? 'PDF Document' : isWord ? 'Word Document' : isExcel ? 'Spreadsheet' : 'File';

    return (
      <div className="mb-1.5 p-2.5 bg-black/20 border border-white/10 rounded-xl flex items-center gap-3 hover:bg-black/30 transition-colors">
        <div className={`w-9 h-9 ${badgeColor} rounded-lg flex items-center justify-center flex-shrink-0`}>
          <FaFile className="text-white text-sm" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-xs truncate text-light">{message.fileName || 'Attachment'}</p>
          <p className="text-[11px] text-accent">{typeLabel}</p>
        </div>
        <a
          href={absoluteUrl}
          download
          target="_blank"
          rel="noopener noreferrer"
          className="p-2 hover:bg-blue-600 bg-blue-600/20 rounded-full transition-colors flex-shrink-0"
          title="Download"
        >
          <FaDownload className="text-blue-300 text-xs" />
        </a>
      </div>
    );
  };

  // Render replied message
  const renderReplyPreview = () => {
    if (!message.replyTo) return null;

    return (
      <div
        onClick={() => onScrollToMessage?.(message.replyTo!.id)}
        className={`mb-2 px-2.5 py-1.5 border-l-4 rounded-lg cursor-pointer transition-colors ${
          isOwn
            ? 'border-sky-300 bg-black/20 hover:bg-black/30'
            : 'border-blue-500 bg-white/5 hover:bg-white/10'
        }`}
      >
        <p className={`text-[11px] font-semibold mb-0.5 ${isOwn ? 'text-sky-200' : 'text-blue-400'}`}>
          {message.replyTo.sender?.name || 'User'}
        </p>
        <p className={`text-xs truncate ${isOwn ? 'text-blue-100/80' : 'text-accent'}`}>
          {message.replyTo.content || 'Attachment'}
        </p>
      </div>
    );
  };

  return (
    <div
      id={`message-${message.id}`}
      className={`flex items-end gap-2 ${isOwn ? 'flex-row-reverse' : 'flex-row'} group ${
        Object.keys(reactionGroups).length > 0 ? 'mb-3' : ''
      } ${isHighlighted ? 'ring-2 ring-blue-500/60 bg-blue-500/10 rounded-2xl p-1 -m-1 transition-all duration-500' : ''}`}
      onContextMenu={handleContextMenu}
    >
      {/* Avatar */}
      {!isOwn && (
        <div className="flex-shrink-0 w-8">
          {showAvatar && (
            <Avatar
              src={message.sender?.profileImage}
              alt={message.sender?.name || 'User'}
              size="sm"
            />
          )}
        </div>
      )}

      {/* Message Content + Inline Hover Actions */}
      <div className={`flex items-center gap-1.5 max-w-[82%] sm:max-w-[70%] lg:max-w-[560px] ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
        <div className={`flex flex-col min-w-0 ${isOwn ? 'items-end' : 'items-start'}`}>
          {/* Sender Name (for group chats) */}
          {isGroupChat && !isOwn && showAvatar && (
            <span className="text-[11px] text-accent mb-1 px-2">
              {message.sender?.name || 'Unknown'}
            </span>
          )}

          {/* Message Bubble */}
          <div
            className={`rounded-2xl px-3.5 py-2 ${
              isOwn
                ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-br-sm'
                : 'glass-light text-light rounded-bl-sm border border-white/10'
            } ${message.deleted ? 'opacity-60 italic' : ''} shadow-md relative`}
          >
            {/* Reply Preview */}
            {renderReplyPreview()}

            {/* Note Card */}
            {isNoteShare && renderNoteCard()}

            {/* File Attachment */}
            {renderAttachment()}

            {/* Message Text */}
            {message.content && !isNoteShare && !message.deleted && (
              <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{message.content}</p>
            )}

            {/* Deleted Message */}
            {message.deleted && (
              <p className="text-xs italic opacity-75">This message was deleted</p>
            )}

            {/* Message Info */}
            <div className={`flex items-center justify-end gap-1.5 mt-1 text-[10px] ${isOwn ? 'text-blue-100/80' : 'text-accent'}`}>
              {message.edited && <span className="opacity-75">edited</span>}
              <span>{formatTime(message.createdAt)}</span>
              {isOwn && !message.deleted && (
                <span className={isRead ? 'text-sky-300' : 'opacity-70'} title={isRead ? 'Read' : 'Sent'}>
                  {isRead ? <FaCheckDouble size={11} /> : <FaCheck size={11} />}
                </span>
              )}
            </div>

            {/* Reactions Badge */}
            {Object.keys(reactionGroups).length > 0 && (
              <div className={`absolute -bottom-3 ${isOwn ? 'right-2' : 'left-2'} flex items-center gap-1`}>
                {Object.entries(reactionGroups).map(([emoji, count]) => {
                  const isMine = userReactionEmoji === emoji;
                  return (
                    <button
                      key={emoji}
                      onClick={() => handleReaction(emoji)}
                      className={`text-xs px-1.5 py-0.5 rounded-full hover:scale-110 transition-transform shadow-md border flex items-center gap-1 ${
                        isMine
                          ? 'bg-blue-600/90 border-blue-400 text-white'
                          : 'bg-dark-lighter border-white/15 text-light'
                      }`}
                      title={isMine ? 'Click to remove reaction' : 'Click to react'}
                    >
                      <span>{emoji}</span>
                      {count > 1 && <span className="text-[10px] font-semibold">{count}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Compact Hover Actions (Single Emoji Trigger + Reply + More) */}
        {!message.deleted && (
          <div
            ref={reactionPickerRef}
            className={`relative flex items-center gap-0.5 transition-opacity duration-150 ${
              showReactionPicker ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
            }`}
          >
            {/* Single Emoji Reaction Trigger */}
            <button
              type="button"
              onClick={() => setShowReactionPicker(prev => !prev)}
              className="p-1.5 text-accent hover:text-light hover:bg-white/10 rounded-full transition-colors"
              title="React"
            >
              <FaSmile size={13} />
            </button>

            {/* Reply Button */}
            <button
              type="button"
              onClick={handleReply}
              className="p-1.5 text-accent hover:text-blue-400 hover:bg-white/10 rounded-full transition-colors"
              title="Reply"
            >
              <FaReply size={12} />
            </button>

            {/* More Options Button */}
            <button
              type="button"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                openMenuAt(rect.left, rect.bottom + 4);
              }}
              className="p-1.5 text-accent hover:text-light hover:bg-white/10 rounded-full transition-colors"
              title="More options"
            >
              <FaEllipsisV size={11} />
            </button>

            {/* Floating Quick Reaction Popover */}
            {showReactionPicker && (
              <div
                className={`absolute bottom-full mb-1.5 ${
                  isOwn ? 'right-0' : 'left-0'
                } z-30 flex items-center gap-1 px-2 py-1 rounded-full bg-dark-lighter/95 backdrop-blur-xl border border-white/15 shadow-2xl animate-scaleIn`}
              >
                {QUICK_REACTIONS.map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleReaction(emoji)}
                    className={`text-base p-1 rounded-full hover:scale-125 transition-transform ${
                      userReactionEmoji === emoji ? 'bg-blue-600/30 ring-1 ring-blue-400' : ''
                    }`}
                    title={`React with ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {showContextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowContextMenu(false)}
          />
          <div
            className="fixed z-50 bg-dark-lighter/95 backdrop-blur-xl rounded-xl shadow-2xl py-1.5 min-w-[180px] border border-white/15 text-sm"
            style={{
              left: `${contextMenuPos.x}px`,
              top: `${contextMenuPos.y}px`
            }}
          >
            <button
              onClick={handleReply}
              className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 text-light transition-colors"
            >
              <FaReply size={12} className="text-blue-400" /> Reply
            </button>
            <button
              onClick={handleForward}
              className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 text-light transition-colors"
            >
              <FaShare size={12} className="text-purple-400" /> Forward
            </button>
            {message.content && (
              <button
                onClick={handleCopy}
                className="w-full px-3.5 py-2 text-left hover:bg-white/10 flex items-center gap-2.5 text-light transition-colors"
              >
                <FaCopy size={12} className="text-accent" /> Copy
              </button>
            )}
            {isOwn && (
              <>
                <div className="border-t border-white/10 my-1" />
                <button
                  onClick={handleDelete}
                  className="w-full px-3.5 py-2 text-left hover:bg-red-500/10 flex items-center gap-2.5 text-red-400 transition-colors"
                >
                  <FaTrash size={12} /> Delete
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default MessageBubbleWhatsApp;
