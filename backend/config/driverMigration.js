const db = require('./db');

const runDriverMigrations = async () => {
  try {
    // 1. Add username & password to drivers table
    try {
      await db.query(`
        ALTER TABLE drivers 
        ADD COLUMN username VARCHAR(100) NULL AFTER driver_id_number,
        ADD COLUMN password VARCHAR(255) NULL AFTER email
      `);
      console.log('[DriverMigration] Added username and password columns to drivers table.');
    } catch (e) {
      // Columns likely already exist
      if (!e.message.includes('Duplicate column')) {
        // Try individually if one exists
        try {
          await db.query(`ALTER TABLE drivers ADD COLUMN username VARCHAR(100) NULL AFTER driver_id_number`);
        } catch (_) {}
        try {
          await db.query(`ALTER TABLE drivers ADD COLUMN password VARCHAR(255) NULL AFTER email`);
        } catch (_) {}
      }
    }

    // 2. Add driver tracking columns to inspection_repair
    try {
      await db.query(`
        ALTER TABLE inspection_repair
        ADD COLUMN created_by_driver_id INT NULL,
        ADD COLUMN created_by_type ENUM('user', 'driver') DEFAULT 'user'
      `);
      console.log('[DriverMigration] Added driver tracking to inspection_repair.');
    } catch (e) {
      // Duplicate column check handled
    }

    // 3. Add driver tracking columns to inspection_lub (and inspection_lube if present)
    try {
      await db.query(`
        ALTER TABLE inspection_lub
        ADD COLUMN created_by_driver_id INT NULL,
        ADD COLUMN created_by_type ENUM('user', 'driver') DEFAULT 'user'
      `);
      console.log('[DriverMigration] Added driver tracking to inspection_lub.');
    } catch (e) {
      // Duplicate column check handled
    }
    try {
      await db.query(`
        ALTER TABLE inspection_lube
        ADD COLUMN created_by_driver_id INT NULL,
        ADD COLUMN created_by_type ENUM('user', 'driver') DEFAULT 'user'
      `);
    } catch (_) {}

    // 4. Add driver tracking columns to inspections_master
    try {
      await db.query(`
        ALTER TABLE inspections_master
        ADD COLUMN driver_id INT NULL,
        ADD COLUMN created_by_type ENUM('user', 'driver') DEFAULT 'user'
      `);
      console.log('[DriverMigration] Added driver tracking to inspections_master.');
    } catch (e) {
      // Duplicate column check handled
    }

    // 5. Create driver_fleet table for fleet assignment records
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS driver_fleet (
          id INT AUTO_INCREMENT PRIMARY KEY,
          owner_id INT NOT NULL,
          driver_id INT NOT NULL,
          fleet_id INT NOT NULL,
          assignment_start DATETIME NULL,
          assignment_end DATETIME NULL,
          pickup_location VARCHAR(255) NULL,
          pickup_time DATETIME NULL,
          drop_location VARCHAR(255) NULL,
          drop_time DATETIME NULL,
          status ENUM('assigned', 'in_progress', 'completed', 'cancelled') DEFAULT 'assigned',
          notes TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_owner (owner_id),
          INDEX idx_driver (driver_id),
          INDEX idx_fleet (fleet_id)
        )
      `);

      // Add assignment_start and assignment_end if not exist
      try {
        await db.query(`ALTER TABLE driver_fleet ADD COLUMN assignment_start DATETIME NULL AFTER fleet_id`);
      } catch (_) {}
      try {
        await db.query(`ALTER TABLE driver_fleet ADD COLUMN assignment_end DATETIME NULL AFTER assignment_start`);
      } catch (_) {}
      try {
        await db.query(`ALTER TABLE driver_fleet MODIFY COLUMN pickup_location VARCHAR(255) NULL`);
        await db.query(`ALTER TABLE driver_fleet MODIFY COLUMN drop_location VARCHAR(255) NULL`);
        await db.query(`ALTER TABLE driver_fleet MODIFY COLUMN pickup_time DATETIME NULL`);
        await db.query(`ALTER TABLE driver_fleet MODIFY COLUMN drop_time DATETIME NULL`);
      } catch (_) {}

      console.log("[DriverMigration] Table 'driver_fleet' is ready.");
    } catch (e) {
      console.error("[DriverMigration] Error creating 'driver_fleet' table:", e.message);
    }

    // 6. Create driver_trip table
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS driver_trip (
          id INT AUTO_INCREMENT PRIMARY KEY,
          owner_id INT NOT NULL,
          trip_id VARCHAR(100) NOT NULL,
          trip_type VARCHAR(100) DEFAULT 'One Way',
          driver_id INT NULL,
          fleet_id INT NULL,
          passenger_capacity INT DEFAULT 1,
          scheduled_date DATE NULL,
          start_time VARCHAR(50) NULL,
          end_time VARCHAR(50) NULL,
          over_time VARCHAR(50) DEFAULT '0',
          start_address TEXT NULL,
          pickup_address TEXT NULL,
          dropoff_address TEXT NULL,
          total_time_job VARCHAR(50) NULL,
          drive_time VARCHAR(50) NULL,
          on_duty_time VARCHAR(50) NULL,
          off_duty_time VARCHAR(50) NULL,
          status ENUM('scheduled', 'assigned', 'accepted', 'en_route', 'completed', 'cancelled') DEFAULT 'scheduled',
          notes TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_owner (owner_id),
          INDEX idx_driver (driver_id),
          INDEX idx_fleet (fleet_id),
          INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      console.log("[DriverMigration] Table 'driver_trip' is ready.");
    } catch (e) {
      console.error("[DriverMigration] Error creating 'driver_trip' table:", e.message);
    }

    // 6b. Add pre_trip_completed and post_trip_completed to driver_trip
    try {
      await db.query(`ALTER TABLE driver_trip ADD COLUMN pre_trip_completed TINYINT(1) DEFAULT 0`);
    } catch (_) {}
    try {
      await db.query(`ALTER TABLE driver_trip ADD COLUMN post_trip_completed TINYINT(1) DEFAULT 0`);
    } catch (_) {}

    // 7. Create driver_trip_inspections table (Pre-Trip, Trip Log, Post-Trip)
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS driver_trip_inspections (
          id INT AUTO_INCREMENT PRIMARY KEY,
          trip_id INT NOT NULL,
          owner_id INT NOT NULL,
          driver_id INT NULL,
          fleet_id INT NULL,
          beginning_odometer VARCHAR(50) NULL,
          end_odometer VARCHAR(50) NULL,
          garage_out_time VARCHAR(50) NULL,
          customer_pickup_time VARCHAR(50) NULL,
          est_dropoff_time VARCHAR(50) NULL,
          actual_dropoff_time VARCHAR(50) NULL,
          garage_in_time VARCHAR(50) NULL,
          pre_trip_checklist LONGTEXT NULL,
          post_trip_checklist LONGTEXT NULL,
          pre_trip_notes TEXT NULL,
          post_trip_notes TEXT NULL,
          pre_trip_photos LONGTEXT NULL,
          post_trip_photos LONGTEXT NULL,
          pre_trip_status ENUM('pending', 'draft', 'completed') DEFAULT 'pending',
          post_trip_status ENUM('pending', 'draft', 'completed') DEFAULT 'pending',
          pre_trip_completed_at DATETIME NULL,
          post_trip_completed_at DATETIME NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uniq_trip_inspection (trip_id),
          INDEX idx_owner (owner_id),
          INDEX idx_driver (driver_id),
          INDEX idx_fleet (fleet_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      console.log("[DriverMigration] Table 'driver_trip_inspections' is ready.");
    } catch (e) {
      console.error("[DriverMigration] Error creating 'driver_trip_inspections' table:", e.message);
    }

    console.log('[DriverMigration] Driver database migrations completed.');
  } catch (err) {
    console.error('[DriverMigration] Error running driver migrations:', err.message);
  }
};

module.exports = { runDriverMigrations };
