import { create } from 'zustand';
import { apiClient } from '../services/apiClient';
import type { CommandLevel, ConnectionStatus, FeedStatus, Language, ThemeMode, User } from '../types';

interface AppState {
  // Auth (never pre-authenticated in client state)
  currentUser: User | null;
  isAuthenticated: boolean;
  accessToken: string | null;
  refreshToken: string | null;

  // Theme & Language
  theme: ThemeMode;
  language: Language;

  // Sidebar
  sidebarCollapsed: boolean;
  sidebarMobileOpen: boolean;

  // Connection & Telemetry Feed Statuses
  connectionStatus: ConnectionStatus;
  connectionBannerVisible: boolean;
  feedStatuses: Record<string, FeedStatus>;

  // Command room context
  activeCommandLevel: CommandLevel;
  activeCommandLabel: string;

  // Debug panel & counters
  debugPanelVisible: boolean;
  notificationCount: number;
  onlineResponders: number;

  // Actions
  setSession: (user: User, accessToken: string, refreshToken: string) => void;
  setCurrentUser: (user: User | null) => void;
  setAuthenticated: (v: boolean) => void;
  setTheme: (t: ThemeMode) => void;
  toggleTheme: () => void;
  setLanguage: (l: Language) => void;
  setSidebarCollapsed: (v: boolean) => void;
  toggleSidebar: () => void;
  setSidebarMobileOpen: (v: boolean) => void;
  setConnectionStatus: (s: ConnectionStatus) => void;
  setFeedStatus: (source: string, status: FeedStatus) => void;
  setDebugPanelVisible: (v: boolean) => void;
  setNotificationCount: (n: number) => void;
  logout: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  currentUser: null,
  isAuthenticated: false,
  accessToken: null,
  refreshToken: null,
  theme: 'dark',
  language: 'en',
  sidebarCollapsed: false,
  sidebarMobileOpen: false,
  connectionStatus: 'disconnected',
  connectionBannerVisible: false,
  feedStatuses: {
    OPEN_METEO: 'OFFLINE',
    USGS: 'OFFLINE',
    IMD: 'OFFLINE',
    CWC: 'OFFLINE',
    INCOIS: 'OFFLINE',
    NASA_FIRMS: 'OFFLINE',
    ISRO_BHUVAN: 'OFFLINE',
    OSM: 'OFFLINE',
  },
  activeCommandLevel: 'national',
  activeCommandLabel: 'National Command',
  debugPanelVisible: false,
  notificationCount: 0,
  onlineResponders: 0,

  setSession: (user, accessToken, refreshToken) => {
    apiClient.setTokens(accessToken, refreshToken);
    set({
      currentUser: user,
      isAuthenticated: true,
      accessToken,
      refreshToken,
      activeCommandLevel: user.commandLevel,
      activeCommandLabel:
        user.commandLevel === 'national'
          ? 'National Command'
          : user.commandLevel === 'state'
            ? `${user.stateAssigned || 'State'} EOC`
            : `${user.districtAssigned || 'District'} EOC`,
    });
  },
  setCurrentUser: (user) => set({ currentUser: user }),
  setAuthenticated: (v) => set({ isAuthenticated: v }),
  setTheme: (t) => {
    set({ theme: t });
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  },
  toggleTheme: () => {
    const current = get().theme;
    get().setTheme(current === 'dark' ? 'light' : 'dark');
  },
  setLanguage: (l) => set({ language: l }),
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarMobileOpen: (v) => set({ sidebarMobileOpen: v }),
  setConnectionStatus: (s) => {
    set({ connectionStatus: s });
    if (s === 'disconnected' || s === 'reconnecting') {
      set({ connectionBannerVisible: true });
    } else {
      setTimeout(() => set({ connectionBannerVisible: false }), 3000);
    }
  },
  setFeedStatus: (source, status) =>
    set((s) => ({ feedStatuses: { ...s.feedStatuses, [source]: status } })),
  setDebugPanelVisible: (v) => set({ debugPanelVisible: v }),
  setNotificationCount: (n) => set({ notificationCount: n }),
  logout: () => {
    void apiClient.logout();
    set({
      isAuthenticated: false,
      currentUser: null,
      accessToken: null,
      refreshToken: null,
    });
  },
}));
