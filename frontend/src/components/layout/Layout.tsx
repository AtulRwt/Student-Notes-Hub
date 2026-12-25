import { useState, type ReactNode } from 'react';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import Footer from './Footer';
import MessagingWidget from '../chat/MessagingWidget';

interface LayoutProps {
  children: ReactNode;
}

const Layout = ({ children }: LayoutProps) => {
  const { isAuthenticated } = useAuthStore();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-dark">
      {isAuthenticated && (
        <Sidebar
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)} />

        <main className="flex-grow w-full">
          {children}
        </main>

        <Footer />
      </div>

      <MessagingWidget />

      <Toaster
        position="top-right"
        toastOptions={{
          className: 'glass-light',
          style: {
            background: 'rgba(30, 30, 30, 0.9)',
            color: '#e2e2e2',
            border: '1px solid rgba(255, 255, 255, 0.1)',
          },
        }}
      />
    </div>
  );
};

export default Layout;
