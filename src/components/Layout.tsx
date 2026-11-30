import React, { useState, useEffect, useCallback } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  IdCard,
  CreditCard,
  Lock,
  Clock,
  Bell,
  Settings,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { memberService, notificationService } from '../services/api';
import { useRealtimeTable } from '../hooks/useRealtimeTable';
import { formatDateTime } from '../lib/formatters';

const NAV_ITEMS = [
  { to: '/', label: 'Command Center', icon: LayoutDashboard, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/members', label: 'Members Directory', icon: Users, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/memberships', label: 'Plans & Renewals', icon: IdCard, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/payments', label: 'Payments & Dues', icon: CreditCard, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/lockers-seats', label: 'Lockers & Seats', icon: Lock, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/attendance', label: 'Live Attendance', icon: Clock, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'manager', 'staff', 'member'] },
  { to: '/settings', label: 'ERP Settings & Docs', icon: Settings, roles: ['admin', 'manager', 'staff', 'member'] },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, profile, role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [notifications, setNotifications] = useState<any[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await notificationService.list();
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      // silent background refresh
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useRealtimeTable('notifications', loadNotifications);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const members = await memberService.list();
        const q = searchQuery.toLowerCase();
        const matched = (members || [])
          .filter(
            (m: any) =>
              m.full_name?.toLowerCase().includes(q) ||
              m.member_code?.toLowerCase().includes(q) ||
              m.phone?.toLowerCase().includes(q) ||
              m.email?.toLowerCase().includes(q)
          )
          .slice(0, 6);
        setSearchResults(matched);
      } catch {
        setSearchResults([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const unreadCount = notifications.filter((n) => n.channel === 'in_app' && !n.is_read).length;

  const handleMarkAllRead = async () => {
    await notificationService.markAllRead();
    loadNotifications();
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => (
    <div className="flex flex-col h-full bg-[#070D1B] border-r border-slate-800/80">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-slate-800/80">
        <div className="flex items-center gap-3 overflow-hidden min-w-0">
          <div className="w-10 h-10 rounded-xl border border-amber-500/40 bg-white overflow-hidden shrink-0 shadow-md">
            <img src="/logo.jpg" alt="24 Seven Library" className="w-full h-full object-cover" />
          </div>
          {!collapsed && (
            <div className="truncate min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-100 flex items-center gap-1">
                24Seven<span className="text-amber-400">Library</span>
              </div>
              <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Nest of Learning</p>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg bg-slate-800/90 text-slate-300 hover:text-white shrink-0"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/60 transition-colors shrink-0"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 hover:translate-x-0.5 border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Role Footer */}
      {!collapsed && (
        <div className="p-3 m-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <ShieldCheck className="w-4 h-4 text-red-400" />
            <span className="uppercase tracking-wider">{role} Access</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">{profile?.branch_name || 'Main 24x7 Hub'}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#080D18] text-slate-200 flex relative overflow-x-hidden">
      {/* Subtle Architectural Ambient Light */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="float-orb absolute -top-24 left-1/4 w-96 h-96 rounded-full bg-blue-700/8 blur-[130px]" />
        <div className="float-orb absolute bottom-10 right-1/5 w-96 h-96 rounded-full bg-amber-600/6 blur-[130px]" style={{ animationDelay: '-4s' }} />
      </div>
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-[74px]' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[82vw] h-full z-10">
            <SidebarContent isMobile />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#070D1B]/90 backdrop-blur-xl border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search members, codes, phone..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800 focus:border-fuchsia-500/60 focus:outline-none text-xs sm:text-sm text-slate-200 placeholder:text-slate-500"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-2 rounded-xl bg-[#0B1222] border border-slate-700/80 shadow-2xl overflow-hidden z-50">
                  {searchResults.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400">No matching members found</div>
                  ) : (
                    searchResults.map((m) => (
                      <button
                        key={m.id}
                        onMouseDown={() => {
                          setSearchQuery('');
                          navigate(`/members?highlight=${m.id}`);
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-slate-800/70 flex items-center justify-between border-b border-slate-800/50 last:border-none"
                      >
                        <div>
                          <p className="text-sm font-medium text-slate-100">{m.full_name}</p>
                          <p className="text-xs text-slate-400">
                            {m.member_code} • {m.phone}
                          </p>
                        </div>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          {m.status}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {role !== 'member' && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/attendance')}
                className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shadow-sm shadow-emerald-950/60 transition-all cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" /> Quick Check-In
              </motion.button>
            )}

            {/* Live Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setBellOpen(!bellOpen);
                  setProfileMenuOpen(false);
                }}
                className="relative p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-cyan-500/40 text-slate-300 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center shadow-[0_0_10px_rgba(239,68,68,0.6)]">
                    {unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-[70px] sm:top-auto sm:mt-2 sm:w-96 rounded-2xl bg-[#0B1222] border border-fuchsia-500/35 shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Live Alerts ({unreadCount} unread)
                    </span>
                    <button onClick={handleMarkAllRead} className="text-xs text-cyan-400 hover:text-cyan-300">
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/70">
                    {notifications.slice(0, 8).map((n) => (
                      <div key={n.id} className={`px-4 py-3 text-xs ${!n.is_read ? 'bg-cyan-950/20' : ''}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-200">{n.title}</span>
                          <span className="text-[10px] text-slate-500">{formatDateTime(n.created_at)}</span>
                        </div>
                        <p className="text-slate-400 mt-1 line-clamp-2">{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">No alerts yet</p>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setBellOpen(false);
                      navigate('/notifications');
                    }}
                    className="w-full py-2.5 text-center text-xs font-medium text-cyan-400 hover:bg-slate-900 border-t border-slate-800"
                  >
                    Open Notification Center
                  </button>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileMenuOpen(!profileMenuOpen);
                  setBellOpen(false);
                }}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center text-xs font-bold text-white uppercase">
                  {(profile?.full_name || user?.email || 'U')[0]}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-slate-200 leading-none">
                    {profile?.full_name || user?.email?.split('@')[0]}
                  </p>
                  <p className="text-[10px] text-cyan-400 uppercase tracking-wider mt-0.5">{role}</p>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#0B1222] border border-slate-700/80 shadow-2xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-800">
                    <p className="text-xs font-semibold text-slate-100 truncate">{profile?.full_name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
                  </div>
                  <button
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs text-slate-300 hover:bg-slate-800/70 flex items-center gap-2"
                  >
                    <Settings className="w-3.5 h-3.5" /> ERP Settings & Roles
                  </button>
                  <button
                    onClick={handleSignOut}
                    className="w-full px-4 py-2.5 text-left text-xs text-red-400 hover:bg-red-950/30 flex items-center gap-2 border-t border-slate-800"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Animated Page Body */}
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Quick-Nav Bar */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#070D1B]/95 backdrop-blur-xl border-t border-slate-800/90 px-2 py-1.5 flex items-center justify-around">
          {[
            { to: '/', label: 'Home', icon: LayoutDashboard },
            { to: '/members', label: 'Members', icon: Users },
            { to: '/payments', label: 'Dues', icon: CreditCard },
            { to: '/attendance', label: 'Check-In', icon: Clock },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center min-w-[60px] py-1.5 px-2 rounded-xl text-[10px] font-medium transition-all ${
                    isActive
                      ? 'text-blue-300 bg-blue-600/15 border border-blue-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`
                }
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center min-w-[60px] py-1.5 px-2 rounded-xl text-[10px] font-medium text-slate-400 hover:text-white"
          >
            <Menu className="w-4 h-4 mb-0.5" />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
