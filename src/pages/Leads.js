import React, { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { leadsAPI, assignmentsAPI, usersAPI } from '../services/api';
import { Plus, Search, X, Edit, Trash2, Phone, Mail, User, FileText, Calendar, Clock, MapPin, ChevronLeft, ChevronRight, Upload, Briefcase, History, FileDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { exportToPDF, exportHistoryToPDF } from '../utils/exportUtils';

const STATUS_COLORS = {
  NEW: '#3b82f6',
  HOT: '#ef4444',
  WARM: '#f59e0b',
  COLD: '#64748b',
  BOOKED: '#10b981',
};

const Leads = () => {
  const { isAdmin, isTelecaller, isSalesAssociate } = useAuth();
  const [leads, setLeads] = useState([]);
  const [filteredLeads, setFilteredLeads] = useState([]); // For Telecaller/Sales (client-side)
  const [displayedLeads, setDisplayedLeads] = useState([]); // Final leads to render
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [history, setHistory] = useState([]);
  const [selectedLeadForHistory, setSelectedLeadForHistory] = useState(null);
  const [salesAssociates, setSalesAssociates] = useState([]);
  const [telecallers, setTelecallers] = useState([]);
  const [telecallerFilter, setTelecallerFilter] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [leadHistory, setLeadHistory] = useState([]);
  const [leadAssignments, setLeadAssignments] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const handleViewHistory = async (lead) => {
    setSelectedLeadForHistory(lead);
    setShowHistoryModal(true);
    setLoadingHistory(true);
    try {
      const response = await leadsAPI.getHistory(lead.id);
      setLeadHistory(response.data.history || []);
      setLeadAssignments(response.data.assignments || []);
    } catch (error) {
      toast.error('Failed to load history');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDownloadHistory = async (format = 'excel') => {
    if (!selectedLeadForHistory) return;
    try {
      if (format === 'pdf') {
        exportHistoryToPDF(selectedLeadForHistory, leadHistory, leadAssignments);
        toast.success('History PDF downloaded successfully');
        return;
      }
      const response = await leadsAPI.getHistoryExport(selectedLeadForHistory.id);
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `history_${selectedLeadForHistory.name.replace(/\s+/g, '_')}_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('History Excel downloaded successfully');
    } catch (error) {
      toast.error('Failed to download history');
    }
  };

  // Filter/Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Pagination State
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0
  });

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    source: '',
    sub_source: '', // Add sub-source field
    notes: '',
  });
  const [statusData, setStatusData] = useState({
    status: '',
    notes: '',
    booking_date: '',
    booking_time: '',
    location: '',
  });
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  });
  const [showExportModal, setShowExportModal] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const response = await usersAPI.getAll();
      const allUsers = response.data.data.users || [];
      setSalesAssociates(allUsers.filter(u => u.role === 'SALES_ASSOCIATE' && u.is_active));
      setTelecallers(allUsers.filter(u => u.role === 'TELECALLER' && u.is_active));
    } catch (error) {
      console.error('Failed to load users', error);
    }
  }, []);

  useEffect(() => {
    loadLeads();
    if (isAdmin || isTelecaller) {
      loadUsers();
    }

    // Auto-refresh disabled as per user request
    /*
    const intervalId = setInterval(() => {
      loadLeads();
      if (isAdmin || isTelecaller) {
        loadUsers();
      }
    }, 60000);

    return () => clearInterval(intervalId);
    */
  }, [pagination.page, pagination.limit, isAdmin, isTelecaller, loadUsers]);

  // Debounce search/filter for Admin to avoid too many API calls
  useEffect(() => {
    if (isAdmin) {
      const timer = setTimeout(() => {
        loadLeads();
      }, 500);
      return () => clearTimeout(timer);
    } else {
      filterLeads(); // Client-side filtering for others
    }
  }, [searchTerm, statusFilter, telecallerFilter, pagination.limit]);

  // Client-side filtering effect (Telecaller/Sales)
  useEffect(() => {
    if (!isAdmin) {
      filterLeads();
    }
  }, [leads, searchTerm, statusFilter, isAdmin]);

  useEffect(() => {
    if (selectedLead) {
      // api.get(`/leads/history/${selectedLead.id}`)
      leadsAPI.getHistory(selectedLead.id)
        .then(res => setHistory(res.data.history));
    }
  }, [selectedLead]);

  const loadLeads = async () => {
    try {
      setLoading(true);
      let response;

      if (isTelecaller || isSalesAssociate) {
        // Load assigned leads. We fetch all for now and filter client-side.
        // The backend already handles the user-specific filtering.
        response = await assignmentsAPI.getMyAssignments({ status: statusFilter });
        const data = response.data.data.assignments || [];
        setLeads(data);
        // Ensure displayed leads are updated immediately for first render
        setDisplayedLeads(data.slice(0, pagination.limit));
        setPagination(prev => ({ ...prev, total: data.length, totalPages: Math.ceil(data.length / pagination.limit) }));
      } else {
        // Load all leads for admin (Server Pagination)
        response = await leadsAPI.getAll({
          page: pagination.page,
          limit: pagination.limit,
          search: searchTerm,
          status: statusFilter,
          userId: telecallerFilter // Add telecaller filter for Admin
        });
        const { leads: pagedLeads, pagination: pager } = response.data.data;
        setLeads(pagedLeads || []);
        setDisplayedLeads(pagedLeads || []);
        setPagination(prev => ({ ...prev, ...pager }));
      }
    } catch (error) {
      toast.error('Failed to load leads');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const filterLeads = () => {
    // Only for Client-side filtering (Telecaller/Sales)
    let filtered = leads;

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(l =>
        l.name?.toLowerCase().includes(term) ||
        l.phone?.includes(term) ||
        l.email?.toLowerCase().includes(term)
      );
    }

    if (statusFilter) {
      filtered = filtered.filter(l => l.status === statusFilter);
    }

    if (telecallerFilter && isAdmin) {
      filtered = filtered.filter(l => l.assigned_to === parseInt(telecallerFilter));
    }

    setFilteredLeads(filtered);

    // Implement client-side pagination
    const total = filtered.length;
    const totalPages = Math.ceil(total / pagination.limit);
    const start = (pagination.page - 1) * pagination.limit;
    const end = start + pagination.limit;

    setDisplayedLeads(filtered.slice(start, end));
    setPagination(prev => ({
      ...prev,
      total,
      totalPages: totalPages || 1
    }));
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      setPagination(prev => ({ ...prev, page: newPage }));
    }
  };

  const handleLimitChange = (e) => {
    setPagination(prev => ({
      ...prev,
      limit: parseInt(e.target.value),
      page: 1
    }));
  };

  const handleCreate = () => {
    setSelectedLead(null);
    setFormData({
      name: '',
      phone: '',
      email: '',
      source: '',
      sub_source: '',
      notes: '',
    });
    setShowModal(true);
  };

  const handleEdit = (lead) => {
    setSelectedLead(lead);
    // Split source if it contains the separator " - "
    const sourceParts = (lead.source || '').split(' - ');
    const mainSource = sourceParts[0] || '';
    const subSource = sourceParts.slice(1).join(' - ');

    setFormData({
      name: lead.name,
      phone: lead.phone,
      email: lead.email || '',
      source: mainSource,
      sub_source: subSource,
      notes: lead.notes || '',
    });
    setShowModal(true);
  };

  const handleUpdateStatus = (lead) => {
    setSelectedLead(lead);
    setStatusData({
      status: '',
      notes: '',
      booking_date: new Date().toISOString().split('T')[0], // Default to today
      booking_time: new Date().toTimeString().split(' ')[0].slice(0, 5), // Default to now
      location: '',
    });
    setShowStatusModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Combine source and sub_source
    const finalSource = formData.sub_source
      ? `${formData.source} - ${formData.sub_source}`
      : formData.source;

    const submissionData = {
      ...formData,
      source: finalSource
    };
    delete submissionData.sub_source;

    try {
      let response;
      if (selectedLead) {
        response = await leadsAPI.update(selectedLead.id, submissionData);
        toast.success(response.data.message || 'Lead updated successfully');
      } else {
        response = await leadsAPI.create(submissionData);
        toast.success(response.data.message || 'Lead created successfully');
      }
      setShowModal(false);
      loadLeads();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Operation failed');
    }
  };

  const handleStatusSubmit = async (e) => {
    e.preventDefault();

    if (!statusData.notes.trim()) {
      toast.error('Notes are mandatory');
      return;
    }

    if (statusData.status === 'BOOKED') {
      if (!statusData.booking_date || !statusData.booking_time) {
        toast.error('Booking date and time are required');
        return;
      }
    }

    try {
      await leadsAPI.updateStatus(selectedLead.id, statusData);
      toast.success('Lead status updated successfully');
      setShowStatusModal(false);
      loadLeads();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update status');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this lead?')) return;

    try {
      await leadsAPI.delete(id);
      toast.success('Lead deleted successfully');
      loadLeads();
    } catch (error) {
      toast.error('Failed to delete lead');
    }
  };

  const handleImportExcel = async () => {
    if (!importFile) {
      toast.error('Please select a file');
      return;
    }

    const formData = new FormData();
    formData.append('file', importFile);

    try {
      setImporting(true);
      const response = await leadsAPI.importExcel(formData);
      toast.success(response.data.message);

      // If there are failures, show them
      if (response.data.data.failed > 0 && response.data.data.errors && response.data.data.errors.length > 0) {
        const errorMsgs = response.data.data.errors.slice(0, 3).map(e => `Row ${e.row}: ${e.message}`).join('\n');
        toast.error(`Some rows failed:\n${errorMsgs}`, { duration: 6000 });
      }

      setShowImportModal(false);
      setImportFile(null);
      loadLeads();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to import');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadExcel = async (format = 'excel') => {
    try {
      if (format === 'pdf') {
        const title = isAdmin ? 'Lead Management List' : 'My Assigned Leads';
        exportToPDF(displayedLeads, title, `leads_${Date.now()}`);
        toast.success('PDF downloaded successfully');
        return;
      }

      if (isAdmin) {
        setShowExportModal(true);
        return;
      }

      const response = await assignmentsAPI.exportExcel();
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `my_leads_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Excel file downloaded successfully');
    } catch (error) {
      toast.error('Failed to download');
    }
  };

  const handleAdminExport = async (format = 'excel') => {
    try {
      const params = {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        status: statusFilter,
        search: searchTerm,
      };

      if (format === 'pdf') {
        const response = await leadsAPI.getAll({ ...params, limit: 10000, page: 1 });
        const leadsToExport = response.data.data.leads || [];

        if (leadsToExport.length === 0) {
          toast.error('No leads found for export');
          return;
        }

        exportToPDF(leadsToExport, 'Lead Management Report', `leads_report_${Date.now()}`);
        toast.success('PDF exported successfully');
        setShowExportModal(false);
        return;
      }

      const response = await leadsAPI.exportLeads(params);
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `all_leads_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Leads exported successfully');
      setShowExportModal(false);
    } catch (error) {
      console.error(error);
      toast.error('Failed to export leads');
    }
  };

  const handleDownloadTemplate = () => {
    const headers = ['Name', 'Phone', 'Email', 'Source', 'Notes'];
    const sampleData = [
      ['smriti', '9876543210', 'smriti@gmail.com', 'Website', 'Interested in 2BHK'],
      ['rashi', '9876543211', 'rashi@gmail.com', 'Social Media', 'Interested in 2BHK']
    ];

    const csvContent = [
      headers.join(','),
      ...sampleData.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'leads_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Sample template downloaded');
  };

  if (loading && !leads.length) {
    return (
      <Layout>
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Loading leads...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div style={{ animation: 'fadeIn 0.5s ease-out' }}>
        {/* Header */}
        <div className="flex-header sticky-header" style={{
          position: 'sticky',
          top: '-32px', // Offset for main padding to reach absolute top
          zIndex: '40',
          background: 'var(--color-bg-primary)',
          padding: '1.5rem 2rem',
          margin: '-2rem -2rem 1.5rem -2rem', // Bleed out to cover main padding
          borderBottom: '1px solid var(--color-border)',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.4)'
        }}>
          <div>
            <h1 style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)', fontWeight: '800', marginBottom: '0.5rem' }}>
              Leads Management
            </h1>
            <p style={{ color: 'var(--color-text-secondary)' }}>
              {isAdmin && 'Manage all leads in the system'}
              {isTelecaller && 'Your assigned leads for calling'}
              {isSalesAssociate && 'Your assigned hot leads'}
            </p>
          </div>
          {isAdmin && (
            <div className="btn-group">
              <button onClick={handleCreate} className="btn btn-primary">
                <Plus size={20} />
                <span>Add Lead</span>
              </button>
              <button onClick={() => setShowImportModal(true)} className="btn btn-secondary">
                <Upload size={20} />
                <span>Import Excel</span>
              </button>
            </div>
          )}
          {(isAdmin || isTelecaller || isSalesAssociate) && (
            <div className="btn-group">
              {displayedLeads.length > 0 && (
                <div className="btn-group">
                  <div style={{ position: 'relative' }} className="group/tooltip">
                    <button onClick={() => handleDownloadExcel('pdf')} className="btn btn-secondary" title="Download PDF">
                      <FileDown size={20} />
                      <span>PDF</span>
                    </button>
                    {/* Fast tooltip */}
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-800 text-white text-[10px] rounded opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                      Download PDF
                    </div>
                  </div>
                  <div style={{ position: 'relative' }} className="group/tooltip">
                    <button onClick={() => handleDownloadExcel('excel')} className="btn btn-primary" title="Download Excel">
                      <Upload size={20} />
                      <span>Excel</span>
                    </button>
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-800 text-white text-[10px] rounded opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                      Download Excel
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div className="btn-group">
            <div style={{ flex: '1 1 200px', minWidth: '0' }}>
              <div style={{ position: 'relative' }}>
                <Search
                  size={20}
                  style={{
                    position: 'absolute',
                    left: '1rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-text-secondary)',
                  }}
                />
                <input
                  type="text"
                  placeholder="Search leads..."
                  className="form-input"
                  style={{ paddingLeft: '3rem' }}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <select
              className="form-select"
              style={{ flex: '1 1 120px', minWidth: '0' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Status</option>
              {Object.keys(STATUS_COLORS).map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
            {/* {isAdmin && (
              <select
                className="form-select"
                style={{ flex: '1 1 150px', minWidth: '0' }}
                value={telecallerFilter}
                onChange={(e) => setTelecallerFilter(e.target.value)}
              >
                <option value="">All Telecallers</option>
                {telecallers.map(tc => (
                  <option key={tc.id} value={tc.id}>{tc.name}</option>
                ))}
              </select>
            )} */}
          </div>
        </div>

        {/* Leads Table */}
        <div className="card">
          {displayedLeads.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
              <p style={{ fontSize: '1.125rem', marginBottom: '0.5rem' }}>No leads found</p>
              <p style={{ fontSize: '0.875rem' }}>
                {searchTerm || statusFilter
                  ? 'Try adjusting your filters'
                  : (isAdmin ? 'Get started by adding a new lead' : 'No leads currently assigned to you')}
              </p>
            </div>
          ) : (
            <>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>S.No</th>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Email</th>
                      <th>Source</th>
                      <th>Status</th>
                      <th>Sessions</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedLeads.map((lead, index) => (
                      <tr key={lead.id}>
                        <td>{(pagination.page - 1) * pagination.limit + index + 1}</td>
                        <td style={{ fontWeight: '600' }}>{lead.name}</td>
                        <td>{lead.phone}</td>
                        <td>{lead.email || 'N/A'}</td>
                        <td>{lead.source || 'N/A'}</td>
                        <td>
                          <span className={`badge badge-${lead.status?.toLowerCase()}`}>
                            {lead.status}
                          </span>
                        </td>
                        <td>{lead.session_count}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {/* {(isTelecaller || isSalesAssociate) && (
                              <button
                                onClick={() => handleUpdateStatus(lead)}
                                className="btn btn-sm btn-primary"
                                title={isSalesAssociate ? "Schedule Booking" : "Make Call"}
                                disabled={isSalesAssociate && lead.status === 'BOOKED'}
                                style={{
                                  opacity: (isSalesAssociate && lead.status === 'BOOKED') ? 0.5 : 1,
                                  cursor: (isSalesAssociate && lead.status === 'BOOKED') ? 'not-allowed' : 'pointer'
                                }}
                              >
                                {isSalesAssociate ? <Calendar size={16} /> : <Phone size={16} />}
                              </button>
                            )} */}
                            {isAdmin && (
                              <>
                                <button
                                  onClick={() => handleViewHistory(lead)}
                                  className="btn btn-sm btn-info"
                                  title="View History"
                                  style={{ background: 'var(--color-bg-secondary)', color: 'var(--color-primary)' }}
                                >
                                  <History size={16} />
                                </button>
                                <button
                                  onClick={() => handleEdit(lead)}
                                  className="btn btn-sm btn-secondary"
                                  title="Edit"
                                >
                                  <Edit size={16} />
                                </button>
                                <button
                                  onClick={() => handleDelete(lead.id)}
                                  className="btn btn-sm btn-danger"
                                  title="Delete"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls - Moved outside table-container to fix alignment during scroll */}
              {pagination.total > 0 && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem',
                  borderTop: '1px solid var(--color-border)',
                  marginTop: '1rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                        Rows per page:
                      </span>
                      <select
                        value={pagination.limit}
                        onChange={handleLimitChange}
                        className="form-select"
                        style={{ width: 'auto', padding: '0.25rem 2rem 0.25rem 0.5rem' }}
                      >
                        <option value="10">10</option>
                        <option value="20">20</option>
                        <option value="50">50</option>
                        <option value="100">100</option>
                      </select>
                    </div>
                    <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                      {((pagination.page - 1) * pagination.limit) + 1}-{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      onClick={() => handlePageChange(pagination.page - 1)}
                      disabled={pagination.page === 1}
                      className="btn btn-secondary"
                      style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      onClick={() => handlePageChange(pagination.page + 1)}
                      disabled={pagination.page === pagination.totalPages}
                      className="btn btn-secondary"
                      style={{ padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{selectedLead ? 'Edit Lead' : 'Add New Lead'}</h3>
              <button onClick={() => setShowModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">
                    <User size={16} />
                    <span>Name *</span>
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">
                    <Phone size={16} />
                    <span>Phone *</span>
                  </label>
                  <input
                    type="tel"
                    className="form-input"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">
                    <Mail size={16} />
                    <span>Email</span>
                  </label>
                  <input
                    type="email"
                    className="form-input"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Source</label>
                  <select
                    className="form-input"
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value, sub_source: '' })}
                  >
                    <option value="">Select Source</option>
                    <option value="Website">Website</option>
                    <option value="Social Media">Social Media</option>
                    <option value="Phone">Phone</option>
                    <option value="Email">Email</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {formData.source === 'Website' && (
                  <div className="form-group animate-slide-up">
                    <label className="form-label">Website Through Which They Came? *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. landp.in, magicbricks.com"
                      value={formData.sub_source}
                      onChange={(e) => setFormData({ ...formData, sub_source: e.target.value })}
                      required
                    />
                  </div>
                )}

                {formData.source === 'Social Media' && (
                  <div className="form-group animate-slide-up">
                    <label className="form-label">Social Media Platform? *</label>
                    <select
                      className="form-input"
                      value={formData.sub_source}
                      onChange={(e) => setFormData({ ...formData, sub_source: e.target.value })}
                      required
                    >
                      <option value="">Select Platform</option>
                      <option value="Facebook">Facebook</option>
                      <option value="Instagram">Instagram</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="Twitter">Twitter</option>
                      <option value="YouTube">YouTube</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                )}

                {formData.source === 'Other' && (
                  <div className="form-group animate-slide-up">
                    <label className="form-label">Please Specify Source *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter source name"
                      value={formData.sub_source}
                      onChange={(e) => setFormData({ ...formData, sub_source: e.target.value })}
                      required
                    />
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">
                    <FileText size={16} />
                    <span>Notes</span>
                  </label>
                  <textarea
                    className="form-textarea"
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {selectedLead ? 'Update' : 'Create'} Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status Update Modal */}
      {showStatusModal && (
        <div className="modal-overlay" onClick={() => setShowStatusModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {isSalesAssociate ? 'Schedule Booking' : 'Call Lead'}
              </h3>
              <button onClick={() => setShowStatusModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleStatusSubmit}>
              <div className="modal-body">
                <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--color-bg-secondary)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>{selectedLead?.name}</div>
                  <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                    Current Status:{' '}
                    <span className={`badge badge-${selectedLead?.status?.toLowerCase()}`}>
                      {selectedLead?.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginTop: '0.5rem' }}>
                    Phone: {selectedLead?.phone}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Result / Status *</label>
                  <select
                    className="form-select"
                    value={statusData.status}
                    onChange={(e) => setStatusData({ ...statusData, status: e.target.value })}
                    required
                  >
                    <option value="">Select Result</option>
                    {(isTelecaller || isAdmin) && (
                      <>
                        <option value="HOT">Hot (Interested)</option>
                        <option value="WARM">Warm (Needs Follow-up)</option>
                        <option value="COLD">Cold (Not Interested)</option>
                      </>
                    )}
                    {isSalesAssociate && <option value="BOOKED">Booked (Site Visit/Registration)</option>}
                  </select>
                </div>

                {(isTelecaller || isAdmin) && statusData.status === 'HOT' && (
                  <div className="form-group">
                    <label className="form-label">Transfer to Sales Associate (Optional)</label>
                    <select
                      className="form-select"
                      value={statusData.transfer_to || ''}
                      onChange={(e) => setStatusData({ ...statusData, transfer_to: e.target.value })}
                    >
                      <option value="">Auto-Assign to Best Available</option>
                      {salesAssociates.map(sa => (
                        <option key={sa.id} value={sa.id}>{sa.name}</option>
                      ))}
                    </select>
                    <p style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                      If not selected, the system will auto-assign this lead to the best performing associate.
                    </p>
                  </div>
                )}

                {/* Date and Time Fields */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">
                      <Calendar size={16} />
                      <span>{isSalesAssociate ? 'Booking Date' : 'Call Date'} *</span>
                    </label>
                    <input
                      type="date"
                      className="form-input"
                      value={statusData.booking_date}
                      onChange={(e) => setStatusData({ ...statusData, booking_date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">
                      <Clock size={16} />
                      <span>{isSalesAssociate ? 'Booking Time' : 'Call Time'} *</span>
                    </label>
                    <input
                      type="time"
                      className="form-input"
                      value={statusData.booking_time}
                      onChange={(e) => setStatusData({ ...statusData, booking_time: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {isSalesAssociate && statusData.status === 'BOOKED' && (
                  <div className="form-group">
                    <label className="form-label">
                      <MapPin size={16} />
                      <span>Location *</span>
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      value={statusData.location}
                      onChange={(e) => setStatusData({ ...statusData, location: e.target.value })}
                      placeholder="Site Address / Meeting Location"
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">
                    <FileText size={16} />
                    <span>Notes *</span>
                  </label>
                  <textarea
                    className="form-textarea"
                    value={statusData.notes}
                    onChange={(e) => setStatusData({ ...statusData, notes: e.target.value })}
                    placeholder="Enter detailed notes about the conversation..."
                    required
                  />
                  {/* Call History Section */}
                  {history.length > 0 && (
                    <div style={{ marginTop: '1.5rem' }}>
                      <h4 style={{ marginBottom: '0.5rem' }}>Previous Conversations</h4>

                      <div style={{
                        maxHeight: '150px',
                        overflowY: 'auto',
                        padding: '0.5rem',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)'
                      }}>
                        {history.map(item => (
                          <div key={item.id} style={{
                            marginBottom: '0.75rem',
                            paddingBottom: '0.5rem',
                            borderBottom: '1px solid var(--color-border)'
                          }}>
                            <div style={{ fontWeight: '600' }}>
                              {item.status_after}
                            </div>
                            <div style={{ fontSize: '0.875rem' }}>
                              {item.notes}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'gray' }}>
                              {item.call_date} {item.call_time}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setShowStatusModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {isSalesAssociate ? 'Confirm Booking' : 'Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Excel Modal */}
      {showImportModal && (
        <div className="modal-overlay" onClick={() => setShowImportModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Import Leads from Excel</h3>
              <button onClick={() => setShowImportModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--color-bg-secondary)', borderRadius: 'var(--radius-md)' }}>
                <h4 style={{ fontSize: '0.875rem', fontWeight: '600', marginBottom: '0.5rem' }}>Excel Format Requirements</h4>
                <p style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginBottom: '0.5rem' }}>
                  Your Excel file should have the following columns:
                </p>
                <ul style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginLeft: '1.5rem' }}>
                  <li><strong>name</strong> (required) - Lead name</li>
                  <li><strong>phone</strong> (required) - Phone number</li>
                  <li>email - Email address</li>
                  <li>source - Lead source</li>
                  <li>notes - Additional notes</li>
                </ul>
              </div>

              <div className="form-group">
                <label className="form-label">
                  <Upload size={16} />
                  <span>Select Excel File</span>
                </label>
                <input
                  type="file"
                  className="form-input"
                  accept=".xlsx,.xls"
                  onChange={(e) => setImportFile(e.target.files[0])}
                />
                {importFile && (
                  <p style={{ fontSize: '0.75rem', marginTop: '0.5rem', color: 'var(--color-text-secondary)' }}>
                    Selected: {importFile.name}
                  </p>
                )}
                <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="btn btn-secondary btn-sm"
                  >
                    <FileDown size={16} />
                    <span>Download Sample Template</span>
                  </button>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="btn btn-secondary"
                disabled={importing}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportExcel}
                className="btn btn-primary"
                disabled={!importFile || importing}
              >
                {importing ? 'Importing...' : 'Import'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* History Modal */}
      {showHistoryModal && (
        <div className="modal-overlay" onClick={() => setShowHistoryModal(false)}>
          <div className="modal" style={{ width: '90%', maxWidth: '800px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">History for {selectedLeadForHistory?.name}</h3>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={() => handleDownloadHistory('pdf')}
                  className="btn btn-icon btn-primary"
                  title="Download PDF"
                  disabled={leadHistory.length === 0 && leadAssignments.length === 0}
                >
                  <FileDown size={20} />
                </button>
                <button
                  onClick={() => handleDownloadHistory('excel')}
                  className="btn btn-icon btn-primary"
                  title="Download Excel"
                  disabled={leadHistory.length === 0 && leadAssignments.length === 0}
                >
                  <Upload size={20} />
                </button>
                <button onClick={() => setShowHistoryModal(false)} className="btn btn-icon btn-secondary">
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="modal-body">
              {loadingHistory ? (
                <div style={{ textAlign: 'center', padding: '2rem' }}>Loading history...</div>
              ) : leadHistory.length === 0 && leadAssignments.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem' }}>No history found for this lead</div>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date/Time</th>
                        <th>User</th>
                        <th>Event / Status Change</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        // Group assignments that happened within 1 minute
                        const combined = [
                          ...leadHistory.map(h => ({ ...h, type: 'call', timestamp: new Date(h.created_at) })),
                          ...leadAssignments.map(a => ({ ...a, type: 'assignment', timestamp: new Date(a.assigned_at) }))
                        ].sort((a, b) => b.timestamp - a.timestamp);

                        const groupedHistory = [];
                        combined.forEach((item, i) => {
                          const prev = groupedHistory[groupedHistory.length - 1];
                          if (item.type === 'assignment' && prev && prev.type === 'assignment' &&
                            Math.abs(prev.timestamp - item.timestamp) < 60000 &&
                            prev.assigned_by_name === item.assigned_by_name) {
                            // Merge
                            prev.user_name += `, ${item.user_name}`;
                            prev.notes = prev.notes === item.notes ? prev.notes : `${prev.notes} | ${item.notes}`;
                          } else {
                            groupedHistory.push({ ...item });
                          }
                        });

                        return groupedHistory.map((item, index) => {
                          const nextItem = groupedHistory[index + 1];
                          // ... existing rendering logic ...
                          return (
                            <React.Fragment key={`${item.type}-${item.id}-${index}`}>
                              <tr>
                                <td>{item.timestamp.toLocaleString()}</td>
                                <td>{item.user_name || `User ID: ${item.user_id}`}</td>
                                <td>
                                  {item.type === 'call' ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                      <span className={`badge badge-${item.status_before?.toLowerCase()}`}>{item.status_before}</span>
                                      <span>→</span>
                                      <span className={`badge badge-${item.status_after?.toLowerCase()}`}>{item.status_after}</span>
                                    </div>
                                  ) : (
                                    <div style={{ color: 'var(--color-primary)', fontWeight: '600' }}>
                                      {item.assigned_by_name?.toLowerCase() === item.user_name?.toLowerCase()
                                        ? `Self-Assigned to ${item.user_name}`
                                        : `Assigned to ${item.user_name} ${item.assigned_by_name ? `by Admin ${item.assigned_by_name}` : '(System Auto-Assignment)'}`}
                                    </div>
                                  )}
                                </td>
                                <td style={{ maxWidth: '300px', wordBreak: 'break-word' }}>{item.notes || '-'}</td>
                              </tr>
                            </React.Fragment>
                          );
                        });
                      })()}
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
        <div className="modal-overlay" onClick={() => setShowExportModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Export All Leads</h3>
              <button onClick={() => setShowExportModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ marginBottom: '1rem', color: 'var(--color-text-secondary)' }}>
                Select a date range to filter leads by creation date. Leave empty to export all.
              </p>
              <div className="form-group">
                <label className="form-label">From Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={dateRange.startDate}
                  onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">To Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={dateRange.endDate}
                  onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
                />
              </div>
            </div>
            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <button className="btn btn-secondary" onClick={() => setShowExportModal(false)}>Cancel</button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" onClick={() => handleAdminExport('pdf')} title="Export as PDF">
                  <FileDown size={18} /> PDF
                </button>
                <button className="btn btn-primary" onClick={() => handleAdminExport('excel')} title="Export as Excel">
                  <Upload size={18} /> Excel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default Leads;
