import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft, Route as RouteIcon, MapPin, Navigation, Calendar, Clock,
  User, Truck, Users, CheckCircle2, AlertCircle, RefreshCw, Save,
  Compass, ExternalLink, Sparkles, Check, ChevronRight, Info
} from 'lucide-react';
import './TripForm.css';

const TRIP_TYPES = [
  'Airport Transfer',
  'One Way',
  'Round Trip',
  'Hourly Charter',
  'Corporate Event',
  'Wedding / Party',
  'Long Distance',
  'Point to Point'
];

const STATUS_OPTIONS = [
  { value: 'scheduled', label: '1. Scheduled (Trip Created)', color: '#3b82f6', desc: 'Trip scheduled, awaiting confirmation' },
  { value: 'assigned', label: '2. Assigned (Driver & Fleet Assigned)', color: '#8b5cf6', desc: 'Driver & vehicle assigned' },
  { value: 'accepted', label: '3. Accepted (Driver Accepted)', color: '#06b6d4', desc: 'Driver confirmed & accepted' },
  { value: 'en_route', label: '4. En Route / In Progress', color: '#f59e0b', desc: 'Trip started, currently driving' },
  { value: 'completed', label: '5. Completed (Proof & Done)', color: '#10b981', desc: 'Trip finished successfully' },
  { value: 'cancelled', label: '6. Cancelled / Failed', color: '#ef4444', desc: 'Trip cancelled or aborted' }
];

const POPULAR_PRESETS = [
  'DFW International Airport, TX',
  'Dallas Love Field Airport (DAL), TX',
  'Downtown Convention Center',
  'AT&T Stadium, Arlington, TX',
  'Galleria Dallas, TX',
  'Omni Dallas Hotel'
];

