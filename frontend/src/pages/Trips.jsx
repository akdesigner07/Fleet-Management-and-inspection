import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Route as RouteIcon, Plus, Calendar, Clock, MapPin, Navigation,
  User, Truck, CheckCircle2, AlertCircle, RefreshCw, Edit2, Trash2,
  ChevronRight, Filter, Search, ArrowRight, ExternalLink, ClipboardCheck, X, Gauge
} from 'lucide-react';
import { getApiBaseUrl } from '../config/apiConfig';
import './Trips.css';

const OWNER_INSPECTION_ITEMS = [
  { key: 'instruments_gauges', label: 'Instruments & Gauges' },
  { key: 'battery', label: 'Battery' },
  { key: 'lights', label: 'Lights' },
  { key: 'brakes_accessories', label: 'Brakes & Accessories' },
  { key: 'mirrors', label: 'Mirrors' },
  { key: 'defroster_heat', label: 'Defroster & Heat' },
  { key: 'safety_equipment', label: 'Safety (Belts, Exits, Equip.)' },
  { key: 'engine_oil_level', label: 'Engine & Trans. Oil Level' },
  { key: 'starter_steering', label: 'Starter & Steering' },
  { key: 'exhaust', label: 'Exhaust' },
  { key: 'wheels_tires', label: 'Wheels (Tires, Lug Nuts)' },
  { key: 'horn', label: 'Horn' },
  { key: 'windshield_windows', label: 'Windshield & Windows' },
  { key: 'front_axle', label: 'Front Axle' }
];

