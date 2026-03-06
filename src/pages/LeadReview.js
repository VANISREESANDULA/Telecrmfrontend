import React, { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { leadsAPI, assignmentsAPI, usersAPI } from '../services/api';
import { Users, Phone, FileText, Clock, X, ChevronLeft, ChevronRight, History, Check, FileDown, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { exportToPDF, exportHistoryToPDF } from '../utils/exportUtils';

const LeadReview = () => {
    const { user } = useAuth();
    const [leads, setLeads] = useState([]);
    const [telecallers, setTelecallers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedLead, setSelectedLead] = useState(null);
    const [showReassignModal, setShowReassignModal] = useState(false);
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [assignmentSummary, setAssignmentSummary] = useState(null);
    const [leadHistory, setLeadHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [selectedLeadForHistory, setSelectedLeadForHistory] = useState(null);
    const [statusCounts, setStatusCounts] = useState({ HOT: 0, WARM: 0, COLD: 0, TOTAL: 0 });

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

    const [leadAssignments, setLeadAssignments] = useState([]);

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
    const [selectedTelecaller, setSelectedTelecaller] = useState('');
    const [filterStatus, setFilterStatus] = useState('ALL'); // ALL, HOT, WARM, COLD
    const [salesAssociates, setSalesAssociates] = useState([]);
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0
    });



    const loadData = useCallback(async () => {
        try {
            setLoading(true);

            // Get HOT, WARM and COLD leads with pagination
            const leadsResponse = await leadsAPI.getAll({
                status: filterStatus === 'ALL' ? 'HOT,WARM,COLD' : filterStatus,
                page: pagination.page,
                limit: pagination.limit
            });

            const { leads: fetchedLeads, pagination: pager } = leadsResponse.data.data;
            if (pager) {
                setPagination(prev => ({ ...prev, ...pager }));
            }

            // Also fetch counts for all three statuses to keep the tabs updated accurately
            try {
                const statsResponse = await leadsAPI.getStats();
                const s = statsResponse.data.data.stats;
                setStatusCounts({
                    HOT: parseInt(s.hot_leads || 0),
                    WARM: parseInt(s.warm_leads || 0),
                    COLD: parseInt(s.cold_leads || 0),
                    TOTAL: parseInt(s.hot_leads || 0) + parseInt(s.warm_leads || 0) + parseInt(s.cold_leads || 0)
                });
            } catch (err) {
                console.error("Failed to fetch stats", err);
            }

            console.log('Leads API response:', leadsResponse.data);

            // Backend returns: { success: true, data: { leads: [...], pagination: {...} } }
            // Backend logic: getAll returns all leads if status is undefined, 
            // but we only want WARM/COLD for this page if 'ALL' is selected.
            // If status is provided, backend filters it.
            // Let's refine the filter here just in case.
            let resultLeads = fetchedLeads || [];
            if (filterStatus === 'ALL') {
                resultLeads = resultLeads.filter(l => l.status === 'HOT' || l.status === 'WARM' || l.status === 'COLD');
            }

            setLeads(resultLeads);

            // Get telecallers for reassignment
            const usersResponse = await usersAPI.getAll();

            let allUsers = [];
            if (usersResponse.data && usersResponse.data.data && Array.isArray(usersResponse.data.data.users)) {
                allUsers = usersResponse.data.data.users;
            } else if (usersResponse.data && Array.isArray(usersResponse.data.users)) {
                allUsers = usersResponse.data.users;
            } else if (Array.isArray(usersResponse.data)) {
                allUsers = usersResponse.data;
            }

            const telecallersList = allUsers.filter(
                u => u.role === 'TELECALLER' && u.is_active
            );
            setTelecallers(telecallersList);

            const saList = allUsers.filter(
                u => u.role === 'SALES_ASSOCIATE' && u.is_active
            );
            setSalesAssociates(saList);
        } catch (error) {
            toast.error('Failed to load data');
            console.error('Load data error:', error);
            setLeads([]);
            setTelecallers([]);
        } finally {
            setLoading(false);
        }
    }, [filterStatus, pagination.page, pagination.limit]);

    useEffect(() => {
        loadData();
    }, [filterStatus, pagination.page, pagination.limit, loadData]);

    const handleReassign = async () => {
        if (!selectedTelecaller) {
            toast.error('Please select a telecaller');
            return;
        }

        try {
            await assignmentsAPI.assign({
                lead_id: selectedLead.id,
                user_id: parseInt(selectedTelecaller)
            });

            const targetUsers = selectedLead.status === 'HOT' ? salesAssociates : telecallers;
            const tcName = targetUsers.find(tc => tc.id === parseInt(selectedTelecaller))?.name || 'User';
            setAssignmentSummary({
                count: 1,
                telecaller: tcName,
                role: selectedLead.status === 'HOT' ? 'Sales Associate' : 'Telecaller'
            });

            setShowReassignModal(false);
            setShowSuccessModal(true);
            setSelectedLead(null);
            setSelectedTelecaller('');
            loadData();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to reassign lead');
        }
    };

    const handleDownloadList = async (format = 'excel') => {
        try {
            if (format === 'pdf') {
                exportToPDF(leads, 'Lead Review List', `lead_review_${Date.now()}`);
                toast.success('PDF downloaded successfully');
                return;
            }
            // For Excel, we use the same assignment export if user is telecaller/sa, 
            // but Lead Review is for Admin. We need an Admin export for specific statuses.
            // For now, I'll implement a CSV export for the current view since we have the data.
            const headers = ['S.No', 'Name', 'Phone', 'Status', 'Sessions', 'Notes'];
            const csvContent = "data:text/csv;charset=utf-8,"
                + headers.join(",") + "\n"
                + leads.map((l, index) => [
                    index + 1,
                    l.name,
                    l.phone,
                    l.status,
                    l.session_count || 0,
                    (l.notes || '').replace(/,/g, ' ')
                ].join(",")).join("\n");

            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `lead_review_${Date.now()}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success('Excel/CSV downloaded successfully');
        } catch (error) {
            toast.error('Failed to download list');
        }
    };

    const hotLeads = leads.filter(l => l.status === 'HOT');
    const warmLeads = leads.filter(l => l.status === 'WARM');
    const coldLeads = leads.filter(l => l.status === 'COLD');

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

    if (loading && leads.length === 0) {
        return (
            <Layout>
                <div className="loading-container">
                    <div className="loading-spinner"></div>
                    <p>Loading leads for review...</p>
                </div>
            </Layout>
        );
    }

    return (
        <Layout>
            <div style={{ animation: 'fadeIn 0.5s ease-out' }}>
                <div className="flex-header">
                    <div>
                        <h1 style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)', fontWeight: '800', marginBottom: '0.5rem' }}>
                            Leads Response
                        </h1>
                        <p style={{ color: 'var(--color-text-secondary)' }}>
                            Review WARM, COLD and HOT leads, check notes, and reassign as needed
                        </p>
                    </div>
                    {leads.length > 0 && (
                        <div className="btn-group">
                            <button onClick={() => handleDownloadList('pdf')} className="btn btn-secondary" title="Download PDF">
                                <FileDown size={20} />
                                <span>PDF</span>
                            </button>
                            <button onClick={() => handleDownloadList('excel')} className="btn btn-primary" title="Download Excel">
                                <Upload size={20} />
                                <span>Excel</span>
                            </button>
                        </div>
                    )}
                </div>

                {/* Filter */}
                <div className="btn-group" style={{ marginBottom: '1.5rem' }}>
                    <button
                        onClick={() => setFilterStatus('ALL')}
                        className={`btn ${filterStatus === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                        All ({statusCounts.TOTAL})
                    </button>
                    <button
                        onClick={() => setFilterStatus('HOT')}
                        className={`btn ${filterStatus === 'HOT' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                        HOT ({statusCounts.HOT})
                    </button>
                    <button
                        onClick={() => setFilterStatus('WARM')}
                        className={`btn ${filterStatus === 'WARM' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                        WARM ({statusCounts.WARM})
                    </button>
                    <button
                        onClick={() => setFilterStatus('COLD')}
                        className={`btn ${filterStatus === 'COLD' ? 'btn-primary' : 'btn-secondary'}`}
                    >
                        COLD ({statusCounts.COLD})
                    </button>
                </div>

                {/* Leads Table */}
                <div className="card">
                    <div className="table-container">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>S.No</th>
                                    <th>Lead</th>
                                    <th>Status</th>
                                    <th>Session Count</th>
                                    <th>Recent Notes</th>
                                    <th>Last Call</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {leads.length === 0 ? (
                                    <tr>
                                        <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-text-secondary)' }}>
                                            No leads to review
                                        </td>
                                    </tr>
                                ) : (
                                    leads.map((lead, index) => (
                                        <tr key={lead.id}>
                                            <td>{(pagination.page - 1) * pagination.limit + index + 1}</td>
                                            <td>
                                                <div style={{ fontWeight: '600' }}>{lead.name}</div>
                                                <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                                                    {lead.phone}
                                                </div>
                                            </td>
                                            <td>
                                                <span className={`badge badge-${lead.status.toLowerCase()}`}>
                                                    {lead.status}
                                                </span>
                                            </td>
                                            <td>{lead.session_count || 0} calls</td>
                                            <td style={{ maxWidth: '300px' }}>
                                                <div style={{
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap',
                                                    fontSize: '0.875rem'
                                                }}>
                                                    {lead.recent_notes || 'No recent notes'}
                                                </div>
                                            </td>
                                            <td>{lead.last_call_at ? new Date(lead.last_call_at).toLocaleDateString() : 'N/A'}</td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    <button
                                                        onClick={() => {
                                                            setSelectedLead(lead);
                                                            setShowReassignModal(true);
                                                        }}
                                                        className="btn btn-sm btn-primary"
                                                        title="Reassign"
                                                    >
                                                        <Users size={16} />
                                                        Reassign
                                                    </button>
                                                    <button
                                                        onClick={() => handleViewHistory(lead)}
                                                        className="btn btn-sm btn-secondary"
                                                        title="View History"
                                                        style={{ background: 'var(--color-bg-secondary)', color: 'var(--color-primary)' }}
                                                    >
                                                        <History size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Controls */}
                    {pagination.total > 0 && (
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '1rem',
                            borderTop: '1px solid var(--color-border)',
                            marginTop: '1rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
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
                                <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                                    {((pagination.page - 1) * pagination.limit) + 1}-{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
                                </span>
                            </div>

                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    onClick={() => handlePageChange(pagination.page - 1)}
                                    disabled={pagination.page === 1}
                                    className="btn btn-secondary"
                                    style={{ padding: '0.5rem' }}
                                >
                                    <ChevronLeft size={20} />
                                </button>
                                <button
                                    onClick={() => handlePageChange(pagination.page + 1)}
                                    disabled={pagination.page === pagination.totalPages}
                                    className="btn btn-secondary"
                                    style={{ padding: '0.5rem' }}
                                >
                                    <ChevronRight size={20} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Lead History Modal */}
                {showHistoryModal && (
                    <div className="modal-overlay" onClick={() => setShowHistoryModal(false)}>
                        <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                            <div className="modal-header">
                                <h3 className="modal-title">Lead History: {selectedLeadForHistory?.name}</h3>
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
                                    <div style={{ textAlign: 'center', padding: '2rem' }}>Loading...</div>
                                ) : leadHistory.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-text-secondary)' }}>
                                        No history found for this lead.
                                    </div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        {(() => {
                                            const combined = [
                                                ...leadHistory.map(h => ({ ...h, type: 'call', timestamp: new Date(h.created_at) })),
                                                ...leadAssignments.map(a => ({ ...a, type: 'assignment', timestamp: new Date(a.assigned_at) }))
                                            ].sort((a, b) => b.timestamp - a.timestamp);

                                            return combined.map((item, index) => {
                                                const nextItem = combined[index + 1];
                                                return (
                                                    <React.Fragment key={`${item.type}-${item.id}`}>
                                                        <div style={{
                                                            padding: '1rem',
                                                            background: 'var(--color-bg-secondary)',
                                                            borderRadius: 'var(--radius-md)',
                                                            borderLeft: `4px solid ${item.type === 'call' ? 'var(--color-primary)' : 'var(--color-hot)'}`
                                                        }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                                                    {item.type === 'call' ? (
                                                                        <span className={`badge badge-${item.status_after.toLowerCase()}`}>
                                                                            {item.status_after}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="badge" style={{ background: 'var(--color-primary)', color: 'white' }}>
                                                                            ASSIGNED
                                                                        </span>
                                                                    )}
                                                                    <span style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--color-text-secondary)' }}>
                                                                        {item.type === 'call' ? `by ${item.user_name || 'System'}` : `to ${item.user_name} by ${item.assigned_by_name || 'System'}`}
                                                                    </span>
                                                                </div>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                                                                    <Clock size={12} />
                                                                    {item.timestamp.toLocaleString()}
                                                                </div>
                                                            </div>
                                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                                                                <FileText size={14} style={{ marginTop: '0.2rem', color: 'var(--color-text-secondary)' }} />
                                                                <p style={{ fontSize: '0.875rem', margin: 0 }}>
                                                                    {item.type === 'call' ? item.notes : `Lead assigned to ${item.user_name}`}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        {item.type === 'assignment' && nextItem && nextItem.user_id !== item.user_id && (
                                                            <div style={{ textAlign: 'center', padding: '0.5rem', fontSize: '0.75rem', fontStyle: 'italic', color: 'var(--color-text-secondary)' }}>
                                                                Lead transformed from {nextItem.user_name} to {item.user_name}
                                                            </div>
                                                        )}
                                                    </React.Fragment>
                                                );
                                            });
                                        })()}
                                    </div>
                                )}
                            </div>
                            <div className="modal-footer">
                                <button onClick={() => setShowHistoryModal(false)} className="btn btn-primary">
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Reassign Modal */}
                {showReassignModal && selectedLead && (
                    <div className="modal-overlay" onClick={() => setShowReassignModal(false)}>
                        <div className="modal" onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h3 className="modal-title">Reassign Lead</h3>
                                <button onClick={() => setShowReassignModal(false)} className="btn btn-icon btn-secondary">
                                    <X size={20} />
                                </button>
                            </div>
                            <div className="modal-body">
                                <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--color-bg-secondary)', borderRadius: 'var(--radius-md)' }}>
                                    <div style={{ fontWeight: '600', marginBottom: '0.5rem' }}>{selectedLead.name}</div>
                                    <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginBottom: '0.5rem' }}>
                                        {selectedLead.phone}
                                    </div>
                                    <div style={{ fontSize: '0.875rem' }}>
                                        <strong>Status:</strong> <span className={`badge badge-${selectedLead.status.toLowerCase()}`}>{selectedLead.status}</span>
                                    </div>
                                    <div style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                        <strong>Notes:</strong> {selectedLead.notes || 'No notes'}
                                    </div>
                                    <div style={{ fontSize: '0.875rem', marginTop: '0.5rem' }}>
                                        <strong>Session Count:</strong> {selectedLead.session_count || 0} calls
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">
                                        <Users size={16} />
                                        <span>Select {selectedLead.status === 'HOT' ? 'Sales Associate' : 'Telecaller'}</span>
                                    </label>
                                    <select
                                        className="form-select"
                                        value={selectedTelecaller}
                                        onChange={(e) => setSelectedTelecaller(e.target.value)}
                                    >
                                        <option value="">Choose {selectedLead.status === 'HOT' ? 'associate' : 'telecaller'}...</option>
                                        {(selectedLead.status === 'HOT' ? salesAssociates : telecallers).map(tc => (
                                            <option key={tc.id} value={tc.id}>
                                                {tc.name} {tc.performance_score ? `(Score: ${tc.performance_score})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button onClick={() => setShowReassignModal(false)} className="btn btn-secondary">
                                    Cancel
                                </button>
                                <button onClick={handleReassign} className="btn btn-primary">
                                    Reassign
                                </button>
                            </div>
                        </div>
                    </div>
                )}
                {/* Success Modal */}
                {showSuccessModal && (
                    <div className="modal-overlay" onClick={() => setShowSuccessModal(false)}>
                        <div className="modal" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center', maxWidth: '400px' }}>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <div style={{
                                    width: '60px',
                                    height: '60px',
                                    background: 'rgba(34, 197, 94, 0.1)',
                                    color: '#22c55e',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    margin: '0 auto 1rem'
                                }}>
                                    <Check size={32} />
                                </div>
                                <h3 style={{ fontSize: '1.5rem', fontWeight: '800', marginBottom: '0.5rem' }}>Assignment Complete</h3>
                                <p style={{ color: 'var(--color-text-secondary)' }}>
                                    Successfully assigned <strong>{assignmentSummary?.count}</strong> lead to <strong>{assignmentSummary?.telecaller}</strong> ({assignmentSummary?.role}).
                                </p>
                            </div>
                            <button
                                onClick={() => setShowSuccessModal(false)}
                                className="btn btn-primary"
                                style={{ width: '100%' }}
                            >
                                Great!
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </Layout>
    );
};

export default LeadReview;
