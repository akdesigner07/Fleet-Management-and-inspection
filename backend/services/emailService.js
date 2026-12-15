const nodemailer = require('nodemailer');
const db = require('../config/db');

const getTransporter = () => {
  const smtpHost = process.env.SMTP_HOST || 'sandbox.smtp.mailtrap.io';
  const smtpPort = parseInt(process.env.SMTP_PORT || '2525', 10);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    return nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      auth: { user: smtpUser, pass: smtpPass }
    });
  }
  return null;
};

const renderPlaceholders = (templateStr = '', variables = {}) => {
  return String(templateStr).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = variables[key];
    return val !== undefined && val !== null && val !== '' ? String(val) : '—';
  });
};

const wrapInBaseLayout = (innerHtml, headerTitle = 'Global Limos Fleet & Safety') => `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f1f5f9;padding:24px 12px;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 14px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);padding:20px 24px;color:#ffffff;">
        <h2 style="margin:0;font-size:18px;font-weight:700;letter-spacing:-0.01em;">${headerTitle}</h2>
      </div>
      <div style="padding:24px;color:#1e293b;font-size:15px;line-height:1.6;">
        ${innerHtml}
      </div>
      <div style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
        This is an automated notification from Global Limos Safety &amp; Fleet Management Portal.
      </div>
    </div>
  </div>
`;

const logEmail = async ({ templateKey, to, recipientRole, subject, status, errorMessage, relatedId }) => {
  try {
    await db.query(
      `INSERT INTO inspection_email_logs
       (template_key, recipient_email, recipient_role, subject, status, error_message, related_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [templateKey || null, to || 'unknown', recipientRole || null, subject || '(no subject)', status, errorMessage || null, relatedId ? String(relatedId) : null]
    );
  } catch (err) {
    console.error('[EmailService] Failed to write email log:', err.message);
  }
};

/**
 * Send email using DB template from `inspection_email_templates` and record in `inspection_email_logs`.
 * Non-throwing by default so API workflows never crash if SMTP fails.
 */
const sendTemplatedEmail = async ({
  templateKey,
  to,
  recipientRole = 'driver',
  variables = {},
  relatedId = null,
  fallbackSubject = 'Notification from Global Limos',
  fallbackHtml = '<p>Notification update.</p>'
}) => {
  if (!to || !String(to).includes('@')) {
    return { success: false, error: 'Invalid or missing recipient email' };
  }

  let subjectTpl = fallbackSubject;
  let bodyTpl = fallbackHtml;
  let headerTitle = 'Global Limos Fleet & Safety';

  try {
    const [rows] = await db.query(
      `SELECT name, subject, body_html, is_active FROM inspection_email_templates WHERE template_key = ? LIMIT 1`,
      [templateKey]
    );

    if (rows.length > 0) {
      const tpl = rows[0];
      if (!tpl.is_active) {
        const renderedSub = renderPlaceholders(tpl.subject, variables);
        await logEmail({
          templateKey,
          to,
          recipientRole,
          subject: renderedSub,
          status: 'skipped',
          errorMessage: 'Template disabled by Super Admin',
          relatedId
        });
        return { success: false, skipped: true };
      }
      subjectTpl = tpl.subject;
      bodyTpl = tpl.body_html;
      headerTitle = tpl.name || headerTitle;
    }
  } catch (dbErr) {
    console.error('[EmailService] Template lookup failed, using fallback:', dbErr.message);
  }

  const finalSubject = renderPlaceholders(subjectTpl, variables);
  const finalBody = renderPlaceholders(bodyTpl, variables);
  const fullHtml = wrapInBaseLayout(finalBody, headerTitle);

  const emailProvider = (process.env.EMAIL_PROVIDER || 'smtp').toLowerCase().trim();
  const klaviyoApiKey = (process.env.KLAVIYO_PRIVATE_API_KEY || '').trim();

  // Option 1: Klaviyo Events API
  if (emailProvider === 'klaviyo') {
    if (!klaviyoApiKey) {
      await logEmail({
        templateKey,
        to,
        recipientRole,
        subject: finalSubject,
        status: 'failed',
        errorMessage: 'KLAVIYO_PRIVATE_API_KEY is missing in .env',
        relatedId
      });
      return { success: false, error: 'KLAVIYO_PRIVATE_API_KEY is missing in .env' };
    }

    try {
      const payload = {
        data: {
          type: 'event',
          attributes: {
            properties: {
              template_key: templateKey,
              subject: finalSubject,
              recipient_role: recipientRole,
              related_id: relatedId ? String(relatedId) : null,
              ...variables
            },
            metric: {
              data: {
                type: 'metric',
                attributes: {
                  name: headerTitle || templateKey
                }
              }
            },
            profile: {
              data: {
                type: 'profile',
                attributes: {
                  email: String(to).trim()
                }
              }
            },
            unique_id: `${templateKey}-${Date.now()}-${Math.round(Math.random() * 1e6)}`
          }
        }
      };

      const resp = await fetch('https://a.klaviyo.com/api/events/', {
        method: 'POST',
        headers: {
          Authorization: `Klaviyo-API-Key ${klaviyoApiKey}`,
          accept: 'application/json',
          'content-type': 'application/json',
          revision: '2024-10-15'
        },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Klaviyo API ${resp.status}: ${errText}`);
      }

      await logEmail({
        templateKey,
        to,
        recipientRole,
        subject: `[Klaviyo] ${finalSubject}`,
        status: 'sent',
        relatedId
      });
      return { success: true, provider: 'klaviyo' };
    } catch (kErr) {
      console.error(`[EmailService] Klaviyo send failed (${templateKey} -> ${to}):`, kErr.message);
      await logEmail({
        templateKey,
        to,
        recipientRole,
        subject: `[Klaviyo] ${finalSubject}`,
        status: 'failed',
        errorMessage: kErr.message,
        relatedId
      });
      return { success: false, error: kErr.message };
    }
  }

  // Option 2: Standard SMTP (Nodemailer)
  const transporter = getTransporter();
  const smtpFrom = process.env.SMTP_FROM || 'Global Limos Safety <noreply@globallimos.com>';

  if (!transporter) {
    console.log(`[EMAIL SIMULATION] To: ${to} | Subject: ${finalSubject}`);
    await logEmail({
      templateKey,
      to,
      recipientRole,
      subject: finalSubject,
      status: 'skipped',
      errorMessage: 'SMTP credentials not configured',
      relatedId
    });
    return { success: false, simulated: true };
  }

  try {
    const info = await transporter.sendMail({
      from: smtpFrom,
      to,
      subject: finalSubject,
      html: fullHtml,
      text: finalSubject
    });
    await logEmail({
      templateKey,
      to,
      recipientRole,
      subject: finalSubject,
      status: 'sent',
      relatedId
    });
    return { success: true, messageId: info.messageId };
  } catch (err) {
    console.error(`[EmailService] SMTP send failed (${templateKey} -> ${to}):`, err.message);
    await logEmail({
      templateKey,
      to,
      recipientRole,
      subject: finalSubject,
      status: 'failed',
      errorMessage: err.message,
      relatedId
    });
    return { success: false, error: err.message };
  }
};