const Trips = () => {
  const navigate = useNavigate();
  const { apiRequest, activeOwnerId } = useAuth();

  const [trips, setTrips] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [fleets, setFleets] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState('all');
  const [driverFilter, setDriverFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Owner View Inspection Modal State
  const [inspectionModal, setInspectionModal] = useState(null); // { trip, inspection }
  const [loadingInspection, setLoadingInspection] = useState(false);

  const handleViewInspection = async (tripId) => {
    setLoadingInspection(true);
    try {
      const res = await apiRequest(`/api/trips/${tripId}/inspection`);
      const json = await res.json();
      if (!res.ok || json.status !== 'success') {
        throw new Error(json.message || 'Failed to load inspection');
      }
      setInspectionModal(json.data);
    } catch (err) {
      alert(err.message || 'Error loading trip inspection');
    } finally {
      setLoadingInspection(false);
    }
  };

  // Fetch trips, drivers, fleets
  const fetchData = async () => {
    if (!activeOwnerId) return;
    setLoading(true);
    setError('');
    try {
      const [tripsRes, driversRes, fleetsRes] = await Promise.all([
        apiRequest('/api/trips'),
        apiRequest('/api/drivers'),
        apiRequest('/api/fleets')
      ]);

      if (tripsRes.ok) {
        const tJson = await tripsRes.json();
        setTrips(tJson.data || []);
      } else {
        setError('Failed to fetch trips.');
      }

      if (driversRes.ok) {
        const dJson = await driversRes.json();
        setDrivers(Array.isArray(dJson) ? dJson : (dJson.data || []));
      }
      if (fleetsRes.ok) {
        const fJson = await fleetsRes.json();
        setFleets(Array.isArray(fJson) ? fJson : (fJson.data || []));
      }
    } catch (err) {
      console.error('Error fetching trips data:', err);
      setError('Failed to load trips data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeOwnerId]);

  // Delete Trip
  const handleDelete = async (id, tripCode) => {
    if (!window.confirm(`Are you sure you want to delete trip "${tripCode || id}"?`)) return;
    try {
      const res = await apiRequest(`/api/trips/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to delete trip.');
      }
      setSuccess('Trip deleted successfully.');
      setTrips((prev) => prev.filter((t) => t.id !== id));
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      alert(err.message || 'Failed to delete trip');
    }
  };

  // Filtered trips list
  const filteredTrips = trips.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (driverFilter !== 'all' && String(t.driver_id) !== String(driverFilter)) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchId = (t.trip_id || '').toLowerCase().includes(q);
      const matchPickup = (t.pickup_address || '').toLowerCase().includes(q);
      const matchDrop = (t.dropoff_address || '').toLowerCase().includes(q);
      const matchDriver = `${t.first_name || ''} ${t.last_name || ''}`.toLowerCase().includes(q);
      const matchVehicle = `${t.unit_no || ''} ${t.make_name || ''} ${t.model_name || ''}`.toLowerCase().includes(q);
      if (!matchId && !matchPickup && !matchDrop && !matchDriver && !matchVehicle) return false;
    }
    return true;
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'scheduled':
        return <span className="trip-status-pill status-scheduled">Scheduled</span>;
      case 'assigned':
        return <span className="trip-status-pill status-assigned">Assigned</span>;
      case 'accepted':
        return <span className="trip-status-pill status-accepted">Accepted</span>;
      case 'en_route':
        return <span className="trip-status-pill status-enroute">En Route</span>;
      case 'completed':
        return <span className="trip-status-pill status-completed">Completed</span>;
      case 'cancelled':
        return <span className="trip-status-pill status-cancelled">Cancelled</span>;
      default:
        return <span className="trip-status-pill status-scheduled">{status || 'Scheduled'}</span>;
    }
  };

  return (
    <div className="trips-container">
      {/* Top Header */}
      <div className="trips-header">
        <div>
          <div className="trips-breadcrumb">
            <span>Operations</span>
            <ChevronRight size={14} />
            <span className="current">Trips & Dispatch Management</span>
          </div>
          <h1 className="trips-title">Trip Management</h1>
          <p className="trips-subtitle">Create, assign, schedule, and track trips with live driver status flow</p>
        </div>
        <div className="header-actions-group">
          {/* Navigate directly to dedicated page - NO POPUP */}
          <Link to="/trips/create" className="btn-create-trip">
            <Plus size={16} />
            <span>Create Trip</span>
          </Link>
        </div>
      </div>

      {/* Alerts */}
      {success && (
        <div className="trip-alert-banner alert-success">
          <CheckCircle2 size={16} />
          <span>{success}</span>
          <button className="alert-close" onClick={() => setSuccess('')}>&times;</button>
        </div>
      )}
      {error && (
        <div className="trip-alert-banner alert-danger">
          <AlertCircle size={16} />
          <span>{error}</span>
          <button className="alert-close" onClick={() => setError('')}>&times;</button>
        </div>
      )}

      {/* Status KPI summary cards */}
      <div className="trip-kpi-row">
        <div className="kpi-card">
          <div className="kpi-count">{trips.length}</div>
          <div className="kpi-label">Total Trips</div>
        </div>
        <div className="kpi-card kpi-scheduled">
          <div className="kpi-count">{trips.filter((t) => t.status === 'scheduled').length}</div>
          <div className="kpi-label">Scheduled</div>
        </div>
        <div className="kpi-card kpi-assigned">
          <div className="kpi-count">{trips.filter((t) => t.status === 'assigned').length}</div>
          <div className="kpi-label">Assigned</div>
        </div>
        <div className="kpi-card kpi-accepted">
          <div className="kpi-count">{trips.filter((t) => t.status === 'accepted').length}</div>
          <div className="kpi-label">Accepted</div>
        </div>
        <div className="kpi-card kpi-enroute">
          <div className="kpi-count">{trips.filter((t) => t.status === 'en_route').length}</div>
          <div className="kpi-label">En Route</div>
        </div>
        <div className="kpi-card kpi-completed">
          <div className="kpi-count">{trips.filter((t) => t.status === 'completed').length}</div>
          <div className="kpi-label">Completed</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="trips-toolbar">
        <div className="search-box">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search by Trip ID, Chauffeur, Pickup or Dropoff..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="toolbar-selects">
          <div className="select-wrapper">
            <Filter size={14} />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="assigned">Assigned</option>
              <option value="accepted">Accepted</option>
              <option value="en_route">En Route</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="select-wrapper">
            <User size={14} />
            <select value={driverFilter} onChange={(e) => setDriverFilter(e.target.value)}>
              <option value="all">All Drivers</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.first_name} {d.last_name}
                </option>
              ))}
            </select>
          </div>

          <button className="btn-refresh-toolbar" onClick={fetchData} title="Refresh">
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
          </button>
        </div>
      </div>

      {/* Trips Table Card */}
      <div className="trips-card">
        {loading ? (
          <div className="trips-loading-state">
            <RefreshCw size={24} className="spin-icon text-blue" />
            <p>Loading trips data...</p>
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="trips-empty-state">
            <RouteIcon size={44} className="empty-icon" />
            <h3>No trips found</h3>
            <p>
              {searchTerm || statusFilter !== 'all' || driverFilter !== 'all'
                ? 'Try adjusting your filters or search query.'
                : 'Get started by creating your first scheduled trip assignment.'}
            </p>
            <Link to="/trips/create" className="btn-create-trip-outline">
              <Plus size={16} /> Create New Trip
            </Link>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="trips-table">
              <thead>
                <tr>
                  <th>Trip ID & Type</th>
                  <th>Chauffeur / Driver</th>
                  <th>Fleet Vehicle</th>
                  <th>Schedule & Timings</th>
                  <th>Pickup & Destination Route</th>
                  <th>Status Flow</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTrips.map((t) => (
                  <tr key={t.id} className="trip-row">
                    {/* Trip ID & Type */}
                    <td>
                      <div className="trip-id-block">
                        <span className="trip-id-code">{t.trip_id}</span>
                        <span className="trip-type-tag">{t.trip_type || 'One Way'}</span>
                        {t.passenger_capacity && (
                          <span className="trip-cap-tag">{t.passenger_capacity} Passengers</span>
                        )}
                      </div>
                    </td>

                    {/* Driver */}
                    <td>
                      {t.first_name ? (
                        <div className="driver-info-cell">
                          <span className="driver-name-text">
                            {t.first_name} {t.last_name}
                          </span>
                          {t.driver_id_number && (
                            <span className="driver-badge">ID: #{t.driver_id_number}</span>
                          )}
                          {t.driver_phone && (
                            <span className="driver-phone-sub">{t.driver_phone}</span>
                          )}
                        </div>
                      ) : (
                        <span className="unassigned-badge">Unassigned</span>
                      )}
                    </td>

                    {/* Fleet Vehicle */}
                    <td>
                      {t.unit_no ? (
                        <div className="fleet-info-cell">
                          <span className="fleet-unit-text">Unit #{t.unit_no}</span>
                          <span className="fleet-model-text">
                            {t.year ? `${t.year} ` : ''}
                            {t.make_name || ''} {t.model_name || ''}
                          </span>
                          {t.license_no && (
                            <span className="fleet-plate-badge">{t.license_no}</span>
                          )}
                        </div>
                      ) : (
                        <span className="unassigned-badge">No Vehicle</span>
                      )}
                    </td>

                    {/* Schedule & Timings */}
                    <td>
                      <div className="schedule-info-cell">
                        <div className="sched-date-row">
                          <Calendar size={13} />
                          <span>
                            {t.scheduled_date
                              ? new Date(t.scheduled_date).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
                                })
                              : 'TBD'}
                          </span>
                        </div>
                        {(t.start_time || t.end_time) && (
                          <div className="sched-time-row">
                            <Clock size={13} />
                            <span>{t.start_time || 'TBD'} - {t.end_time || 'TBD'}</span>
                          </div>
                        )}
                        {t.total_time_job && (
                          <span className="duty-time-pill">Job: {t.total_time_job}</span>
                        )}
                      </div>
                    </td>

                    {/* Routing */}
                    <td>
                      <div className="route-info-cell">
                        <div className="route-point pickup">
                          <MapPin size={13} className="loc-dot green" />
                          <span className="address-text" title={t.pickup_address}>
                            {t.pickup_address || 'Pickup not specified'}
                          </span>
                        </div>
                        <div className="route-connector-line"></div>
                        <div className="route-point dropoff">
                          <Navigation size={13} className="loc-dot blue" />
                          <span className="address-text" title={t.dropoff_address}>
                            {t.dropoff_address || 'Dropoff not specified'}
                          </span>
                        </div>
                        {t.pickup_address && t.dropoff_address && (
                          <a
                            href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(t.pickup_address)}&destination=${encodeURIComponent(t.dropoff_address)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="maps-view-link"
                          >
                            <ExternalLink size={11} /> Open Route
                          </a>
                        )}
                      </div>
                    </td>

                    {/* Status */}
                    <td>
                      <div className="status-cell" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'flex-start' }}>
                        {getStatusBadge(t.status)}
                        <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '9999px',
                            background: t.pre_trip_completed ? '#DCFCE7' : '#F1F5F9',
                            color: t.pre_trip_completed ? '#15803D' : '#64748B',
                            border: `1px solid ${t.pre_trip_completed ? '#BBF7D0' : '#E2E8F0'}`
                          }}>
                            Pre {t.pre_trip_completed ? '✓' : '—'}
                          </span>
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: '9999px',
                            background: t.post_trip_completed ? '#DCFCE7' : '#F1F5F9',
                            color: t.post_trip_completed ? '#15803D' : '#64748B',
                            border: `1px solid ${t.post_trip_completed ? '#BBF7D0' : '#E2E8F0'}`
                          }}>
                            Post {t.post_trip_completed ? '✓' : '—'}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Actions - Dedicated Page Links */}
                    <td style={{ textAlign: 'right' }}>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="btn-tbl-action"
                          style={{ background: '#EFF6FF', color: '#2563EB', border: '1px solid #BFDBFE' }}
                          onClick={() => handleViewInspection(t.id)}
                          title="View Pre-Trip & Post-Trip Inspection"
                          disabled={loadingInspection}
                        >
                          <ClipboardCheck size={14} />
                        </button>
                        <Link
                          to={`/trips/edit/${t.id}`}
                          className="btn-tbl-action edit"
                          title="Edit Trip Details"
                        >
                          <Edit2 size={14} />
                        </Link>
                        <button
                          type="button"
                          className="btn-tbl-action delete"
                          onClick={() => handleDelete(t.id, t.trip_id)}
                          title="Delete Trip"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Owner View Pre-Trip & Post-Trip Inspection Modal */}
      {inspectionModal && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', zIndex: 1200, padding: '1rem'
          }}
          onClick={() => setInspectionModal(null)}
        >
          <div
            style={{
              background: '#FFFFFF', borderRadius: '16px', width: '100%', maxWidth: '880px',
              maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 30px rgba(0,0,0,0.2)',
              border: '1px solid #E2E8F0'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '1.1rem 1.4rem', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC',
              position: 'sticky', top: 0, zIndex: 10
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0F172A' }}>
                  Driver Log &amp; Vehicle Inspection — {inspectionModal.trip?.trip_id}
                </h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748B' }}>
                  Driver: {inspectionModal.trip?.first_name} {inspectionModal.trip?.last_name} • Vehicle: Unit #{inspectionModal.trip?.unit_no || 'N/A'} {inspectionModal.trip?.make_name || ''} {inspectionModal.trip?.model_name || ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectionModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {!inspectionModal.inspection ? (
                <div style={{ padding: '2.5rem', textAlign: 'center', background: '#F8FAFC', borderRadius: '12px', border: '1px dashed #CBD5E1' }}>
                  <ClipboardCheck size={34} color="#94A3B8" style={{ marginBottom: '0.5rem' }} />
                  <h4 style={{ margin: '0 0 0.25rem 0', color: '#334155' }}>No Inspection Submitted Yet</h4>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748B' }}>
                    The driver has not started or saved any Pre-Trip / Post-Trip inspection for this trip yet.
                  </p>
                </div>
              ) : (
                <>
                  {/* Odometer, Timings & Duty Hours */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                    <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', display: 'block' }}>Beginning Odometer</span>
                      <strong style={{ fontSize: '0.95rem', color: '#0F172A' }}>{inspectionModal.inspection.beginning_odometer || '—'}</strong>
                    </div>
                    <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', display: 'block' }}>End Odometer</span>
                      <strong style={{ fontSize: '0.95rem', color: '#0F172A' }}>{inspectionModal.inspection.end_odometer || '—'}</strong>
                    </div>
                    <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', display: 'block' }}>Garage Out / In</span>
                      <strong style={{ fontSize: '0.85rem', color: '#0F172A' }}>
                        {inspectionModal.inspection.garage_out_time || '—'} / {inspectionModal.inspection.garage_in_time || '—'}
                      </strong>
                    </div>
                    <div style={{ background: '#F8FAFC', padding: '0.75rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', display: 'block' }}>Pick-up / Actual Drop-off</span>
                      <strong style={{ fontSize: '0.85rem', color: '#0F172A' }}>
                        {inspectionModal.inspection.customer_pickup_time || '—'} / {inspectionModal.inspection.actual_dropoff_time || '—'}
                      </strong>
                    </div>
                    <div style={{ background: '#EFF6FF', padding: '0.75rem', borderRadius: '10px', border: '1px solid #BFDBFE' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#1D4ED8', display: 'block' }}>On-Duty / Driving / Off-Duty</span>
                      <strong style={{ fontSize: '0.85rem', color: '#1E3A8A' }}>
                        {inspectionModal.trip?.on_duty_time || '—'} / {inspectionModal.trip?.drive_time || '—'} / {inspectionModal.trip?.off_duty_time || '—'}
                      </strong>
                    </div>
                  </div>

                  {/* 14-Item Checklist Table */}
                  <div style={{ border: '1px solid #E2E8F0', borderRadius: '10px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.825rem' }}>
                      <thead>
                        <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                          <th style={{ padding: '0.6rem 0.75rem', textAlign: 'left', color: '#475569' }}>#</th>
                          <th style={{ padding: '0.6rem 0.75rem', textAlign: 'left', color: '#475569' }}>Inspection Item</th>
                          <th style={{ padding: '0.6rem 0.75rem', textAlign: 'center', color: '#475569' }}>Pre-Trip</th>
                          <th style={{ padding: '0.6rem 0.75rem', textAlign: 'center', color: '#475569' }}>Post-Trip</th>
                        </tr>
                      </thead>
                      <tbody>
                        {OWNER_INSPECTION_ITEMS.map((item, idx) => {
                          const pre = inspectionModal.inspection.pre_trip_checklist?.[item.key];
                          const post = inspectionModal.inspection.post_trip_checklist?.[item.key];
                          const renderPill = (val) => {
                            if (val === 'ok') return <span style={{ background: '#DCFCE7', color: '#15803D', padding: '0.15rem 0.55rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.75rem' }}>OK</span>;
                            if (val === 'def') return <span style={{ background: '#FEE2E2', color: '#DC2626', padding: '0.15rem 0.55rem', borderRadius: '6px', fontWeight: 700, fontSize: '0.75rem' }}>Def</span>;
                            return <span style={{ color: '#94A3B8' }}>—</span>;
                          };
                          return (
                            <tr key={item.key} style={{ borderBottom: '1px solid #F1F5F9' }}>
                              <td style={{ padding: '0.5rem 0.75rem', color: '#64748B', fontWeight: 600 }}>{idx + 1}</td>
                              <td style={{ padding: '0.5rem 0.75rem', fontWeight: 600, color: '#0F172A' }}>{item.label}</td>
                              <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>{renderPill(pre)}</td>
                              <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>{renderPill(post)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Notes & Photos */}
                  {(inspectionModal.inspection.pre_trip_notes || inspectionModal.inspection.post_trip_notes) && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                      <div style={{ background: '#F8FAFC', padding: '0.85rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                        <strong style={{ fontSize: '0.775rem', color: '#334155', display: 'block', marginBottom: '0.25rem' }}>Pre-Trip Notes / Defects</strong>
                        <p style={{ margin: 0, fontSize: '0.825rem', color: '#0F172A' }}>{inspectionModal.inspection.pre_trip_notes || 'No notes'}</p>
                      </div>
                      <div style={{ background: '#F8FAFC', padding: '0.85rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                        <strong style={{ fontSize: '0.775rem', color: '#334155', display: 'block', marginBottom: '0.25rem' }}>Post-Trip Notes / Defects</strong>
                        <p style={{ margin: 0, fontSize: '0.825rem', color: '#0F172A' }}>{inspectionModal.inspection.post_trip_notes || 'No notes'}</p>
                      </div>
                    </div>
                  )}

                  {((inspectionModal.inspection.pre_trip_photos?.length > 0) || (inspectionModal.inspection.post_trip_photos?.length > 0)) && (
                    <div>
                      <strong style={{ fontSize: '0.8rem', color: '#334155', display: 'block', marginBottom: '0.5rem' }}>Inspection Photos</strong>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                        {[...(inspectionModal.inspection.pre_trip_photos || []), ...(inspectionModal.inspection.post_trip_photos || [])].map((url, idx) => {
                          const fullUrl = url.startsWith('http') ? url : `${getApiBaseUrl()}${url}`;
                          return (
                            <a key={idx} href={fullUrl} target="_blank" rel="noopener noreferrer">
                              <img src={fullUrl} alt={`Inspection ${idx + 1}`} style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #CBD5E1' }} />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Trips;
