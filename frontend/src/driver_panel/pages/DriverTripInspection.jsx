import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Truck, User, Calendar, Clock, Gauge, CheckCircle2,
  AlertCircle, ClipboardCheck, FileText, Camera, Save, Check, X,
  RefreshCw
} from 'lucide-react';
import { useDriverAuth } from '../context/DriverAuthContext';
import { getApiBaseUrl } from '../../config/apiConfig';
import './DriverTripInspection.css';

export const TRIP_INSPECTION_ITEMS = [
  { key: 'instruments_gauges', label: 'Instruments & Gauges', sub: '' },
  { key: 'battery', label: 'Battery', sub: '' },
  { key: 'lights', label: 'Lights', sub: '' },
  { key: 'brakes_accessories', label: 'Brakes & Accessories', sub: '' },
  { key: 'mirrors', label: 'Mirrors', sub: '' },
  { key: 'defroster_heat', label: 'Defroster & Heat', sub: '' },
  { key: 'safety_equipment', label: 'Safety', sub: '(Belts, Exits, Equip.)' },
  { key: 'engine_oil_level', label: 'Engine & Trans. Oil Level', sub: '' },
  { key: 'starter_steering', label: 'Starter & Steering', sub: '' },
  { key: 'exhaust', label: 'Exhaust', sub: '' },
  { key: 'wheels_tires', label: 'Wheels', sub: '(Tires, Lug Nuts)' },
  { key: 'horn', label: 'Horn', sub: '' },
  { key: 'windshield_windows', label: 'Windshield & Windows', sub: '' },
  { key: 'front_axle', label: 'Front Axle', sub: '' }
];