/**
 * Helper to fetch owner email & name by ownerId
 */
const getOwnerContact = async (ownerId) => {
  try {
    const [rows] = await db.query(
      `SELECT u.email, u.firstname, u.lastname, u.business_name, c.carrier_name, c.email as carrier_email
       FROM global_limo_user u
       LEFT JOIN carriers c ON c.user_id = u.id
       WHERE u.id = ? LIMIT 1`,
      [ownerId]
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      email: r.email || r.carrier_email,
      name: r.carrier_name || r.business_name || `${r.firstname || ''} ${r.lastname || ''}`.trim() || 'Fleet Owner'
    };
  } catch {
    return null;
  }
};

/**
 * Convert {{var_name}} placeholders to Klaviyo Flow event syntax: {{ event.var_name|default:'—' }}
 * Uses single quotes so double-quoted HTML attributes like href="..." never break.
 */
const toKlaviyoEventHtml = (bodyHtml, headerTitle) => {
  const urlKeys = new Set(['login_url', 'portal_url', 'trips_url', 'app_url', 'invite_link']);
  const converted = String(bodyHtml || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const fallback = urlKeys.has(key) ? '#' : '—';
    return `{{ event.${key}|default:'${fallback}' }}`;
  });
  return wrapInBaseLayout(converted, headerTitle);
};

/**
 * Create or update a single template in Klaviyo Templates API
 */
const syncTemplateToKlaviyo = async (tpl) => {
  const klaviyoApiKey = (process.env.KLAVIYO_PRIVATE_API_KEY || '').trim();
  if (!klaviyoApiKey) {
    return { success: false, error: 'KLAVIYO_PRIVATE_API_KEY is missing in backend/.env' };
  }

  const html = toKlaviyoEventHtml(tpl.body_html, tpl.name);
  const headers = {
    Authorization: `Klaviyo-API-Key ${klaviyoApiKey}`,
    accept: 'application/json',
    'content-type': 'application/json',
    revision: '2024-10-15'
  };

  try {
    // Update existing Klaviyo template if klaviyo_template_id exists
    if (tpl.klaviyo_template_id) {
      const patchRes = await fetch(`https://a.klaviyo.com/api/templates/${tpl.klaviyo_template_id}/`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          data: {
            type: 'template',
            id: tpl.klaviyo_template_id,
            attributes: {
              name: tpl.name,
              html
            }
          }
        })
      });
      if (patchRes.ok) {
        return { success: true, action: 'updated', klaviyo_template_id: tpl.klaviyo_template_id };
      }
      // If 404 (deleted in Klaviyo), fall through to recreate
      if (patchRes.status !== 404) {
        const errText = await patchRes.text();
        return { success: false, error: `Klaviyo API ${patchRes.status}: ${errText}` };
      }
    }

    // Create new template in Klaviyo
    const postRes = await fetch('https://a.klaviyo.com/api/templates/', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        data: {
          type: 'template',
          attributes: {
            name: tpl.name,
            editor_type: 'CODE',
            html,
            text: tpl.subject || tpl.name
          }
        }
      })
    });

    if (!postRes.ok) {
      const errText = await postRes.text();
      return { success: false, error: `Klaviyo API ${postRes.status}: ${errText}` };
    }

    const created = await postRes.json();
    const newId = created?.data?.id || null;
    if (newId) {
      await db.query(
        `UPDATE inspection_email_templates SET klaviyo_template_id = ? WHERE id = ?`,
        [newId, tpl.id]
      );
    }
    return { success: true, action: 'created', klaviyo_template_id: newId };
  } catch (err) {
    return { success: false, error: err.message };
  }
};

