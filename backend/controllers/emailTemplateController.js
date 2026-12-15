const db = require('../config/db');
const { sendTemplatedEmail, syncTemplateToKlaviyo, syncAllTemplatesToKlaviyo, createAllKlaviyoMetrics } = require('../services/emailService');

// 1. Get all email templates (Super Admin only)
const getEmailTemplates = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT * FROM inspection_email_templates ORDER BY recipient_role ASC, id ASC`
    );
    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getEmailTemplates error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 2. Update an email template (Super Admin only)
const updateEmailTemplate = async (req, res) => {
  const { id } = req.params;
  const { name, subject, body_html, is_active } = req.body;

  if (!subject || !body_html) {
    return res.status(400).json({ status: 'error', message: 'Subject and HTML Body are required.' });
  }

  try {
    const [result] = await db.query(
      `UPDATE inspection_email_templates
       SET name = COALESCE(?, name),
           subject = ?,
           body_html = ?,
           is_active = ?
       WHERE id = ?`,
      [name ? name.trim() : null, subject.trim(), body_html, is_active ? 1 : 0, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Template not found.' });
    }

    // Best-effort sync to Klaviyo if klaviyo provider is enabled
    let klaviyoMsg = '';
    if ((process.env.EMAIL_PROVIDER || '').toLowerCase() === 'klaviyo') {
      const [updatedRows] = await db.query(`SELECT * FROM inspection_email_templates WHERE id = ? LIMIT 1`, [id]);
      if (updatedRows.length > 0) {
        const kRes = await syncTemplateToKlaviyo(updatedRows[0]);
        if (kRes.success) {
          klaviyoMsg = ` (Synced to Klaviyo: ${kRes.klaviyo_template_id})`;
        }
      }
    }

    return res.json({ status: 'success', message: `Email template updated successfully.${klaviyoMsg}` });
  } catch (error) {
    console.error('updateEmailTemplate error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 3. Send a Test Email using a template (Super Admin only)
const sendTestTemplateEmail = async (req, res) => {
  const { id } = req.params;
  const { to } = req.body;

  if (!to || !String(to).includes('@')) {
    return res.status(400).json({ status: 'error', message: 'Please provide a valid test recipient email.' });
  }

  try {
    const [rows] = await db.query(
      `SELECT * FROM inspection_email_templates WHERE id = ? LIMIT 1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Template not found.' });
    }

    const tpl = rows[0];
    const sampleVariables = {
      driver_name: 'John Smith',
      owner_name: 'Global Limos Admin',
      carrier_name: 'Global Limos Safety',
      login_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/driver/login`,
      portal_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/driver/trips`,
      trips_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/trips`,
      app_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/`,
      username: 'driver.john',
      password: '********',
      driver_id_number: 'DVR-1024',
      trip_id: 'TRIP-9999',
      trip_type: 'Airport Transfer',
      scheduled_date: new Date().toISOString().split('T')[0],
      start_time: '09:00 AM',
      end_time: '12:00 PM',
      vehicle_info: 'Unit #001 — 2024 Mercedes Sprinter (Plate: 7ABC123)',
      passenger_capacity: '6',
      pickup_address: '123 Main St, San Francisco, CA',
      dropoff_address: 'SFO International Airport',
      notes: 'Test notification from Super Admin',
      action_label: 'Accepted',
      beginning_odometer: '106,807',
      end_odometer: '106,920',
      garage_out_time: '08:30 AM',
      customer_pickup_time: '09:00 AM',
      actual_dropoff_time: '11:45 AM',
      garage_in_time: '12:15 PM',
      on_duty_time: '3.75 h',
      drive_time: '2.50 h',
      off_duty_time: '0 h',
      defect_summary: 'All 14 items passed (OK)',
      repair_date: new Date().toISOString().split('T')[0],
      repair_amt: '$150.00',
      lube_date: new Date().toISOString().split('T')[0],
      agreement_type: 'Driver Safety & Drug Policy',
      signed_date: new Date().toLocaleDateString(),
      invite_email: to,
      role_name: 'Mechanic / Inspector',
      invite_link: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/signup`,
      assignment_start: '2026-12-01 08:00 AM',
      assignment_end: '2026-12-05 06:00 PM'
    };

    const result = await sendTemplatedEmail({
      templateKey: tpl.template_key,
      to: to.trim(),
      recipientRole: 'system',
      variables: sampleVariables,
      relatedId: `test-${tpl.id}`
    });

    if (result.skipped) {
      return res.json({ status: 'success', message: 'Template is currently disabled or SMTP not configured (logged as skipped).' });
    }
    if (!result.success) {
      return res.status(500).json({ status: 'error', message: `Failed to send test email: ${result.error}` });
    }

    return res.json({ status: 'success', message: `Test email sent to ${to.trim()}!` });
  } catch (error) {
    console.error('sendTestTemplateEmail error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 4. Get Email Logs (Super Admin only)
const getEmailLogs = async (req, res) => {
  try {
    const { status, search } = req.query;
    let sql = `SELECT * FROM inspection_email_logs WHERE 1=1`;
    const params = [];

    if (status && status !== 'all') {
      sql += ` AND status = ?`;
      params.push(status);
    }

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      sql += ` AND (recipient_email LIKE ? OR subject LIKE ? OR template_key LIKE ?)`;
      params.push(q, q, q);
    }

    sql += ` ORDER BY id DESC LIMIT 200`;
    const [rows] = await db.query(sql, params);
    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getEmailLogs error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 5. Sync all templates & create metrics in Klaviyo (Super Admin only)
const syncKlaviyoTemplates = async (req, res) => {
  try {
    const result = await syncAllTemplatesToKlaviyo();
    if (!result.success && result.permissionError) {
      return res.status(403).json({
        status: 'error',
        message: result.message
      });
    }
    const metricRes = await createAllKlaviyoMetrics();
    return res.json({
      status: result.success ? 'success' : 'error',
      message: result.success
        ? `Synced ${result.syncedCount}/${result.totalCount} templates & initialized ${metricRes.createdCount || 0}/${metricRes.totalCount || 0} metrics in Klaviyo!`
        : `Synced ${result.syncedCount}/${result.totalCount} templates. Some failed.`,
      data: { templates: result.results, metrics: metricRes.results }
    });
  } catch (error) {
    console.error('syncKlaviyoTemplates error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = {
  getEmailTemplates,
  updateEmailTemplate,
  sendTestTemplateEmail,
  getEmailLogs,
  syncKlaviyoTemplates
};

