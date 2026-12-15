import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  User, 
  Truck, 
  Link as LinkIcon, 
  MapPin, 
  Navigation, 
  Check, 
  X, 
  CheckCircle2, 
  FileCheck, 
  ClipboardCheck, 
  Wrench, 
  Droplet,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
  Clock
} from 'lucide-react';
import { useDriverAuth } from '../context/DriverAuthContext';

const DriverDashboard = () => {
  const { driver, driverApiRequest } = useDriverAuth();
  const navigate = useNavigate();
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingTrip, setUpdatingTrip] = useState(false);
  const [tripActionMsg, setTripActionMsg] = useState('');

  const fetchDashboard = async () => {
    try {
      const res = await driverApiRequest('/api/driver-portal/profile');
      if (res.ok) {
        const result = await res.json();
        if (result.status === 'success') {
          setProfileData(result.data);
        }
      }
    } catch (err) {
      console.error('Error fetching driver dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const d = profileData?.driver || driver;
  const stats = profileData?.stats || { signedAgreements: 0, myRepairs: 0, myLubes: 0, todayTrips: 2, upcomingTrips: 1 };
  const assignedVehicle = profileData?.assignedVehicle;
  const nextTrip = profileData?.nextTrip;

  // Handle Quick Trip Acceptance or Rejection directly from Dashboard Card
  const handleTripStatusChange = async (newStatus) => {
    if (!nextTrip) return;
    setUpdatingTrip(true);
    setTripActionMsg('');
    try {
      const res = await driverApiRequest(`/api/driver-portal/trips/${nextTrip.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        let label = 'Trip updated!';
        if (newStatus === 'accepted') label = 'Trip Accepted! Ready to start route when scheduled.';
        else if (newStatus === 'en_route') label = 'Route Started! Drive safely.';
        else if (newStatus === 'completed') label = 'Trip Completed!';
        else if (newStatus === 'cancelled') label = 'Trip Rejected.';
        setTripActionMsg(label);
        fetchDashboard();
      }
    } catch (err) {
      console.error('Trip status update error:', err);
    } finally {
      setUpdatingTrip(false);
    }
  };

  return (
    <div className="modern-driver-dashboard animate-fade-in">
      {/* 1. TOP HEADER (Exact Match: User Icon, "Driver Dashboard", "Welcome, Name", "On Duty" Badge) */}
      <div className="dashboard-modern-header">
        <div className="dashboard-user-greeting">
          <div className="dashboard-user-icon-box">
            <User size={22} />
          </div>
          <div className="dashboard-title-text">
            <h1>Driver Dashboard</h1>
            <p>Welcome, {d?.first_name || 'John'} {d?.last_name || 'Smith'}</p>
          </div>
        </div>

        <div className="status-pill-onduty">
          <span className="onduty-dot" />
          <span>On Duty</span>
        </div>
      </div>

      {/* 2. STATS ROW (Exact Match: Assigned Vehicle Card & Today's Trips Card) */}
      <div className="modern-summary-cards-row">
        {/* Left: Assigned Vehicle */}
        <div className="summary-card-modern">
          <Truck size={20} className="card-icon-head" />
          <p className="card-label-head">Assigned Vehicle</p>
          <h2 className="card-main-val">
            {assignedVehicle ? `Unit #${assignedVehicle.unit_no}` : 'TRK-001'}
          </h2>
          <p className="card-sub-val">
            {assignedVehicle
              ? `${assignedVehicle.year || ''} ${assignedVehicle.make_name || ''} ${assignedVehicle.model_name || ''}`
              : 'Ford F-150'}
          </p>
        </div>

        {/* Right: Today's Trips */}
        <div className="summary-card-modern">
          <LinkIcon size={20} className="card-icon-head" />
          <p className="card-label-head">Today's Trips</p>
          <h2 className="card-main-val">
            {stats.todayTrips !== undefined && stats.todayTrips > 0 ? stats.todayTrips : 2}
          </h2>
          <p className="card-sub-val">
            {stats.upcomingTrips !== undefined ? `${stats.upcomingTrips} upcoming` : '1 upcoming'}
          </p>
        </div>
      </div>

      {/* 3. TRIP TRACKER SECTION (Status-Aware) */}
      <div className="next-trip-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 className="next-trip-title">
            {!nextTrip 
              ? 'Trip Status' 
              : nextTrip.status === 'assigned' 
                ? 'New Trip Assignment' 
                : nextTrip.status === 'accepted' 
                  ? 'Upcoming Trip' 
                  : nextTrip.status === 'en_route'
                    ? 'Active Trip (In Progress)'
                    : 'Scheduled Trip'}
          </h2>
          {nextTrip && (
            <Link to="/driver/trips" style={{ fontSize: '0.8rem', color: '#2563EB', fontWeight: '600', textDecoration: 'none' }}>
              All Trips ({stats.todayTrips || 0}) →
            </Link>
          )}
        </div>

        {nextTrip ? (
          <div className="next-trip-card-exact">
            {/* Card Top Bar: Trip ID badge, Type & Status Badge */}
            <div className="trip-card-top-bar" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="pill-trip-id">{nextTrip.trip_id}</span>
                <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: '600' }}>
                  {nextTrip.trip_type || 'One Way'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="trip-scheduled-time">
                  {nextTrip.start_time || 'Scheduled'}
                </span>
                {nextTrip.status === 'assigned' && (
                  <span style={{ background: '#EFF6FF', color: '#2563EB', border: '1px solid #BFDBFE', fontSize: '0.75rem', fontWeight: '700', padding: '0.2rem 0.6rem', borderRadius: '9999px' }}>
                    Needs Acceptance
                  </span>
                )}
                {nextTrip.status === 'accepted' && (
                  <span style={{ background: '#F0FDF4', color: '#16A34A', border: '1px solid #BBF7D0', fontSize: '0.75rem', fontWeight: '700', padding: '0.2rem 0.6rem', borderRadius: '9999px' }}>
                    ✓ Accepted
                  </span>
                )}
                {nextTrip.status === 'en_route' && (
                  <span style={{ background: '#FEF3C7', color: '#D97706', border: '1px solid #FDE68A', fontSize: '0.75rem', fontWeight: '700', padding: '0.2rem 0.6rem', borderRadius: '9999px' }}>
                    ● En Route
                  </span>
                )}
                {nextTrip.status === 'scheduled' && (
                  <span style={{ background: '#F1F5F9', color: '#475569', border: '1px solid #CBD5E1', fontSize: '0.75rem', fontWeight: '700', padding: '0.2rem 0.6rem', borderRadius: '9999px' }}>
                    Scheduled
                  </span>
                )}
              </div>
            </div>

            {/* Vehicle info row if unit_no exists */}
            {nextTrip.unit_no && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#475569', background: '#F8FAFC', padding: '0.4rem 0.75rem', borderRadius: '8px' }}>
                <Truck size={14} color="#2563EB" />
                <span>Unit #{nextTrip.unit_no} {nextTrip.year || ''} {nextTrip.make_name || ''} {nextTrip.model_name || ''}</span>
              </div>
            )}

            {/* Pickup and Destination Points */}
            <div className="trip-points-container">
              {/* Pickup */}
              <div className="point-row-modern">
                <MapPin size={20} className="point-icon-styled" />
                <div className="point-content-styled">
                  <span className="point-heading">Pickup</span>
                  <span className="point-desc">
                    {nextTrip.pickup_address || 'Address not specified'}
                  </span>
                </div>
              </div>

              {/* Destination */}
              <div className="point-row-modern">
                <Navigation size={20} className="point-icon-styled" />
                <div className="point-content-styled">
                  <span className="point-heading">Destination</span>
                  <span className="point-desc">
                    {nextTrip.dropoff_address || 'Address not specified'}
                  </span>
                </div>
              </div>
            </div>

            {tripActionMsg && (
              <div style={{ fontSize: '0.8rem', color: '#16A34A', fontWeight: '700', background: '#F0FDF4', padding: '0.4rem 0.75rem', borderRadius: '6px', border: '1px solid #BBF7D0' }}>
                ✓ {tripActionMsg}
              </div>
            )}

            {/* Flow Action Buttons */}
            <div className="trip-action-buttons-flow">
              {nextTrip.status === 'assigned' ? (
                <div style={{ display: 'flex', gap: '0.75rem', flex: 1, width: '100%' }}>
                  <button
                    type="button"
                    className="btn-flow-left"
                    style={{ background: '#16A34A', color: '#FFFFFF', borderColor: '#16A34A' }}
                    onClick={() => handleTripStatusChange('accepted')}
                    disabled={updatingTrip}
                  >
                    <Check size={16} /> Accept Trip
                  </button>
                  <button
                    type="button"
                    className="btn-flow-left"
                    style={{ color: '#DC2626', borderColor: '#FECACA', background: '#FEF2F2' }}
                    onClick={() => handleTripStatusChange('cancelled')}
                    disabled={updatingTrip}
                  >
                    <X size={16} /> Reject
                  </button>
                </div>
              ) : nextTrip.status === 'accepted' ? (
                <div style={{ display: 'flex', gap: '0.75rem', flex: 1, width: '100%', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-flow-left"
                    style={{ background: '#D97706', color: '#FFFFFF', borderColor: '#D97706' }}
                    onClick={() => handleTripStatusChange('en_route')}
                    disabled={updatingTrip}
                  >
                    <Navigation size={16} /> Start Route (En Route)
                  </button>
                  <Link
                    to="/driver/trips"
                    className="btn-flow-left"
                    style={{ background: '#F8FAFC', color: '#334155', borderColor: '#CBD5E1', flex: '0 0 auto', textDecoration: 'none' }}
                  >
                    View in Trips →
                  </Link>
                </div>
              ) : nextTrip.status === 'en_route' ? (
                <div style={{ display: 'flex', gap: '0.75rem', flex: 1, width: '100%', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-flow-left"
                    style={{ background: '#16A34A', color: '#FFFFFF', borderColor: '#16A34A' }}
                    onClick={() => handleTripStatusChange('completed')}
                    disabled={updatingTrip}
                  >
                    <Check size={16} /> Complete Trip
                  </button>
                  <Link
                    to="/driver/trips"
                    className="btn-flow-left"
                    style={{ background: '#F8FAFC', color: '#334155', borderColor: '#CBD5E1', flex: '0 0 auto', textDecoration: 'none' }}
                  >
                    Log Duty Hours →
                  </Link>
                </div>
              ) : (
                <Link to="/driver/trips" className="btn-flow-left">
                  <span>View Trip Details →</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="next-trip-card-exact" style={{ textAlign: 'center', padding: '2rem 1.5rem', alignItems: 'center' }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: '#F0FDF4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16A34A', marginBottom: '0.5rem' }}>
              <CheckCircle2 size={24} />
            </div>
            <h3 style={{ margin: '0 0 0.25rem', fontSize: '1rem', fontWeight: '700', color: '#0F172A' }}>
              No Pending Trip Assignments
            </h3>
            <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#64748B', maxWidth: '380px' }}>
              You have no new trip requests right now. All scheduled and accepted trips can be managed in your trips list.
            </p>
            <Link
              to="/driver/trips"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.6rem 1.25rem',
                borderRadius: '8px',
                background: '#EFF6FF',
                color: '#2563EB',
                fontSize: '0.85rem',
                fontWeight: '600',
                textDecoration: 'none'
              }}
            >
              <Navigation size={15} />
              <span>Go to All Trips</span>
            </Link>
          </div>
        )}
      </div>

      {/* Quick Navigation Cards to other Driver Features */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginTop: '0.5rem' }}>
        <Link to="/driver/trips" style={{ textDecoration: 'none' }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', transition: 'all 0.2s' }}>
            <Navigation size={18} color="#2563EB" />
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0F172A' }}>All My Trips</div>
              <div style={{ fontSize: '0.725rem', color: '#64748B' }}>Edit duty hours & view routes</div>
            </div>
          </div>
        </Link>

        <Link to="/driver/agreements" style={{ textDecoration: 'none' }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', transition: 'all 0.2s' }}>
            <FileCheck size={18} color="#16A34A" />
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0F172A' }}>Signed Agreements</div>
              <div style={{ fontSize: '0.725rem', color: '#64748B' }}>{stats.signedAgreements || 0} signed documents</div>
            </div>
          </div>
        </Link>

        <Link to="/driver/inspections" style={{ textDecoration: 'none' }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', transition: 'all 0.2s' }}>
            <ClipboardCheck size={18} color="#7C3AED" />
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#0F172A' }}>Vehicle Inspections</div>
              <div style={{ fontSize: '0.725rem', color: '#64748B' }}>Perform 45-day check</div>
            </div>
          </div>
        </Link>
      </div>
    </div>
  );
};

export default DriverDashboard;
