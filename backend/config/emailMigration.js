const db = require('./db');

const DEFAULT_EMAIL_TEMPLATES = [
  {
    template_key: 'driver_invite',
    name: 'Driver Portal Invite / Credentials',
    recipient_role: 'driver',
    subject: 'Welcome to {{carrier_name}} — Your Driver Portal Login',
    available_variables: '{{driver_name}}, {{carrier_name}}, {{login_url}}, {{username}}, {{password}}, {{driver_id_number}}',
    body_html: `
      <p>Hello <strong>{{driver_name}}</strong>,</p>
      <p>Your driver account has been created/updated by <strong>{{carrier_name}}</strong>. You can now log into your dedicated Driver Portal to view assigned trips, complete Pre-Trip &amp; Post-Trip inspections, sign agreements, and log repair/lube records.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Driver ID:</strong> {{driver_id_number}}</p>
        <p style="margin:4px 0;"><strong>Username / Email:</strong> {{username}}</p>
        <p style="margin:4px 0;"><strong>Password:</strong> {{password}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{login_url}}" style="background:#2563eb;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">Open Driver Portal</a>
      </div>
      <p style="color:#64748b;font-size:13px;">Please keep your login credentials confidential.</p>
    `
  },
  {
    template_key: 'trip_assigned',
    name: 'New Trip Assigned / Updated (To Driver)',
    recipient_role: 'driver',
    subject: 'New Trip Assigned: {{trip_id}} ({{scheduled_date}})',
    available_variables: '{{driver_name}}, {{carrier_name}}, {{trip_id}}, {{trip_type}}, {{scheduled_date}}, {{start_time}}, {{end_time}}, {{vehicle_info}}, {{passenger_capacity}}, {{pickup_address}}, {{dropoff_address}}, {{notes}}, {{portal_url}}',
    body_html: `
      <p>Hello <strong>{{driver_name}}</strong>,</p>
      <p><strong>{{carrier_name}}</strong> has assigned/updated a trip for you. Please review the trip details below and accept it in your Driver Portal.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Trip ID:</strong> {{trip_id}} ({{trip_type}})</p>
        <p style="margin:4px 0;"><strong>Date &amp; Time:</strong> {{scheduled_date}} | {{start_time}} - {{end_time}}</p>
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
        <p style="margin:4px 0;"><strong>Passengers:</strong> {{passenger_capacity}}</p>
        <p style="margin:4px 0;"><strong>Pickup Location:</strong> {{pickup_address}}</p>
        <p style="margin:4px 0;"><strong>Drop-off Location:</strong> {{dropoff_address}}</p>
        <p style="margin:4px 0;"><strong>Notes:</strong> {{notes}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{portal_url}}" style="background:#2563eb;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View &amp; Accept Trip</a>
      </div>
    `
  },
  {
    template_key: 'trip_cancelled',
    name: 'Trip Cancelled / Removed (To Driver)',
    recipient_role: 'driver',
    subject: 'Trip Cancelled: {{trip_id}} ({{scheduled_date}})',
    available_variables: '{{driver_name}}, {{carrier_name}}, {{trip_id}}, {{scheduled_date}}, {{pickup_address}}, {{dropoff_address}}',
    body_html: `
      <p>Hello <strong>{{driver_name}}</strong>,</p>
      <p>Please note that the following trip scheduled by <strong>{{carrier_name}}</strong> has been <strong>cancelled / removed</strong>:</p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #dc2626;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Trip ID:</strong> {{trip_id}}</p>
        <p style="margin:4px 0;"><strong>Scheduled Date:</strong> {{scheduled_date}}</p>
        <p style="margin:4px 0;"><strong>Route:</strong> {{pickup_address}} &rarr; {{dropoff_address}}</p>
      </div>
      <p style="color:#64748b;font-size:13px;">Check your Driver Portal for your latest active schedule.</p>
    `
  },
  {
    template_key: 'fleet_assigned',
    name: 'Vehicle / Fleet Assigned (To Driver)',
    recipient_role: 'driver',
    subject: 'Vehicle Assigned: {{vehicle_info}}',
    available_variables: '{{driver_name}}, {{carrier_name}}, {{vehicle_info}}, {{assignment_start}}, {{assignment_end}}, {{notes}}, {{portal_url}}',
    body_html: `
      <p>Hello <strong>{{driver_name}}</strong>,</p>
      <p><strong>{{carrier_name}}</strong> has assigned a fleet vehicle to you:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #16a34a;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
        <p style="margin:4px 0;"><strong>Assignment Start:</strong> {{assignment_start}}</p>
        <p style="margin:4px 0;"><strong>Assignment End:</strong> {{assignment_end}}</p>
        <p style="margin:4px 0;"><strong>Notes:</strong> {{notes}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{portal_url}}" style="background:#0f172a;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">Open Driver Portal</a>
      </div>
    `
  },
  {
    template_key: 'driver_trip_response',
    name: 'Driver Accepted / Rejected Trip (To Owner)',
    recipient_role: 'owner',
    subject: 'Trip {{trip_id}} {{action_label}} by {{driver_name}}',
    available_variables: '{{owner_name}}, {{driver_name}}, {{trip_id}}, {{action_label}}, {{scheduled_date}}, {{vehicle_info}}, {{trips_url}}',
    body_html: `
      <p>Hello <strong>{{owner_name}}</strong>,</p>
      <p>Driver <strong>{{driver_name}}</strong> has <strong>{{action_label}}</strong> trip <strong>{{trip_id}}</strong>.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Trip ID:</strong> {{trip_id}}</p>
        <p style="margin:4px 0;"><strong>Status:</strong> {{action_label}}</p>
        <p style="margin:4px 0;"><strong>Scheduled Date:</strong> {{scheduled_date}}</p>
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{trips_url}}" style="background:#2563eb;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View Trips</a>
      </div>
    `
  },
  {
    template_key: 'driver_pre_trip_completed',
    name: 'Pre-Trip Inspection Completed (To Owner)',
    recipient_role: 'owner',
    subject: 'Pre-Trip Inspection Completed: {{trip_id}} — {{driver_name}}',
    available_variables: '{{owner_name}}, {{driver_name}}, {{trip_id}}, {{vehicle_info}}, {{beginning_odometer}}, {{garage_out_time}}, {{customer_pickup_time}}, {{defect_summary}}, {{notes}}, {{trips_url}}',
    body_html: `
      <p>Hello <strong>{{owner_name}}</strong>,</p>
      <p>Driver <strong>{{driver_name}}</strong> has completed the <strong>Pre-Trip Inspection</strong> and started trip <strong>{{trip_id}}</strong>.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
        <p style="margin:4px 0;"><strong>Beginning Odometer:</strong> {{beginning_odometer}}</p>
        <p style="margin:4px 0;"><strong>Garage Out:</strong> {{garage_out_time}} | <strong>Pick-up:</strong> {{customer_pickup_time}}</p>
        <p style="margin:4px 0;"><strong>Checklist Result:</strong> {{defect_summary}}</p>
        <p style="margin:4px 0;"><strong>Notes / Defects:</strong> {{notes}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{trips_url}}" style="background:#2563eb;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View Inspection Report</a>
      </div>
    `
  },
  {
    template_key: 'driver_post_trip_completed',
    name: 'Post-Trip Inspection & Trip Completed (To Owner)',
    recipient_role: 'owner',
    subject: 'Post-Trip Inspection & Trip Completed: {{trip_id}} — {{driver_name}}',
    available_variables: '{{owner_name}}, {{driver_name}}, {{trip_id}}, {{vehicle_info}}, {{end_odometer}}, {{actual_dropoff_time}}, {{garage_in_time}}, {{on_duty_time}}, {{drive_time}}, {{off_duty_time}}, {{defect_summary}}, {{notes}}, {{trips_url}}',
    body_html: `
      <p>Hello <strong>{{owner_name}}</strong>,</p>
      <p>Driver <strong>{{driver_name}}</strong> has completed the <strong>Post-Trip Inspection</strong> and finished trip <strong>{{trip_id}}</strong>.</p>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #16a34a;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
        <p style="margin:4px 0;"><strong>End Odometer:</strong> {{end_odometer}}</p>
        <p style="margin:4px 0;"><strong>Actual Drop-off:</strong> {{actual_dropoff_time}} | <strong>Garage In:</strong> {{garage_in_time}}</p>
        <p style="margin:4px 0;"><strong>Duty Hours:</strong> On-Duty: {{on_duty_time}} | Driving: {{drive_time}} | Off-Duty: {{off_duty_time}}</p>
        <p style="margin:4px 0;"><strong>Checklist Result:</strong> {{defect_summary}}</p>
        <p style="margin:4px 0;"><strong>Notes / Defects:</strong> {{notes}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{trips_url}}" style="background:#16a34a;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View Full Trip Log</a>
      </div>
    `
  },
  {
    template_key: 'driver_repair_logged',
    name: 'Driver Logged Repair Record (To Owner)',
    recipient_role: 'owner',
    subject: 'New Repair Record Logged by {{driver_name}} ({{vehicle_info}})',
    available_variables: '{{owner_name}}, {{driver_name}}, {{vehicle_info}}, {{repair_date}}, {{repair_amt}}, {{notes}}, {{app_url}}',
    body_html: `
      <p>Hello <strong>{{owner_name}}</strong>,</p>
      <p>Driver <strong>{{driver_name}}</strong> logged a new <strong>Vehicle Repair Record</strong>.</p>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #d97706;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
        <p style="margin:4px 0;"><strong>Repair Date:</strong> {{repair_date}}</p>
        <p style="margin:4px 0;"><strong>Amount:</strong> {{repair_amt}}</p>
        <p style="margin:4px 0;"><strong>Notes:</strong> {{notes}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{app_url}}" style="background:#0f172a;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View Repair Logs</a>
      </div>
    `
  },
  {
    template_key: 'driver_lube_logged',
    name: 'Driver Logged Lube Record (To Owner)',
    recipient_role: 'owner',
    subject: 'New Lube Record Logged by {{driver_name}} ({{vehicle_info}})',
    available_variables: '{{owner_name}}, {{driver_name}}, {{vehicle_info}}, {{lube_date}}, {{notes}}, {{app_url}}',
    body_html: `
      <p>Hello <strong>{{owner_name}}</strong>,</p>
      <p>Driver <strong>{{driver_name}}</strong> logged a new <strong>Lube / Oil Service Record</strong>.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #2563eb;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Vehicle:</strong> {{vehicle_info}}</p>
        <p style="margin:4px 0;"><strong>Service Date:</strong> {{lube_date}}</p>
        <p style="margin:4px 0;"><strong>Notes:</strong> {{notes}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{app_url}}" style="background:#0f172a;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View Lube Logs</a>
      </div>
    `
  },
  {
    template_key: 'driver_agreement_signed',
    name: 'Driver Signed Agreement (To Owner)',
    recipient_role: 'owner',
    subject: 'Agreement Signed: {{agreement_type}} by {{driver_name}}',
    available_variables: '{{owner_name}}, {{driver_name}}, {{agreement_type}}, {{signed_date}}, {{app_url}}',
    body_html: `
      <p>Hello <strong>{{owner_name}}</strong>,</p>
      <p>Driver <strong>{{driver_name}}</strong> has electronically signed the <strong>{{agreement_type}}</strong>.</p>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #16a34a;border-radius:8px;padding:16px;margin:18px 0;">
        <p style="margin:4px 0;"><strong>Driver:</strong> {{driver_name}}</p>
        <p style="margin:4px 0;"><strong>Agreement:</strong> {{agreement_type}}</p>
        <p style="margin:4px 0;"><strong>Signed Date:</strong> {{signed_date}}</p>
      </div>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{app_url}}" style="background:#16a34a;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">View Driver Compliance</a>
      </div>
    `
  },
  {
    template_key: 'team_invite',
    name: 'Team / Mechanic Account Invitation',
    recipient_role: 'team',
    subject: 'You are invited to collaborate on {{carrier_name}}',
    available_variables: '{{carrier_name}}, {{invite_email}}, {{role_name}}, {{invite_link}}',
    body_html: `
      <p>Hello,</p>
      <p><strong>{{carrier_name}}</strong> has invited you (<strong>{{invite_email}}</strong>) to join their Fleet &amp; Safety Management portal as <strong>{{role_name}}</strong>.</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="{{invite_link}}" style="background:#2563eb;color:#ffffff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">Accept Invitation</a>
      </div>
      <p style="color:#64748b;font-size:13px;">Or copy this link into your browser: <a href="{{invite_link}}">{{invite_link}}</a></p>
    `
  }
];

