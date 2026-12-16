import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar, MobileSidebar } from './Sidebar';
import { TopNavbar } from './TopNavbar';
import { ConnectionBanner } from '../ui/Overlay';
import { useAppStore } from '../../store/appStore';

export const AppShell: React.FC = () => {
  const { connectionStatus, connectionBannerVisible, setConnectionStatus } = useAppStore();

  return (
    <div className="flex h-screen overflow-hidden bg-[#07111F] relative">
      {/* Dynamic ambient glass illumination layers */}
      <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden">
        {/* Subtle tactical grid */}
        <div className="absolute inset-0 bg-cyber-grid opacity-30" />
        {/* Ambient colored glowing orbs */}
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none animate-pulse-slow" />
        <div className="absolute top-1/3 -right-32 w-[30rem] h-[30rem] bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 left-1/3 w-[32rem] h-[32rem] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Connection banner */}
      <ConnectionBanner
        status={connectionStatus}
        visible={connectionBannerVisible}
        onDismiss={() => setConnectionStatus('connected')}
      />

      {/* Desktop sidebar */}
      <Sidebar />

      {/* Mobile sidebar drawer */}
      <MobileSidebar />

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative z-10">
        <TopNavbar />
        <main
          className="flex-1 overflow-y-auto overflow-x-hidden relative"
          id="main-content"
          tabIndex={-1}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
};