const DriverTripInspection = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { driver, token, driverApiRequest } = useDriverAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const alertRef = useRef(null);

  useEffect(() => {
    if (errorMsg || successMsg) {
      // Scroll the alert banner into view (works inside .driver-main-viewport)
      setTimeout(() => {
        if (alertRef.current) {
          alertRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          const viewport = document.querySelector('.driver-main-viewport');
          if (viewport) viewport.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 50);
    }
  }, [errorMsg, successMsg]);

  const [trip, setTrip] = useState(null);
  const [activePhase, setActivePhase] = useState('pre'); // 'pre' | 'post'

  const [form, setForm] = useState({
    beginning_odometer: '',
    end_odometer: '',
    garage_out_time: '',
    customer_pickup_time: '',
    est_dropoff_time: '',
    actual_dropoff_time: '',
    garage_in_time: '',
    on_duty_time: '',
    drive_time: '',
    off_duty_time: '',
    over_time: '',
    total_time_job: '',
    pre_trip_checklist: {},
    post_trip_checklist: {},
    pre_trip_notes: '',
    post_trip_notes: '',
    pre_trip_photos: [],
    post_trip_photos: [],
    pre_trip_status: 'pending',
    post_trip_status: 'pending'
  });

  const fetchInspectionData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await driverApiRequest(`/api/driver-portal/trips/${id}/inspection`);
      const result = await res.json();
      if (!res.ok || result.status !== 'success') {
        throw new Error(result.message || 'Failed to load trip inspection');
      }

      const { trip: tripData, inspection } = result.data;
      setTrip(tripData);

      // Focus Post-Trip automatically if Pre-Trip is already completed
      if (inspection?.pre_trip_status === 'completed' || tripData?.pre_trip_completed === 1) {
        setActivePhase('post');
      } else {
        setActivePhase('pre');
      }

      setForm({
        beginning_odometer: inspection?.beginning_odometer || '',
        end_odometer: inspection?.end_odometer || '',
        garage_out_time: inspection?.garage_out_time || tripData?.start_time || '',
        customer_pickup_time: inspection?.customer_pickup_time || tripData?.start_time || '',
        est_dropoff_time: inspection?.est_dropoff_time || tripData?.end_time || '',
        actual_dropoff_time: inspection?.actual_dropoff_time || '',
        garage_in_time: inspection?.garage_in_time || '',
        on_duty_time: tripData?.on_duty_time || '',
        drive_time: tripData?.drive_time || '',
        off_duty_time: tripData?.off_duty_time || '',
        over_time: tripData?.over_time || '',
        total_time_job: tripData?.total_time_job || '',
        pre_trip_checklist: inspection?.pre_trip_checklist || {},
        post_trip_checklist: inspection?.post_trip_checklist || {},
        pre_trip_notes: inspection?.pre_trip_notes || '',
        post_trip_notes: inspection?.post_trip_notes || '',
        pre_trip_photos: inspection?.pre_trip_photos || [],
        post_trip_photos: inspection?.post_trip_photos || [],
        pre_trip_status: inspection?.pre_trip_status || 'pending',
        post_trip_status: inspection?.post_trip_status || 'pending'
      });
    } catch (err) {
      setErrorMsg(err.message || 'Error loading inspection details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInspectionData();
  }, [id]);

  const handleChecklistToggle = (phase, itemKey, val) => {
    const field = phase === 'pre' ? 'pre_trip_checklist' : 'post_trip_checklist';
    setForm((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        [itemKey]: val
      }
    }));
  };

  const handleMarkAllOk = (phase) => {
    const field = phase === 'pre' ? 'pre_trip_checklist' : 'post_trip_checklist';
    const nextMap = {};
    TRIP_INSPECTION_ITEMS.forEach((item) => {
      nextMap[item.key] = 'ok';
    });
    setForm((prev) => ({
      ...prev,
      [field]: nextMap
    }));
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append('photos', file));

      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/driver-portal/trips/${id}/inspection/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData
      });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Failed to upload photos');
      }

      const photoField = activePhase === 'pre' ? 'pre_trip_photos' : 'post_trip_photos';
      setForm((prev) => ({
        ...prev,
        [photoField]: [...(prev[photoField] || []), ...(data.urls || [])]
      }));
    } catch (err) {
      setErrorMsg(err.message || 'Photo upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (phase, idx) => {
    const photoField = phase === 'pre' ? 'pre_trip_photos' : 'post_trip_photos';
    setForm((prev) => ({
      ...prev,
      [photoField]: (prev[photoField] || []).filter((_, i) => i !== idx)
    }));
  };

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

    // Tab-specific validation before saving
    if (activePhase === 'pre') {
      const missingPreFields = [];
      if (isBlank(form.beginning_odometer)) missingPreFields.push('Beginning Odometer');
      if (isBlank(form.garage_out_time)) missingPreFields.push('Garage Out');
      if (isBlank(form.customer_pickup_time)) missingPreFields.push('Customer Pick-up');
      if (isBlank(form.est_dropoff_time)) missingPreFields.push('Est. Drop-off');

      if (missingPreFields.length > 0) {
        setErrorMsg(`Please fill all required Pre-Trip fields: ${missingPreFields.join(', ')}.`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const missingPreItems = TRIP_INSPECTION_ITEMS.filter(
        (it) => form.pre_trip_checklist[it.key] !== 'ok' && form.pre_trip_checklist[it.key] !== 'def'
      );
      if (missingPreItems.length > 0) {
        setErrorMsg(`Please mark all 14 Pre-Trip inspection items (OK or Def). (${missingPreItems.length} remaining)`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const hasPreDef = TRIP_INSPECTION_ITEMS.some((it) => form.pre_trip_checklist[it.key] === 'def');
      if (hasPreDef && isBlank(form.pre_trip_notes)) {
        setErrorMsg('Please enter Pre-Trip Notes / Defects because one or more items are marked as Def.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } else {
      const missingPostFields = [];
      if (isBlank(form.end_odometer)) missingPostFields.push('End Odometer');
      if (isBlank(form.actual_dropoff_time)) missingPostFields.push('Actual Drop-off');
      if (isBlank(form.garage_in_time)) missingPostFields.push('Garage In');
      if (isBlank(form.on_duty_time)) missingPostFields.push('On-Duty Hours');
      if (isBlank(form.drive_time)) missingPostFields.push('Driving Hours');
      if (isBlank(form.off_duty_time)) missingPostFields.push('Off-Duty Hours');

      if (missingPostFields.length > 0) {
        setErrorMsg(`Please fill all required Post-Trip fields: ${missingPostFields.join(', ')}.`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const missingPostItems = TRIP_INSPECTION_ITEMS.filter(
        (it) => form.post_trip_checklist[it.key] !== 'ok' && form.post_trip_checklist[it.key] !== 'def'
      );
      if (missingPostItems.length > 0) {
        setErrorMsg(`Please mark all 14 Post-Trip inspection items (OK or Def). (${missingPostItems.length} remaining)`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const hasPostDef = TRIP_INSPECTION_ITEMS.some((it) => form.post_trip_checklist[it.key] === 'def');
      if (hasPostDef && isBlank(form.post_trip_notes)) {
        setErrorMsg('Please enter Post-Trip Notes / Defects because one or more items are marked as Def.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    setSaving(true);
    try {
      const res = await driverApiRequest(`/api/driver-portal/trips/${id}/inspection`, {
        method: 'PUT',
        body: JSON.stringify({
          action: 'save',
          activePhase,
          ...form
        })
      });
      const result = await res.json();
      if (!res.ok || result.status !== 'success') {
        throw new Error(result.message || 'Failed to save inspection');
      }

      setSuccessMsg(result.message || 'Saved successfully!');
      await fetchInspectionData();
    } catch (err) {
      setErrorMsg(err.message || 'Error saving inspection');
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (dStr) => {
    if (!dStr) return '—';
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusBadge = () => {
    if (!trip) return null;
    if (trip.status === 'en_route') {
      return <span className="dti-status-pill active"><span className="dti-status-dot" />Trip Active</span>;
    }
    if (trip.status === 'completed') {
      return <span className="dti-status-pill completed"><span className="dti-status-dot" />Completed</span>;
    }
    if (trip.status === 'accepted') {
      return <span className="dti-status-pill accepted"><span className="dti-status-dot" />Accepted</span>;
    }
    return <span className="dti-status-pill pending"><span className="dti-status-dot" />{trip.status || 'Scheduled'}</span>;
  };

  const baseUrl = getApiBaseUrl();
  const isPre = activePhase === 'pre';
  const activeChecklistField = isPre ? 'pre_trip_checklist' : 'post_trip_checklist';
  const activeNotesField = isPre ? 'pre_trip_notes' : 'post_trip_notes';
  const activePhotos = isPre ? form.pre_trip_photos : form.post_trip_photos;

  if (loading) {
    return (
      <div className="dti-page" style={{ padding: '3rem', textAlign: 'center' }}>
        <RefreshCw size={28} className="spin-anim" style={{ color: '#2563EB', margin: '0 auto 0.75rem' }} />
        <p style={{ color: '#64748B', fontWeight: 600 }}>Loading Driver Log &amp; Vehicle Inspection...</p>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="dti-page">
        <div className="dti-alert dti-alert-danger">
          <AlertCircle size={18} />
          <span>{errorMsg || 'Trip not found.'}</span>
        </div>
        <button className="dti-btn-draft" onClick={() => navigate('/driver/trips')}>
          <ArrowLeft size={16} /> Back to My Trips
        </button>
      </div>
    );
  }

  const preDone = form.pre_trip_status === 'completed' || trip.pre_trip_completed === 1;
  const postDone = form.post_trip_status === 'completed' || trip.post_trip_completed === 1;

  return (
    <form className="dti-page" onSubmit={handleSave}>
      {/* Hero Banner */}
      <div className="dti-hero-banner">
        <div className="dti-hero-left">
          <button
            type="button"
            className="dti-back-btn"
            onClick={() => navigate('/driver/trips')}
            title="Back to My Trips"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="dti-hero-title">Driver Log &amp; Vehicle Inspection</h1>
            <p className="dti-hero-sub">Pre-Trip &bull; Trip Log &bull; Post-Trip</p>
          </div>
        </div>
        <span className="dti-trip-code-pill">{trip.trip_id}</span>
      </div>

      {/* Top Context Info Bar */}
      <div className="dti-context-bar">
        <div className="dti-context-card">
          <div className="dti-context-main">
            <div className="dti-context-icon">
              <Truck size={20} />
            </div>
            <div className="dti-context-text">
              <span className="dti-context-primary">
                {trip.unit_no ? `Unit #${trip.unit_no}` : 'Assigned Vehicle'}
                {trip.make_name ? ` — ${trip.make_name} ${trip.model_name || ''}` : ''}
              </span>
              <span className="dti-context-secondary">
                {trip.year || ''} {trip.license_no ? `• Plate: ${trip.license_no}` : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="dti-context-card">
          <div className="dti-context-main">
            <div className="dti-context-icon">
              <User size={20} />
            </div>
            <div className="dti-context-text">
              <span className="dti-context-primary">
                {trip.first_name || driver?.first_name} {trip.last_name || driver?.last_name}
              </span>
              <span className="dti-context-secondary">
                {trip.driver_phone || driver?.phone_number || 'Driver'}
              </span>
            </div>
          </div>
        </div>

        <div className="dti-context-card">
          <div className="dti-context-main">
            <div className="dti-context-icon">
              <Calendar size={20} />
            </div>
            <div className="dti-context-text">
              <span className="dti-context-primary">{formatDate(trip.scheduled_date)}</span>
              <span className="dti-context-secondary">{trip.trip_type || 'Trip'}</span>
            </div>
          </div>
          {getStatusBadge()}
        </div>
      </div>

      {/* 2-Tab Individual Switcher: Pre-Trip vs Post-Trip */}
      <div className="dti-stepper dti-stepper-two">
        <button
          type="button"
          className={`dti-step-btn ${isPre ? 'active' : preDone ? 'done' : ''}`}
          onClick={() => setActivePhase('pre')}
        >
          <CheckCircle2 size={17} />
          <span>1. Pre-Trip Inspection &amp; Log</span>
          {preDone && <span className="dti-step-tag">Done</span>}
        </button>

        <button
          type="button"
          className={`dti-step-btn ${!isPre ? 'active' : postDone ? 'done' : ''}`}
          onClick={() => setActivePhase('post')}
        >
          <ClipboardCheck size={17} />
          <span>2. Post-Trip Inspection &amp; Log</span>
          {postDone && <span className="dti-step-tag">Done</span>}
        </button>
      </div>

      {/* Feedback Alerts */}
      <div ref={alertRef}>
        {successMsg && (
          <div className="dti-alert dti-alert-success">
            <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="dti-alert dti-alert-danger">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace — Shows ONLY Pre-Trip OR ONLY Post-Trip fields */}
      <div className="dti-workspace-grid">
        {/* LEFT CARD: Individual Trip Log Fields */}
        <div className="dti-card">
          <div className="dti-card-head">
            <h2 className="dti-card-title">
              <Calendar size={18} color="#2563EB" />
              {isPre ? 'Pre-Trip Log' : 'Post-Trip Log'} <span className="dti-card-sub">(Time &amp; Mileage)</span>
            </h2>
          </div>

          {isPre ? (
            <>
              <div className="dti-odo-single">
                <div className="dti-odo-box">
                  <label>Beginning Odometer</label>
                  <div className="dti-odo-input-wrap">
                    <Gauge size={16} color="#64748B" />
                    <input
                      type="text"
                      placeholder="e.g. 106807"
                      value={form.beginning_odometer}
                      onChange={(e) => setForm({ ...form, beginning_odometer: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="dti-times-list">
                <div className="dti-time-row">
                  <span className="dti-time-label"><Clock size={15} color="#64748B" /> Garage Out</span>
                  <input
                    type="text"
                    placeholder="11:51 AM"
                    value={form.garage_out_time}
                    onChange={(e) => setForm({ ...form, garage_out_time: e.target.value })}
                  />
                </div>

                <div className="dti-time-row">
                  <span className="dti-time-label"><Clock size={15} color="#64748B" /> Customer Pick-up</span>
                  <input
                    type="text"
                    placeholder="1:00 PM"
                    value={form.customer_pickup_time}
                    onChange={(e) => setForm({ ...form, customer_pickup_time: e.target.value })}
                  />
                </div>

                <div className="dti-time-row">
                  <span className="dti-time-label"><Clock size={15} color="#64748B" /> Est. Drop-off</span>
                  <input
                    type="text"
                    placeholder="12:00 AM"
                    value={form.est_dropoff_time}
                    onChange={(e) => setForm({ ...form, est_dropoff_time: e.target.value })}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="dti-odo-single">
                <div className="dti-odo-box">
                  <label>End Odometer</label>
                  <div className="dti-odo-input-wrap">
                    <Gauge size={16} color="#64748B" />
                    <input
                      type="text"
                      placeholder="e.g. 106950"
                      value={form.end_odometer}
                      onChange={(e) => setForm({ ...form, end_odometer: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="dti-times-list">
                <div className="dti-time-row">
                  <span className="dti-time-label"><Clock size={15} color="#64748B" /> Actual Drop-off</span>
                  <input
                    type="text"
                    placeholder="12:00 PM"
                    value={form.actual_dropoff_time}
                    onChange={(e) => setForm({ ...form, actual_dropoff_time: e.target.value })}
                  />
                </div>

                <div className="dti-time-row">
                  <span className="dti-time-label"><Clock size={15} color="#64748B" /> Garage In</span>
                  <input
                    type="text"
                    placeholder="12:20 PM"
                    value={form.garage_in_time}
                    onChange={(e) => setForm({ ...form, garage_in_time: e.target.value })}
                  />
                </div>
              </div>

              {/* Duty Hours Summary */}
              <div className="dti-duty-grid">
                <div className="dti-duty-cell">
                  <span className="dti-duty-label">On-Duty</span>
                  <input
                    type="text"
                    className="dti-duty-input"
                    placeholder="0 h"
                    value={form.on_duty_time}
                    onChange={(e) => setForm({ ...form, on_duty_time: e.target.value })}
                  />
                </div>

                <div className="dti-duty-cell">
                  <span className="dti-duty-label">Driving</span>
                  <input
                    type="text"
                    className="dti-duty-input"
                    placeholder="— h"
                    value={form.drive_time}
                    onChange={(e) => setForm({ ...form, drive_time: e.target.value })}
                  />
                </div>

                <div className="dti-duty-cell">
                  <span className="dti-duty-label">Off-Duty</span>
                  <input
                    type="text"
                    className="dti-duty-input"
                    placeholder="— h"
                    value={form.off_duty_time}
                    onChange={(e) => setForm({ ...form, off_duty_time: e.target.value })}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT CARD: Individual Vehicle Inspection Checklist */}
        <div className="dti-card">
          <div className="dti-card-head">
            <h2 className="dti-card-title">
              <ClipboardCheck size={18} color="#2563EB" />
              {isPre ? 'Pre-Trip Inspection Checklist' : 'Post-Trip Inspection Checklist'}
            </h2>

            <button
              type="button"
              className="dti-mark-all-btn"
              onClick={() => handleMarkAllOk(activePhase)}
            >
              <Check size={14} /> Mark All {isPre ? 'Pre-Trip' : 'Post-Trip'} OK
            </button>
          </div>

          {/* 14-Item Table (Only active phase shown) */}
          <div className="dti-table-wrap">
            <table className="dti-checklist-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Inspection Item</th>
                  <th className="center">{isPre ? 'Pre-Trip Status' : 'Post-Trip Status'}</th>
                </tr>
              </thead>
              <tbody>
                {TRIP_INSPECTION_ITEMS.map((item, idx) => {
                  const val = form[activeChecklistField][item.key] || '';

                  return (
                    <tr key={item.key}>
                      <td className="dti-item-num">{idx + 1}</td>
                      <td>
                        <span className="dti-item-name">{item.label}</span>
                        {item.sub && <span className="dti-item-sub"> {item.sub}</span>}
                      </td>
                      <td className="center">
                        <div className="dti-check-pair">
                          <button
                            type="button"
                            className={`dti-chk-btn ok ${val === 'ok' ? 'selected' : ''}`}
                            onClick={() => handleChecklistToggle(activePhase, item.key, 'ok')}
                          >
                            <Check size={12} /> OK
                          </button>
                          <button
                            type="button"
                            className={`dti-chk-btn def ${val === 'def' ? 'selected' : ''}`}
                            onClick={() => handleChecklistToggle(activePhase, item.key, 'def')}
                          >
                            Def
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Notes / Defects & Photos for active phase */}
          <div className="dti-notes-photos">
            <label style={{ fontSize: '0.825rem', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <FileText size={15} color="#64748B" />
              {isPre ? 'Pre-Trip Notes / Defects (if any)' : 'Post-Trip Notes / Defects (if any)'}
            </label>

            <div className="dti-notes-box">
              <textarea
                placeholder="Add notes, defect details, or action taken..."
                value={form[activeNotesField]}
                onChange={(e) => setForm({ ...form, [activeNotesField]: e.target.value })}
              />

              <label className="dti-upload-label">
                <Camera size={20} />
                <span>{uploading ? 'Uploading...' : 'Add Photos'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handlePhotoUpload}
                  disabled={uploading}
                />
              </label>
            </div>

            {activePhotos && activePhotos.length > 0 && (
              <div className="dti-photos-grid">
                {activePhotos.map((photoUrl, idx) => (
                  <div className="dti-photo-thumb" key={`${photoUrl}-${idx}`}>
                    <img
                      src={photoUrl.startsWith('http') ? photoUrl : `${baseUrl}${photoUrl}`}
                      alt={`Inspection ${idx + 1}`}
                    />
                    <button
                      type="button"
                      className="dti-photo-del"
                      onClick={() => handleRemovePhoto(activePhase, idx)}
                      title="Remove photo"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Single Save Button Footer */}
      <div className="dti-footer-actions dti-footer-single">
        <button
          type="submit"
          className="dti-btn-pretrip dti-btn-save-only"
          disabled={saving}
        >
          <Save size={18} />
          <span>{saving ? 'Saving...' : 'Save Inspection & Log'}</span>
        </button>
      </div>
    </form>
  );
};

export default DriverTripInspection;