const syncAllTemplatesToKlaviyo = async () => {
  const [rows] = await db.query(`SELECT * FROM inspection_email_templates ORDER BY id ASC`);
  const results = [];
  for (const tpl of rows) {
    const r = await syncTemplateToKlaviyo(tpl);
    results.push({ template_key: tpl.template_key, name: tpl.name, ...r });
    // Stop early if permission_denied (missing scopes)
    if (!r.success && String(r.error || '').includes('missing required scopes')) {
      return {
        success: false,
        permissionError: true,
        message: 'Klaviyo Private API Key is missing "templates:read" and "templates:write" scopes. Please update the API key scopes in Klaviyo Settings -> API Keys.',
        results
      };
    }
  }
  const okCount = results.filter((r) => r.success).length;
  return {
    success: okCount === results.length,
    syncedCount: okCount,
    totalCount: results.length,
    results
  };
};

/**
 * Trigger a sample event for every template in inspection_email_templates so all Metrics exist in Klaviyo
 */
const createAllKlaviyoMetrics = async () => {
  const klaviyoApiKey = (process.env.KLAVIYO_PRIVATE_API_KEY || '').trim();
  if (!klaviyoApiKey) {
    return { success: false, error: 'KLAVIYO_PRIVATE_API_KEY is missing in backend/.env' };
  }

  const [rows] = await db.query(`SELECT * FROM inspection_email_templates ORDER BY id ASC`);
  const sampleEmail = 'klaviyo-metrics-init@globallimos.com';
  const results = [];

  for (const tpl of rows) {
    try {
      const payload = {
        data: {
          type: 'event',
          attributes: {
            properties: {
              template_key: tpl.template_key,
              subject: tpl.subject,
              recipient_role: tpl.recipient_role,
              driver_name: 'Sample Driver',
              owner_name: 'Fleet Owner',
              carrier_name: 'Global Limos Safety',
              trip_id: 'TRIP-SAMPLE',
              trip_type: 'Airport Transfer',
              scheduled_date: new Date().toISOString().split('T')[0],
              start_time: '09:00 AM',
              end_time: '12:00 PM',
              vehicle_info: 'Unit #001 — Sample Vehicle',
              passenger_capacity: '4',
              pickup_address: 'Sample Pickup Location',
              dropoff_address: 'Sample Drop-off Location',
              beginning_odometer: '100000',
              end_odometer: '100120',
              garage_out_time: '08:30 AM',
              customer_pickup_time: '09:00 AM',
              actual_dropoff_time: '11:45 AM',
              garage_in_time: '12:15 PM',
              on_duty_time: '3.75 h',
              drive_time: '2.50 h',
              off_duty_time: '0 h',
              defect_summary: 'All 14 items passed (OK)',
              notes: 'Initial metric setup event',
              portal_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/driver/trips`,
              trips_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/trips`,
              login_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/driver/login`,
              app_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/`
            },
            metric: {
              data: {
                type: 'metric',
                attributes: {
                  name: tpl.name || tpl.template_key
                }
              }
            },
            profile: {
              data: {
                type: 'profile',
                attributes: {
                  email: sampleEmail
                }
              }
            },
            unique_id: `metric-init-${tpl.template_key}-${Date.now()}`
          }
        }
      };

      const resp = await fetch('https://a.klaviyo.com/api/events/', {
        method: 'POST',
        headers: {
          Authorization: `Klaviyo-API-Key ${klaviyoApiKey}`,
          accept: 'application/json',
          'content-type': 'application/json',
          revision: '2024-10-15'
        },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errText = await resp.text();
        results.push({ template_key: tpl.template_key, metric_name: tpl.name, success: false, error: errText });
      } else {
        results.push({ template_key: tpl.template_key, metric_name: tpl.name, success: true });
      }
    } catch (err) {
      results.push({ template_key: tpl.template_key, metric_name: tpl.name, success: false, error: err.message });
    }
  }

  const okCount = results.filter((r) => r.success).length;
  return {
    success: okCount === results.length,
    createdCount: okCount,
    totalCount: results.length,
    results
  };
};

module.exports = {
  sendTemplatedEmail,
  renderPlaceholders,
  wrapInBaseLayout,
  getOwnerContact,
  syncTemplateToKlaviyo,
  syncAllTemplatesToKlaviyo,
  createAllKlaviyoMetrics
};

