const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const { generateAgreementPDF } = require('./driverController');
const { sendTemplatedEmail, getOwnerContact } = require('../services/emailService');

// 1. Driver Login
const driverLogin = async (req, res) => {
  const { loginId, password } = req.body; // loginId can be username or email

  if (!loginId || !password) {
    return res.status(400).json({ status: 'error', message: 'Username/Email and Password are required' });
  }

  try {
    const trimmedId = loginId.trim();
    const [rows] = await db.query(
      `SELECT d.*, c.carrier_name, c.license_number AS dot_number, u.business_name
       FROM drivers d
       LEFT JOIN carriers c ON c.user_id = d.owner_id
       LEFT JOIN global_limo_user u ON u.id = d.owner_id
       WHERE (d.username = ? OR d.email = ?) AND d.status = 'active'
       LIMIT 1`,
      [trimmedId, trimmedId]
    );

    if (rows.length === 0) {
      return res.status(401).json({ status: 'error', message: 'Invalid username/email or password' });
    }

    const driver = rows[0];

    if (!driver.password) {
      return res.status(401).json({
        status: 'error',
        message: 'No password has been set for this driver account. Please contact your company administrator.'
      });
    }

    const passwordMatch = await bcrypt.compare(password, driver.password);
    if (!passwordMatch) {
      return res.status(401).json({ status: 'error', message: 'Invalid username/email or password' });
    }

    const tokenPayload = {
      is_driver: true,
      driver_id: driver.id,
      owner_id: driver.owner_id,
      email: driver.email,
      name: `${driver.first_name} ${driver.last_name}`,
      driver_id_number: driver.driver_id_number
    };

    const token = jwt.sign(
      tokenPayload,
      process.env.JWT_SECRET || 'supersecretinspectionkey123',
      { expiresIn: '30d' }
    );

    return res.json({
      status: 'success',
      token,
      driver: {
        id: driver.id,
        owner_id: driver.owner_id,
        first_name: driver.first_name,
        last_name: driver.last_name,
        name: `${driver.first_name} ${driver.last_name}`,
        email: driver.email,
        phone_number: driver.phone_number,
        driver_id_number: driver.driver_id_number,
        license_number: driver.license_number,
        license_state: driver.license_state,
        license_type: driver.license_type,
        dob: driver.dob,
        hire_date: driver.hire_date,
        carrier_name: driver.carrier_name || driver.business_name || 'Carrier Fleet'
      }
    });
  } catch (error) {
    console.error('driverLogin error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 2. Get Driver Profile & Stats
const getDriverProfile = async (req, res) => {
  try {
    const driverId = req.driverId;
    const [rows] = await db.query(
      `SELECT d.*, c.carrier_name, c.license_number AS dot_number, c.phone_no as carrier_phone, c.email as carrier_email, u.business_name
       FROM drivers d
       LEFT JOIN carriers c ON c.user_id = d.owner_id
       LEFT JOIN global_limo_user u ON u.id = d.owner_id
       WHERE d.id = ? LIMIT 1`,
      [driverId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Driver profile not found' });
    }

    const driver = rows[0];
    delete driver.password;

    // Fetch summary counts safely with fallbacks
    let signedAgreements = 0;
    try {
      const [agreementCount] = await db.query(
        `SELECT COUNT(*) as total FROM driver_agreements WHERE driver_id = ? AND status = 'received'`,
        [driverId]
      );
      signedAgreements = agreementCount[0]?.total || 0;
    } catch (_) {}

    let myRepairs = 0;
    try {
      const [repairCount] = await db.query(
        `SELECT COUNT(*) as total FROM inspection_repair WHERE created_by_driver_id = ?`,
        [driverId]
      );
      myRepairs = repairCount[0]?.total || 0;
    } catch (_) {}

    let myLubes = 0;
    try {
      const [lubeCount] = await db.query(
        `SELECT COUNT(*) as total FROM inspection_lub WHERE created_by_driver_id = ?`,
        [driverId]
      );
      myLubes = lubeCount[0]?.total || 0;
    } catch (_) {}

    let complianceData = null;
    try {
      const [compliance] = await db.query(
        `SELECT * FROM driver_compliance WHERE driver_id = ? LIMIT 1`,
        [driverId]
      );
      complianceData = compliance[0] || null;
    } catch (_) {}

    // Latest Assigned Vehicle (from driver_fleet or latest driver_trip)
    let assignedVehicle = null;
    try {
      const [assignedVehicles] = await db.query(
        `SELECT df.*, i.unit_no, i.year, i.license_no, '' as vin, mk.name as make_name, md.name as model_name
         FROM driver_fleet df
         JOIN inspections i ON i.id = df.fleet_id
         LEFT JOIN carmake_tbl mk ON mk.id = i.make
         LEFT JOIN carmodal_tbl md ON md.id = i.model
         WHERE df.driver_id = ?
         ORDER BY df.id DESC LIMIT 1`,
        [driverId]
      );
      assignedVehicle = assignedVehicles.length > 0 ? assignedVehicles[0] : null;
    } catch (_) {}

    // Next Assigned Trip for notification card
    let nextTrip = null;
    try {
      const [nextTrips] = await db.query(
        `SELECT dt.*, i.unit_no, i.year, i.license_no, mk.name as make_name, md.name as model_name
         FROM driver_trip dt
         LEFT JOIN inspections i ON i.id = dt.fleet_id
         LEFT JOIN carmake_tbl mk ON mk.id = i.make
         LEFT JOIN carmodal_tbl md ON md.id = i.model
         WHERE dt.driver_id = ? AND dt.status IN ('scheduled', 'assigned', 'accepted', 'en_route')
         ORDER BY 
          CASE 
            WHEN dt.status = 'en_route' THEN 1
            WHEN dt.status = 'assigned' THEN 2
            WHEN dt.status = 'accepted' THEN 3
            ELSE 4
          END,
          dt.scheduled_date ASC, dt.start_time ASC, dt.id ASC
         LIMIT 1`,
        [driverId]
      );
      nextTrip = nextTrips.length > 0 ? nextTrips[0] : null;
    } catch (_) {}

    // Today's trips count & upcoming count
    let todayTrips = 0;
    let upcomingTrips = 0;
    try {
      const [todayCountRow] = await db.query(
        `SELECT COUNT(*) as total FROM driver_trip 
         WHERE driver_id = ? AND (scheduled_date = CURDATE() OR scheduled_date IS NULL)`,
        [driverId]
      );
      todayTrips = todayCountRow[0]?.total || 0;
      const [upcomingCountRow] = await db.query(
        `SELECT COUNT(*) as total FROM driver_trip 
         WHERE driver_id = ? AND status IN ('scheduled', 'assigned', 'accepted')`,
        [driverId]
      );
      upcomingTrips = upcomingCountRow[0]?.total || 0;
    } catch (_) {}

    return res.json({
      status: 'success',
      data: {
        driver,
        stats: {
          signedAgreements,
          myRepairs,
          myLubes,
          todayTrips,
          upcomingTrips
        },
        compliance: complianceData,
        assignedVehicle,
        nextTrip
      }
    });
  } catch (error) {
    console.error('getDriverProfile error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 3. Get Signed Agreements for Driver (Enriched with Clauses, Sender & Carrier info)
const getDriverAgreements = async (req, res) => {
  try {
    const driverId = req.driverId;
    const [rows] = await db.query(
      `SELECT 
        da.*,
        u.firstname as sender_fname,
        u.lastname as sender_lname,
        c.carrier_name,
        u.business_name
       FROM driver_agreements da
       LEFT JOIN global_limo_user u ON u.id = da.sent_by
       LEFT JOIN carriers c ON c.user_id = da.sent_by
       WHERE da.driver_id = ?
       ORDER BY da.id DESC`,
      [driverId]
    );

    // Collect all fine_print_ids to fetch clauses in one single query
    const allFpIds = new Set();
    rows.forEach(r => {
      try {
        const ids = typeof r.fine_print_ids === 'string' ? JSON.parse(r.fine_print_ids) : r.fine_print_ids;
        if (Array.isArray(ids)) {
          ids.forEach(id => allFpIds.add(id));
        }
      } catch (e) { }
    });

    let clausesMap = {};
    if (allFpIds.size > 0) {
      const [clauseRows] = await db.query(
        'SELECT id, title, description, text FROM fine_print_library WHERE id IN (?)',
        [[...allFpIds]]
      );
      clauseRows.forEach(c => {
        clausesMap[c.id] = c;
      });
    }

    const agreementsWithClauses = rows.map(r => {
      let agrClauses = [];
      try {
        const ids = typeof r.fine_print_ids === 'string' ? JSON.parse(r.fine_print_ids) : r.fine_print_ids;
        if (Array.isArray(ids)) {
          agrClauses = ids.map(id => clausesMap[id]).filter(Boolean);
        }
      } catch (e) { }
      return {
        ...r,
        clauses: agrClauses
      };
    });

    return res.json({ status: 'success', data: agreementsWithClauses });
  } catch (error) {
    console.error('getDriverAgreements error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 3b. Get Single Agreement Details for Driver
const getDriverAgreementById = async (req, res) => {
  try {
    const driverId = req.driverId;
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT 
        da.*,
        u.firstname as sender_fname,
        u.lastname as sender_lname,
        c.carrier_name,
        u.business_name
       FROM driver_agreements da
       LEFT JOIN global_limo_user u ON u.id = da.sent_by
       LEFT JOIN carriers c ON c.user_id = da.sent_by
       WHERE da.id = ? AND da.driver_id = ?
       LIMIT 1`,
      [id, driverId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Agreement not found' });
    }

    const agreement = rows[0];
    let clauses = [];
    try {
      const ids = typeof agreement.fine_print_ids === 'string' ? JSON.parse(agreement.fine_print_ids) : agreement.fine_print_ids;
      if (Array.isArray(ids) && ids.length > 0) {
        const [clauseRows] = await db.query(
          'SELECT id, title, description, text FROM fine_print_library WHERE id IN (?)',
          [ids]
        );
        clauses = clauseRows;
      }
    } catch (e) { }

    return res.json({
      status: 'success',
      data: {
        ...agreement,
        clauses,
        driver: req.driver
      }
    });
  } catch (error) {
    console.error('getDriverAgreementById error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 3c. Download Signed PDF for Driver
const downloadDriverAgreement = async (req, res) => {
  const { id } = req.params;
  const driverId = req.driverId;

  try {
    const [rows] = await db.query(
      'SELECT * FROM driver_agreements WHERE id = ? AND driver_id = ? LIMIT 1',
      [id, driverId]
    );

    if (rows.length === 0) {
      return res.status(404).send('Agreement not found or unauthorized');
    }

    const agreement = rows[0];
    let filePath = null;

    if (agreement.pdf_file_path) {
      const candidate = path.join(__dirname, '..', agreement.pdf_file_path.replace(/^\//, ''));
      if (fs.existsSync(candidate)) {
        filePath = candidate;
      }
    }

    // Auto regenerate if file is missing on disk
    if (!filePath) {
      const driver = req.driver;
      let clauses = [];
      try {
        const finePrintIds = JSON.parse(agreement.fine_print_ids || '[]');
        if (finePrintIds.length > 0) {
          const [cRows] = await db.query('SELECT title, text FROM fine_print_library WHERE id IN (?)', [finePrintIds]);
          clauses = cRows;
        }
      } catch (e) { }

      const pdfRes = await generateAgreementPDF(agreement, driver, clauses, agreement.signature);
      filePath = pdfRes.filePath;
      await db.query('UPDATE driver_agreements SET pdf_file_path = ? WHERE id = ?', [pdfRes.fileUrl, agreement.id]);
    }

    const downloadName = path.basename(filePath);
    res.setHeader('Content-Type', 'application/pdf');
    return res.download(filePath, downloadName);
  } catch (err) {
    console.error('downloadDriverAgreement error:', err);
    return res.status(500).send('Error downloading agreement file');
  }
};

// 4. Get Fleet Vehicles for Driver Carrier
const getDriverFleets = async (req, res) => {
  try {
    const ownerId = req.ownerId;
    const [rows] = await db.query(
      `SELECT i.id, i.unit_no, i.year, i.license_no, '' as vin, mk.name as make_name, md.name as model_name
       FROM inspections i
       LEFT JOIN carmake_tbl mk ON mk.id = i.make
       LEFT JOIN carmodal_tbl md ON md.id = i.model
       WHERE i.user_id = ?
       ORDER BY i.unit_no ASC`,
      [ownerId]
    );

    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getDriverFleets error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 5. Get 45-Day Inspections for Driver (Can see all, but only edit own)
const getDriverInspections = async (req, res) => {
  try {
    const ownerId = req.ownerId;
    const driverId = req.driverId;
    const { fleet_id } = req.query;

    let rows = [];
    try {
      let query = `
        SELECT m.id, m.inspection_id as fleet_id, m.month, m.inspection_date, m.created_at,
               COALESCE(m.driver_id, 0) as driver_id,
               CASE WHEN m.signature IS NOT NULL AND m.signature != '' THEN 'completed' ELSE 'pending' END as status,
               i.unit_no, i.year, i.license_no, mk.name as make_name, md.name as model_name,
               CASE WHEN m.driver_id = ? THEN 1 ELSE 0 END as is_my_entry
        FROM inspections_master m
        JOIN inspections i ON i.id = m.inspection_id
        LEFT JOIN carmake_tbl mk ON mk.id = i.make
        LEFT JOIN carmodal_tbl md ON md.id = i.model
        WHERE i.user_id = ?
      `;
      const params = [driverId, ownerId];

      if (fleet_id) {
        query += ` AND m.inspection_id = ?`;
        params.push(fleet_id);
      }

      query += ` ORDER BY m.id DESC LIMIT 100`;

      const [resRows] = await db.query(query, params);
      rows = resRows;
    } catch (colErr) {
      // Fallback if driver_id column is not yet migrated in inspections_master
      let fallbackQuery = `
        SELECT m.id, m.inspection_id as fleet_id, m.month, m.inspection_date, m.created_at,
               0 as driver_id,
               CASE WHEN m.signature IS NOT NULL AND m.signature != '' THEN 'completed' ELSE 'pending' END as status,
               i.unit_no, i.year, i.license_no, mk.name as make_name, md.name as model_name,
               0 as is_my_entry
        FROM inspections_master m
        JOIN inspections i ON i.id = m.inspection_id
        LEFT JOIN carmake_tbl mk ON mk.id = i.make
        LEFT JOIN carmodal_tbl md ON md.id = i.model
        WHERE i.user_id = ?
      `;
      const fallbackParams = [ownerId];
      if (fleet_id) {
        fallbackQuery += ` AND m.inspection_id = ?`;
        fallbackParams.push(fleet_id);
      }
      fallbackQuery += ` ORDER BY m.id DESC LIMIT 100`;

      const [resRows] = await db.query(fallbackQuery, fallbackParams);
      rows = resRows;
    }

    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getDriverInspections error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 6. Get Repair Records for Driver (Driver CANNOT see others, only their own)
const getDriverRepairs = async (req, res) => {
  try {
    const driverId = req.driverId;
    let rows = [];
    try {
      const [rRows] = await db.query(
        `SELECT r.*, i.unit_no, i.year, i.license_no, mk.name as make_name, md.name as model_name
         FROM inspection_repair r
         JOIN inspections i ON i.id = r.inspection_id
         LEFT JOIN carmake_tbl mk ON mk.id = i.make
         LEFT JOIN carmodal_tbl md ON md.id = i.model
         WHERE r.created_by_driver_id = ?
         ORDER BY r.repair_date DESC, r.id DESC`,
        [driverId]
      );
      rows = rRows;
    } catch (_) {
      rows = [];
    }

    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getDriverRepairs error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 7. Create Repair Record by Driver
const createDriverRepair = async (req, res) => {
  const driverId = req.driverId;
  const ownerId = req.ownerId;
  const { fleet_id, repair_date, technician_id, notes, repair_alert, repair_status, repair_amt, files } = req.body;

  if (!fleet_id || !repair_date || !notes) {
    return res.status(400).json({ status: 'error', message: 'Vehicle, Repair Date, and Notes are required' });
  }

  try {
    // Verify vehicle belongs to driver's carrier
    const [fleets] = await db.query('SELECT id FROM inspections WHERE id = ? AND user_id = ?', [fleet_id, ownerId]);
    if (fleets.length === 0) {
      return res.status(403).json({ status: 'error', message: 'Vehicle does not belong to your company fleet' });
    }

    const [result] = await db.query(
      `INSERT INTO inspection_repair 
       (inspection_id, repair_date, repair_done_by, notes, repair_alert, repair_status, repair_amt, repair_files, created_by_driver_id, created_by_type, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'driver', NOW(), NOW())`,
      [
        fleet_id,
        repair_date,
        technician_id || null,
        notes,
        repair_alert ? 1 : 0,
        repair_status || 'completed',
        repair_amt || 0,
        JSON.stringify(files || []),
        driverId
      ]
    );

    // Notify owner about repair logged by driver
    getOwnerContact(ownerId).then(async (owner) => {
      if (!owner?.email) return;
      const [fRows] = await db.query('SELECT unit_no FROM inspections WHERE id = ? LIMIT 1', [fleet_id]);
      const frontendBaseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      await sendTemplatedEmail({
        templateKey: 'driver_repair_logged',
        to: owner.email,
        recipientRole: 'owner',
        relatedId: result.insertId,
        variables: {
          owner_name: owner.name,
          driver_name: `${req.driver?.first_name || ''} ${req.driver?.last_name || ''}`.trim() || 'Driver',
          vehicle_info: fRows[0]?.unit_no ? `Unit #${fRows[0].unit_no}` : `Fleet #${fleet_id}`,
          repair_date,
          repair_amt: repair_amt ? `$${repair_amt}` : '$0.00',
          notes: notes || '—',
          app_url: `${frontendBaseUrl}/repairs`
        }
      });
    }).catch(() => {});

    return res.json({
      status: 'success',
      message: 'Repair record created successfully',
      repairId: result.insertId
    });
  } catch (error) {
    console.error('createDriverRepair error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 8. Get Lube Records for Driver (Driver CANNOT see others, only their own)
const getDriverLubes = async (req, res) => {
  try {
    const driverId = req.driverId;
    let rows = [];
    try {
      const [lRows] = await db.query(
        `SELECT l.*, i.unit_no, i.year, i.license_no, mk.name as make_name, md.name as model_name
         FROM inspection_lub l
         JOIN inspections i ON i.id = l.inspection_id
         LEFT JOIN carmake_tbl mk ON mk.id = i.make
         LEFT JOIN carmodal_tbl md ON md.id = i.model
         WHERE l.created_by_driver_id = ?
         ORDER BY l.lub_date DESC, l.id DESC`,
        [driverId]
      );
      rows = lRows;
    } catch (_) {
      rows = [];
    }

    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getDriverLubes error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 9. Create Lube Record by Driver
const createDriverLube = async (req, res) => {
  const driverId = req.driverId;
  const ownerId = req.ownerId;
  const { fleet_id, lube_date, technician_id, notes, lube_alert, lube_status, files } = req.body;

  if (!fleet_id || !lube_date || !notes) {
    return res.status(400).json({ status: 'error', message: 'Vehicle, Lube Date, and Notes are required' });
  }

  try {
    // Verify vehicle belongs to driver's carrier
    const [fleets] = await db.query('SELECT id FROM inspections WHERE id = ? AND user_id = ?', [fleet_id, ownerId]);
    if (fleets.length === 0) {
      return res.status(403).json({ status: 'error', message: 'Vehicle does not belong to your company fleet' });
    }

    const [result] = await db.query(
      `INSERT INTO inspection_lub 
       (inspection_id, lub_date, lub_done_by, notes, lub_alert, lub_status, lub_files, created_by_driver_id, created_by_type, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'driver', NOW(), NOW())`,
      [
        fleet_id,
        lube_date,
        technician_id || null,
        notes,
        lube_alert ? 1 : 0,
        lube_status || 'completed',
        JSON.stringify(files || []),
        driverId
      ]
    );

    // Notify owner about lube logged by driver
    getOwnerContact(ownerId).then(async (owner) => {
      if (!owner?.email) return;
      const [fRows] = await db.query('SELECT unit_no FROM inspections WHERE id = ? LIMIT 1', [fleet_id]);
      const frontendBaseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      await sendTemplatedEmail({
        templateKey: 'driver_lube_logged',
        to: owner.email,
        recipientRole: 'owner',
        relatedId: result.insertId,
        variables: {
          owner_name: owner.name,
          driver_name: `${req.driver?.first_name || ''} ${req.driver?.last_name || ''}`.trim() || 'Driver',
          vehicle_info: fRows[0]?.unit_no ? `Unit #${fRows[0].unit_no}` : `Fleet #${fleet_id}`,
          lube_date,
          notes: notes || '—',
          app_url: `${frontendBaseUrl}/lubes`
        }
      });
    }).catch(() => {});

    return res.json({
      status: 'success',
      message: 'Lube record created successfully',
      lubeId: result.insertId
    });
  } catch (error) {
    console.error('createDriverLube error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 9. Get Assigned Fleets for Driver
const getDriverAssignedFleets = async (req, res) => {
  try {
    const driverId = req.driverId;
    const [rows] = await db.query(
      `SELECT df.*, i.unit_no, i.year, i.license_no, '' as vin, mk.name as make_name, md.name as model_name,
              c.carrier_name, c.phone_no as carrier_phone
       FROM driver_fleet df
       JOIN inspections i ON i.id = df.fleet_id
       LEFT JOIN carmake_tbl mk ON mk.id = i.make
       LEFT JOIN carmodal_tbl md ON md.id = i.model
       LEFT JOIN carriers c ON c.user_id = df.owner_id
       WHERE df.driver_id = ?
       ORDER BY df.id DESC`,
      [driverId]
    );
    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getDriverAssignedFleets error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 10. Get Trips for Driver
const getDriverTrips = async (req, res) => {
  try {
    const driverId = req.driverId;
    const { status } = req.query;

    let sql = `
      SELECT dt.*, 
             i.unit_no, i.year, i.license_no, '' as vin,
             mk.name as make_name, md.name as model_name,
             c.carrier_name, c.phone_no as carrier_phone
      FROM driver_trip dt
      LEFT JOIN inspections i ON i.id = dt.fleet_id
      LEFT JOIN carmake_tbl mk ON mk.id = i.make
      LEFT JOIN carmodal_tbl md ON md.id = i.model
      LEFT JOIN carriers c ON c.user_id = dt.owner_id
      WHERE dt.driver_id = ?
    `;
    const params = [driverId];

    if (status && status !== 'all') {
      sql += ` AND dt.status = ?`;
      params.push(status);
    }

    sql += ` ORDER BY dt.scheduled_date DESC, dt.start_time DESC, dt.id DESC`;

    const [rows] = await db.query(sql, params);
    return res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('getDriverTrips error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 11. Get Single Trip for Driver
const getDriverTripById = async (req, res) => {
  try {
    const driverId = req.driverId;
    const { id } = req.params;

    const [rows] = await db.query(
      `SELECT dt.*, 
             i.unit_no, i.year, i.license_no, '' as vin,
             mk.name as make_name, md.name as model_name,
             c.carrier_name, c.phone_no as carrier_phone
      FROM driver_trip dt
      LEFT JOIN inspections i ON i.id = dt.fleet_id
      LEFT JOIN carmake_tbl mk ON mk.id = i.make
      LEFT JOIN carmodal_tbl md ON md.id = i.model
      LEFT JOIN carriers c ON c.user_id = dt.owner_id
      WHERE dt.id = ? AND dt.driver_id = ?
      LIMIT 1`,
      [id, driverId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Trip not found' });
    }

    return res.json({ status: 'success', data: rows[0] });
  } catch (error) {
    console.error('getDriverTripById error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 12. Update Trip from Driver Portal (Status, over_time, total_time_job, off_duty_time, drive_time, on_duty_time)
const updateDriverTrip = async (req, res) => {
  try {
    const driverId = req.driverId;
    const { id } = req.params;
    const {
      status,
      over_time,
      total_time_job,
      off_duty_time,
      drive_time,
      on_duty_time,
      notes
    } = req.body;

    const [check] = await db.query(
      'SELECT id, status FROM driver_trip WHERE id = ? AND driver_id = ? LIMIT 1',
      [id, driverId]
    );

    if (check.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Trip not found or unauthorized' });
    }

    await db.query(
      `UPDATE driver_trip SET
        status = COALESCE(?, status),
        over_time = COALESCE(?, over_time),
        total_time_job = COALESCE(?, total_time_job),
        off_duty_time = COALESCE(?, off_duty_time),
        drive_time = COALESCE(?, drive_time),
        on_duty_time = COALESCE(?, on_duty_time),
        notes = COALESCE(?, notes)
      WHERE id = ? AND driver_id = ?`,
      [
        status || null,
        over_time !== undefined ? over_time : null,
        total_time_job !== undefined ? total_time_job : null,
        off_duty_time !== undefined ? off_duty_time : null,
        drive_time !== undefined ? drive_time : null,
        on_duty_time !== undefined ? on_duty_time : null,
        notes !== undefined ? (notes ? notes.trim() : '') : null,
        id,
        driverId
      ]
    );

    // Notify owner when driver accepts or rejects a trip
    if (status && ['accepted', 'cancelled'].includes(status) && check[0].status !== status) {
      (async () => {
        try {
          const [tRows] = await db.query(
            `SELECT dt.trip_id, dt.owner_id, dt.scheduled_date, i.unit_no
             FROM driver_trip dt
             LEFT JOIN inspections i ON i.id = dt.fleet_id
             WHERE dt.id = ? LIMIT 1`,
            [id]
          );
          if (tRows.length === 0) return;
          const t = tRows[0];
          const owner = await getOwnerContact(t.owner_id);
          if (!owner?.email) return;
          const frontendBaseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
          await sendTemplatedEmail({
            templateKey: 'driver_trip_response',
            to: owner.email,
            recipientRole: 'owner',
            relatedId: id,
            variables: {
              owner_name: owner.name,
              driver_name: `${req.driver?.first_name || ''} ${req.driver?.last_name || ''}`.trim() || 'Driver',
              trip_id: t.trip_id,
              action_label: status === 'accepted' ? 'Accepted' : 'Rejected / Cancelled',
              scheduled_date: t.scheduled_date
                ? (t.scheduled_date instanceof Date ? t.scheduled_date.toISOString().split('T')[0] : String(t.scheduled_date).split('T')[0])
                : 'TBD',
              vehicle_info: t.unit_no ? `Unit #${t.unit_no}` : 'Assigned Vehicle',
              trips_url: `${frontendBaseUrl}/trips`
            }
          });
        } catch (_) {}
      })();
    }

    return res.json({
      status: 'success',
      message: 'Trip updated successfully'
    });
  } catch (error) {
    console.error('updateDriverTrip error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// Standard 14-item Pre-Trip / Post-Trip Checklist Keys
const TRIP_INSPECTION_ITEM_IDS = [
  'instruments_gauges',
  'battery',
  'lights',
  'brakes_accessories',
  'mirrors',
  'defroster_heat',
  'safety_equipment',
  'engine_oil_level',
  'starter_steering',
  'exhaust',
  'wheels_tires',
  'horn',
  'windshield_windows',
  'front_axle'
];

const parseJsonSafe = (val, fallback) => {
  if (!val) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
};

// 13. Get Trip Inspection & Log Details
const getDriverTripInspection = async (req, res) => {
  try {
    const driverId = req.driverId;
    const { id } = req.params;

    const [trips] = await db.query(
      `SELECT dt.*,
              i.unit_no, i.year, i.license_no,
              mk.name as make_name, md.name as model_name,
              d.first_name, d.last_name, d.phone_number as driver_phone,
              c.carrier_name, c.phone_no as carrier_phone
       FROM driver_trip dt
       LEFT JOIN inspections i ON i.id = dt.fleet_id
       LEFT JOIN carmake_tbl mk ON mk.id = i.make
       LEFT JOIN carmodal_tbl md ON md.id = i.model
       LEFT JOIN drivers d ON d.id = dt.driver_id
       LEFT JOIN carriers c ON c.user_id = dt.owner_id
       WHERE dt.id = ? AND dt.driver_id = ?
       LIMIT 1`,
      [id, driverId]
    );

    if (trips.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Trip not found or unauthorized' });
    }

    const trip = trips[0];

    const [inspRows] = await db.query(
      `SELECT * FROM driver_trip_inspections WHERE trip_id = ? LIMIT 1`,
      [id]
    );

    let inspection = null;
    if (inspRows.length > 0) {
      const row = inspRows[0];
      inspection = {
        ...row,
        pre_trip_checklist: parseJsonSafe(row.pre_trip_checklist, {}),
        post_trip_checklist: parseJsonSafe(row.post_trip_checklist, {}),
        pre_trip_photos: parseJsonSafe(row.pre_trip_photos, []),
        post_trip_photos: parseJsonSafe(row.post_trip_photos, [])
      };
    } else {
      inspection = {
        trip_id: trip.id,
        beginning_odometer: '',
        end_odometer: '',
        garage_out_time: trip.start_time || '',
        customer_pickup_time: trip.start_time || '',
        est_dropoff_time: trip.end_time || '',
        actual_dropoff_time: '',
        garage_in_time: '',
        pre_trip_checklist: {},
        post_trip_checklist: {},
        pre_trip_notes: '',
        post_trip_notes: '',
        pre_trip_photos: [],
        post_trip_photos: [],
        pre_trip_status: 'pending',
        post_trip_status: 'pending'
      };
    }

    return res.json({
      status: 'success',
      data: {
        trip,
        inspection
      }
    });
  } catch (error) {
    console.error('getDriverTripInspection error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 14. Save Draft / Complete Pre-Trip / Complete Post-Trip Inspection & Log
const saveDriverTripInspection = async (req, res) => {
  try {
    const driverId = req.driverId;
    const ownerId = req.ownerId;
    const { id } = req.params;
    const {
      action = 'save', // 'save' | 'save_draft' | 'complete_pre_trip' | 'complete_post_trip'
      activePhase = 'pre', // 'pre' | 'post'
      beginning_odometer,
      end_odometer,
      garage_out_time,
      customer_pickup_time,
      est_dropoff_time,
      actual_dropoff_time,
      garage_in_time,
      pre_trip_checklist,
      post_trip_checklist,
      pre_trip_notes,
      post_trip_notes,
      pre_trip_photos,
      post_trip_photos,
      on_duty_time,
      drive_time,
      off_duty_time,
      over_time,
      total_time_job
    } = req.body;

    const [trips] = await db.query(
      `SELECT id, owner_id, driver_id, fleet_id, status, pre_trip_completed, post_trip_completed
       FROM driver_trip WHERE id = ? AND driver_id = ? LIMIT 1`,
      [id, driverId]
    );

    if (trips.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Trip not found or unauthorized' });
    }

    const trip = trips[0];
    const preChecklist = parseJsonSafe(pre_trip_checklist, {});
    const postChecklist = parseJsonSafe(post_trip_checklist, {});
    const prePhotos = parseJsonSafe(pre_trip_photos, []);
    const postPhotos = parseJsonSafe(post_trip_photos, []);

    const isBlank = (v) => v === undefined || v === null || String(v).trim() === '';

    // Tab-specific validation on Save
    if (action === 'save' && activePhase === 'pre') {
      const missingFields = [];
      if (isBlank(beginning_odometer)) missingFields.push('Beginning Odometer');
      if (isBlank(garage_out_time)) missingFields.push('Garage Out');
      if (isBlank(customer_pickup_time)) missingFields.push('Customer Pick-up');
      if (isBlank(est_dropoff_time)) missingFields.push('Est. Drop-off');
      if (missingFields.length > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Please fill all required Pre-Trip fields: ${missingFields.join(', ')}.`
        });
      }

      const missingPre = TRIP_INSPECTION_ITEM_IDS.filter(
        (key) => preChecklist[key] !== 'ok' && preChecklist[key] !== 'def'
      );
      if (missingPre.length > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Please mark all 14 Pre-Trip inspection items (OK or Def). (${missingPre.length} remaining)`
        });
      }

      const hasPreDef = TRIP_INSPECTION_ITEM_IDS.some((key) => preChecklist[key] === 'def');
      if (hasPreDef && isBlank(pre_trip_notes)) {
        return res.status(400).json({
          status: 'error',
          message: 'Please enter Pre-Trip Notes / Defects because one or more items are marked as Def.'
        });
      }
    }

    if (action === 'save' && activePhase === 'post') {
      const missingFields = [];
      if (isBlank(end_odometer)) missingFields.push('End Odometer');
      if (isBlank(actual_dropoff_time)) missingFields.push('Actual Drop-off');
      if (isBlank(garage_in_time)) missingFields.push('Garage In');
      if (isBlank(on_duty_time)) missingFields.push('On-Duty Hours');
      if (isBlank(drive_time)) missingFields.push('Driving Hours');
      if (isBlank(off_duty_time)) missingFields.push('Off-Duty Hours');
      if (missingFields.length > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Please fill all required Post-Trip fields: ${missingFields.join(', ')}.`
        });
      }

      const missingPost = TRIP_INSPECTION_ITEM_IDS.filter(
        (key) => postChecklist[key] !== 'ok' && postChecklist[key] !== 'def'
      );
      if (missingPost.length > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Please mark all 14 Post-Trip inspection items (OK or Def). (${missingPost.length} remaining)`
        });
      }

      const hasPostDef = TRIP_INSPECTION_ITEM_IDS.some((key) => postChecklist[key] === 'def');
      if (hasPostDef && isBlank(post_trip_notes)) {
        return res.status(400).json({
          status: 'error',
          message: 'Please enter Post-Trip Notes / Defects because one or more items are marked as Def.'
        });
      }
    }

    // Strict validation when completing Pre-Trip
    if (action === 'complete_pre_trip') {
      if (!beginning_odometer || String(beginning_odometer).trim() === '') {
        return res.status(400).json({
          status: 'error',
          message: 'Beginning Odometer is required to complete Pre-Trip inspection.'
        });
      }
      const missingPre = TRIP_INSPECTION_ITEM_IDS.filter(
        (key) => preChecklist[key] !== 'ok' && preChecklist[key] !== 'def'
      );
      if (missingPre.length > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Please mark all 14 Pre-Trip inspection items (OK or Def) before starting trip. (${missingPre.length} remaining)`
        });
      }
    }

    // Strict validation when completing Post-Trip
    if (action === 'complete_post_trip') {
      if (!end_odometer || String(end_odometer).trim() === '') {
        return res.status(400).json({
          status: 'error',
          message: 'End Odometer is required to complete Post-Trip inspection.'
        });
      }
      const missingPost = TRIP_INSPECTION_ITEM_IDS.filter(
        (key) => postChecklist[key] !== 'ok' && postChecklist[key] !== 'def'
      );
      if (missingPost.length > 0) {
        return res.status(400).json({
          status: 'error',
          message: `Please mark all 14 Post-Trip inspection items (OK or Def) before completing trip. (${missingPost.length} remaining)`
        });
      }
    }

    const [existingRows] = await db.query(
      `SELECT id, pre_trip_status, post_trip_status, pre_trip_completed_at, post_trip_completed_at
       FROM driver_trip_inspections WHERE trip_id = ? LIMIT 1`,
      [id]
    );

    const existing = existingRows[0] || null;
    let nextPreStatus = existing ? existing.pre_trip_status : 'pending';
    let nextPostStatus = existing ? existing.post_trip_status : 'pending';

    const allPreChecked = TRIP_INSPECTION_ITEM_IDS.every(
      (key) => preChecklist[key] === 'ok' || preChecklist[key] === 'def'
    );
    const hasBeginOdo = Boolean(beginning_odometer && String(beginning_odometer).trim() !== '');
    const allPostChecked = TRIP_INSPECTION_ITEM_IDS.every(
      (key) => postChecklist[key] === 'ok' || postChecklist[key] === 'def'
    );
    const hasEndOdo = Boolean(end_odometer && String(end_odometer).trim() !== '');

    const preCompletedNow = action === 'complete_pre_trip' || (action === 'save' && hasBeginOdo && allPreChecked);
    const postCompletedNow = action === 'complete_post_trip' || (action === 'save' && hasEndOdo && allPostChecked);

    if (preCompletedNow) {
      nextPreStatus = 'completed';
    } else if (nextPreStatus === 'pending' && (Object.keys(preChecklist).length > 0 || hasBeginOdo || pre_trip_notes)) {
      nextPreStatus = 'draft';
    }

    if (postCompletedNow) {
      nextPostStatus = 'completed';
    } else if (nextPostStatus === 'pending' && (Object.keys(postChecklist).length > 0 || hasEndOdo || post_trip_notes)) {
      nextPostStatus = 'draft';
    }

    if (existing) {
      await db.query(
        `UPDATE driver_trip_inspections SET
          beginning_odometer = ?,
          end_odometer = ?,
          garage_out_time = ?,
          customer_pickup_time = ?,
          est_dropoff_time = ?,
          actual_dropoff_time = ?,
          garage_in_time = ?,
          pre_trip_checklist = ?,
          post_trip_checklist = ?,
          pre_trip_notes = ?,
          post_trip_notes = ?,
          pre_trip_photos = ?,
          post_trip_photos = ?,
          pre_trip_status = ?,
          post_trip_status = ?,
          pre_trip_completed_at = ${preCompletedNow ? 'COALESCE(pre_trip_completed_at, NOW())' : 'pre_trip_completed_at'},
          post_trip_completed_at = ${postCompletedNow ? 'COALESCE(post_trip_completed_at, NOW())' : 'post_trip_completed_at'}
         WHERE trip_id = ?`,
        [
          beginning_odometer ?? null,
          end_odometer ?? null,
          garage_out_time ?? null,
          customer_pickup_time ?? null,
          est_dropoff_time ?? null,
          actual_dropoff_time ?? null,
          garage_in_time ?? null,
          JSON.stringify(preChecklist),
          JSON.stringify(postChecklist),
          pre_trip_notes ?? null,
          post_trip_notes ?? null,
          JSON.stringify(prePhotos),
          JSON.stringify(postPhotos),
          nextPreStatus,
          nextPostStatus,
          id
        ]
      );
    } else {
      await db.query(
        `INSERT INTO driver_trip_inspections
         (trip_id, owner_id, driver_id, fleet_id,
          beginning_odometer, end_odometer,
          garage_out_time, customer_pickup_time, est_dropoff_time, actual_dropoff_time, garage_in_time,
          pre_trip_checklist, post_trip_checklist,
          pre_trip_notes, post_trip_notes,
          pre_trip_photos, post_trip_photos,
          pre_trip_status, post_trip_status,
          pre_trip_completed_at, post_trip_completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${preCompletedNow ? 'NOW()' : 'NULL'}, ${postCompletedNow ? 'NOW()' : 'NULL'})`,
        [
          id,
          trip.owner_id || ownerId,
          driverId,
          trip.fleet_id || null,
          beginning_odometer ?? null,
          end_odometer ?? null,
          garage_out_time ?? null,
          customer_pickup_time ?? null,
          est_dropoff_time ?? null,
          actual_dropoff_time ?? null,
          garage_in_time ?? null,
          JSON.stringify(preChecklist),
          JSON.stringify(postChecklist),
          pre_trip_notes ?? null,
          post_trip_notes ?? null,
          JSON.stringify(prePhotos),
          JSON.stringify(postPhotos),
          nextPreStatus,
          nextPostStatus
        ]
      );
    }

    // Sync status & duty hours on driver_trip
    let nextTripStatus = trip.status;
    let preFlag = trip.pre_trip_completed || 0;
    let postFlag = trip.post_trip_completed || 0;

    if (preCompletedNow) {
      preFlag = 1;
      if (['scheduled', 'assigned', 'accepted'].includes(trip.status)) {
        nextTripStatus = 'en_route';
      }
    }
    if (postCompletedNow) {
      postFlag = 1;
      nextTripStatus = 'completed';
    }

    await db.query(
      `UPDATE driver_trip SET
        status = ?,
        pre_trip_completed = ?,
        post_trip_completed = ?,
        on_duty_time = COALESCE(?, on_duty_time),
        drive_time = COALESCE(?, drive_time),
        off_duty_time = COALESCE(?, off_duty_time),
        over_time = COALESCE(?, over_time),
        total_time_job = COALESCE(?, total_time_job)
       WHERE id = ? AND driver_id = ?`,
      [
        nextTripStatus,
        preFlag,
        postFlag,
        on_duty_time !== undefined ? on_duty_time : null,
        drive_time !== undefined ? drive_time : null,
        off_duty_time !== undefined ? off_duty_time : null,
        over_time !== undefined ? over_time : null,
        total_time_job !== undefined ? total_time_job : null,
        id,
        driverId
      ]
    );

    let msg = 'Inspection & Trip Log saved successfully!';
    if (postCompletedNow && !trip.post_trip_completed) {
      msg = 'Post-Trip Inspection saved! Trip marked as Completed.';
    } else if (preCompletedNow && !trip.pre_trip_completed) {
      msg = 'Pre-Trip Inspection saved! Trip is now Active.';
    }

    // Notify owner asynchronously when Pre-Trip or Post-Trip is completed
    if ((preCompletedNow && activePhase === 'pre') || (postCompletedNow && activePhase === 'post')) {
      (async () => {
        try {
          const owner = await getOwnerContact(trip.owner_id || ownerId);
          if (!owner?.email) return;
          const [tRows] = await db.query(
            `SELECT dt.trip_id, i.unit_no FROM driver_trip dt LEFT JOIN inspections i ON i.id = dt.fleet_id WHERE dt.id = ? LIMIT 1`,
            [id]
          );
          const tripCode = tRows[0]?.trip_id || `#${id}`;
          const vehicleInfo = tRows[0]?.unit_no ? `Unit #${tRows[0].unit_no}` : 'Assigned Vehicle';
          const driverName = `${req.driver?.first_name || ''} ${req.driver?.last_name || ''}`.trim() || 'Driver';
          const frontendBaseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
          const tripsUrl = `${frontendBaseUrl}/trips`;

          const getDefectSummary = (checklist) => {
            const defs = TRIP_INSPECTION_ITEM_IDS.filter((k) => checklist[k] === 'def');
            return defs.length > 0 ? `${defs.length} Defect(s) Found: ${defs.join(', ')}` : 'All 14 items passed (OK)';
          };

          if (activePhase === 'pre' && preCompletedNow) {
            await sendTemplatedEmail({
              templateKey: 'driver_pre_trip_completed',
              to: owner.email,
              recipientRole: 'owner',
              relatedId: id,
              variables: {
                owner_name: owner.name,
                driver_name: driverName,
                trip_id: tripCode,
                vehicle_info: vehicleInfo,
                beginning_odometer: beginning_odometer || '—',
                garage_out_time: garage_out_time || '—',
                customer_pickup_time: customer_pickup_time || '—',
                defect_summary: getDefectSummary(preChecklist),
                notes: pre_trip_notes || 'No defects noted',
                trips_url: tripsUrl
              }
            });
          } else if (activePhase === 'post' && postCompletedNow) {
            await sendTemplatedEmail({
              templateKey: 'driver_post_trip_completed',
              to: owner.email,
              recipientRole: 'owner',
              relatedId: id,
              variables: {
                owner_name: owner.name,
                driver_name: driverName,
                trip_id: tripCode,
                vehicle_info: vehicleInfo,
                end_odometer: end_odometer || '—',
                actual_dropoff_time: actual_dropoff_time || '—',
                garage_in_time: garage_in_time || '—',
                on_duty_time: on_duty_time || '—',
                drive_time: drive_time || '—',
                off_duty_time: off_duty_time || '—',
                defect_summary: getDefectSummary(postChecklist),
                notes: post_trip_notes || 'No defects noted',
                trips_url: tripsUrl
              }
            });
          }
        } catch (_) {}
      })();
    }

    return res.json({
      status: 'success',
      message: msg,
      data: {
        trip_status: nextTripStatus,
        pre_trip_status: nextPreStatus,
        post_trip_status: nextPostStatus
      }
    });
  } catch (error) {
    console.error('saveDriverTripInspection error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

// 15. Upload Trip Inspection Photos
const uploadTripInspectionPhotos = async (req, res) => {
  try {
    const files = req.files || [];
    const urls = files.map((f) => `/uploads/trip_inspections/${f.filename}`);
    return res.json({ status: 'success', urls });
  } catch (error) {
    console.error('uploadTripInspectionPhotos error:', error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
};

module.exports = {
  driverLogin,
  getDriverProfile,
  getDriverAgreements,
  getDriverAgreementById,
  downloadDriverAgreement,
  getDriverFleets,
  getDriverAssignedFleets,
  getDriverInspections,
  getDriverRepairs,
  createDriverRepair,
  getDriverLubes,
  createDriverLube,
  getDriverTrips,
  getDriverTripById,
  updateDriverTrip,
  getDriverTripInspection,
  saveDriverTripInspection,
  uploadTripInspectionPhotos
};
