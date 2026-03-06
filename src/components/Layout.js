import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { leadsAPI } from '../services/api';
import toast from 'react-hot-toast';
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  UserCheck,
  LogOut,
  Menu,
  X,
  User,
  Bell,
  Trash2,
  Clock,
} from 'lucide-react';

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout, isAdmin, isTelecaller, isSalesAssociate } = useAuth();
  const navigate = useNavigate();
  const [reminders, setReminders] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationRef = useRef(null);


  // Sound utility
  const playNotificationSound = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.1); // Slide to A4

      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.warn("Audio Context blocked or failed", e);
    }
  };


  // Theme logic
  const getTheme = (role) => {
    switch (role) {
      case 'TELECALLER': return 'theme-telecaller';
      case 'SALES_ASSOCIATE': return 'theme-associate';
      default: return 'theme-admin';
    }
  };

  // Reminder Polling
  useEffect(() => {
    if (!user) return;

    const checkReminders = async () => {
      try {
        const response = await leadsAPI.getReminders();
        const upcoming = response.data.data || [];

        // Filter for immediate attention (e.g., due in < 30 mins)
        // Since backend returns *all* today's reminders that haven't passed (or all today), 
        // we refine it here.
        // Actually backend returns things with call_time >= CURRENT_TIME

        // We want to notify at 30, 20, 10, 5 mins.
        // Simple logic: If we have reminders, show a toast for the nearest one if we haven't shown it recently?
        // Or just display a notification badge/list.
        // The user asked for "notification".
        // Let's just store them and show a bell icon with count.
        // And maybe toast the very next one if it is within 5 mins.
        // Filter out reminders that are more than 30 minutes past their scheduled time
        // so they don't stay stuck in the list all day if ignored.
        const now = new Date();
        const activeReminders = upcoming.filter(call => {
          const [hours, mins] = call.call_time.split(':');
          const callDate = new Date();
          callDate.setHours(parseInt(hours), parseInt(mins), 0);
          const diffInMins = (now - callDate) / 60000;
          return diffInMins <= 0; // Hide from bell immediately when time passes
        });

        setReminders(activeReminders);

        // Toast logic (refined version):
        activeReminders.forEach(call => {
          const [hours, mins] = call.call_time.split(':');
          const callDate = new Date();
          callDate.setHours(parseInt(hours), parseInt(mins), 0);

          const diffInMins = (callDate - now) / 60000;

          const checkAndNotify = (windowInMins) => {
            // Strictly check for 5 and 10 minute windows
            if (diffInMins > (windowInMins - 1) && diffInMins <= windowInMins) {
              const storageKey = `notified_${call.id}_${windowInMins}`;
              const alreadyNotified = localStorage.getItem(storageKey);

              if (!alreadyNotified) {
                toast(`Call with ${call.lead_name} in < ${windowInMins} mins!`, {
                  icon: '⏰',
                  duration: 8000
                });
                playNotificationSound();
                localStorage.setItem(storageKey, 'true');
              }
            }
          };

          checkAndNotify(10);
          checkAndNotify(5);
        });


      } catch (error) {
        console.error("Reminder check failed", error);
      }
    };

    checkReminders();
    const interval = setInterval(checkReminders, 60000); // Check every minute

    return () => clearInterval(interval);
  }, [user]);

  // Click outside listener for notifications
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };
    if (showNotifications) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showNotifications]);

  const handleDismissReminder = async (e, reminderId) => {
    e.stopPropagation();
    try {
      await leadsAPI.completeReminder(reminderId);
      setReminders(prev => prev.filter(r => r.id !== reminderId));
      toast.success('Reminder dismissed');
    } catch (error) {
      console.error('Dismiss reminder failed', error);
      toast.error('Failed to dismiss reminder');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navigation = [
    {
      name: 'Dashboard',
      path: '/dashboard',
      icon: LayoutDashboard,
      roles: ['SUPER_ADMIN', 'ADMIN', 'TELECALLER', 'SALES_ASSOCIATE'],
    },
    {
      name: 'Leads',
      path: '/leads',
      icon: ClipboardList,
      roles: ['SUPER_ADMIN', 'ADMIN', 'TELECALLER', 'SALES_ASSOCIATE'],
    },
    {
      name: 'Leads Response',
      path: '/lead-review',
      icon: ClipboardList,
      roles: ['SUPER_ADMIN', 'ADMIN'],
    },
    {
      name: 'Lead Assignment',
      path: '/assignments',
      icon: UserCheck,
      roles: ['SUPER_ADMIN', 'ADMIN'],
    },
    {
      name: 'Users',
      path: '/users',
      icon: Users,
      roles: ['SUPER_ADMIN', 'ADMIN'],
    },
    {
      name: 'Profile',
      path: '/profile',
      icon: User,
      roles: ['SUPER_ADMIN', 'ADMIN', 'TELECALLER', 'SALES_ASSOCIATE'],
    },
  ];

  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(user?.role)
  );

  return (
    <div className={`flex min-h-screen bg-bg-primary ${getTheme(user?.role)}`}>
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-72 bg-bg-secondary border-r border-border transform transition-transform duration-300 ease-in-out
        lg:translate-x-0 lg:static lg:inset-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="flex flex-col h-full bg-bg-secondary p-6">
          <div className="mb-10">
            <h1 className="text-3xl font-extrabold text-gradient leading-tight">RealCRM</h1>
            {/* <p className="text-sm text-text-secondary mt-1">Lead Management System</p> */}
          </div>

          <nav className="flex-1 space-y-1">
            {visibleNavigation.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all group ${isActive
                      ? 'bg-primary text-white shadow-lg'
                      : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
                    }`
                  }
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon size={20} className="flex-shrink-0" />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-auto pt-6 border-t border-border">
            <div className="mb-4 p-4 bg-bg-tertiary rounded-xl shadow-inner">
              <div className="text-xl font-bold text-text-primary truncate">
                {user?.name}
              </div>
              <div className="text-sm text-text-primary">
                {user?.role?.replace('_', ' ')}
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center justify-center gap-2 w-full px-4 py-3 bg-bg-tertiary hover:bg-red-500/10 hover:text-red-500 text-text-primary rounded-lg font-semibold transition-all"
            >
              <LogOut size={18} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-20 bg-bg-secondary/50 backdrop-blur-md border-b border-border px-4 lg:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-text-secondary hover:text-text-primary hover:bg-bg-tertiary rounded-lg transition-colors"
            >
              <Menu size={24} />
            </button>

            <div className="hidden sm:block">
              <h2 className="text-lg font-bold text-text-primary">
                Welcome back, {user?.name?.split(' ')[0]}!
              </h2>
              <p className="text-xs text-text-secondary">
                {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-6">
            <div className="relative" ref={notificationRef}>
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className={`p-2 rounded-xl transition-all relative ${showNotifications ? 'bg-primary text-white' : 'bg-bg-tertiary text-text-secondary hover:text-text-primary'
                  }`}
                title="Notifications"
              >
                <Bell size={20} />
                {reminders.length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full border-2 border-bg-secondary animate-pulse">
                    {reminders.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-3 w-80 bg-bg-secondary border border-border rounded-2xl shadow-2xl z-50 overflow-hidden fade-in">
                  <div className="p-4 bg-bg-tertiary/50 border-b border-border">
                    <h3 className="text-sm font-bold">Upcoming Calls</h3>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {reminders.length === 0 ? (
                      <div className="p-8 text-center text-text-muted text-sm italic">
                        No upcoming calls for today
                      </div>
                    ) : (
                      reminders.map((reminder, idx) => (
                        <div key={idx} className="p-4 border-b border-border hover:bg-white/5 cursor-pointer transition-colors" onClick={() => { navigate('/dashboard'); setShowNotifications(false); }}>
                          <div className="flex justify-between items-start group">
                            <div className="font-semibold text-sm mb-1">{reminder.lead_name}</div>
                            <button
                              onClick={(e) => handleDismissReminder(e, reminder.id)}
                              className="p-1 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-md transition-all opacity-0 group-hover:opacity-100"
                              title="Dismiss"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <div className="flex justify-between items-center text-[10px] font-medium text-text-secondary tracking-wider uppercase">
                            <span className="flex items-center gap-1">
                              <Clock size={10} /> {reminder.call_time}
                            </span>
                            <span>{reminder.lead_phone}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex flex-col items-end">
              <div className="text-md font-bold text-text-primary leading-tight">{user?.name}</div>
              <div className="text-[15px] font-bold text-text-primary tracking-widest uppercase ">
                @{user?.role?.replace('_', ' ')}
              </div>
            </div>

            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary p-[2px]">
              <div className="w-full h-full bg-bg-secondary rounded-[10px] flex items-center justify-center text-primary-light font-black text-lg">
                {user?.name?.charAt(0)}
              </div>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 lg:p-8 overflow-y-auto w-full max-w-[1600px] mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

export default Layout;