const TripForm = () => {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { apiRequest, activeOwnerId } = useAuth();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [drivers, setDrivers] = useState([]);
  const [fleets, setFleets] = useState([]);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Location search helper state
  const [activeAddressField, setActiveAddressField] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [locatingCurrent, setLocatingCurrent] = useState(false);
  const debounceTimerRef = useRef(null);

  // Form Fields
  const [form, setForm] = useState({
    trip_id: `TRIP-${Math.floor(1000 + Math.random() * 9000)}`,
    trip_type: 'Airport Transfer',
    driver_id: '',
    fleet_id: '',
    passenger_capacity: 4,
    scheduled_date: new Date().toISOString().split('T')[0],
    start_time: '09:00 AM',
    end_time: '12:00 PM',
    over_time: '0',
    start_address: '',
    pickup_address: '',
    dropoff_address: '',
    total_time_job: '3h 00m',
    drive_time: '2h 15m',
    on_duty_time: '3h 00m',
    off_duty_time: '0h 00m',
    status: 'scheduled',
    notes: ''
  });

  // Validation errors per field
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Fetch Drivers & Fleets & Trip if editing
  useEffect(() => {
    const initData = async () => {
      setLoading(true);
      setErrorBanner('');
      try {
        const [driversRes, fleetsRes] = await Promise.all([
          apiRequest('/api/drivers'),
          apiRequest('/api/fleets')
        ]);

        if (driversRes.ok) {
          const dData = await driversRes.json();
          setDrivers(Array.isArray(dData) ? dData : (dData.data || []));
        }
        if (fleetsRes.ok) {
          const fData = await fleetsRes.json();
          setFleets(Array.isArray(fData) ? fData : (fData.data || []));
        }

        // If editing existing trip
        if (isEditing) {
          const tripRes = await apiRequest(`/api/drivers/trips/${id}`);
          if (tripRes.ok) {
            const tData = await tripRes.json();
            const t = tData.data;
            if (t) {
              setForm({
                trip_id: t.trip_id || '',
                trip_type: t.trip_type || 'One Way',
                driver_id: t.driver_id ? String(t.driver_id) : '',
                fleet_id: t.fleet_id ? String(t.fleet_id) : '',
                passenger_capacity: t.passenger_capacity || 4,
                scheduled_date: t.scheduled_date ? String(t.scheduled_date).split('T')[0] : '',
                start_time: t.start_time || '',
                end_time: t.end_time || '',
                over_time: t.over_time || '0',
                start_address: t.start_address || '',
                pickup_address: t.pickup_address || '',
                dropoff_address: t.dropoff_address || '',
                total_time_job: t.total_time_job || '',
                drive_time: t.drive_time || '',
                on_duty_time: t.on_duty_time || '',
                off_duty_time: t.off_duty_time || '',
                status: t.status || 'scheduled',
                notes: t.notes || ''
              });
            } else {
              setErrorBanner('Trip data not found.');
            }
          } else {
            setErrorBanner('Failed to load trip details.');
          }
        }
      } catch (err) {
        console.error('TripForm load error:', err);
        setErrorBanner('Error loading data. Please refresh.');
      } finally {
        setLoading(false);
      }
    };

    initData();
  }, [id, isEditing]);

  // Validation function
  const validateForm = () => {
    const errors = {};

    if (!form.trip_id || !form.trip_id.trim()) {
      errors.trip_id = 'Trip ID is required (e.g. TRIP-1024)';
    } else if (form.trip_id.trim().length < 3) {
      errors.trip_id = 'Trip ID must be at least 3 characters';
    }

    if (!form.scheduled_date) {
      errors.scheduled_date = 'Scheduled date is required';
    }

    if (!form.pickup_address || !form.pickup_address.trim()) {
      errors.pickup_address = 'Pickup address is required';
    } else if (form.pickup_address.trim().length < 4) {
      errors.pickup_address = 'Please provide a valid pickup address';
    }

    if (!form.dropoff_address || !form.dropoff_address.trim()) {
      errors.dropoff_address = 'Dropoff destination address is required';
    } else if (form.dropoff_address.trim().length < 4) {
      errors.dropoff_address = 'Please provide a valid dropoff address';
    }

    if (form.pickup_address && form.dropoff_address &&
        form.pickup_address.trim().toLowerCase() === form.dropoff_address.trim().toLowerCase()) {
      errors.dropoff_address = 'Dropoff address cannot be identical to pickup address';
    }

    if (form.passenger_capacity && (parseInt(form.passenger_capacity, 10) < 1 || isNaN(form.passenger_capacity))) {
      errors.passenger_capacity = 'Passenger capacity must be at least 1';
    }

    return errors;
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const errors = validateForm();
    setFieldErrors(errors);
  };

  const handleChange = (field, val) => {
    setForm((prev) => {
      const next = { ...prev, [field]: val };
      // Auto upgrade status to assigned if driver & fleet both selected and status is scheduled
      if ((field === 'driver_id' || field === 'fleet_id') && next.driver_id && next.fleet_id && next.status === 'scheduled') {
        next.status = 'assigned';
      }
      return next;
    });

    if (touched[field]) {
      setTimeout(() => {
        setFieldErrors(validateForm());
      }, 0);
    }
  };

  // Generate random new Trip ID
  const handleRegenerateTripId = () => {
    const newId = `TRIP-${Math.floor(1000 + Math.random() * 9000)}`;
    handleChange('trip_id', newId);
  };

  // Location Autocomplete Search using OpenStreetMap Nominatim
  const handleAddressSearch = (field, query) => {
    handleChange(field, query);
    setActiveAddressField(field);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (!query || query.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    setSearchingLocation(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&addressdetails=1&limit=5`;
        const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.map((item) => item.display_name));
        } else {
          setSuggestions([]);
        }
      } catch (e) {
        console.warn('Location search error:', e);
        setSuggestions([]);
      } finally {
        setSearchingLocation(false);
      }
    }, 400);
  };

  const selectSuggestion = (field, suggestion) => {
    handleChange(field, suggestion);
    setSuggestions([]);
    setActiveAddressField(null);
  };

  // HTML5 Geolocation / Use Current Location
  const handleUseCurrentLocation = (field) => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    setLocatingCurrent(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          if (res.ok) {
            const data = await res.json();
            if (data.display_name) {
              handleChange(field, data.display_name);
              setSuccessBanner(`Current location detected and set for ${field.replace('_', ' ')}!`);
              setTimeout(() => setSuccessBanner(''), 4000);
            } else {
              handleChange(field, `GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
            }
          } else {
            handleChange(field, `GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
          }
        } catch (e) {
          handleChange(field, `GPS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        } finally {
          setLocatingCurrent(false);
        }
      },
      (err) => {
        console.error('Geolocation error:', err);
        setLocatingCurrent(false);
        alert('Unable to retrieve your current location. Please ensure location permissions are granted.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // Submit Trip Form
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    setSuccessBanner('');

    // Mark all as touched
    setTouched({
      trip_id: true,
      scheduled_date: true,
      pickup_address: true,
      dropoff_address: true,
      passenger_capacity: true
    });

    const errors = validateForm();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setErrorBanner('Please fix the highlighted errors before submitting.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        trip_id: form.trip_id.trim(),
        trip_type: form.trip_type,
        driver_id: form.driver_id ? parseInt(form.driver_id, 10) : null,
        fleet_id: form.fleet_id ? parseInt(form.fleet_id, 10) : null,
        passenger_capacity: parseInt(form.passenger_capacity, 10) || 1,
        scheduled_date: form.scheduled_date,
        start_time: form.start_time || null,
        end_time: form.end_time || null,
        over_time: form.over_time || '0',
        start_address: form.start_address ? form.start_address.trim() : null,
        pickup_address: form.pickup_address.trim(),
        dropoff_address: form.dropoff_address.trim(),
        total_time_job: form.total_time_job || null,
        drive_time: form.drive_time || null,
        on_duty_time: form.on_duty_time || null,
        off_duty_time: form.off_duty_time || null,
        status: form.status,
        notes: form.notes ? form.notes.trim() : null
      };

      const url = isEditing ? `/api/drivers/trips/${id}` : '/api/drivers/trips';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await apiRequest(url, {
        method,
        body: JSON.stringify(payload)
      });

      const resJson = await res.json();
      if (!res.ok || resJson.status !== 'success') {
        throw new Error(resJson.message || 'Failed to save trip');
      }

      setSuccessBanner(isEditing ? 'Trip updated successfully!' : 'Trip created successfully!');
      setTimeout(() => {
        navigate('/trips');
      }, 1200);
    } catch (err) {
      console.error('Trip save error:', err);
      setErrorBanner(err.message || 'Error occurred while saving trip.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="trip-form-page-container">
      {/* Top Breadcrumb & Header */}
      <div className="trip-form-top-bar">
        <div className="trip-breadcrumb">
          <Link to="/trips" className="breadcrumb-link">
            <RouteIcon size={16} /> Trips Management
          </Link>
          <ChevronRight size={14} className="breadcrumb-sep" />
          <span className="breadcrumb-current">
            {isEditing ? `Edit Trip #${form.trip_id}` : 'Create New Trip'}
          </span>
        </div>

        <div className="trip-page-title-row">
          <div>
            <h1 className="trip-page-heading">
              {isEditing ? 'Edit Scheduled Trip' : 'Create New Trip Assignment'}
            </h1>
            <p className="trip-page-subtitle">
              {isEditing
                ? 'Update trip routing, assigned chauffeur, fleet unit, and scheduled timings.'
                : 'Create and dispatch a new trip with live location routing and driver assignment.'}
            </p>
          </div>

          <Link to="/trips" className="trip-back-btn">
            <ArrowLeft size={18} /> Back to Trips List
          </Link>
        </div>
      </div>

      {/* Alert Banners */}
      {errorBanner && (
        <div className="trip-alert-banner alert-error">
          <AlertCircle size={20} />
          <span>{errorBanner}</span>
        </div>
      )}

      {successBanner && (
        <div className="trip-alert-banner alert-success">
          <CheckCircle2 size={20} />
          <span>{successBanner}</span>
        </div>
      )}

      {loading ? (
        <div className="trip-form-loading-card">
          <RefreshCw size={32} className="spin-icon" />
          <p>Loading trip form data...</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="trip-form-modern" noValidate>
          {/* SECTION 1: TRIP IDENTIFICATION & TYPE */}
          <div className="form-card-section">
            <div className="section-header-row">
              <div className="section-title-wrap">
                <div className="section-badge-num">1</div>
                <div>
                  <h2 className="section-title">Trip Identification & Type</h2>
                  <p className="section-desc">Define unique trip ID, service category, passenger count, and initial status.</p>
                </div>
              </div>
            </div>

            <div className="form-grid-3">
              {/* Trip ID */}
              <div className="form-field-group">
                <label className="field-label required">
                  Trip ID <span className="req-star">*</span>
                </label>
                <div className="input-with-action">
                  <input
                    type="text"
                    value={form.trip_id}
                    onChange={(e) => handleChange('trip_id', e.target.value)}
                    onBlur={() => handleBlur('trip_id')}
                    placeholder="e.g. TRIP-1024"
                    className={`form-input-text ${fieldErrors.trip_id && touched.trip_id ? 'input-error' : ''}`}
                    required
                  />
                  <button
                    type="button"
                    onClick={handleRegenerateTripId}
                    title="Generate Random Trip ID"
                    className="input-btn-secondary"
                  >
                    <RefreshCw size={15} /> Auto
                  </button>
                </div>
                {fieldErrors.trip_id && touched.trip_id && (
                  <span className="field-error-msg">{fieldErrors.trip_id}</span>
                )}
              </div>

              {/* Trip Type */}
              <div className="form-field-group">
                <label className="field-label required">
                  Trip Type <span className="req-star">*</span>
                </label>
                <select
                  value={form.trip_type}
                  onChange={(e) => handleChange('trip_type', e.target.value)}
                  className="form-input-text form-select"
                >
                  {TRIP_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {/* Passenger Capacity */}
              <div className="form-field-group">
                <label className="field-label">
                  Passenger Capacity <span className="req-star">*</span>
                </label>
                <div className="capacity-input-wrap">
                  <Users size={18} className="field-leading-icon" />
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={form.passenger_capacity}
                    onChange={(e) => handleChange('passenger_capacity', e.target.value)}
                    onBlur={() => handleBlur('passenger_capacity')}
                    className={`form-input-text with-leading-icon ${fieldErrors.passenger_capacity && touched.passenger_capacity ? 'input-error' : ''}`}
                  />
                </div>
                {fieldErrors.passenger_capacity && touched.passenger_capacity && (
                  <span className="field-error-msg">{fieldErrors.passenger_capacity}</span>
                )}
              </div>
            </div>

            {/* Status Flow Bar */}
            <div className="status-flow-selector-wrap">
              <label className="field-label">Current Trip Status</label>
              <div className="status-options-grid">
                {STATUS_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`status-option-card ${form.status === opt.value ? 'selected' : ''}`}
                    style={{
                      borderColor: form.status === opt.value ? opt.color : 'transparent',
                      '--accent': opt.color
                    }}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={opt.value}
                      checked={form.status === opt.value}
                      onChange={(e) => handleChange('status', e.target.value)}
                      className="hidden-radio"
                    />
                    <div className="status-dot" style={{ background: opt.color }} />
                    <div className="status-info">
                      <span className="status-name">{opt.label}</span>
                      <span className="status-hint">{opt.desc}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* SECTION 2: CHAUFFEUR & VEHICLE ASSIGNMENT */}
          <div className="form-card-section">
            <div className="section-header-row">
              <div className="section-title-wrap">
                <div className="section-badge-num">2</div>
                <div>
                  <h2 className="section-title">Driver & Vehicle Assignment</h2>
                  <p className="section-desc">Assign professional chauffeur and inspected fleet vehicle to this dispatch.</p>
                </div>
              </div>
            </div>

            <div className="form-grid-2">
              {/* Driver Dropdown */}
              <div className="form-field-group">
                <label className="field-label">
                  <User size={16} className="inline-icon" /> Select Driver
                </label>
                <select
                  value={form.driver_id}
                  onChange={(e) => handleChange('driver_id', e.target.value)}
                  className="form-input-text form-select"
                >
                  <option value="">-- Unassigned (Assign Later) --</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.first_name} {d.last_name} {d.driver_id_number ? `(#${d.driver_id_number})` : ''} - {d.phone_number || d.email}
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  {form.driver_id ? 'Driver will receive instant notification in Driver Portal.' : 'Trip will remain in Scheduled state until chauffeur is assigned.'}
                </span>
              </div>

              {/* Fleet Dropdown */}
              <div className="form-field-group">
                <label className="field-label">
                  <Truck size={16} className="inline-icon" /> Select Vehicle / Fleet
                </label>
                <select
                  value={form.fleet_id}
                  onChange={(e) => handleChange('fleet_id', e.target.value)}
                  className="form-input-text form-select"
                >
                  <option value="">-- No Fleet Assigned --</option>
                  {fleets.map((f) => (
                    <option key={f.id} value={f.id}>
                      Unit #{f.unit_no} - {f.year || ''} {f.make_name || f.make || ''} {f.model_name || f.model || ''} ({f.license_no || 'No Plate'})
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  {form.fleet_id ? 'Vehicle details will be shown to driver for pre-trip check.' : 'Select from your verified fleet inventory.'}
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 3: ROUTING & LOCATION WITH SEARCH & GPS */}
          <div className="form-card-section">
            <div className="section-header-row">
              <div className="section-title-wrap">
                <div className="section-badge-num">3</div>
                <div>
                  <h2 className="section-title">Routing & Location Addresses</h2>
                  <p className="section-desc">
                    Use live address search, GPS detection, or popular presets for accurate driver navigation.
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Popular Presets */}
            <div className="quick-presets-box">
              <span className="presets-title">
                <Sparkles size={14} /> Quick Presets (Click to insert):
              </span>
              <div className="presets-chips-row">
                {POPULAR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      if (!form.pickup_address) {
                        handleChange('pickup_address', preset);
                      } else if (!form.dropoff_address) {
                        handleChange('dropoff_address', preset);
                      } else {
                        handleChange('pickup_address', preset);
                      }
                    }}
                    className="preset-chip"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="location-fields-stack">
              {/* Pickup Address */}
              <div className="location-field-card">
                <div className="location-card-head">
                  <label className="field-label required">
                    <MapPin size={18} className="loc-icon pickup" /> Pickup Address <span className="req-star">*</span>
                  </label>
                  <div className="loc-actions">
                    <button
                      type="button"
                      onClick={() => handleUseCurrentLocation('pickup_address')}
                      disabled={locatingCurrent}
                      className="loc-gps-btn"
                    >
                      <Compass size={14} className={locatingCurrent ? 'spin-icon' : ''} />
                      {locatingCurrent ? 'Detecting GPS...' : 'Use My Current Location'}
                    </button>
                    {form.pickup_address && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.pickup_address)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="loc-map-btn"
                      >
                        <ExternalLink size={13} /> View Map
                      </a>
                    )}
                  </div>
                </div>

                <div className="location-input-relative">
                  <input
                    type="text"
                    value={form.pickup_address}
                    onChange={(e) => handleAddressSearch('pickup_address', e.target.value)}
                    onBlur={() => handleBlur('pickup_address')}
                    placeholder="Enter pickup address, hotel, or airport terminal..."
                    className={`form-input-text loc-input ${fieldErrors.pickup_address && touched.pickup_address ? 'input-error' : ''}`}
                    required
                  />

                  {/* Autocomplete dropdown for pickup */}
                  {activeAddressField === 'pickup_address' && (searchingLocation || suggestions.length > 0) && (
                    <div className="location-suggestions-dropdown">
                      {searchingLocation && (
                        <div className="suggestion-item loading">
                          <RefreshCw size={14} className="spin-icon" /> Searching live locations...
                        </div>
                      )}
                      {suggestions.map((sug, idx) => (
                        <div
                          key={idx}
                          onMouseDown={() => selectSuggestion('pickup_address', sug)}
                          className="suggestion-item"
                        >
                          <MapPin size={15} className="sug-icon" />
                          <span>{sug}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {fieldErrors.pickup_address && touched.pickup_address && (
                  <span className="field-error-msg">{fieldErrors.pickup_address}</span>
                )}
              </div>

              {/* Dropoff Address */}
              <div className="location-field-card">
                <div className="location-card-head">
                  <label className="field-label required">
                    <Navigation size={18} className="loc-icon dropoff" /> Dropoff Destination <span className="req-star">*</span>
                  </label>
                  <div className="loc-actions">
                    <button
                      type="button"
                      onClick={() => handleUseCurrentLocation('dropoff_address')}
                      disabled={locatingCurrent}
                      className="loc-gps-btn"
                    >
                      <Compass size={14} className={locatingCurrent ? 'spin-icon' : ''} />
                      {locatingCurrent ? 'Detecting GPS...' : 'Use My Current Location'}
                    </button>
                    {form.dropoff_address && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.dropoff_address)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="loc-map-btn"
                      >
                        <ExternalLink size={13} /> View Map
                      </a>
                    )}
                  </div>
                </div>

                <div className="location-input-relative">
                  <input
                    type="text"
                    value={form.dropoff_address}
                    onChange={(e) => handleAddressSearch('dropoff_address', e.target.value)}
                    onBlur={() => handleBlur('dropoff_address')}
                    placeholder="Enter final dropoff destination address..."
                    className={`form-input-text loc-input ${fieldErrors.dropoff_address && touched.dropoff_address ? 'input-error' : ''}`}
                    required
                  />

                  {/* Autocomplete dropdown for dropoff */}
                  {activeAddressField === 'dropoff_address' && (searchingLocation || suggestions.length > 0) && (
                    <div className="location-suggestions-dropdown">
                      {searchingLocation && (
                        <div className="suggestion-item loading">
                          <RefreshCw size={14} className="spin-icon" /> Searching live locations...
                        </div>
                      )}
                      {suggestions.map((sug, idx) => (
                        <div
                          key={idx}
                          onMouseDown={() => selectSuggestion('dropoff_address', sug)}
                          className="suggestion-item"
                        >
                          <Navigation size={15} className="sug-icon" />
                          <span>{sug}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {fieldErrors.dropoff_address && touched.dropoff_address && (
                  <span className="field-error-msg">{fieldErrors.dropoff_address}</span>
                )}
              </div>

              {/* Start / Garage Address (Optional) */}
              <div className="location-field-card secondary">
                <div className="location-card-head">
                  <label className="field-label">
                    <RouteIcon size={16} className="loc-icon start" /> Chauffeur Starting Location / Garage (Optional)
                  </label>
                  <div className="loc-actions">
                    <button
                      type="button"
                      onClick={() => handleUseCurrentLocation('start_address')}
                      disabled={locatingCurrent}
                      className="loc-gps-btn small"
                    >
                      <Compass size={13} /> Current Location
                    </button>
                  </div>
                </div>

                <div className="location-input-relative">
                  <input
                    type="text"
                    value={form.start_address}
                    onChange={(e) => handleAddressSearch('start_address', e.target.value)}
                    placeholder="e.g. Headquarters / Chauffeur base garage..."
                    className="form-input-text loc-input"
                  />
                  {activeAddressField === 'start_address' && (searchingLocation || suggestions.length > 0) && (
                    <div className="location-suggestions-dropdown">
                      {suggestions.map((sug, idx) => (
                        <div
                          key={idx}
                          onMouseDown={() => selectSuggestion('start_address', sug)}
                          className="suggestion-item"
                        >
                          <MapPin size={15} className="sug-icon" />
                          <span>{sug}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Route Preview Map Direction Button if both pickup and dropoff are filled */}
              {form.pickup_address && form.dropoff_address && (
                <div className="route-preview-banner">
                  <div className="route-preview-info">
                    <RouteIcon size={18} className="route-p-icon" />
                    <span>
                      Route: <strong>{form.pickup_address.substring(0, 35)}...</strong> to <strong>{form.dropoff_address.substring(0, 35)}...</strong>
                    </span>
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(form.pickup_address)}&destination=${encodeURIComponent(form.dropoff_address)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="route-directions-btn"
                  >
                    <ExternalLink size={14} /> Open Route in Google Maps
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 4: SCHEDULE & DUTY TIME TRACKING */}
          <div className="form-card-section">
            <div className="section-header-row">
              <div className="section-title-wrap">
                <div className="section-badge-num">4</div>
                <div>
                  <h2 className="section-title">Schedule & Chauffeur Duty Timings</h2>
                  <p className="section-desc">Specify scheduled date, pickup/drop times, drive time, and duty hours.</p>
                </div>
              </div>
            </div>

            <div className="form-grid-4">
              {/* Scheduled Date */}
              <div className="form-field-group">
                <label className="field-label required">
                  <Calendar size={15} className="inline-icon" /> Scheduled Date <span className="req-star">*</span>
                </label>
                <input
                  type="date"
                  value={form.scheduled_date}
                  onChange={(e) => handleChange('scheduled_date', e.target.value)}
                  onBlur={() => handleBlur('scheduled_date')}
                  className={`form-input-text ${fieldErrors.scheduled_date && touched.scheduled_date ? 'input-error' : ''}`}
                  required
                />
                {fieldErrors.scheduled_date && touched.scheduled_date && (
                  <span className="field-error-msg">{fieldErrors.scheduled_date}</span>
                )}
              </div>

              {/* Start Time */}
              <div className="form-field-group">
                <label className="field-label">
                  <Clock size={15} className="inline-icon" /> Start Time
                </label>
                <input
                  type="text"
                  value={form.start_time}
                  onChange={(e) => handleChange('start_time', e.target.value)}
                  placeholder="e.g. 09:00 AM"
                  className="form-input-text"
                />
              </div>

              {/* End Time */}
              <div className="form-field-group">
                <label className="field-label">
                  <Clock size={15} className="inline-icon" /> End Time
                </label>
                <input
                  type="text"
                  value={form.end_time}
                  onChange={(e) => handleChange('end_time', e.target.value)}
                  placeholder="e.g. 12:00 PM"
                  className="form-input-text"
                />
              </div>

              {/* Over Time */}
              <div className="form-field-group">
                <label className="field-label">Over Time</label>
                <input
                  type="text"
                  value={form.over_time}
                  onChange={(e) => handleChange('over_time', e.target.value)}
                  placeholder="e.g. 0 or 45 mins"
                  className="form-input-text"
                />
              </div>
            </div>

            <div className="form-grid-4" style={{ marginTop: '16px' }}>
              {/* Total Time Job */}
              <div className="form-field-group">
                <label className="field-label">Total Time Job</label>
                <input
                  type="text"
                  value={form.total_time_job}
                  onChange={(e) => handleChange('total_time_job', e.target.value)}
                  placeholder="e.g. 3h 00m"
                  className="form-input-text"
                />
              </div>

              {/* Drive Time */}
              <div className="form-field-group">
                <label className="field-label">Drive Time</label>
                <input
                  type="text"
                  value={form.drive_time}
                  onChange={(e) => handleChange('drive_time', e.target.value)}
                  placeholder="e.g. 2h 15m"
                  className="form-input-text"
                />
              </div>

              {/* On Duty Time */}
              <div className="form-field-group">
                <label className="field-label">On Duty Time</label>
                <input
                  type="text"
                  value={form.on_duty_time}
                  onChange={(e) => handleChange('on_duty_time', e.target.value)}
                  placeholder="e.g. 3h 00m"
                  className="form-input-text"
                />
              </div>

              {/* Off Duty Time */}
              <div className="form-field-group">
                <label className="field-label">Off Duty Time</label>
                <input
                  type="text"
                  value={form.off_duty_time}
                  onChange={(e) => handleChange('off_duty_time', e.target.value)}
                  placeholder="e.g. 0h 00m"
                  className="form-input-text"
                />
              </div>
            </div>
          </div>

          {/* SECTION 5: NOTES & INSTRUCTIONS */}
          <div className="form-card-section">
            <div className="section-header-row">
              <div className="section-title-wrap">
                <div className="section-badge-num">5</div>
                <div>
                  <h2 className="section-title">Special Notes & Driver Instructions</h2>
                  <p className="section-desc">Flight details, VIP client preferences, luggage notes, or gate pass access instructions.</p>
                </div>
              </div>
            </div>

            <div className="form-field-group">
              <textarea
                value={form.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
                placeholder="Enter client details, flight number (e.g. AA 1402), terminal baggage claim area, child safety seats, beverage preferences, or any specific instructions..."
                rows={4}
                className="form-input-text form-textarea"
              />
            </div>
          </div>

          {/* Bottom Action Footer */}
          <div className="trip-form-footer">
            <Link to="/trips" className="trip-cancel-btn">
              Cancel
            </Link>

            <button
              type="submit"
              disabled={submitting}
              className="trip-submit-btn"
            >
              {submitting ? (
                <>
                  <RefreshCw size={18} className="spin-icon" />
                  {isEditing ? 'Updating Trip...' : 'Creating Trip...'}
                </>
              ) : (
                <>
                  <Save size={18} />
                  {isEditing ? 'Save Changes' : 'Confirm & Create Trip'}
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default TripForm;
