import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Mail, Edit3, Eye, Send, CheckCircle2, AlertCircle, RefreshCw,
  FileText, ListChecks, X, Save, ShieldCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './SuperAdminEmailTemplates.css';

const SuperAdminEmailTemplates = () => {
  const { apiRequest } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const initialTab = location.pathname.includes('email-logs') ? 'logs' : 'templates';
  const [activeTab, setActiveTab] = useState(initialTab);

  const [templates, setTemplates] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Logs filters
  const [logSearch, setLogSearch] = useState('');
  const [logStatus, setLogStatus] = useState('all');

  // Edit Modal state
  const [editingTpl, setEditingTpl] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', subject: '', body_html: '', is_active: true });
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  // Test email state
  const [testEmail, setTestEmail] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [syncingKlaviyo, setSyncingKlaviyo] = useState(false);

  const handleSyncKlaviyo = async () => {
    setSyncingKlaviyo(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest('/api/superadmin/email-templates/sync-klaviyo', { method: 'POST' });
      const json = await res.json();
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'Failed to sync templates to Klaviyo');
      }
      setSuccess(json.message);
      fetchTemplates();
    } catch (err) {
      setError(err.message || 'Error syncing to Klaviyo');
    } finally {
      setSyncingKlaviyo(false);
    }
  };

  const fetchTemplates = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/superadmin/email-templates');
      const json = await res.json();
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'Failed to load email templates');
      }
      setTemplates(json.data || []);
    } catch (err) {
      setError(err.message || 'Error loading email templates');
    } finally {
      setLoading(false);
    }
  };

  const fetchLogs = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (logStatus !== 'all') params.append('status', logStatus);
      if (logSearch.trim()) params.append('search', logSearch.trim());
      const res = await apiRequest(`/api/superadmin/email-logs?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'Failed to load email logs');
      }
      setLogs(json.data || []);
    } catch (err) {
      setError(err.message || 'Error loading email logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'templates') {
      fetchTemplates();
    } else {
      fetchLogs();
    }
  }, [activeTab]);

  const handleTabSwitch = (tab) => {
    setActiveTab(tab);
    navigate(tab === 'logs' ? '/superadmin/email-logs' : '/superadmin/email-templates', { replace: true });
  };

  const openEditModal = (tpl) => {
    setEditingTpl(tpl);
    setEditForm({
      name: tpl.name || '',
      subject: tpl.subject || '',
      body_html: tpl.body_html || '',
      is_active: Boolean(tpl.is_active)
    });
    setShowPreview(false);
    setTestEmail('');
    setError('');
    setSuccess('');
  };

  const insertVariable = (varToken) => {
    setEditForm((prev) => ({
      ...prev,
      body_html: `${prev.body_html}\n${varToken}`
    }));
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    if (!editingTpl) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/superadmin/email-templates/${editingTpl.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm)
      });
      const json = await res.json();
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'Failed to update template');
      }
      setSuccess(`Template "${editForm.name}" updated successfully!`);
      setEditingTpl(null);
      fetchTemplates();
    } catch (err) {
      setError(err.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!editingTpl || !testEmail.trim()) {
      alert('Please enter a test email address');
      return;
    }
    setSendingTest(true);
    try {
      const res = await apiRequest(`/api/superadmin/email-templates/${editingTpl.id}/test`, {
        method: 'POST',
        body: JSON.stringify({ to: testEmail.trim() })
      });
      const json = await res.json();
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'Test email failed');
      }
      alert(json.message);
    } catch (err) {
      alert(err.message || 'Error sending test email');
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="sa-email-page">
      <div className="sa-email-header">
        <div className="sa-email-title">
          <div style={{
            width: 44, height: 44, borderRadius: 12,
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff'
          }}>
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1>Super Admin — Email System</h1>
            <p>Manage editable email templates and view delivery logs across all portals</p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sa-btn-edit"
            style={{ background: '#0f172a', padding: '0.55rem 1rem' }}
            disabled={syncingKlaviyo}
            onClick={handleSyncKlaviyo}
            title="Create or update all templates in Klaviyo"
          >
            <Send size={14} /> {syncingKlaviyo ? 'Syncing to Klaviyo...' : 'Sync All to Klaviyo'}
          </button>
          <div className="sa-tabs">
          <button
            type="button"
            className={`sa-tab-btn ${activeTab === 'templates' ? 'active' : ''}`}
            onClick={() => handleTabSwitch('templates')}
          >
            <FileText size={16} /> Email Templates
          </button>
          <button
            type="button"
            className={`sa-tab-btn ${activeTab === 'logs' ? 'active' : ''}`}
            onClick={() => handleTabSwitch('logs')}
          >
            <ListChecks size={16} /> Email Logs
          </button>
        </div>
        </div>
      </div>

      {success && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', padding: '0.75rem 1rem', borderRadius: 10, fontWeight: 600 }}>
          <CheckCircle2 size={18} /> <span>{success}</span>
        </div>
      )}
      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.75rem 1rem', borderRadius: 10, fontWeight: 600 }}>
          <AlertCircle size={18} /> <span>{error}</span>
        </div>
      )}

      {activeTab === 'templates' ? (
        loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
            <RefreshCw size={26} className="spin-anim" />
            <p>Loading Email Templates...</p>
          </div>
        ) : (
          <div className="sa-templates-grid">
            {templates.map((tpl) => (
              <div className="sa-tpl-card" key={tpl.id}>
                <div className="sa-tpl-top">
                  <div>
                    <h3 className="sa-tpl-name">{tpl.name}</h3>
                    <span className="sa-tpl-key">{tpl.template_key}</span>
                  </div>
                  <span className={`sa-badge ${tpl.is_active ? 'active' : 'inactive'}`}>
                    {tpl.is_active ? 'Active' : 'Disabled'}
                  </span>
                </div>

                <div className="sa-tpl-subject">
                  <strong>Subject:</strong> {tpl.subject}
                </div>

                <div className="sa-tpl-actions">
                  <span className={`sa-badge role-${tpl.recipient_role || 'driver'}`}>
                    To: {tpl.recipient_role}
                  </span>
                  <button
                    type="button"
                    className="sa-btn-edit"
                    onClick={() => openEditModal(tpl)}
                  >
                    <Edit3 size={14} /> Edit Template
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          <div className="sa-logs-controls">
            <input
              type="text"
              placeholder="Search recipient, subject, or template..."
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              style={{ minWidth: 260 }}
            />
            <select value={logStatus} onChange={(e) => setLogStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
            </select>
            <button type="button" className="sa-btn-edit" onClick={fetchLogs}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          <div className="sa-logs-table-wrap">
            <table className="sa-logs-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Template</th>
                  <th>Recipient</th>
                  <th>Role</th>
                  <th>Subject</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No email logs found.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{new Date(log.created_at).toLocaleString()}</td>
                      <td style={{ fontFamily: 'monospace' }}>{log.template_key || '—'}</td>
                      <td>{log.recipient_email}</td>
                      <td>{log.recipient_role || '—'}</td>
                      <td>
                        <div>{log.subject}</div>
                        {log.error_message && (
                          <small style={{ color: '#f87171' }}>{log.error_message}</small>
                        )}
                      </td>
                      <td>
                        <span className={`sa-badge ${log.status === 'sent' ? 'active' : 'inactive'}`}>
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Edit Template Modal */}
      {editingTpl && (
        <div className="sa-modal-overlay" onClick={() => setEditingTpl(null)}>
          <div className="sa-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                  Edit Template: {editingTpl.name}
                </h3>
                <span style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: '#2563eb' }}>
                  {editingTpl.template_key}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="sa-modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div className="sa-field" style={{ flex: 1 }}>
                  <label>Template Display Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    required
                  />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.85rem', marginTop: '1.2rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editForm.is_active}
                    onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                  />
                  Active (Send Emails)
                </label>
              </div>

              <div className="sa-field">
                <label>Email Subject</label>
                <input
                  type="text"
                  value={editForm.subject}
                  onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}
                  required
                />
              </div>

              {editingTpl.available_variables && (
                <div className="sa-field">
                  <label>Available Variables (Click to append to HTML Body)</label>
                  <div className="sa-vars-row">
                    {editingTpl.available_variables.split(',').map((v) => {
                      const clean = v.trim();
                      if (!clean) return null;
                      return (
                        <button
                          key={clean}
                          type="button"
                          className="sa-var-chip"
                          onClick={() => insertVariable(clean)}
                        >
                          {clean}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="sa-field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label>Email HTML Body</label>
                  <button
                    type="button"
                    onClick={() => setShowPreview((p) => !p)}
                    style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', padding: '0.25rem 0.65rem', borderRadius: 6, fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <Eye size={13} /> {showPreview ? 'Edit HTML' : 'Live Preview'}
                  </button>
                </div>

                {showPreview ? (
                  <div
                    className="sa-preview-box"
                    dangerouslySetInnerHTML={{ __html: editForm.body_html }}
                  />
                ) : (
                  <textarea
                    value={editForm.body_html}
                    onChange={(e) => setEditForm({ ...editForm, body_html: e.target.value })}
                    required
                  />
                )}
              </div>

              <div className="sa-test-row">
                <Mail size={16} color="#64748b" />
                <input
                  type="email"
                  placeholder="Enter email address to send a test..."
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                />
                <button
                  type="button"
                  className="sa-btn-edit"
                  style={{ background: '#0f172a' }}
                  disabled={sendingTest}
                  onClick={handleSendTest}
                >
                  <Send size={13} /> {sendingTest ? 'Sending...' : 'Send Test'}
                </button>
              </div>

              <div className="sa-modal-foot" style={{ padding: '0.75rem 0 0 0', background: 'transparent' }}>
                <button
                  type="button"
                  onClick={() => setEditingTpl(null)}
                  style={{ padding: '0.55rem 1rem', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button type="submit" className="sa-btn-edit" disabled={saving} style={{ padding: '0.55rem 1.25rem' }}>
                  <Save size={15} /> {saving ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SuperAdminEmailTemplates;

