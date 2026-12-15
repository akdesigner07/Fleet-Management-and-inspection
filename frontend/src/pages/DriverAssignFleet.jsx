import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft, Truck, Calendar, CheckCircle2, AlertCircle,
  Clock, FileText, Trash2, Edit2, User, ChevronRight, RefreshCw,
  Car
} from 'lucide-react';
import './DriverAssignFleet.css';

const DriverAssignFleet = () => {
  const { driver_id } = useParams();
  const navigate = useNavigate();
  const { apiRequest } = useAuth();

  const [loading, setLoading] = useState(true);
  const [driver, setDriver] = useState(null);
  const [allDrivers, setAllDrivers] = useState([]);
  const [fleets, setFleets] = useState([]);
  const [assignments, setAssignments] = useState([]);
  
  const [submitting, setSubmitting] = useState(false);
  const [editingAssignmentId, setEditingAssignmentId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Selected driver state (defaults to URL driver_id if present)
  const [selectedDriverId, setSelectedDriverId] = useState(driver_id || '');

  // Assignment Form State - ONLY 5 FIELDS as requested:
  // Select Driver, Select Fleet, Assignment Start, Assignment End, Notes
  const [form, setForm] = useState({
    fleet_id: '',
    assignment_start: '',
    assignment_end: '',
    notes: ''
  });

  // Helper to fetch assignments (supports both /api/driver-fleet and /api/drivers/assigned-fleets)
  const fetchDriverAssignments = async (dId) => {
    if (!dId) return [];
    try {
      // 1. Try /api/driver-fleet first (unshadowed route that works directly without server restart)
      let res = await apiRequest(`/api/driver-fleet?driver_id=${dId}`);
      if (!res.ok) {
        // 2. Fallback to /api/drivers/assigned-fleets
        res = await apiRequest(`/api/drivers/assigned-fleets?driver_id=${dId}`);
      }
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json) ? json : (json.data || []);
      }
    } catch (e) {
      console.error('Error fetching driver assignments:', e);
    }
    return [];
  };

  // Fetch driver info, fleets, and existing assignments
  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      // 1. Fetch Fleets
      const fleetRes = await apiRequest('/api/fleets');
      if (fleetRes.ok) {
        const fleetData = await fleetRes.json();
        setFleets(Array.isArray(fleetData) ? fleetData : (fleetData.data || []));
      }

      // 2. Fetch all drivers (for dropdown / switching)
      const driversRes = await apiRequest('/api/drivers');
      if (driversRes.ok) {
        const dData = await driversRes.json();
        const dList = Array.isArray(dData) ? dData : (dData.data || []);
        setAllDrivers(dList);
      }

      // 3. Fetch specific driver if selected
      const targetDriverId = selectedDriverId || driver_id;
      if (targetDriverId) {
        const driverRes = await apiRequest(`/api/drivers/${targetDriverId}`);
        if (driverRes.ok) {
          const dJson = await driverRes.json();
          setDriver(dJson.data?.driver || dJson.driver || dJson.data || null);
        }

        // 4. Fetch assignments for this driver
        const assignList = await fetchDriverAssignments(targetDriverId);
        setAssignments(assignList);
      }
    } catch (err) {
      console.error('Error loading fleet assign data:', err);
      setError('Failed to load fleet and driver data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (driver_id && String(driver_id) !== String(selectedDriverId)) {
      setSelectedDriverId(driver_id);
    }
  }, [driver_id]);

  useEffect(() => {
    loadData();
  }, [selectedDriverId]);

  // Handle Driver Switch
  const handleDriverChange = (newDriverId) => {
    setSelectedDriverId(newDriverId);
    if (newDriverId) {
      navigate(`/drivers/${newDriverId}/assign-fleet`, { replace: true });
    }
  };

  // Helper to format ISO to datetime-local string
  const toLocalDatetime = (isoStr) => {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '';
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch {
      return '';
    }
  };

  // Format readable date
  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '—';
    }
  };

  // Handle Form Submit (Create or Update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const currentDriverId = selectedDriverId || driver?.id;
    if (!currentDriverId) {
      setError('Please select a driver.');
      return;
    }

    if (!form.fleet_id) {
      setError('Please select a fleet vehicle.');
      return;
    }

    if (!form.assignment_start) {
      setError('Please enter Assignment Start date and time.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        driver_id: currentDriverId,
        fleet_id: form.fleet_id,
        assignment_start: form.assignment_start,
        assignment_end: form.assignment_end || null,
        notes: form.notes || ''
      };

      // Try /api/driver-fleet first (works directly on running server without restart)
      let url = editingAssignmentId
        ? `/api/driver-fleet/${editingAssignmentId}`
        : '/api/driver-fleet';
      const method = editingAssignmentId ? 'PUT' : 'POST';

      let res = await apiRequest(url, {
        method,
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        // Fallback to /api/drivers/assign-fleet
        const fbUrl = editingAssignmentId
          ? `/api/drivers/assigned-fleets/${editingAssignmentId}`
          : '/api/drivers/assign-fleet';
        res = await apiRequest(fbUrl, {
          method,
          body: JSON.stringify(payload)
        });
      }

      const data = await res.json();

      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to assign fleet.');
      }

      setSuccess(editingAssignmentId ? 'Fleet assignment updated successfully!' : 'Fleet assigned to driver successfully!');
      setEditingAssignmentId(null);
      setForm({
        fleet_id: '',
        assignment_start: '',
        assignment_end: '',
        notes: ''
      });

      // Refresh assignments
      const updatedList = await fetchDriverAssignments(currentDriverId);
      setAssignments(updatedList);
    } catch (err) {
      console.error('Assign fleet error:', err);
      setError(err.message || 'Something went wrong while saving assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  // Populate form for Edit
  const handleEdit = (assignment) => {
    setEditingAssignmentId(assignment.id);
    setForm({
      fleet_id: assignment.fleet_id || '',
      assignment_start: toLocalDatetime(assignment.assignment_start || assignment.pickup_time),
      assignment_end: toLocalDatetime(assignment.assignment_end || assignment.drop_time),
      notes: assignment.notes || ''
    });
    window.scrollTo({ top: 320, behavior: 'smooth' });
  };

  // Cancel Edit
  const handleCancelEdit = () => {
    setEditingAssignmentId(null);
    setForm({
      fleet_id: '',
      assignment_start: '',
      assignment_end: '',
      notes: ''
    });
  };

  // Delete Assignment
  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to remove this fleet assignment?')) return;
    try {
      let res = await apiRequest(`/api/driver-fleet/${id}`, {
        method: 'DELETE'
      });
      if (!res.ok) {
        res = await apiRequest(`/api/drivers/assigned-fleets/${id}`, {
          method: 'DELETE'
        });
      }
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to remove assignment.');
      }
      setSuccess('Fleet assignment removed.');
      const currentDriverId = selectedDriverId || driver?.id;
      setAssignments(prev => prev.filter(item => item.id !== id));
      if (editingAssignmentId === id) {
        handleCancelEdit();
      }
    } catch (err) {
      alert(err.message || 'Failed to delete assignment');
    }
  };

  // Find selected vehicle info
  const selectedFleet = fleets.find(f => String(f.id) === String(form.fleet_id));

  return (
    <div className="driver-assign-fleet-page animate-fade-in">
      {/* Top Header Navigation */}
      <div className="assign-fleet-header">
        <button
          type="button"
          className="btn-back-link"
          onClick={() => navigate(driver_id ? `/drivers/${driver_id}` : '/drivers')}
        >
          <ArrowLeft size={16} />
          <span>{driver ? `Back to ${driver.first_name}'s Profile` : 'Back to Drivers'}</span>
        </button>

        <div className="header-breadcrumbs">
          <Link to="/drivers">Drivers</Link>
          <ChevronRight size={14} />
          {driver ? (
            <>
              <Link to={`/drivers/${driver.id}`}>{driver.first_name} {driver.last_name}</Link>
              <ChevronRight size={14} />
            </>
          ) : null}
          <span className="current-crumb">Assign Fleet</span>
        </div>
      </div>

      {/* Title & Banner */}
      <div className="assign-fleet-title-section">
        <div className="title-icon-wrapper">
          <Truck size={28} className="title-icon" />
        </div>
        <div className="title-text-group">
          <h1>Assign Fleet</h1>
          <p>Assign a vehicle to the driver and set the assignment duration</p>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="assign-alert-banner alert-danger">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="assign-alert-banner alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {/* Main Content Layout (Form on Left / Top, History on Right / Bottom) */}
      <div className="assign-grid-layout">
        {/* Form Card */}
        <div className="assign-card form-card">
          <div className="card-header-styled">
            <div className="header-tag">
              <Car size={16} />
              <span>{editingAssignmentId ? 'Edit Fleet Assignment' : 'Assign Fleet Form'}</span>
            </div>
            {editingAssignmentId && (
              <button type="button" className="btn-cancel-edit" onClick={handleCancelEdit}>
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="assignment-styled-form">
            {/* 1. Select Driver */}
            <div className="form-group-full">
              <label htmlFor="driverSelect">
                Select Driver <span className="req">*</span>
              </label>
              <select
                id="driverSelect"
                value={selectedDriverId || ''}
                onChange={(e) => handleDriverChange(e.target.value)}
                required
              >
                <option value="">-- Choose Driver --</option>
                {allDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.first_name} {d.last_name} {d.driver_id_number ? `(${d.driver_id_number})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Select Fleet */}
            <div className="form-group-full">
              <label htmlFor="fleetSelect">
                Select Fleet <span className="req">*</span>
              </label>
              <select
                id="fleetSelect"
                value={form.fleet_id}
                onChange={(e) => setForm({ ...form, fleet_id: e.target.value })}
                required
              >
                <option value="">-- Select Fleet Vehicle --</option>
                {fleets.map((f) => {
                  const label = `Unit #${f.unit_no || f.id} — ${f.year || ''} ${f.make_name || f.make || ''} ${f.model_name || f.model || ''} (Plate: ${f.license_no || 'N/A'})`;
                  return (
                    <option key={f.id} value={f.id}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Vehicle Quick Preview Card if selected */}
            {selectedFleet && (
              <div className="vehicle-preview-box">
                <div className="preview-badge">Selected Fleet Vehicle</div>
                <div className="preview-details">
                  <div className="preview-item">
                    <span className="p-label">Unit #:</span>
                    <span className="p-val font-mono">{selectedFleet.unit_no || selectedFleet.id}</span>
                  </div>
                  <div className="preview-item">
                    <span className="p-label">Make & Model:</span>
                    <span className="p-val">{selectedFleet.year} {selectedFleet.make_name || selectedFleet.make} {selectedFleet.model_name || selectedFleet.model}</span>
                  </div>
                  <div className="preview-item">
                    <span className="p-label">License Plate:</span>
                    <span className="p-val font-mono">{selectedFleet.license_no || 'N/A'}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 3. Assignment Start & 4. Assignment End */}
            <div className="form-row-two">
              <div className="form-field">
                <label htmlFor="assignmentStart">
                  <Calendar size={14} className="field-icon" /> Assignment Start <span className="req">*</span>
                </label>
                <input
                  type="datetime-local"
                  id="assignmentStart"
                  value={form.assignment_start}
                  onChange={(e) => setForm({ ...form, assignment_start: e.target.value })}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="assignmentEnd">
                  <Calendar size={14} className="field-icon" /> Assignment End
                </label>
                <input
                  type="datetime-local"
                  id="assignmentEnd"
                  value={form.assignment_end}
                  onChange={(e) => setForm({ ...form, assignment_end: e.target.value })}
                />
              </div>
            </div>

            {/* 5. Notes */}
            <div className="form-group-full">
              <label htmlFor="assignNotes">
                <FileText size={14} className="field-icon" /> Notes
              </label>
              <textarea
                id="assignNotes"
                rows={3}
                placeholder="Add special notes or instructions for this fleet assignment..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            {/* Action Buttons */}
            <div className="form-submit-row">
              <button
                type="button"
                className="btn-form-cancel"
                onClick={() => navigate(driver_id ? `/drivers/${driver_id}` : '/drivers')}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-form-submit"
                disabled={submitting}
              >
                <Truck size={16} />
                <span>{submitting ? 'Saving...' : (editingAssignmentId ? 'Update Assignment' : 'Assign Fleet')}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Assignments History Card */}
        <div className="assign-card history-card">
          <div className="card-header-styled">
            <div className="header-tag">
              <Clock size={16} />
              <span>Assigned Fleet Records ({assignments.length})</span>
            </div>
            <button
              type="button"
              className="btn-refresh"
              onClick={loadData}
              title="Refresh Assignments"
            >
              <RefreshCw size={14} className={loading ? 'spin-slow' : ''} />
            </button>
          </div>

          <div className="assignments-table-container">
            {assignments.length === 0 ? (
              <div className="empty-history-state">
                <Truck size={36} className="empty-icon" />
                <h3>No Fleet Assigned Yet</h3>
                <p>Use the form to assign a vehicle to this driver.</p>
              </div>
            ) : (
              <table className="assignments-styled-table">
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Assignment Start</th>
                    <th>Assignment End</th>
                    <th>Notes</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((item) => (
                    <tr key={item.id} className={editingAssignmentId === item.id ? 'row-editing' : ''}>
                      <td>
                        <div className="cell-vehicle">
                          <span className="unit-badge">Unit #{item.unit_no || item.fleet_id}</span>
                          <span className="vehicle-desc">
                            {item.year || ''} {item.make_name || ''} {item.model_name || ''}
                          </span>
                          {item.license_no && (
                            <span className="vehicle-plate">Plate: {item.license_no}</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="cell-time">
                          <Clock size={12} className="loc-icon-green" />
                          <span>{formatDisplayDate(item.assignment_start || item.pickup_time)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-time">
                          <Clock size={12} className="loc-icon-red" />
                          <span>{formatDisplayDate(item.assignment_end || item.drop_time)}</span>
                        </div>
                      </td>
                      <td>
                        <span className="cell-notes" title={item.notes || ''}>
                          {item.notes || '—'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="cell-actions">
                          <button
                            type="button"
                            className="btn-action-edit"
                            title="Edit Assignment"
                            onClick={() => handleEdit(item)}
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn-action-delete"
                            title="Delete Assignment"
                            onClick={() => handleDelete(item.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DriverAssignFleet;
