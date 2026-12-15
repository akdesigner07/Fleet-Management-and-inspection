import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Route as RouteIcon, Calendar, Clock, MapPin, Navigation,
  CheckCircle2, AlertCircle, Edit3, X, Truck, Users, RefreshCw,
  Search, Filter, Check, ArrowRight, ShieldCheck, Flag, ClipboardCheck
} from 'lucide-react';
import { useDriverAuth } from '../context/DriverAuthContext';
import './DriverTrips.css';

const DriverTrips = () => {
  const { driver, driverApiRequest } = useDriverAuth();
  const navigate = useNavigate();

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  // Edit Modal State for Driver (over_time, total_time_job, off_duty_time, etc.)
  const [editingTrip, setEditingTrip] = useState(null);
  const [editForm, setEditForm] = useState({
    over_time: '',
    total_time_job: '',
    off_duty_time: '',
    drive_time: '',
    on_duty_time: '',
    notes: ''
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchTrips = async () => {
    setLoading(true);
    setActionError('');
    try {
      const res = await driverApiRequest('/api/driver-portal/trips');
      if (res.ok) {
        const result = await res.json();
        if (result.status === 'success') {
          setTrips(result.data || []);
        }
      } else {
        setActionError('Failed to load trips.');
      }
    } catch (err) {
      console.error('Error fetching driver trips:', err);
      setActionError('Error loading trips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrips();
  }, []);

  // Handle Driver Quick Status Change (Accept / Reject / Start / Complete)
  const handleUpdateStatus = async (tripId, newStatus) => {
    setActionError('');
    setActionSuccess('');
    try {
      const res = await driverApiRequest(`/api/driver-portal/trips/${tripId}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to update trip status');
      }

      let msg = 'Trip status updated!';
      if (newStatus === 'accepted') msg = 'You have accepted the trip!';
      if (newStatus === 'en_route') msg = 'Trip started! Safe driving.';
      if (newStatus === 'completed') msg = 'Trip marked as completed!';
      if (newStatus === 'cancelled') msg = 'Trip rejected / cancelled.';

      setActionSuccess(msg);
      fetchTrips();
    } catch (err) {
      setActionError(err.message || 'Error updating trip');
    }
  };

  // Open Edit Modal for driver to update over_time, total_time_job, off_duty_time
  const handleOpenEdit = (t) => {
    setEditingTrip(t);
    setEditForm({
      over_time: t.over_time || '',
      total_time_job: t.total_time_job || '',
      off_duty_time: t.off_duty_time || '',
      drive_time: t.drive_time || '',
      on_duty_time: t.on_duty_time || '',
      notes: t.notes || ''
    });
  };

  // Submit Driver Edit
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTrip) return;
    setSavingEdit(true);
    setActionError('');
    setActionSuccess('');
    try {
      const res = await driverApiRequest(`/api/driver-portal/trips/${editingTrip.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm)
      });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to update trip hours');
      }

      setActionSuccess(`Trip ${editingTrip.trip_id} hours and times updated successfully!`);
      setEditingTrip(null);
      fetchTrips();
    } catch (err) {
      setActionError(err.message || 'Failed to save trip updates.');
    } finally {
      setSavingEdit(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'scheduled':
        return <span className="d-trip-badge badge-scheduled">Scheduled</span>;
      case 'assigned':
        return <span className="d-trip-badge badge-assigned">Assigned</span>;
      case 'accepted':
        return <span className="d-trip-badge badge-accepted">Accepted</span>;
      case 'en_route':
        return <span className="d-trip-badge badge-enroute">En Route</span>;
      case 'completed':
        return <span className="d-trip-badge badge-completed">Completed</span>;
      case 'cancelled':
        return <span className="d-trip-badge badge-cancelled">Cancelled</span>;
      default:
        return <span className="d-trip-badge">{status}</span>;
    }
  };

  const filteredTrips = trips.filter(t => {
    if (filterStatus !== 'all' && t.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      const matchId = (t.trip_id || '').toLowerCase().includes(q);
      const matchPickup = (t.pickup_address || '').toLowerCase().includes(q);
      const matchDrop = (t.dropoff_address || '').toLowerCase().includes(q);
      if (!matchId && !matchPickup && !matchDrop) return false;
    }
    return true;
  });

  return (
    <div className="driver-trips-page animate-fade-in">
      {/* Top Title Banner */}
      <div className="driver-trips-header">
        <div>
          <h1 className="driver-page-heading">My Assigned Trips</h1>
          <p className="driver-page-subheading">View upcoming trips, accept or start routes, and log duty hours</p>
        </div>
        <button className="btn-refresh-driver" onClick={fetchTrips} title="Refresh">
          <RefreshCw size={15} className={loading ? 'spin-anim' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Alerts */}
      {actionSuccess && (
        <div className="d-alert d-alert-success">
          <CheckCircle2 size={16} />
          <span>{actionSuccess}</span>
          <button className="d-alert-close" onClick={() => setActionSuccess('')}>&times;</button>
        </div>
      )}
      {actionError && (
        <div className="d-alert d-alert-danger">
          <AlertCircle size={16} />
          <span>{actionError}</span>
          <button className="d-alert-close" onClick={() => setActionError('')}>&times;</button>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="driver-trips-controls">
        <div className="d-search-box">
          <Search size={15} className="d-search-icon" />
          <input
            type="text"
            placeholder="Search by Trip ID, Pickup or Dropoff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="d-filter-tabs">
          <button
            className={`d-tab-btn ${filterStatus === 'all' ? 'active' : ''}`}
            onClick={() => setFilterStatus('all')}
          >
            All ({trips.length})
          </button>
          <button
            className={`d-tab-btn ${filterStatus === 'assigned' ? 'active' : ''}`}
            onClick={() => setFilterStatus('assigned')}
          >
            New Assigned ({trips.filter(t => t.status === 'assigned').length})
          </button>
          <button
            className={`d-tab-btn ${filterStatus === 'accepted' ? 'active' : ''}`}
            onClick={() => setFilterStatus('accepted')}
          >
            Accepted ({trips.filter(t => t.status === 'accepted').length})
          </button>
          <button
            className={`d-tab-btn ${filterStatus === 'en_route' ? 'active' : ''}`}
            onClick={() => setFilterStatus('en_route')}
          >
            En Route ({trips.filter(t => t.status === 'en_route').length})
          </button>
          <button
            className={`d-tab-btn ${filterStatus === 'completed' ? 'active' : ''}`}
            onClick={() => setFilterStatus('completed')}
          >
            Completed ({trips.filter(t => t.status === 'completed').length})
          </button>
        </div>
      </div>

      {/* Trips Content */}
      {loading ? (
        <div className="d-trips-loading">
          <RefreshCw size={28} className="spin-anim text-blue" />
          <p>Loading your assigned trips...</p>
        </div>
      ) : filteredTrips.length === 0 ? (
        <div className="d-trips-empty">
          <RouteIcon size={44} className="d-empty-icon" />
          <h3>No Trips Found</h3>
          <p>You have no trips in this category right now.</p>
        </div>
      ) : (
        <div className="d-trips-grid">
          {filteredTrips.map(t => (
            <div key={t.id} className={`d-trip-card ${t.status === 'en_route' ? 'card-enroute' : ''}`}>
              {/* Card Header */}
              <div className="d-trip-card-header">
                <div className="d-trip-header-left">
                  <span className="d-badge-code">{t.trip_id}</span>
                  <span className="d-trip-type">{t.trip_type || 'One Way'}</span>
                </div>
                <div className="d-trip-header-right">
                  {getStatusBadge(t.status)}
                </div>
              </div>

              {/* Vehicle & Date Row */}
              <div className="d-trip-meta-row">
                <div className="meta-box">
                  <Truck size={14} className="text-blue" />
                  <span>
                    <strong>Unit #{t.unit_no || 'TBD'}</strong> {t.year || ''} {t.make_name || ''}
                  </span>
                </div>
                <div className="meta-box">
                  <Calendar size={14} className="text-muted" />
                  <span>{t.scheduled_date ? t.scheduled_date.split('T')[0] : 'Today'}</span>
                </div>
                <div className="meta-box">
                  <Clock size={14} className="text-muted" />
                  <span>{t.start_time || '9:00 AM'} {t.end_time ? `– ${t.end_time}` : ''}</span>
                </div>
                {t.passenger_capacity && (
                  <div className="meta-box">
                    <Users size={14} className="text-muted" />
                    <span>{t.passenger_capacity} Passengers</span>
                  </div>
                )}
              </div>

              {/* Route Section */}
              <div className="d-trip-route-section">
                <div className="route-point">
                  <div className="point-icon pickup-dot">
                    <MapPin size={14} />
                  </div>
                  <div className="point-text">
                    <span className="point-label">PICKUP</span>
                    <span className="point-address">{t.pickup_address}</span>
                  </div>
                </div>

                <div className="route-line" />

                <div className="route-point">
                  <div className="point-icon drop-dot">
                    <Navigation size={14} />
                  </div>
                  <div className="point-text">
                    <span className="point-label">DESTINATION</span>
                    <span className="point-address">{t.dropoff_address}</span>
                  </div>
                </div>
              </div>

              {/* Hours & Times Summary (Duty / Overtime) */}
              <div className="d-trip-hours-strip">
                <div className="hour-item">
                  <span className="h-label">Total Time:</span>
                  <span className="h-val">{t.total_time_job || '—'}</span>
                </div>
                <div className="hour-item">
                  <span className="h-label">Drive Time:</span>
                  <span className="h-val">{t.drive_time || '—'}</span>
                </div>
                <div className="hour-item">
                  <span className="h-label">On Duty:</span>
                  <span className="h-val">{t.on_duty_time || '—'}</span>
                </div>
                <div className="hour-item">
                  <span className="h-label">Off Duty:</span>
                  <span className="h-val">{t.off_duty_time || '0'}</span>
                </div>
                <div className="hour-item">
                  <span className="h-label">Over Time:</span>
                  <span className={`h-val ${t.over_time && t.over_time !== '0' ? 'text-amber font-bold' : ''}`}>
                    {t.over_time || '0'}
                  </span>
                </div>
              </div>

              {/* Notes if any */}
              {t.notes && (
                <div className="d-trip-notes">
                  <strong>Notes:</strong> {t.notes}
                </div>
              )}

              {/* Card Footer Actions */}
              <div className="d-trip-actions-row">
                {/* 1. Status: Assigned -> Driver can Accept or Reject */}
                {t.status === 'assigned' && (
                  <div className="d-flow-buttons">
                    <button
                      type="button"
                      className="btn-d-accept"
                      onClick={() => handleUpdateStatus(t.id, 'accepted')}
                    >
                      <Check size={14} /> Accept Trip
                    </button>
                    <button
                      type="button"
                      className="btn-d-reject"
                      onClick={() => handleUpdateStatus(t.id, 'cancelled')}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}

                {/* 2. Status: Accepted -> Open Pre-Trip Inspection & Start */}
                {t.status === 'accepted' && (
                  <button
                    type="button"
                    className="btn-d-start"
                    onClick={() => navigate(`/driver/trips/${t.id}/inspection`)}
                  >
                    <ClipboardCheck size={15} /> Pre-Trip Inspection &amp; Start
                  </button>
                )}

                {/* 3. Status: En Route -> Open Trip Log & Post-Trip Inspection */}
                {t.status === 'en_route' && (
                  <button
                    type="button"
                    className="btn-d-complete"
                    onClick={() => navigate(`/driver/trips/${t.id}/inspection`)}
                  >
                    <ClipboardCheck size={15} /> Trip Log &amp; Post-Trip
                  </button>
                )}

                {/* 4. Status: Completed -> View Inspection & Log */}
                {t.status === 'completed' && (
                  <button
                    type="button"
                    className="btn-d-complete"
                    style={{ background: '#0F172A' }}
                    onClick={() => navigate(`/driver/trips/${t.id}/inspection`)}
                  >
                    <ClipboardCheck size={15} /> View Inspection &amp; Log
                  </button>
                )}

                {/* Driver can Edit Hours & Times */}
                <button
                  type="button"
                  className="btn-d-edit-hours"
                  onClick={() => handleOpenEdit(t)}
                  title="Edit Over Time, Total Time, Off Duty Time"
                >
                  <Edit3 size={14} />
                  <span>Edit Duty Hours</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* DRIVER EDIT TRIP HOURS MODAL */}
      {editingTrip && (
        <div className="d-modal-overlay">
          <div className="d-modal-card">
            <div className="d-modal-header">
              <div>
                <h3 className="d-modal-title">Update Trip Duty Hours & Times</h3>
                <p className="d-modal-sub">Trip ID: <strong>{editingTrip.trip_id}</strong></p>
              </div>
              <button className="btn-close-d-modal" onClick={() => setEditingTrip(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="d-modal-form">
              <div className="d-form-grid">
                {/* Over Time */}
                <div className="d-form-group">
                  <label htmlFor="overTime">Over Time</label>
                  <input
                    type="text"
                    id="overTime"
                    placeholder="e.g. 1h 30m or 45 mins"
                    value={editForm.over_time}
                    onChange={(e) => setEditForm({ ...editForm, over_time: e.target.value })}
                  />
                  <span className="field-hint">Extra / overtime worked on this trip</span>
                </div>

                {/* Total Time Job */}
                <div className="d-form-group">
                  <label htmlFor="totalJobTime">Total Time Job</label>
                  <input
                    type="text"
                    id="totalJobTime"
                    placeholder="e.g. 4h 15m"
                    value={editForm.total_time_job}
                    onChange={(e) => setEditForm({ ...editForm, total_time_job: e.target.value })}
                  />
                  <span className="field-hint">Total elapsed hours for this assignment</span>
                </div>

                {/* Off Duty Time */}
                <div className="d-form-group">
                  <label htmlFor="offDutyTime">Off Duty Time</label>
                  <input
                    type="text"
                    id="offDutyTime"
                    placeholder="e.g. 30m or 1h"
                    value={editForm.off_duty_time}
                    onChange={(e) => setEditForm({ ...editForm, off_duty_time: e.target.value })}
                  />
                  <span className="field-hint">Off-duty / break hours logged</span>
                </div>

                {/* Drive Time */}
                <div className="d-form-group">
                  <label htmlFor="driveTime">Drive Time</label>
                  <input
                    type="text"
                    id="driveTime"
                    placeholder="e.g. 3h 0m"
                    value={editForm.drive_time}
                    onChange={(e) => setEditForm({ ...editForm, drive_time: e.target.value })}
                  />
                </div>

                {/* On Duty Time */}
                <div className="d-form-group">
                  <label htmlFor="onDutyTime">On Duty Time</label>
                  <input
                    type="text"
                    id="onDutyTime"
                    placeholder="e.g. 3h 45m"
                    value={editForm.on_duty_time}
                    onChange={(e) => setEditForm({ ...editForm, on_duty_time: e.target.value })}
                  />
                </div>

                {/* Driver Notes */}
                <div className="d-form-group span-full">
                  <label htmlFor="driverNotes">Driver Trip Notes</label>
                  <textarea
                    id="driverNotes"
                    rows={2}
                    placeholder="Traffic delays, toll receipts, client delays..."
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="d-modal-footer">
                <button
                  type="button"
                  className="btn-cancel-d"
                  onClick={() => setEditingTrip(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-save-d"
                  disabled={savingEdit}
                >
                  {savingEdit ? 'Saving...' : 'Save Updates'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DriverTrips;
