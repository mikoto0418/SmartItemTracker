import { query } from "./database";

const createTables = async () => {
  console.log("Running database migrations...");

  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      email VARCHAR(100) UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role VARCHAR(20) DEFAULT 'user',
      avatar_url VARCHAR(500),
      is_active BOOLEAN DEFAULT true,
      last_login TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS cameras (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      rtsp_url VARCHAR(500) NOT NULL,
      hls_url VARCHAR(500),
      location VARCHAR(200),
      location_desc VARCHAR(500),
      status VARCHAR(20) DEFAULT 'offline',
      last_heartbeat TIMESTAMP,
      cpu_usage DECIMAL(5,2),
      memory_usage DECIMAL(5,2),
      network_latency INTEGER,
      is_enabled BOOLEAN DEFAULT true,
      created_by INTEGER REFERENCES users(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS item_types (
      id SERIAL PRIMARY KEY,
      name VARCHAR(50) UNIQUE NOT NULL,
      icon VARCHAR(50),
      color VARCHAR(20),
      description VARCHAR(200),
      is_active BOOLEAN DEFAULT true,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS item_records (
      id SERIAL PRIMARY KEY,
      camera_id INTEGER REFERENCES cameras(id) ON DELETE SET NULL,
      item_type_id INTEGER REFERENCES item_types(id),
      item_name VARCHAR(100),
      location_desc VARCHAR(200),
      image_path TEXT,
      thumbnail_path TEXT,
      confidence DECIMAL(5,2),
      bbox_x INTEGER,
      bbox_y INTEGER,
      bbox_width INTEGER,
      bbox_height INTEGER,
      is_verified BOOLEAN DEFAULT false,
      recognized_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    ALTER TABLE item_records
    ALTER COLUMN image_path TYPE TEXT,
    ALTER COLUMN thumbnail_path TYPE TEXT;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS user_camera_permissions (
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      camera_id INTEGER REFERENCES cameras(id) ON DELETE CASCADE,
      can_view BOOLEAN DEFAULT true,
      can_control BOOLEAN DEFAULT false,
      granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, camera_id)
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS system_configs (
      key VARCHAR(100) PRIMARY KEY,
      value TEXT,
      value_type VARCHAR(20) DEFAULT 'string',
      description VARCHAR(500),
      category VARCHAR(50),
      updated_by INTEGER REFERENCES users(id),
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS alerts (
      id SERIAL PRIMARY KEY,
      type VARCHAR(50) NOT NULL,
      severity VARCHAR(20) DEFAULT 'info',
      title VARCHAR(200) NOT NULL,
      message TEXT,
      camera_id INTEGER REFERENCES cameras(id) ON DELETE SET NULL,
      item_record_id INTEGER REFERENCES item_records(id) ON DELETE SET NULL,
      is_read BOOLEAN DEFAULT false,
      read_by INTEGER REFERENCES users(id),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS camera_captures (
      id SERIAL PRIMARY KEY,
      camera_id INTEGER REFERENCES cameras(id) ON DELETE CASCADE,
      item_record_id INTEGER REFERENCES item_records(id) ON DELETE SET NULL,
      capture_mode VARCHAR(20) NOT NULL DEFAULT 'interval',
      image_path TEXT NOT NULL,
      thumbnail_path TEXT,
      captured_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS auto_detect_rules (
      id SERIAL PRIMARY KEY,
      item_type_id INTEGER NOT NULL REFERENCES item_types(id) ON DELETE CASCADE,
      display_name VARCHAR(100) NOT NULL,
      prompt_hint TEXT,
      exclude_hint TEXT,
      enabled BOOLEAN DEFAULT true,
      confidence_threshold DECIMAL(4,2) DEFAULT 0.70,
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (item_type_id, display_name)
    );
  `);

  await query(`
    ALTER TABLE item_records
    ADD COLUMN IF NOT EXISTS source_capture_id INTEGER REFERENCES camera_captures(id) ON DELETE SET NULL;
  `);

  await query(`
    ALTER TABLE camera_captures
    ADD COLUMN IF NOT EXISTS item_record_id INTEGER REFERENCES item_records(id) ON DELETE SET NULL;
  `);

  await query(`
    ALTER TABLE camera_captures
    ADD COLUMN IF NOT EXISTS detect_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS detect_message TEXT,
    ADD COLUMN IF NOT EXISTS manual_prompt_hint TEXT;
  `);

  await query(`
    UPDATE camera_captures cc
       SET item_record_id = ir.id
      FROM item_records ir
     WHERE ir.source_capture_id = cc.id
       AND cc.item_record_id IS NULL;
  `);

  await query(`
    UPDATE camera_captures
       SET detect_status = 'recognized',
           detect_message = NULL
     WHERE item_record_id IS NOT NULL
       AND detect_status <> 'recognized';
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_item_records_camera_id ON item_records(camera_id);
    CREATE INDEX IF NOT EXISTS idx_item_records_item_type_id ON item_records(item_type_id);
    CREATE INDEX IF NOT EXISTS idx_item_records_recognized_at ON item_records(recognized_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_item_records_source_capture_id
      ON item_records(source_capture_id)
      WHERE source_capture_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_cameras_status ON cameras(status);
    CREATE INDEX IF NOT EXISTS idx_alerts_is_read ON alerts(is_read);
    CREATE INDEX IF NOT EXISTS idx_camera_captures_camera_id ON camera_captures(camera_id);
    CREATE INDEX IF NOT EXISTS idx_camera_captures_item_record_id ON camera_captures(item_record_id);
    CREATE INDEX IF NOT EXISTS idx_camera_captures_captured_at ON camera_captures(captured_at);
    CREATE INDEX IF NOT EXISTS idx_auto_detect_rules_enabled ON auto_detect_rules(enabled);
    CREATE INDEX IF NOT EXISTS idx_auto_detect_rules_item_type_id ON auto_detect_rules(item_type_id);
  `);

  console.log("Database migrations completed successfully!");
};

export default createTables;

if (require.main === module) {
  createTables()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}
