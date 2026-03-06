import React, { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';
import { leadsAPI, assignmentsAPI, usersAPI } from '../services/api';
import { Search, UserPlus, Check, Filter, ChevronLeft, ChevronRight, X } from 'lucide-react';
import toast from 'react-hot-toast';

const Assignments = () => {
  const [leads, setLeads] = useState([]);
  const [telecallers, setTelecallers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [assignmentSummary, setAssignmentSummary] = useState(null);
  const [selectedLeads, setSelectedLeads] = useState([]); // IDs of selected leads
  const [targetTelecaller, setTargetTelecaller] = useState(null);
  const [filterUnassigned, setFilterUnassigned] = useState(true);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0
  });

  // Drag-to-select state
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartIndex, setDragStartIndex] = useState(null);
  const [lastSelectedIds, setLastSelectedIds] = useState([]); // Store previous selection to toggle properly during drag
  const mousePositionRef = React.useRef({ y: 0 });
  const scrollRequestRef = React.useRef(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [leadsRes, usersRes] = await Promise.all([
        leadsAPI.getAll({
          page: pagination.page,
          limit: pagination.limit,
          status: filterUnassigned ? 'NEW' : undefined // Basic filter, we can refine
        }),
        usersAPI.getAll({ role: 'TELECALLER' })
      ]);

      const { leads: fetchedLeads, pagination: pager } = leadsRes.data.data;
      setLeads(fetchedLeads || []);
      if (pager) {
        setPagination(prev => ({ ...prev, ...pager }));
      }

      // Filter only telecallers from users response if API returns all
      const allUsers = usersRes.data.data.users || [];
      const callers = allUsers.filter(u => u.role === 'TELECALLER' && u.is_active);
      setTelecallers(callers);

    } catch (error) {
      toast.error('Failed to load assignment data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, filterUnassigned]);

  useEffect(() => {
    loadData();
  }, [pagination.page, pagination.limit, filterUnassigned, loadData]);

  const getFilteredLeads = () => {
    // ALWAYS exclude HOT and BOOKED from assignments as they are finalized
    const baseLeads = leads.filter(l => !['HOT', 'BOOKED'].includes(l.status));

    if (filterUnassigned) {
      // Show leads that have NEW, WARM, or COLD status
      return baseLeads.filter(l =>
        ['NEW', 'WARM', 'COLD'].includes(l.status)
      );
    }
    return baseLeads;
  };

  const handleAutoAssign = async () => {
    if (selectedLeads.length === 0) {
      toast.error('Please select at least one lead');
      return;
    }

    try {
      setLoading(true);
      const response = await assignmentsAPI.autoAssign({
        lead_ids: selectedLeads.map(id => parseInt(id, 10))
      });

      if (response.data.success) {
        toast.success(response.data.message);
        setAssignmentSummary({
          count: response.data.data.assignments.length,
          telecaller: 'available telecallers (Auto-assigned)'
        });
        setShowSuccessModal(true);
        setSelectedLeads([]);
        loadData();
      }
    } catch (error) {
      console.error('Auto-assign error:', error);
      toast.error(error.response?.data?.message || 'Failed to auto-assign leads');
    } finally {
      setLoading(false);
    }
  };

  const handleAssign = async () => {
    if (!targetTelecaller || selectedLeads.length === 0) {
      toast.error('Please select a telecaller and at least one lead');
      return;
    }

    try {
      // Optimistic Update: Mark leads as assigned immediately
      const currentLeads = [...leads];
      setLeads(prev => prev.map(lead => {
        if (selectedLeads.includes(lead.id)) {
          return { ...lead, is_currently_assigned: true, assignment_count: parseInt(lead.assignment_count) + 1 };
        }
        return lead;
      }));

      const promises = selectedLeads.map(leadId =>
        assignmentsAPI.assign({
          lead_id: parseInt(leadId, 10),
          user_id: parseInt(targetTelecaller, 10)
        })
      );

      await Promise.all(promises);

      const tcName = telecallers.find(tc => tc.id === parseInt(targetTelecaller))?.name || 'Telecaller';
      setAssignmentSummary({
        count: selectedLeads.length,
        telecaller: tcName
      });

      setShowModal(false);
      setShowSuccessModal(true);
      setSelectedLeads([]);
      setTargetTelecaller(null);
      // loadData(); // No longer needed if optimistic update works
    } catch (error) {
      const errorMessage = error.response?.data?.message || 'Failed to assign leads';
      const errorDetails = error.response?.data?.errors?.map(e => e.message).join(', ');

      console.error('Assignment error:', error.response?.data || error);
      toast.error(errorDetails ? `${errorMessage}: ${errorDetails}` : errorMessage);
    }
  };

  const toggleLeadSelection = (id) => {
    if (selectedLeads.includes(id)) {
      setSelectedLeads(selectedLeads.filter(lid => lid !== id));
    } else {
      setSelectedLeads([...selectedLeads, id]);
    }
  };

  const selectAll = () => {
    const filtered = getFilteredLeads();
    if (selectedLeads.length === filtered.length) {
      setSelectedLeads([]);
    } else {
      setSelectedLeads(filtered.map(l => l.id));
    }
  };

  // Drag-to-select Handlers
  const handleMouseDown = (index, leadId) => {
    setIsDragging(true);
    setDragStartIndex(index);
    setLastSelectedIds([...selectedLeads]);

    // Toggle the clicked one immediately
    toggleLeadSelection(leadId);

    // Start scroll loop
    if (!scrollRequestRef.current) {
      scrollRequestRef.current = requestAnimationFrame(scrollLoop);
    }
  };

  const scrollLoop = () => {
    if (!isDragging) {
      scrollRequestRef.current = null;
      return;
    }

    const viewportHeight = window.innerHeight;
    const mouseY = mousePositionRef.current.y;
    const threshold = 120; // Distance from edge to start scrolling
    const maxVelocity = 25;

    let velocity = 0;
    if (mouseY > viewportHeight - threshold) {
      // Scale velocity based on proximity to bottom edge
      velocity = Math.pow((mouseY - (viewportHeight - threshold)) / threshold, 2) * maxVelocity;
    } else if (mouseY < threshold) {
      // Scale velocity based on proximity to top edge
      velocity = -Math.pow((threshold - mouseY) / threshold, 2) * maxVelocity;
    }

    if (velocity !== 0) {
      window.scrollBy(0, velocity);
    }

    scrollRequestRef.current = requestAnimationFrame(scrollLoop);
  };

  const handleMouseEnter = (index, e) => {
    if (!isDragging || dragStartIndex === null) return;

    const filtered = getFilteredLeads();
    const start = Math.min(dragStartIndex, index);
    const end = Math.max(dragStartIndex, index);

    // Get IDs in the range
    const rangeIds = filtered.slice(start, end + 1).map(l => l.id);

    // Combine with last selected IDs (keeping them if they weren't in this range)
    const newSelection = new Set([...lastSelectedIds, ...rangeIds]);
    setSelectedLeads(Array.from(newSelection));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setDragStartIndex(null);
  };

  // Add global listeners for drag tracking
  useEffect(() => {
    const handleGlobalMouseMove = (e) => {
      mousePositionRef.current = { y: e.clientY };
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleGlobalMouseMove);
      if (!scrollRequestRef.current) {
        scrollRequestRef.current = requestAnimationFrame(scrollLoop);
      }
    }

    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      if (scrollRequestRef.current) {
        cancelAnimationFrame(scrollRequestRef.current);
        scrollRequestRef.current = null;
      }
    };
  }, [isDragging]);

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
          <p>Loading assignments...</p>
        </div>
      </Layout>
    );
  }

  const filteredLeads = getFilteredLeads();

  return (
    <Layout>
      <div style={{ animation: 'fadeIn 0.5s ease-out' }}>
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
            <h1 style={{ fontSize: 'clamp(1.5rem, 5vw, 1.875rem)', fontWeight: '900', marginBottom: '0.25rem', tracking: '-0.025em' }}>
              Lead Assignment
            </h1>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
              Distribute leads to your telecalling team
            </p>
          </div>
          <div className="btn-group">
            <button
              onClick={handleAutoAssign}
              className="btn btn-secondary"
              disabled={selectedLeads.length === 0}
            >
              <UserPlus size={20} />
              <span>Auto Assign Available</span>
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="btn btn-primary"
              disabled={selectedLeads.length === 0}
            >
              <UserPlus size={20} />
              <span>Assign Selected ({selectedLeads.length})</span>
            </button>
          </div>
        </div>

        {/* Filters and Controls */}
        <div className="card" style={{ marginBottom: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', minWidth: '200px' }}>
            <input
              type="checkbox"
              checked={filterUnassigned}
              onChange={(e) => setFilterUnassigned(e.target.checked)}
            />
            <span>Show Assignable Leads Only (NEW/WARM/COLD)</span>
          </label>
          <div style={{ marginLeft: 'auto', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
            Total Leads: {leads.length} | Shown: {filteredLeads.length}
          </div>
        </div>

        {/* Leads Table */}
        <div className="card">
          <div className={`table-container ${isDragging ? 'dragging-active' : ''}`}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '40px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={filteredLeads.length > 0 && selectedLeads.length === filteredLeads.length}
                      onChange={selectAll}
                    />
                  </th>
                  <th style={{ width: '60px', textAlign: 'center' }}>Sl.No</th>
                  <th style={{ minWidth: '150px' }}>Name</th>
                  <th style={{ minWidth: '120px' }}>Source</th>
                  <th style={{ width: '100px', textAlign: 'center' }}>Status</th>
                  <th style={{ width: '150px', whiteSpace: 'nowrap', textAlign: 'center' }}>Assignment Status</th>
                  <th style={{ width: '80px', textAlign: 'center' }}>Total</th>
                  <th style={{ width: '120px', textAlign: 'right' }}>Created</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead, index) => (
                  <tr
                    key={lead.id}
                    onMouseDown={(e) => {
                      // Only trigger drag if it's the main click and not on a checkbox
                      if (e.button === 0 && e.target.type !== 'checkbox') {
                        handleMouseDown(index, lead.id);
                      }
                    }}
                    onMouseEnter={(e) => handleMouseEnter(index, e)}
                    style={{
                      cursor: 'pointer',
                      userSelect: isDragging ? 'none' : 'auto', // Prevent text selection during drag
                      background: selectedLeads.includes(lead.id)
                        ? 'rgba(99, 102, 241, 0.1)'
                        : lead.is_currently_assigned
                          ? 'rgba(245, 158, 11, 0.02)'
                          : 'transparent',
                      borderLeft: lead.is_currently_assigned ? '4px solid var(--color-warm)' : 'none'
                    }}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedLeads.includes(lead.id)}
                        onChange={() => toggleLeadSelection(lead.id)}
                      />
                    </td>
                    <td>{((pagination.page - 1) * pagination.limit) + index + 1}</td>
                    <td style={{ fontWeight: '600' }}>{lead.name}</td>
                    <td>{lead.source || 'N/A'}</td>
                    <td>
                      <span className={`badge badge-${lead.status.toLowerCase()}`}>
                        {lead.status}
                      </span>
                    </td>
                    <td>
                      {lead.is_currently_assigned ? (
                        <span className="badge badge-hot" style={{ background: 'rgba(245, 158, 11, 0.15)', color: 'var(--color-warm)' }}>
                          Yes
                        </span>
                      ) : (
                        <span className="badge badge-new" style={{ background: 'rgba(6, 182, 212, 0.15)', color: 'var(--color-new)' }}>
                          Available
                        </span>
                      )}
                    </td>
                    <td>{lead.assignment_count}</td>
                    <td>{new Date(lead.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {filteredLeads.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '2rem' }}>No leads found</td>
                  </tr>
                )}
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 'bold', color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Rows:
                  </span>
                  <select
                    value={pagination.limit}
                    onChange={handleLimitChange}
                    className="form-select"
                    style={{ width: 'auto', padding: '0.25rem 2rem 0.25rem 0.75rem', borderRadius: '0.5rem' }}
                  >
                    <option value="10">10</option>
                    <option value="20">20</option>
                    <option value="50">50</option>
                    <option value="100">100</option>
                  </select>
                </div>
                <span style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--color-text-secondary)' }}>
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
        </div>
      </div>

      {/* Assignment Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Assign {selectedLeads.length} Leads</h3>
              <button onClick={() => setShowModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ marginBottom: '1rem', color: 'var(--color-text-secondary)' }}>Select a telecaller to assign these leads to:</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {telecallers.map(tc => (
                  <label key={tc.id} className="card" style={{
                    display: 'flex', alignItems: 'center', padding: '1rem', cursor: 'pointer',
                    border: targetTelecaller === tc.id ? '2px solid var(--color-primary)' : '1px solid var(--color-border)'
                  }}>
                    <input
                      type="radio"
                      name="telecaller"
                      value={tc.id}
                      checked={targetTelecaller === tc.id}
                      onChange={() => setTargetTelecaller(tc.id)}
                      style={{ marginRight: '1rem' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: '600' }}>{tc.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}> Score: {tc.performance_score}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAssign}
                className="btn btn-primary"
                disabled={!targetTelecaller}
              >
                Confirm Assignment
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
                Successfully assigned <strong>{assignmentSummary?.count}</strong> leads to <strong>{assignmentSummary?.telecaller}</strong>.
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
    </Layout>
  );
};



export default Assignments;