const runEmailMigrations = async () => {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS inspection_email_templates (
        id INT AUTO_INCREMENT PRIMARY KEY,
        template_key VARCHAR(100) NOT NULL UNIQUE,
        name VARCHAR(150) NOT NULL,
        recipient_role ENUM('driver', 'owner', 'team', 'system') DEFAULT 'driver',
        subject VARCHAR(255) NOT NULL,
        body_html LONGTEXT NOT NULL,
        available_variables TEXT NULL,
        is_active TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS inspection_email_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        template_key VARCHAR(100) NULL,
        recipient_email VARCHAR(255) NOT NULL,
        recipient_role VARCHAR(50) NULL,
        subject VARCHAR(255) NOT NULL,
        status ENUM('sent', 'failed', 'skipped') DEFAULT 'sent',
        error_message TEXT NULL,
        related_id VARCHAR(100) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_template_key (template_key),
        INDEX idx_status (status),
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Safely add klaviyo_template_id column if not exists
    try {
      await db.query(`ALTER TABLE inspection_email_templates ADD COLUMN klaviyo_template_id VARCHAR(100) NULL`);
    } catch (_) {}

    // Seed default templates if not already present
    for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
      await db.query(
        `INSERT IGNORE INTO inspection_email_templates
         (template_key, name, recipient_role, subject, body_html, available_variables, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [
          tpl.template_key,
          tpl.name,
          tpl.recipient_role,
          tpl.subject,
          tpl.body_html.trim(),
          tpl.available_variables
        ]
      );
    }

    console.log("[EmailMigration] Tables 'inspection_email_templates' and 'inspection_email_logs' are ready.");
  } catch (err) {
    console.error('[EmailMigration] Error:', err.message);
  }
};

module.exports = { runEmailMigrations, DEFAULT_EMAIL_TEMPLATES };

