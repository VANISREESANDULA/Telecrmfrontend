import React, { useState, useEffect, useCallback } from 'react';
import Layout from '../components/Layout';
import { usersAPI } from '../services/api';
import { Plus, Search, X, Edit, Trash2, User, ChevronLeft, ChevronRight, Activity, Clock, FileText, Upload, Download } from 'lucide-react';
import toast from 'react-hot-toast';

const Users = () => {
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'TELECALLER',
    experience_level: 0,
    performance_score: 0,
    phone: '',
  });

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [userHistory, setUserHistory] = useState([]);
  const [selectedUserForHistory, setSelectedUserForHistory] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Pagination State
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0
  });

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await usersAPI.getAll({
        page: pagination.page,
        limit: pagination.limit,
        role: roleFilter,
        search: searchTerm
      });
      const { users: fetchedUsers, pagination: pager } = response.data.data;
      setFilteredUsers(fetchedUsers || []);
      if (pager) {
        setPagination(prev => ({ ...prev, ...pager }));
      }
    } catch (error) {
      toast.error('Failed to load users');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, roleFilter, searchTerm]);

  useEffect(() => {
    loadUsers();
  }, [pagination.page, pagination.limit, searchTerm, roleFilter, loadUsers]);

  // filterUsers removed as we now use server-side filtering/pagination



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
    setSelectedUser(null);
    setFormData({
      name: '',
      email: '',
      password: '',
      role: 'TELECALLER',
      experience_level: 0,
      performance_score: 0,
      phone: '',
    });
    setShowModal(true);
  };

  const handleEdit = (user) => {
    setSelectedUser(user);
    setFormData({
      name: user.name,
      email: user.email,
      password: '',
      role: user.role,
      experience_level: user.experience_level || 0,
      performance_score: user.performance_score || 0,
      phone: user.phone || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (!formData.name || !formData.email) {
        toast.error('Name and Email are required');
        return;
      }
      if (!selectedUser && !formData.password) {
        toast.error('Password is required for new users');
        return;
      }

      const payload = { ...formData };
      if (!payload.password) delete payload.password;

      if (selectedUser) {
        await usersAPI.update(selectedUser.id, payload);
        toast.success('User updated successfully');
      } else {
        await usersAPI.create(payload);
        toast.success('User created successfully');
      }
      setShowModal(false);
      loadUsers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Operation failed');
    }
  };

  const handleDeleteClick = (user) => {
    setUserToDelete(user);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!userToDelete) return;
    try {
      await usersAPI.delete(userToDelete.id);
      toast.success('User deleted successfully');
      setShowDeleteModal(false);
      setUserToDelete(null);
      loadUsers();
    } catch (error) {
      toast.error('Failed to delete user');
    }
  };
  const loadUserHistory = async (userId) => {
    try {
      setLoadingHistory(true);
      const response = await usersAPI.getHistory(userId);
      setUserHistory(response.data.data || []);
    } catch (error) {
      console.error('Failed to load history', error);
      toast.error('Failed to load assignment history');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!importFile) {
      toast.error('Please select a file');
      return;
    }

    try {
      setImporting(true);
      const formData = new FormData();
      formData.append('file', importFile);

      const response = await usersAPI.importUsers(formData);
      toast.success(response.data.message || 'Users imported successfully');
      setShowImportModal(false);
      setImportFile(null);
      loadUsers();
    } catch (error) {
      console.error('Import error:', error);
      toast.error(error.response?.data?.message || 'Failed to import users');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const headers = ['Name', 'Email', 'Password', 'Phone', 'Role', 'Experience Level'];
    const sampleData = [
      ['Rahul Sharma', 'rahul@example.com', 'Welcome@123', '9876543210', 'TELECALLER', '2'],
      ['Priya Verma', 'priya@example.com', 'Welcome@123', '9876543211', 'SALES_ASSOCIATE', '0']
    ];

    const csvContent = [
      headers.join(','),
      ...sampleData.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'user_import_template.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  if (loading) {
    return (
      <Layout>
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Loading users...</p>
        </div>
      </Layout>
    );
  }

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
            <h1 style={{ fontSize: 'clamp(1.5rem, 5vw, 2rem)', fontWeight: '800', marginBottom: '0.5rem' }}>
              User Management
            </h1>
            <p style={{ color: 'var(--color-text-secondary)' }}>
              Manage team members, roles, and performance
            </p>
          </div>
          <div className="btn-group">
            <button onClick={() => setShowImportModal(true)} className="btn btn-secondary">
              <Upload size={20} />
              <span>Import Users</span>
            </button>
            <button onClick={handleCreate} className="btn btn-primary">
              <Plus size={20} />
              <span>Add User</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ flex: '1', minWidth: '300px' }}>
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
                  placeholder="Search users..."
                  className="form-input"
                  style={{ paddingLeft: '3rem' }}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
            <select
              className="form-select"
              style={{ minWidth: '200px' }}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">All Roles</option>
              <option value="TELECALLER">Telecaller</option>
              <option value="SALES_ASSOCIATE">Sales Associate</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </div>

        {/* Users Table */}
        <div className="card">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Experience</th>
                  <th>Performance</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user, index) => (
                  <tr key={user.id}>
                    <td>{(pagination.page - 1) * pagination.limit + index + 1}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '50%',
                          background: 'var(--color-bg-secondary)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: 'var(--color-text-secondary)'
                        }}>
                          <User size={16} />
                        </div>
                        <div>
                          <div style={{ fontWeight: '600' }}>{user.name}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${user.role === 'ADMIN' ? 'hot' : user.role === 'TELECALLER' ? 'new' : 'booked'}`}>
                        {user.role}
                      </span>
                    </td>
                    <td>{user.experience_level} Years</td>
                    <td>
                      {['TELECALLER', 'SALES_ASSOCIATE'].includes(user.role)
                        ? `${user.performance_score}%`
                        : 'N/A'}
                    </td>
                    <td>{user.phone || 'N/A'}</td>
                    <td>
                      <span className={`badge ${user.is_active ? 'badge-booked' : 'badge-cold'}`}>
                        {user.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => {
                            setSelectedUserForHistory(user);
                            setShowHistoryModal(true);
                            loadUserHistory(user.id);
                          }}
                          className="btn btn-sm btn-secondary"
                          title="View Assignment History"
                        >
                          <Activity size={16} />
                        </button>
                        <button
                          onClick={() => handleEdit(user)}
                          className="btn btn-sm btn-secondary"
                          title="Edit"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteClick(user)}
                          className="btn btn-sm btn-danger"
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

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
        </div>
      </div>

      {/* User Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{selectedUser ? 'Edit User' : 'Add New User'}</h3>
              <button onClick={() => setShowModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email *</label>
                  <input
                    type="email"
                    className="form-input"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone Number</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="Enter phone number"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">{selectedUser ? 'New Password (Optional)' : 'Password *'}</label>
                  <input
                    type="password"
                    className="form-input"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    required={!selectedUser}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Role *</label>
                  <select
                    className="form-select"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  >
                    <option value="TELECALLER">Telecaller</option>
                    <option value="SALES_ASSOCIATE">Sales Associate</option>
                    {/* Only super admins should be able to create other admins, 
                        or if we want to allow admins to create admins, we check permissions.
                        Assuming based on requirement: "one admin cant add another admin" */}
                    {/* Note: In a real app we'd check actual user role from context */}
                    {false && <option value="ADMIN">Admin</option>}
                  </select>
                </div>

                {formData.role === 'TELECALLER' && (
                  <>
                    <div className="form-group">
                      <label className="form-label">Experience Level (Years)</label>
                      <input
                        type="number"
                        className="form-input"
                        value={formData.experience_level}
                        onChange={(e) => setFormData({ ...formData, experience_level: parseInt(e.target.value) })}
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {selectedUser ? 'Update' : 'Create'} User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* History Modal */}
      {showHistoryModal && (
        <div className="modal-overlay" onClick={() => setShowHistoryModal(false)}>
          <div className="modal" style={{ maxWidth: '800px', width: '90%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">Assignment History: {selectedUserForHistory?.name}</h3>
                <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                  Total Lead Assignments from Day 1
                </p>
              </div>
              <button onClick={() => setShowHistoryModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto', padding: '1rem' }}>
              {loadingHistory ? (
                <div style={{ textAlign: 'center', padding: '2rem' }}>
                  <div className="loading-spinner" style={{ margin: '0 auto 1rem' }}></div>
                  <span>Syncing historical records...</span>
                </div>
              ) : userHistory.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--color-text-secondary)', opacity: 0.6 }}>
                  <Clock size={48} style={{ margin: '0 auto 1rem', opacity: 0.2 }} />
                  <p>No historical assignments found for this user.</p>
                </div>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr style={{ background: 'var(--color-bg-secondary)' }}>
                        <th style={{ padding: '1rem' }}>Date</th>
                        <th style={{ padding: '1rem' }}>Lead Name</th>
                        <th style={{ padding: '1rem' }}>Phone</th>
                        <th style={{ padding: '1rem' }}>Status</th>
                        <th style={{ padding: '1rem' }}>Assigned By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userHistory.map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ padding: '1rem', whiteSpace: 'nowrap' }}>
                            {new Date(item.assigned_at).toLocaleDateString()}
                            <div style={{ fontSize: '0.75rem', opacity: 0.5 }}>
                              {new Date(item.assigned_at).toLocaleTimeString()}
                            </div>
                          </td>
                          <td style={{ padding: '1rem', fontWeight: '600' }}>{item.lead_name}</td>
                          <td style={{ padding: '1rem', fontFamily: 'monospace' }}>{item.lead_phone}</td>
                          <td style={{ padding: '1rem' }}>
                            <span className={`badge badge-${(item.status_after || 'ASSIGNED').toLowerCase()}`}>
                              {item.status_after || 'ASSIGNED'}
                            </span>
                          </td>
                          <td style={{ padding: '1rem' }}>{item.assigned_by_name || 'System Auto'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            {/* <div className="modal-footer">
              <button onClick={() => setShowHistoryModal(false)} className="btn btn-secondary">Close</button>
            </div> */}
          </div>
        </div>
      )}
      {/* Bulk Import Modal */}
      {showImportModal && (
        <div className="modal-overlay" onClick={() => setShowImportModal(false)}>
          <div className="modal" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Bulk Import Users</h3>
              <button onClick={() => setShowImportModal(false)} className="btn btn-icon btn-secondary">
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="card" style={{ background: 'rgba(99, 102, 241, 0.05)', border: '1px dashed var(--color-primary)', marginBottom: '1.5rem', textAlign: 'center', padding: '2rem' }}>
                <Download size={32} style={{ color: 'var(--color-primary)', marginBottom: '1rem' }} />
                <h4 style={{ marginBottom: '0.5rem' }}>Step 1: Get the template</h4>
                <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginBottom: '1rem' }}>
                  Download the sample CSV file to ensure your data is formatted correctly.
                </p>
                <button onClick={handleDownloadTemplate} className="btn btn-secondary btn-sm">
                  Download Template
                </button>
              </div>

              <div className="form-group">
                <h4 style={{ marginBottom: '0.5rem' }}>Step 2: Upload filled file</h4>
                <label className="form-label">Select Excel/CSV File</label>
                <div style={{
                  border: '2px dashed var(--color-border)',
                  borderRadius: '0.5rem',
                  padding: '2rem',
                  textAlign: 'center',
                  background: 'var(--color-bg-secondary)',
                  cursor: 'pointer',
                  position: 'relative'
                }}>
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    onChange={(e) => setImportFile(e.target.files[0])}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      opacity: 0,
                      cursor: 'pointer'
                    }}
                  />
                  {importFile ? (
                    <div style={{ color: 'var(--color-primary)', fontWeight: '600' }}>
                      <FileText size={24} style={{ margin: '0 auto 0.5rem' }} />
                      {importFile.name}
                    </div>
                  ) : (
                    <div style={{ color: 'var(--color-text-secondary)' }}>
                      <Upload size={24} style={{ margin: '0 auto 0.5rem' }} />
                      Click or drag to select file
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowImportModal(false)} className="btn btn-secondary">
                Cancel
              </button>
              <button
                onClick={handleImport}
                className="btn btn-primary"
                disabled={!importFile || importing}
              >
                {importing ? (
                  <>
                    <div className="loading-spinner sm"></div>
                    <span>Importing...</span>
                  </>
                ) : (
                  <>
                    <Upload size={20} />
                    <span>Upload & Process</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Modal */}
      {showDeleteModal && (
        <div className="modal-overlay" onClick={() => setShowDeleteModal(false)}>
          <div className="modal" style={{ maxWidth: '400px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '1.5rem' }}>
              <div style={{
                width: '64px', height: '64px', borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 1.5rem'
              }}>
                <Trash2 size={32} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '0.75rem' }}>Confirm Deletion</h3>
              <p style={{ color: 'var(--color-text-secondary)', marginBottom: '1.5rem' }}>
                Are you sure you want to delete <strong>{userToDelete?.name}</strong>? This action cannot be undone.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <button onClick={() => setShowDeleteModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button onClick={confirmDelete} className="btn btn-danger">
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default Users;
