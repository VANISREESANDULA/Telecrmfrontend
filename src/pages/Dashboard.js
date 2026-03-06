import React, { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { dashboardAPI, leadsAPI, usersAPI, assignmentsAPI } from '../services/api';
import {
  TrendingUp,
  Users,
  Phone,
  CheckCircle,
  Activity,
  Target,
  Award,
  Clock,
  Calendar,
  MapPin,
  FileText,
  X,
  UserPlus,
  FileDown,
  Upload
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import toast from 'react-hot-toast';
import { exportToPDF } from '../utils/exportUtils';

const STATUS_COLORS = {
  NEW: '#3b82f6', // Blue-500
  HOT: '#ef4444', // Red-500
  WARM: '#f59e0b', // Amber-500
  COLD: '#64748b', // Slate-500
  BOOKED: '#10b981', // Emerald-500
};

const Dashboard = () => {
  const { user, isAdmin, isTelecaller, isSalesAssociate } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const isFirstRender = React.useRef(true); // Track initial load
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [statusData, setStatusData] = useState({
    status: '',
    notes: '',
    booking_date: '',
    booking_time: '',
    location: '',
    reminder_date: '',
    reminder_time: '',
    transfer_to: '',
  });
  const [scheduleFollowUp, setScheduleFollowUp] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [salesAssociates, setSalesAssociates] = useState([]);
  const [callHistory, setCallHistory] = useState([]);

  // New state for stat details
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailTitle, setDetailTitle] = useState('');
  const [detailLeads, setDetailLeads] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Separate export date range from main dashboard range to avoid unwanted refreshes
  const [exportDateRange, setExportDateRange] = useState({
    startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0]
  });

  // Move dateRange to the top to avoid ReferenceError in loadDashboardData
  const [dateRange, setDateRange] = useState({
    startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0], // 30 days ago
    endDate: new Date().toISOString().split('T')[0] // Today
  });

  // Temporary date range for detail modal to avoid auto-refreshing main dashboard
  const [tempDateRange, setTempDateRange] = useState({ ...dateRange });

  const loadDashboardData = useCallback(async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const response = await dashboardAPI.getData(dateRange);
      setData(response.data.data);
    } catch (error) {
      toast.error('Failed to load dashboard data');
      console.error(error);
    } finally {
      if (isInitial) setLoading(false);
    }
  }, [dateRange]);

  const handleExport = async (format = 'excel') => {
    try {
      const { startDate, endDate } = exportDateRange;
      if (!startDate || !endDate) {
        toast.error('Please select both start and end dates');
        return;
      }

      if (format === 'pdf') {
        const response = await assignmentsAPI.getMyAssignments();
        // The API might need to filter by date range for the PDF export too
        // For now, if getMyAssignments doesn't support dates, we might need a new API or filter locally
        const assignments = response.data.data?.assignments || [];
        const filtered = assignments.filter(a => {
          const d = new Date(a.assigned_at).toISOString().split('T')[0];
          return d >= startDate && d <= endDate;
        });
        exportToPDF(filtered, 'My Assignments Report', `assignments_${startDate}_to_${endDate}`);
        toast.success('PDF downloaded successfully');
      } else {
        const response = await assignmentsAPI.exportExcel({ startDate, endDate });
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `assignments_${startDate}_to_${endDate}.xlsx`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        toast.success('Excel downloaded successfully');
      }
      setShowExportModal(false);
    } catch (error) {
      toast.error('Failed to export data');
      console.error(error);
    }
  };

  const [convertedLeads, setConvertedLeads] = useState([]);

  useEffect(() => {
    if (isTelecaller) {
      leadsAPI.getConverted()
        .then(res => setConvertedLeads(res.data.data || []))
        .catch(err => console.error("Failed to fetch converted leads", err));
    }
  }, [isTelecaller]);

  useEffect(() => {
    loadDashboardData(isFirstRender.current);
    if (isTelecaller || isAdmin) {
      loadSalesAssociates();
    }
    isFirstRender.current = false;
  }, [isTelecaller, isAdmin, loadDashboardData]);

  const loadSalesAssociates = async () => {
    try {
      const response = await usersAPI.getActiveSalesAssociates();
      setSalesAssociates(response.data.data.users || []);
    } catch (error) {
      console.error("Failed to load sales associates", error);
    }
  };

  const handleStatClick = async (type, label, overrideDateRange = null) => {
    setDetailTitle(label);
    setShowDetailModal(true);
    setLoadingDetails(true);

    // Use overrideDateRange if provided (from refresh button), otherwise use global dateRange
    const activeRange = overrideDateRange || dateRange;

    if (!overrideDateRange) {
      setTempDateRange({ ...dateRange }); // Reset temp range to current main range only on initial open
    }

    try {
      let leads = [];

      if (isAdmin) {
        // Admin: always fetch from leads API with appropriate status filter
        const statusMap = {
          'Total Leads': '',
          'New Leads': 'NEW',
          'Hot Leads': 'HOT',
          'Booked': 'BOOKED'
        };
        const response = await leadsAPI.getAll({
          status: statusMap[label] ?? '',
          startDate: activeRange.startDate,
          endDate: activeRange.endDate,
          limit: 1000
        });
        leads = response.data?.data?.leads || [];

      } else if (isTelecaller) {
        // Telecaller: fetch from assignments API with correct is_active filter
        const lowerType = String(type || 'all').toLowerCase();
        if (lowerType === 'active') {
          const response = await assignmentsAPI.getMyAssignments({
            is_active: 'true',
            startDate: activeRange.startDate,
            endDate: activeRange.endDate
          });
          const raw = response.data?.data?.assignments || [];
          // Deduplicate by lead_id
          const seen = new Set();
          leads = raw.filter(a => { if (seen.has(a.lead_id)) return false; seen.add(a.lead_id); return true; });
        } else {
          // "Total Assignments" - all assignments for this telecaller
          const response = await assignmentsAPI.getMyAssignments({
            startDate: activeRange.startDate,
            endDate: activeRange.endDate
          });
          leads = response.data?.data?.assignments || [];
        }

      } else if (isSalesAssociate) {
        // Sales: fetch from assignments API with correct filters
        const lowerType = String(type || 'all').toLowerCase();
        if (lowerType === 'active') {
          // Active Hot Leads: assigned to me, active, status_before = HOT
          const response = await assignmentsAPI.getMyAssignments({
            is_active: 'true',
            startDate: activeRange.startDate,
            endDate: activeRange.endDate
          });
          const raw = response.data?.data?.assignments || [];
          leads = raw.filter(a => a && String(a.status_before || a.lead_status || '').toUpperCase() === 'HOT');
        } else if (lowerType === 'booked') {
          const response = await assignmentsAPI.getMyAssignments({
            status: 'BOOKED',
            startDate: activeRange.startDate,
            endDate: activeRange.endDate
          });
          leads = response.data?.data?.assignments || [];
        } else {
          // Total assignments
          const response = await assignmentsAPI.getMyAssignments({
            startDate: activeRange.startDate,
            endDate: activeRange.endDate
          });
          leads = response.data?.data?.assignments || [];
        }
      }

      setDetailLeads(leads);
    } catch (error) {
      toast.error('Failed to load details');
      console.error(error);
    } finally {
      setLoadingDetails(false);
    }
  };
  const handleDownloadDetails = async (format = 'excel') => {
    if (detailLeads.length === 0) return;

    if (format === 'pdf') {
      // For PDF, we want to ensure we have all data matching the current view
      // If we filtered locally, we use that.
      exportToPDF(detailLeads, detailTitle, `${detailTitle.replace(/\s+/g, '_')}_${Date.now()}`);
      toast.success('PDF downloaded successfully');
    } else {
      const headers = ['S.No', 'Name', 'Phone', 'Status', 'Source', 'Notes'];
      const csvContent = "data:text/csv;charset=utf-8,"
        + headers.join(",") + "\n"
        + detailLeads.map((l, index) => [
          index + 1,
          `"${l.name || l.lead_name || ''}"`,
          `"${l.phone || ''}"`,
          `"${l.status || l.status_after || 'NEW'}"`,
          `"${l.source || 'N/A'}"`,
          `"${(l.notes || '').replace(/"/g, '""')}"`
        ].join(",")).join("\n");

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `${detailTitle.replace(/\s+/g, '_')}_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('CSV downloaded successfully');
    }
  };

  const handleAction = async (lead) => {
    setSelectedLead(lead);
    setStatusData({
      status: lead.status || '',
      notes: '',
      booking_date: new Date().toISOString().split('T')[0],
      booking_time: new Date().toTimeString().split(' ')[0].slice(0, 5),
      reminder_date: '',
      reminder_time: '',
      location: '',
      transfer_to: '',
    });
    setScheduleFollowUp(false); // Default to unchecked

    try {
      const response = await leadsAPI.getHistory(lead.id);

      const calls = (response.data.history || []).map(item => ({
        type: 'call',
        status: item.status_after,
        notes: item.notes,
        date: item.call_date || item.created_at,
        time: item.call_time || (item.created_at ? new Date(item.created_at).toLocaleTimeString() : ''),
        user: item.user_name || 'Unknown'
      }));

      const assignments = (response.data.assignments || []).map(item => ({
        type: 'assignment',
        status: item.status_after || 'ASSIGNED',
        notes: item.notes ? `Assignment Update: ${item.notes}` : (item.assigned_by_name?.toLowerCase() === item.user_name?.toLowerCase() ? `Self-Assigned to ${item.user_name}` : `Assigned to ${item.user_name} ${item.assigned_by_name ? `by Admin ${item.assigned_by_name}` : '(System Auto)'}`),
        date: item.assigned_at,
        time: item.assigned_at ? new Date(item.assigned_at).toLocaleTimeString() : '',
        user: item.assigned_by_name || 'System'
      }));

      // Deduplicate history to prevent "warm warm warm" redundant entries
      const seen = new Set();
      const combinedHistory = [...calls, ...assignments]
        .filter(item => {
          const key = `${item.status}_${item.notes}_${item.date?.split('T')[0]}_${item.user}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));

      setCallHistory(combinedHistory);

      // Update status if lead data is provided in response (sync status across users)
      if (response.data.lead) {
        setStatusData(prev => ({
          ...prev,
          status: response.data.lead.status
        }));
        setSelectedLead(response.data.lead);
      }
    } catch (error) {
      console.error('Failed to load call history:', error);
      setCallHistory([]);
    }

    setShowStatusModal(true);
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();

    if (!statusData.notes.trim()) {
      toast.error('Notes are mandatory');
      return;
    }

    try {
      await leadsAPI.updateStatus(selectedLead.id || selectedLead.lead_id, {
        status: statusData.status,
        notes: statusData.notes,
        callDate: statusData.booking_date,
        callTime: statusData.booking_time,
        reminderDate: scheduleFollowUp ? statusData.reminder_date : null,
        reminderTime: scheduleFollowUp ? statusData.reminder_time : null,
        location: statusData.location,
        transfer_to: statusData.transfer_to
      });
      toast.success('Lead status updated successfully');
      setShowStatusModal(false);

      // Immediate full refresh of all relevant data
      await loadDashboardData();

      if (isTelecaller) {
        const convertedRes = await leadsAPI.getConverted();
        setConvertedLeads(convertedRes.data.data || []);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update status');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin shadow-lg shadow-primary/20" />
          <div className="flex flex-col items-center">
            <p className="text-xl font-black text-text-primary tracking-tight animate-pulse">Syncing Engine</p>
            <p className="text-sm text-text-secondary font-medium italic">Loading your dashboard data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="flex flex-col gap-6 animate-fade-in pb-12">
        {/* Top Action Bar */}
        {/* <div className="flex-header bg-bg-secondary p-6 rounded-2xl border border-border shadow-sm">
          <div>
            <h2 style={{ fontSize: 'clamp(1.25rem, 4vw, 1.5rem)', fontWeight: '900' }} className="text-text-primary tracking-tight">Analytics Overview</h2>
            <p className="text-sm text-text-secondary">Track leads and conversions in real-time</p>
          </div>
          <button
            className="btn btn-primary btn-lg w-full sm:w-auto justify-center shadow-lg"
            onClick={() => setShowExportModal(true)}
          >
            <FileDown size={20} /> Export Report
          </button>
        </div> */}

        <div>
          {isAdmin ? (
            <AdminDashboard data={data} onStatClick={handleStatClick} />
          ) : isTelecaller ? (
            <TelecallerDashboard data={data} convertedLeads={convertedLeads} onAction={handleAction} onStatClick={handleStatClick} />
          ) : (
            <SalesDashboard data={data} onAction={handleAction} onStatClick={handleStatClick} />
          )}
        </div>

        {/* Status Update Modal */}
        {showStatusModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setShowStatusModal(false)}>
            <div className="bg-bg-secondary w-full max-w-lg rounded-3xl border border-border overflow-hidden shadow-2xl transition-all zoom-in" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-border bg-bg-tertiary/30 flex justify-between items-center">
                <h3 className="text-xl font-black text-text-primary tracking-tight">
                  {isSalesAssociate ? 'Schedule Booking' : 'Update Lead Status'}
                </h3>
                <button onClick={() => setShowStatusModal(false)} className="p-2 hover:bg-bg-tertiary rounded-xl transition-colors">
                  <X size={24} className="text-text-secondary" />
                </button>
              </div>

              <form onSubmit={handleStatusSubmit} className="flex flex-col max-h-[85vh]">
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div className="p-4 bg-primary/5 border border-primary/10 rounded-2xl">
                    <div className="text-xs font-black text-primary uppercase tracking-widest mb-1">Target Lead</div>
                    <div className="text-lg font-bold text-text-primary mb-1">{selectedLead?.name || selectedLead?.lead_name}</div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-text-secondary">Currently:</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black tracking-widest uppercase border badge-${(selectedLead?.status || 'NEW').toLowerCase()}`}>
                        {selectedLead?.status || 'NEW'}
                      </span>
                    </div>
                  </div>


                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-2 px-1">Update Result *</label>
                      <select
                        className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl px-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium"
                        value={statusData.status}
                        onChange={(e) => setStatusData({ ...statusData, status: e.target.value })}
                        required
                      >
                        <option value="">Select Status</option>
                        {isTelecaller && (
                          <>
                            <option value="HOT">Hot (Interested - Transfer)</option>
                            <option value="WARM">Warm (Needs Follow-up)</option>
                            <option value="COLD">Cold (Not Interested)</option>
                          </>
                        )}
                        {isSalesAssociate && (
                          <>
                            <option value="BOOKED">Booked (Site Visit/Registration)</option>
                            <option value="HOT">Still Interested (Hot)</option>
                            <option value="COLD">Cold (Not Interested)</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-2 px-1">Call Date *</label>
                        <input
                          type="date"
                          className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl px-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium"
                          value={statusData.booking_date}
                          onChange={(e) => setStatusData({ ...statusData, booking_date: e.target.value })}
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-2 px-1">Call Time *</label>
                        <input
                          type="time"
                          className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl px-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium"
                          value={statusData.booking_time}
                          onChange={(e) => setStatusData({ ...statusData, booking_time: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    {isSalesAssociate && statusData.status === 'BOOKED' && (
                      <div className="animate-slide-up">
                        <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-2 px-1">Meeting Location *</label>
                        <div className="relative">
                          <MapPin className="absolute left-4 top-3.5 text-text-muted" size={18} />
                          <input
                            type="text"
                            className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl pl-12 pr-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium"
                            value={statusData.location}
                            onChange={(e) => setStatusData({ ...statusData, location: e.target.value })}
                            placeholder="Where will you meet?"
                            required
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-2 px-1">Handover Notes *</label>
                      <textarea
                        className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl px-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium resize-none"
                        value={statusData.notes}
                        onChange={(e) => setStatusData({ ...statusData, notes: e.target.value })}
                        required
                        rows={4}
                        placeholder="Enter detailed call summary..."
                      />
                    </div>

                    <div className="p-4 bg-bg-tertiary/50 border border-border/50 rounded-2xl flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg transition-colors ${scheduleFollowUp ? 'bg-primary text-white' : 'bg-bg-tertiary text-text-muted'}`}>
                          <Clock size={18} />
                        </div>
                        <div>
                          <div className="text-sm font-bold">Schedule Reminder</div>
                          <div className="text-[10px] text-text-secondary font-black uppercase tracking-tighter">Follow up later</div>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" className="sr-only peer" checked={scheduleFollowUp} onChange={(e) => setScheduleFollowUp(e.target.checked)} />
                        <div className="w-11 h-6 bg-bg-tertiary peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                      </label>
                    </div>

                    {scheduleFollowUp && (
                      <div className="grid grid-cols-2 gap-4 animate-slide-up p-4 bg-primary/5 rounded-2xl border border-primary/10">
                        <div>
                          <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-1">Date *</label>
                          <input
                            type="date"
                            className="w-full bg-bg-secondary border border-border focus:border-primary rounded-lg px-3 py-2 text-text-primary outline-none text-sm transition-all"
                            value={statusData.reminder_date}
                            onChange={(e) => setStatusData({ ...statusData, reminder_date: e.target.value })}
                            required={scheduleFollowUp}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-black text-text-secondary uppercase tracking-widest mb-1">Time *</label>
                          <input
                            type="time"
                            className="w-full bg-bg-secondary border border-border focus:border-primary rounded-lg px-3 py-2 text-text-primary outline-none text-sm transition-all"
                            value={statusData.reminder_time}
                            onChange={(e) => setStatusData({ ...statusData, reminder_time: e.target.value })}
                            required={scheduleFollowUp}
                          />
                        </div>
                      </div>
                    )}

                    {callHistory.length > 0 && (
                      <div className="mt-8">
                        <h4 className="text-xs font-black text-text-secondary uppercase tracking-widest mb-4 flex items-center gap-2 px-1">
                          <Activity size={12} className="text-primary" />
                          Lead History
                        </h4>
                        <div className="space-y-4 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                          {callHistory.map((item, idx) => (
                            <div key={idx} className="relative pl-6 pb-4 border-l-2 border-border last:border-0 last:pb-0">
                              <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-bg-secondary border-2 border-primary shadow-sm" />
                              <div className="flex justify-between items-start mb-1">
                                <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase border badge-${(item.status || 'NEW').toLowerCase()}`}>
                                  {item.status}
                                </span>
                                <span className="text-[10px] text-text-muted font-mono">{new Date(item.date).toLocaleDateString()}</span>
                              </div>
                              <div className="text-xs text-text-primary leading-relaxed opacity-80">{item.notes}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-6 bg-bg-tertiary/30 border-t border-border flex gap-3">
                  <button type="button" onClick={() => setShowStatusModal(false)} className="flex-1 px-6 py-3 bg-bg-tertiary hover:bg-bg-secondary text-text-primary border border-border font-bold rounded-xl transition-all">
                    Discard
                  </button>
                  <button type="submit" className="flex-1 px-6 py-3 bg-primary hover:bg-primary-dark text-white font-bold rounded-xl shadow-lg transition-all active:scale-95">
                    Update Lead
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Detail Leads Modal */}
        {showDetailModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setShowDetailModal(false)}>
            <div className="bg-bg-secondary w-full max-w-4xl rounded-3xl border border-border overflow-hidden shadow-2xl flex flex-col h-full max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-border bg-bg-tertiary/30 flex justify-between items-center flex-shrink-0">
                <h3 className="text-xl font-black text-text-primary tracking-tight">{detailTitle}</h3>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleDownloadDetails('pdf')} className="p-2 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-xl transition-all" title="PDF">
                    <FileDown size={20} />
                  </button>
                  <button onClick={() => handleDownloadDetails('excel')} className="p-2 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-xl transition-all" title="Excel">
                    <FileText size={20} />
                  </button>
                  <div className="w-px h-6 bg-border mx-2" />
                  <button onClick={() => setShowDetailModal(false)} className="p-2 hover:bg-bg-tertiary rounded-xl transition-colors">
                    <X size={24} className="text-text-secondary" />
                  </button>
                </div>
              </div>

              <div className="p-6 bg-bg-tertiary/10 border-b border-border flex-shrink-0">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-text-secondary uppercase tracking-widest pl-1">Start Date</label>
                    <input
                      type="date"
                      className="w-full bg-bg-tertiary border border-border rounded-xl px-4 py-2 text-sm text-text-primary outline-none focus:border-primary transition-all shadow-inner"
                      value={tempDateRange.startDate}
                      onChange={(e) => setTempDateRange({ ...tempDateRange, startDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-text-secondary uppercase tracking-widest pl-1">End Date</label>
                    <input
                      type="date"
                      className="w-full bg-bg-tertiary border border-border rounded-xl px-4 py-2 text-sm text-text-primary outline-none focus:border-primary transition-all shadow-inner"
                      value={tempDateRange.endDate}
                      onChange={(e) => setTempDateRange({ ...tempDateRange, endDate: e.target.value })}
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={async () => {
                        // Do NOT update setDateRange as it refreshes the main dashboard stats.
                        // Modal filtering should be local to the modal as per user request.
                        const type = detailTitle.toLowerCase().includes('assignments') ? 'all'
                          : (detailTitle.toLowerCase().includes('active') ? 'active'
                            : (detailTitle.toLowerCase().includes('booked') ? 'booked' : 'status'));
                        await handleStatClick(type, detailTitle, tempDateRange);
                      }}
                      className="w-full h-10 bg-primary hover:bg-primary-dark text-white font-bold rounded-xl transition-all shadow-md active:scale-95"
                    >
                      Refresh Filter
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-0">
                {loadingDetails ? (
                  <div className="h-64 flex flex-col items-center justify-center text-text-muted gap-4">
                    <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="font-bold tracking-widest text-xs uppercase animate-pulse">Syncing data...</span>
                  </div>
                ) : detailLeads.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center text-text-muted opacity-50 italic text-center p-8">
                    <MapPin size={48} className="mb-4 opacity-10" />
                    <p>No records found matching these criteria.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-10">
                        <tr className="bg-bg-tertiary">
                          <th className="px-6 py-4 text-[10px] font-black text-text-secondary uppercase tracking-wider">#</th>
                          <th className="px-6 py-4 text-[10px] font-black text-text-secondary uppercase tracking-wider">Name</th>
                          <th className="px-6 py-4 text-[10px] font-black text-text-secondary uppercase tracking-wider">Phone</th>
                          <th className="px-6 py-4 text-[10px] font-black text-text-secondary uppercase tracking-wider">Status</th>
                          {isAdmin && <th className="px-6 py-4 text-[10px] font-black text-text-secondary uppercase tracking-wider">Source</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {detailLeads.map((lead, idx) => (
                          <tr key={idx} className="hover:bg-white/5 transition-colors border-l-4 border-transparent hover:border-primary">
                            <td className="px-6 py-4 text-xs text-text-secondary font-mono">{idx + 1}</td>
                            <td className="px-6 py-4 font-bold text-text-primary">{lead.name || lead.lead_name || 'N/A'}</td>
                            <td className="px-6 py-4 text-text-secondary font-mono text-[13px]">{lead.phone || lead.lead_phone || 'N/A'}</td>
                            <td className="px-6 py-4">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-black tracking-widest uppercase border badge-${(lead.status || lead.lead_status || lead.status_before || 'NEW').toLowerCase()}`}>
                                {lead.status || lead.lead_status || lead.status_before || 'NEW'}
                              </span>
                            </td>
                            {isAdmin && <td className="px-6 py-4 text-xs text-text-secondary uppercase tracking-tighter">{lead.source || lead.lead_source || 'N/A'}</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Export Modal */}
        {showExportModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in" onClick={() => setShowExportModal(false)}>
            <div className="bg-bg-secondary w-full max-w-md rounded-3xl border border-border overflow-hidden shadow-2xl transition-all zoom-in" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-border bg-bg-tertiary/30 flex justify-between items-center">
                <h3 className="text-xl font-black text-text-primary tracking-tight">Export Assignments</h3>
                <button onClick={() => setShowExportModal(false)} className="p-2 hover:bg-bg-tertiary rounded-xl transition-colors">
                  <X size={24} className="text-text-secondary" />
                </button>
              </div>

              <div className="p-8 space-y-6">
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-text-secondary uppercase tracking-widest pl-1 px-1">Start Date</label>
                    <input
                      type="date"
                      className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl px-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium"
                      value={exportDateRange.startDate}
                      onChange={(e) => setExportDateRange({ ...exportDateRange, startDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-text-secondary uppercase tracking-widest pl-1 px-1">End Date</label>
                    <input
                      type="date"
                      className="w-full bg-bg-tertiary border border-border focus:border-primary rounded-xl px-4 py-3 text-text-primary outline-none transition-all shadow-inner font-medium"
                      value={exportDateRange.endDate}
                      onChange={(e) => setExportDateRange({ ...exportDateRange, endDate: e.target.value })}
                    />
                  </div>
                </div>

                <div className="p-4 bg-primary/5 border border-primary/10 rounded-2xl flex items-start gap-4 animate-pulse">
                  <FileText size={24} className="text-primary mt-1" />
                  <div className="text-xs text-primary font-bold leading-relaxed">
                    Exporting will generate a comprehensive report of all assignments within the specified date range.
                  </div>
                </div>
              </div>

              <div className="p-6 bg-bg-tertiary/30 border-t border-border flex gap-3">
                <button
                  className="flex-1 flex flex-col items-center justify-center gap-1 p-4 bg-bg-tertiary hover:bg-bg-secondary text-text-primary border border-border font-bold rounded-2xl transition-all active:scale-95"
                  onClick={() => handleExport('pdf')}
                >
                  <FileDown size={24} className="text-red-500" />
                  <span className="text-[10px] uppercase tracking-widest">PDF Format</span>
                </button>
                <button
                  className="flex-1 flex flex-col items-center justify-center gap-1 p-4 bg-bg-tertiary hover:bg-bg-secondary text-text-primary border border-border font-bold rounded-2xl transition-all active:scale-95"
                  onClick={() => handleExport('excel')}
                >
                  <Upload size={24} className="text-green-500" />
                  <span className="text-[10px] uppercase tracking-widest">Excel Sheet</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout >
  );
};

const AdminDashboard = ({ data, onStatClick }) => {
  if (!data) return null;
  const leadDistribution = data.leadDistribution || [];
  const allTimeLeadDistribution = data.allTimeLeadDistribution || [];
  const allTimeFunnel = data.allTimeConversionFunnel || {};
  const telecallerPerformance = data.telecallerPerformance || [];
  const leadSources = data.leadSources || [];

  const pieData = leadDistribution.map(item => ({
    name: item.status,
    value: parseInt(item.count),
  }));

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <StatCard
          icon={Users}
          label="Total Leads"
          value={data.totalLeadsAllTime || 0}
          color="var(--color-primary)"
          onClick={() => onStatClick('all', 'Total Leads')}
        />
        <StatCard
          icon={Activity}
          label="New Leads"
          value={allTimeLeadDistribution.find(d => d.status === 'NEW')?.count || allTimeFunnel.new_leads || 0}
          color="var(--color-new)"
          onClick={() => onStatClick('status', 'New Leads')}
        />
        <StatCard
          icon={Target}
          label="Hot Leads"
          value={allTimeLeadDistribution.find(d => d.status === 'HOT')?.count || allTimeFunnel.hot_leads || 0}
          color="var(--color-hot)"
          onClick={() => onStatClick('status', 'Hot Leads')}
        />
        <StatCard
          icon={CheckCircle}
          label="Booked"
          value={allTimeLeadDistribution.find(d => d.status === 'BOOKED')?.count || allTimeFunnel.booked_leads || 0}
          color="var(--color-booked)"
          onClick={() => onStatClick('status', 'Booked')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-8">
        <div className="p-6 bg-bg-secondary border border-border rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Activity size={20} className="text-primary" />
              Lead Distribution
            </h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name]} />)}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    borderColor: '#374151',
                    color: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)'
                  }}
                  itemStyle={{ color: '#ffffff', fontWeight: 'bold' }}
                />
                <Legend iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 bg-bg-secondary border border-border rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <TrendingUp size={20} className="text-primary" />
              Lead Sources
            </h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leadSources}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="source"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--color-text-secondary)', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  contentStyle={{ backgroundColor: 'var(--color-bg-secondary)', borderColor: 'var(--color-border)', color: 'var(--color-text-primary)', borderRadius: '12px' }}
                />
                <Bar dataKey="count" fill="var(--color-primary)" radius={[4, 4, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="mt-8 bg-bg-secondary border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border bg-bg-tertiary/30">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Users size={20} className="text-primary" />
            Telecaller Performance
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-tertiary/50">
                <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Name</th>
                <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Assignments</th>
                <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Calls</th>
                <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Active</th>
                <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Hot</th>
                <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Conversion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {telecallerPerformance.map((tc) => (
                <tr key={tc.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-6 py-4 font-medium text-text-primary">{tc.name}</td>
                  <td className="px-6 py-4 text-text-secondary">{tc.total_assignments || 0}</td>
                  <td className="px-6 py-4 text-text-secondary">{tc.total_calls || 0}</td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-bold rounded-md border border-primary/20">
                      {tc.active_assignments || 0}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 bg-hot/10 text-hot text-xs font-bold rounded-md border border-hot/20">
                      {tc.hot_conversions || 0}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-bg-tertiary rounded-full overflow-hidden w-16">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${Math.min(100, tc.conversion_rate || 0)}%` }}
                        />
                      </div>
                      <span className="text-sm font-bold text-text-primary">{tc.conversion_rate || 0}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const TelecallerDashboard = ({ data, convertedLeads = [], onAction, onStatClick }) => {
  if (!data) return null;
  const stats = data.stats || {};
  const activeLeads = data.activeLeads || [];

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          icon={Phone}
          label="Total Assignments"
          value={stats.total_assignments_all_time || 0}
          color="var(--color-primary)"
          onClick={() => onStatClick('all', 'Total Assignments')}
        />
        <StatCard
          icon={Clock}
          label="Pending Leads"
          value={stats.active_assignments_all_time || 0}
          color="var(--color-new)"
          onClick={() => onStatClick('active', 'Pending Leads')}
        />
        <StatCard
          icon={Target}
          label="Hot Conversions"
          value={stats.hot_conversions_all_time || 0}
          color="var(--color-hot)"
          onClick={() => onStatClick('hot', 'Hot Conversions')}
        />
      </div>

      <div className="bg-bg-secondary border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border bg-bg-tertiary/30">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Activity size={20} className="text-primary" />
            Active Leads
          </h3>
        </div>
        {activeLeads.length === 0 ? (
          <div className="p-12 text-center text-text-muted">No active leads assigned to you</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-tertiary/50">
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">S.No</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Name</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Phone</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {activeLeads.map((lead, idx) => (
                  <tr key={lead.id} className="hover:bg-white/5 transition-colors group">
                    <td className="px-6 py-4 text-text-secondary">{idx + 1}</td>
                    <td className="px-6 py-4 font-bold text-text-primary">{lead.name}</td>
                    <td className="px-6 py-4 text-text-secondary font-mono text-sm">{lead.phone}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-black tracking-widest uppercase border badge-${lead.status.toLowerCase()}`}>
                        {lead.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white text-xs font-bold rounded-lg transition-all shadow-md active:scale-95"
                        onClick={() => onAction(lead)}
                      >
                        <Phone size={14} /> Call Now
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-bg-secondary border border-border rounded-2xl overflow-hidden shadow-sm mt-8">
        <div className="p-6 border-b border-border bg-bg-tertiary/30">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <CheckCircle size={20} className="text-primary" />
            My Converted Leads (Hot/Booked)
          </h3>
        </div>
        {convertedLeads.length === 0 ? (
          <div className="p-12 text-center text-text-muted">No converted leads yet. Keep calling!</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-tertiary/50">
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">S.No</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Name</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Associate</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Associate Number</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Transferred At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {convertedLeads.map((lead, idx) => (
                  <tr key={lead.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4 text-text-secondary">{idx + 1}</td>
                    <td className="px-6 py-4 underline-offset-4 decoration-primary/30">
                      <div className="font-bold text-text-primary">{lead.name}</div>
                      <div className="text-xs text-text-secondary font-mono">{lead.phone}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-md text-[10px] font-black tracking-widest uppercase border badge-${lead.status.toLowerCase()}`}>
                        {lead.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium text-text-primary">{lead.assigned_to_name || 'Pending'}</td>
                    <td className="px-6 py-4 text-text-secondary font-mono text-sm">{lead.assigned_to_phone || '-'}</td>
                    <td className="px-6 py-4 text-xs text-text-secondary">{new Date(lead.transferred_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const SalesDashboard = ({ data, onAction, onStatClick }) => {
  if (!data) return null;
  const stats = data.stats || {};
  const activeHotLeads = data.activeHotLeads || [];

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard
          icon={Target}
          label="Total Assignments"
          value={stats.total_assignments_all_time || 0}
          color="var(--color-primary)"
          onClick={() => onStatClick('all', 'Total Assignments')}
        />
        <StatCard
          icon={Clock}
          label="Pending Leads"
          value={stats.active_hot_leads_all_time || 0}
          color="var(--color-hot)"
          onClick={() => onStatClick('active', 'Pending Leads')}
        />
        <StatCard
          icon={CheckCircle}
          label="Total Bookings"
          value={stats.bookings_all_time || 0}
          color="var(--color-booked)"
          onClick={() => onStatClick('booked', 'Total Bookings')}
        />
      </div>

      <div className="bg-bg-secondary border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border bg-bg-tertiary/30">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Target size={20} className="text-hot" />
            Active Hot Leads
          </h3>
        </div>
        {activeHotLeads.length === 0 ? (
          <div className="p-12 text-center text-text-muted">No hot leads assigned yet</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-tertiary/50">
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">S.No</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Name</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Phone</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Source</th>
                  <th className="px-6 py-4 text-xs font-bold text-text-secondary uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {activeHotLeads.map((lead, idx) => (
                  <tr key={lead.id} className="hover:bg-white/5 transition-colors group">
                    <td className="px-6 py-4 text-text-secondary">{idx + 1}</td>
                    <td className="px-6 py-4 font-bold text-text-primary">{lead.name}</td>
                    <td className="px-6 py-4 text-text-secondary font-mono text-sm">{lead.phone}</td>
                    <td className="px-6 py-4 text-text-secondary uppercase text-[10px] font-bold tracking-widest">{lead.source}</td>
                    <td className="px-6 py-4">
                      <button
                        className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white text-xs font-bold rounded-lg transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                        onClick={() => onAction(lead)}
                        disabled={lead.status === 'BOOKED'}
                        title={lead.status === 'BOOKED' ? "Lead is already booked" : "Schedule Visit"}
                      >
                        <Calendar size={14} /> Schedule Visit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const StatCard = ({ icon: Icon, label, value, color, onClick }) => (
  <div
    className={`
      relative overflow-hidden p-6 rounded-2xl border border-border transition-all duration-300 group bg-bg-secondary
      ${onClick ? 'cursor-pointer hover:shadow-xl hover:-translate-y-1 hover:border-primary/50' : ''}
    `}
    onClick={onClick}
  >
    <div className="flex flex-col gap-1 relative z-10">
      <div className="text-sm font-bold text-text-secondary tracking-wider uppercase opacity-80 group-hover:text-primary transition-colors">
        {label}
      </div>
      <div className="text-3xl font-black" style={{ color: value === '0%' ? 'var(--color-text-muted)' : (String(value).includes('%') ? color : 'var(--color-text-primary)') }}>
        {value}
      </div>
    </div>
    <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity transform group-hover:scale-110 duration-500">
      <Icon size={100} color={color} />
    </div>
    <div
      className="absolute bottom-0 left-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-0 group-hover:opacity-100 transition-opacity"
      style={{ width: '100%', backgroundColor: color }}
    />
  </div>
);

export default Dashboard;
