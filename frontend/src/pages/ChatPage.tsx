import { useEffect, useState } from 'react';
import { useChatStore } from '../store/chatStore';
import type { Chat } from '../store/chatStore';
import ChatListEnhanced from '../components/chat/ChatListEnhanced';
import ChatWindowWhatsApp from '../components/chat/ChatWindowWhatsApp';
import NewChatModal from '../components/chat/NewChatModal';
import { FaPlus, FaComments } from 'react-icons/fa';

const ChatPage = () => {
  const {
    chats,
    currentChat,
    fetchChats,
    setCurrentChat,
    initializeSocket,
    disconnectSocket,
    isConnected,
    isLoading
  } = useChatStore();

  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [isMobileView, setIsMobileView] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => {
      setIsMobileView(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      initializeSocket(token);
      fetchChats();
    }

    return () => {
      disconnectSocket();
    };
  }, []);

  const handleSelectChat = (chat: Chat) => {
    setCurrentChat(chat);
  };

  const handleBackToList = () => {
    setCurrentChat(null);
  };

  return (
    <div className="h-[calc(100vh-4rem)] bg-gradient-to-br from-dark via-dark-lighter to-dark relative overflow-hidden flex flex-col">
      {/* Subtle Ambient Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-24 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-24 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl" />
      </div>

      {/* Main Chat Container */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-2 sm:px-4 lg:px-6 py-2 sm:py-4 flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 rounded-2xl overflow-hidden shadow-2xl glass backdrop-blur-xl border border-white/10 flex">
          {/* Chat List Sidebar */}
          <div
            className={`${
              isMobileView
                ? currentChat ? 'hidden' : 'w-full'
                : 'w-80 lg:w-[340px] xl:w-[360px] flex-shrink-0'
            } flex flex-col min-h-0 overflow-hidden border-r border-white/10 bg-dark/40`}
          >
            <ChatListEnhanced
              chats={chats}
              currentChat={currentChat}
              onSelectChat={handleSelectChat}
              isLoading={isLoading}
              isConnected={isConnected}
              onNewChat={() => setIsNewChatModalOpen(true)}
            />
          </div>

          {/* Chat Window */}
          <div
            className={`${
              isMobileView
                ? currentChat ? 'w-full' : 'hidden'
                : 'flex-1'
            } min-w-0 min-h-0 flex flex-col overflow-hidden bg-dark-lighter/20`}
          >
            {currentChat ? (
              <ChatWindowWhatsApp
                chat={currentChat}
                onBack={isMobileView ? handleBackToList : undefined}
              />
            ) : (
              /* Empty State */
              <div className="h-full flex items-center justify-center p-8">
                <div className="text-center max-w-sm">
                  <div className="relative inline-block mb-6">
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full blur-2xl opacity-25 animate-pulse" />
                    <div className="relative w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/30 flex items-center justify-center backdrop-blur-xl">
                      <FaComments className="text-4xl text-blue-400" />
                    </div>
                  </div>

                  <h2 className="text-2xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                    Your Messages
                  </h2>
                  <p className="text-sm text-accent leading-relaxed mb-6">
                    Select a conversation from the sidebar or start a new chat to begin messaging.
                  </p>

                  <button
                    onClick={() => setIsNewChatModalOpen(true)}
                    className="group inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white px-6 py-2.5 rounded-full text-sm font-medium shadow-lg hover:shadow-xl transition-all duration-300"
                  >
                    <FaPlus className="group-hover:rotate-90 transition-transform duration-300" />
                    <span>Start New Chat</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Chat Modal */}
      <NewChatModal
        isOpen={isNewChatModalOpen}
        onClose={() => setIsNewChatModalOpen(false)}
        onChatCreated={(chat) => {
          setIsNewChatModalOpen(false);
          setCurrentChat(chat);
        }}
      />
    </div>
  );
};

export default ChatPage;
