import React from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { User, Mail, Phone, ShieldCheck, BadgeCheck } from 'lucide-react';

const Profile = () => {
  const { user } = useAuth();
  const initials = user?.name?.charAt(0) || '?';

  return (
    <Layout>
      <div className="animate-fade-in pb-12">
        <div className="bg-bg-secondary rounded-3xl border border-border overflow-hidden shadow-sm mb-8">
          {/* Header Banner */}
          <div className="h-32 bg-gradient-to-r from-primary/20 via-primary/5 to-transparent relative">
            <div className="absolute -bottom-12 left-8 p-1 bg-bg-secondary rounded-2xl border border-border shadow-xl">
              <div className="w-24 h-24 bg-primary text-white flex items-center justify-center text-4xl font-black rounded-xl">
                {initials}
              </div>
            </div>
          </div>

          <div className="pt-16 pb-8 px-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h1 className="text-3xl font-black text-text-primary mb-1">{user?.name}</h1>
              <div className="flex items-center gap-2 text-text-secondary">
                <ShieldCheck size={16} className="text-primary" />
                <span className="text-sm font-bold tracking-widest uppercase">{user?.role?.replace('_', ' ')}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <div className="px-4 py-2 bg-primary/10 border border-primary/20 rounded-xl flex items-center gap-2 text-primary">
                <BadgeCheck size={18} />
                <span className="text-sm font-bold uppercase tracking-tight">Verified Account</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-bg-secondary rounded-3xl border border-border p-8 shadow-sm">
            <h3 className="text-xs font-black text-text-secondary uppercase tracking-widest mb-6 flex items-center gap-2">
              <User size={14} className="text-primary" />
              Identity Information
            </h3>
            <div className="space-y-6">
              <div className="group">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-tighter mb-1 block pl-1 group-hover:text-primary transition-colors">Full name</label>
                <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-2xl border border-transparent group-hover:border-primary/20 transition-all shadow-inner font-medium text-text-primary">
                  <User size={18} className="text-text-muted" />
                  {user?.name}
                </div>
              </div>
              <div className="group">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-tighter mb-1 block pl-1 group-hover:text-primary transition-colors">Access Role</label>
                <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-2xl border border-transparent group-hover:border-primary/20 transition-all shadow-inner font-medium text-text-primary">
                  <ShieldCheck size={18} className="text-text-muted" />
                  {user?.role?.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-bg-secondary rounded-3xl border border-border p-8 shadow-sm">
            <h3 className="text-xs font-black text-text-secondary uppercase tracking-widest mb-6 flex items-center gap-2">
              <Mail size={14} className="text-primary" />
              Contact Details
            </h3>
            <div className="space-y-6">
              <div className="group">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-tighter mb-1 block pl-1 group-hover:text-primary transition-colors">Email Address</label>
                <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-2xl border border-transparent group-hover:border-primary/20 transition-all shadow-inner font-medium text-text-primary">
                  <Mail size={18} className="text-text-muted" />
                  {user?.email}
                </div>
              </div>
              <div className="group">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-tighter mb-1 block pl-1 group-hover:text-primary transition-colors">Phone Number</label>
                <div className="flex items-center gap-4 p-4 bg-bg-tertiary rounded-2xl border border-transparent group-hover:border-primary/20 transition-all shadow-inner font-medium text-text-primary">
                  <Phone size={18} className="text-text-muted" />
                  {user?.phone}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Profile;
