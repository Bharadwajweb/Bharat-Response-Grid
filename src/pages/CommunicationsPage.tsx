import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { MessageSquare, Send, Users, Hash, Siren, CheckCircle2 } from 'lucide-react';
import { MOCK_ROOMS, MOCK_MESSAGES, MOCK_USERS } from '../data/mockData';
import { UserAvatar } from '../components/ui/Overlay';
import { useAppStore } from '../store/appStore';
import { apiClient, getGatewayBaseUrl, type CapAlertPayload } from '../services/apiClient';
import { Button } from '../components/ui/Button';
import type { CommandRoom, ChatMessage } from '../types';

const LEVEL_STYLES: Record<CommandRoom['level'], string> = {
  national: 'text-red-400 bg-red-500/10 border-red-500/20',
  state: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  district: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  public: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
};

export const CommunicationsPage: React.FC = () => {
  const { currentUser } = useAppStore();
  const [viewMode, setViewMode] = useState<'rooms' | 'cap'>('rooms');
  const [activeRoom, setActiveRoom] = useState<CommandRoom>(MOCK_ROOMS[0]);
  const [messages, setMessages] = useState<ChatMessage[]>(MOCK_MESSAGES);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // CAP 1.2 Alert Console state
  const [alerts, setAlerts] = useState<CapAlertPayload[]>([]);
  const [capError, setCapError] = useState('');
  const [capForm, setCapForm] = useState({
    sourceType: 'platform_analytical' as 'official_cap' | 'platform_analytical',
    category: 'Met',
    event: 'Severe Cyclonic Storm Warning',
    urgency: 'Immediate',
    severity: 'Severe',
    certainty: 'Observed',
    headline: '',
    description: '',
    areaDesc: 'Visakhapatnam & Bapatla Coastal Corridor',
  });

  const canIssueOfficial =
    currentUser?.role === 'national_admin' ||
    currentUser?.role === 'state_officer' ||
    currentUser?.role === 'district_officer';

  useEffect(() => {
    apiClient
      .fetchAlerts()
      .then((res) => setAlerts(res.alerts))
      .catch(() => {});
  }, []);

  const handleIssueCapAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setCapError('');
    if (!capForm.headline.trim() || !capForm.description.trim()) return;
    try {
      const res = await apiClient.issueCapAlert(capForm);
      setAlerts((prev) => [res.alert, ...prev]);
      setCapForm((f) => ({ ...f, headline: '', description: '' }));
    } catch (err) {
      setCapError(err instanceof Error ? err.message : 'Unable to issue CAP alert');
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      const res = await apiClient.acknowledgeCapAlert(id);
      setAlerts((prev) => prev.map((a) => (a.identifier === id ? res.alert : a)));
    } catch (err) {
      setCapError(err instanceof Error ? err.message : 'Acknowledge failed');
    }
  };

  const roomMessages = messages.filter((m) => m.roomId === activeRoom.id);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages]);

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const newMsg: ChatMessage = {
      id: `MSG-${Date.now()}`,
      roomId: activeRoom.id,
      senderId: 'USR-001',
      senderName: 'Adv. Priya Menon',
      senderRole: 'National Admin',
      content: input.trim(),
      sentAt: new Date().toISOString(),
      readBy: ['USR-001'],
    };
    setMessages((m) => [...m, newMsg]);
    setInput('');
  };

  return (
    <div className="flex h-full" style={{ height: 'calc(100vh - 56px)' }}>
      {/* Left: Room list */}
      <div className="w-60 flex-shrink-0 bg-[#07111F] border-r border-white/8 flex flex-col">
        <div className="px-4 py-3 border-b border-white/6 space-y-2">
          <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
            <MessageSquare size={15} className="text-blue-400" />
            Emergency Comms
          </h2>
          <div className="grid grid-cols-2 gap-1 bg-white/5 p-0.5 rounded-lg">
            <button
              onClick={() => setViewMode('rooms')}
              className={`text-[11px] py-1 rounded font-semibold ${viewMode === 'rooms' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
            >
              Rooms
            </button>
            <button
              onClick={() => setViewMode('cap')}
              className={`text-[11px] py-1 rounded font-semibold ${viewMode === 'cap' ? 'bg-red-600 text-white' : 'text-slate-400'}`}
            >
              CAP 1.2 ({alerts.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {MOCK_ROOMS.map((room) => (
            <button
              key={room.id}
              onClick={() => setActiveRoom(room)}
              className={`w-full text-left px-3 py-3 rounded-lg transition-all ${activeRoom.id === room.id ? 'bg-blue-500/12 border border-blue-500/20' : 'hover:bg-white/4 border border-transparent'}`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <div className="flex items-center gap-1.5">
                  <Hash size={12} className="text-slate-600 flex-shrink-0" />
                  <span className={`text-xs font-bold truncate ${activeRoom.id === room.id ? 'text-blue-300' : 'text-slate-300'}`}>
                    {room.name}
                  </span>
                </div>
                {room.unreadCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-blue-500 text-white text-xs flex items-center justify-center font-bold flex-shrink-0">
                    {room.unreadCount}
                  </span>
                )}
              </div>
              <span className={`text-xs px-1.5 py-0.5 rounded border font-semibold uppercase ${LEVEL_STYLES[room.level]}`}>
                {room.level}
              </span>
              {room.lastMessage && (
                <p className="text-xs text-slate-600 mt-1 line-clamp-1">{room.lastMessage}</p>
              )}
            </button>
          ))}
        </div>

        {/* Participants online */}
        <div className="px-4 py-3 border-t border-white/6">
          <p className="text-xs text-slate-600 uppercase tracking-wider mb-2">Online Users</p>
          <div className="space-y-1.5">
            {MOCK_USERS.filter((u) => u.onlineAt).slice(0, 4).map((user) => (
              <div key={user.id} className="flex items-center gap-2">
                <UserAvatar initials={user.avatarInitials} size="xs" online={!!user.onlineAt} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-400 truncate">{user.name.split(' ')[0]} {user.name.split(' ').slice(-1)[0]}</p>
                </div>
                <span className="live-dot flex-shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Center: Chat or OASIS CAP 1.2 Alert Console */}
      {viewMode === 'cap' ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Siren size={18} className="text-red-400" />
                OASIS CAP 1.2 Alert Broadcast Console
              </h2>
              <p className="text-xs text-slate-400">
                Strict separation between Official Authority Warnings and Platform Analytical Notifications
              </p>
            </div>
          </div>

          {capError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">{capError}</div>
          )}

          <form onSubmit={handleIssueCapAlert} className="bg-[#0D1828] border border-white/10 rounded-xl p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Alert Classification</label>
                <select
                  value={capForm.sourceType}
                  onChange={(e) => setCapForm((f) => ({ ...f, sourceType: e.target.value as 'official_cap' | 'platform_analytical' }))}
                  className="w-full bg-[#07111F] border border-white/15 rounded-lg px-2.5 py-2 text-slate-100"
                >
                  <option value="platform_analytical">Platform Analytical Notice</option>
                  {canIssueOfficial && <option value="official_cap">Official CAP 1.2 Warning</option>}
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Category</label>
                <select
                  value={capForm.category}
                  onChange={(e) => setCapForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full bg-[#07111F] border border-white/15 rounded-lg px-2.5 py-2 text-slate-100"
                >
                  <option value="Met">Met (Meteorological)</option>
                  <option value="Geo">Geo (Geophysical)</option>
                  <option value="Safety">Safety</option>
                  <option value="Rescue">Rescue</option>
                  <option value="Fire">Fire</option>
                  <option value="Health">Health</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Severity</label>
                <select
                  value={capForm.severity}
                  onChange={(e) => setCapForm((f) => ({ ...f, severity: e.target.value }))}
                  className="w-full bg-[#07111F] border border-white/15 rounded-lg px-2.5 py-2 text-slate-100"
                >
                  <option value="Extreme">Extreme</option>
                  <option value="Severe">Severe</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Minor">Minor</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Urgency</label>
                <select
                  value={capForm.urgency}
                  onChange={(e) => setCapForm((f) => ({ ...f, urgency: e.target.value }))}
                  className="w-full bg-[#07111F] border border-white/15 rounded-lg px-2.5 py-2 text-slate-100"
                >
                  <option value="Immediate">Immediate</option>
                  <option value="Expected">Expected</option>
                  <option value="Future">Future</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Headline (e.g. Red Alert: Coastal Evacuation Advisory)"
                value={capForm.headline}
                onChange={(e) => setCapForm((f) => ({ ...f, headline: e.target.value }))}
                className="bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100"
              />
              <input
                type="text"
                required
                placeholder="Target Area Description"
                value={capForm.areaDesc}
                onChange={(e) => setCapForm((f) => ({ ...f, areaDesc: e.target.value }))}
                className="bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Detailed operational warning / instructions..."
              value={capForm.description}
              onChange={(e) => setCapForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" variant="primary">
                Dispatch CAP 1.2 Alert
              </Button>
            </div>
          </form>

          <div className="space-y-3">
            {alerts.map((al) => (
              <div key={al.identifier} className="bg-[#0D1828] border border-white/10 rounded-xl p-4 text-xs space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] border ${al.isOfficial ? 'bg-red-500/20 text-red-300 border-red-500/35' : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'}`}>
                      {al.isOfficial ? 'OFFICIAL CAP 1.2' : 'PLATFORM ANALYTICAL'}
                    </span>
                    <span className="font-bold text-slate-100">{al.headline}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {getGatewayBaseUrl() && (
                      <a
                        href={`${getGatewayBaseUrl()}/api/alerts/${encodeURIComponent(al.identifier)}/cap.xml`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-400 hover:underline"
                      >
                        CAP XML
                      </a>
                    )}
                    <Button size="xs" variant="secondary" icon={<CheckCircle2 size={12} />} onClick={() => handleAcknowledge(al.identifier)}>
                      Ack ({al.acknowledgedBy.length})
                    </Button>
                  </div>
                </div>
                <p className="text-slate-300">{al.description}</p>
                <p className="text-[11px] text-slate-500">
                  Area: {al.areaDesc} · Severity: {al.severity} · Certainty: {al.certainty}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : (
      <div className="flex-1 flex flex-col min-w-0">
        {/* Room header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/8 flex-shrink-0">
          <div className="flex items-center gap-3">
            <Hash size={18} className="text-slate-500" />
            <div>
              <p className="text-sm font-bold text-slate-100">{activeRoom.name}</p>
              <p className="text-xs text-slate-500">{activeRoom.participants.length} participants · {activeRoom.level} command</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs px-2 py-0.5 rounded border font-bold uppercase ${LEVEL_STYLES[activeRoom.level]}`}>
              {activeRoom.level}
            </span>
            <div className="flex items-center gap-1">
              <span className="live-dot" />
              <span className="text-xs text-green-400">Live</span>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0">
          {roomMessages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <MessageSquare size={32} className="text-slate-700 mx-auto mb-2" />
                <p className="text-sm text-slate-600">No messages in this room yet</p>
              </div>
            </div>
          ) : (
            roomMessages.map((msg) => {
              const isOwn = msg.senderId === 'USR-001';
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-start gap-3 ${isOwn ? 'flex-row-reverse' : ''}`}
                >
                  <UserAvatar
                    initials={msg.senderName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                    size="sm"
                    online
                  />
                  <div className={`max-w-xs lg:max-w-md xl:max-w-lg ${isOwn ? 'items-end' : 'items-start'} flex flex-col`}>
                    {!isOwn && (
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-xs font-semibold text-slate-300">{msg.senderName}</span>
                        <span className="text-xs text-slate-600">{msg.senderRole}</span>
                      </div>
                    )}
                    <div className={`px-4 py-2.5 rounded-xl text-sm leading-relaxed ${
                      isOwn
                        ? 'bg-blue-600 text-white rounded-tr-sm'
                        : 'bg-[#132238] text-slate-200 border border-white/8 rounded-tl-sm'
                    }`}>
                      {msg.content}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 px-1">
                      {new Date(msg.sentAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </p>
                  </div>
                </motion.div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <form onSubmit={sendMessage} className="px-4 py-3 border-t border-white/8 flex-shrink-0">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Message #${activeRoom.name}...`}
              className="flex-1 bg-[#132238] border border-white/10 rounded-lg text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/50 px-4 py-2.5 transition-all"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="p-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </div>
          <p className="text-xs text-slate-700 mt-1.5 px-1">All messages are logged and monitored for operational record-keeping.</p>
        </form>
      </div>
      )}

      {/* Right: Participants panel */}
      <div className="w-52 flex-shrink-0 bg-[#07111F] border-l border-white/8 hidden xl:flex flex-col">
        <div className="px-4 py-4 border-b border-white/6">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
            <Users size={13} />
            Participants ({activeRoom.participants.length})
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {MOCK_USERS.slice(0, activeRoom.participants.length + 1).map((user) => (
            <div key={user.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/4 transition-colors">
              <UserAvatar initials={user.avatarInitials} size="xs" online={!!user.onlineAt} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-300 truncate">{user.name.split(' ')[0]} {user.name.split(' ').slice(-1)[0]}</p>
                <p className="text-xs text-slate-600 truncate capitalize">{user.role.replace('_', ' ')}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
