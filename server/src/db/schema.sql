-- NISE Digital Knowledge Platform - MySQL Schema
-- Compatible with Hostinger MySQL 8.0 / MariaDB 10.x

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_code VARCHAR(32) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  mobile VARCHAR(20) NOT NULL UNIQUE,
  course_track VARCHAR(80) DEFAULT 'General',
  city VARCHAR(100) DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  max_devices TINYINT NOT NULL DEFAULT 2,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_devices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  device_fingerprint VARCHAR(191) NOT NULL,
  device_hardware_sig VARCHAR(191) DEFAULT '',
  device_label VARCHAR(150) DEFAULT 'Web Browser',
  device_type VARCHAR(30) DEFAULT 'Desktop',
  ip_address VARCHAR(64) DEFAULT '',
  slot_number TINYINT NOT NULL DEFAULT 1,
  is_locked TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  locked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  unlocked_at TIMESTAMP NULL DEFAULT NULL,
  unlocked_by INT NULL DEFAULT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_locked_devices (user_id, is_active),
  INDEX idx_user_device_fp (user_id, device_fingerprint, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  device_id INT NULL DEFAULT NULL,
  session_token VARCHAR(128) NOT NULL UNIQUE,
  device_fingerprint VARCHAR(191) NOT NULL,
  device_label VARCHAR(150) DEFAULT 'Web Browser',
  ip_address VARCHAR(64) DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_active_sessions (user_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_number VARCHAR(40) NOT NULL UNIQUE,
  user_id INT NULL DEFAULT NULL,
  student_code VARCHAR(32) DEFAULT '',
  student_name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL,
  mobile VARCHAR(20) DEFAULT '',
  category VARCHAR(60) NOT NULL DEFAULT 'DEVICE_UNLOCK',
  target_device_id INT NULL DEFAULT NULL,
  attempted_device_label VARCHAR(150) DEFAULT '',
  requested_course_track VARCHAR(120) DEFAULT '',
  reason TEXT NOT NULL,
  status ENUM('OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
  admin_notes TEXT,
  resolved_by INT NULL DEFAULT NULL,
  resolved_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_tickets_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(10) NOT NULL,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(150) NOT NULL UNIQUE,
  description VARCHAR(500) DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_priority TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS materials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  short_description VARCHAR(500) DEFAULT '',
  full_description TEXT,
  pillar ENUM('MSBTE', 'INDUSTRIES', 'BOTH') NOT NULL DEFAULT 'BOTH',
  msbte_course ENUM('NONE', 'FR', 'FS', 'ADIS', 'EZ') NOT NULL DEFAULT 'NONE',
  semester VARCHAR(40) DEFAULT '',
  subject_code VARCHAR(30) DEFAULT '',
  material_type VARCHAR(60) NOT NULL DEFAULT 'PDF Book',
  language VARCHAR(50) NOT NULL DEFAULT 'English',
  page_count INT NOT NULL DEFAULT 1,
  price_inr DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  original_price_inr DECIMAL(10, 2) DEFAULT NULL,
  preview_pages INT NOT NULL DEFAULT 2,
  license_days INT NOT NULL DEFAULT 365,
  file_path VARCHAR(255) NOT NULL,
  cover_color VARCHAR(30) DEFAULT '#4D0AA4',
  is_featured TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT,
  INDEX idx_materials_pillar (pillar, msbte_course, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  material_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_material (user_id, material_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(40) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  payment_method VARCHAR(50) NOT NULL DEFAULT 'UPI',
  payment_method_detail VARCHAR(150) DEFAULT '',
  payment_status ENUM('PENDING', 'PAID', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
  order_status ENUM('CREATED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'CREATED',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  material_id INT NOT NULL,
  price_inr DECIMAL(10, 2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  gateway VARCHAR(50) NOT NULL DEFAULT 'SIMULATED',
  gateway_txn_id VARCHAR(120) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  status ENUM('INITIATED', 'VERIFIED', 'FAILED') NOT NULL DEFAULT 'INITIATED',
  raw_payload JSON DEFAULT NULL,
  verified_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_licenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  material_id INT NOT NULL,
  order_id INT DEFAULT NULL,
  license_key VARCHAR(80) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  is_revoked TINYINT(1) NOT NULL DEFAULT 0,
  last_accessed_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_license_user_material (user_id, material_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reader_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  material_id INT NOT NULL,
  page_number INT NOT NULL,
  ip_address VARCHAR(64) DEFAULT '',
  user_agent VARCHAR(255) DEFAULT '',
  accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
  INDEX idx_reader_logs (user_id, material_id, accessed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mock_tests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(191) NOT NULL UNIQUE,
  course_code VARCHAR(30) NOT NULL DEFAULT 'ADIS',
  subject_code VARCHAR(30) DEFAULT '',
  subject_name VARCHAR(150) DEFAULT '',
  semester VARCHAR(40) DEFAULT 'Semester II',
  description VARCHAR(500) DEFAULT '',
  duration_minutes INT NOT NULL DEFAULT 45,
  marks_per_question INT NOT NULL DEFAULT 2,
  total_marks INT NOT NULL DEFAULT 70,
  question_target INT NOT NULL DEFAULT 35,
  passing_percent INT NOT NULL DEFAULT 40,
  is_free TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mock_questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mock_test_id INT NOT NULL,
  question_text TEXT NOT NULL,
  option_a VARCHAR(400) NOT NULL,
  option_b VARCHAR(400) NOT NULL,
  option_c VARCHAR(400) NOT NULL,
  option_d VARCHAR(400) NOT NULL,
  correct_option ENUM('A', 'B', 'C', 'D') NOT NULL,
  explanation VARCHAR(500) DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exam_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mock_test_id INT NOT NULL,
  user_id INT NOT NULL,
  status ENUM('IN_PROGRESS', 'SUBMITTED') NOT NULL DEFAULT 'IN_PROGRESS',
  total_questions INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  obtained_marks INT NOT NULL DEFAULT 0,
  total_marks INT NOT NULL DEFAULT 70,
  score_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  passed TINYINT(1) NOT NULL DEFAULT 0,
  started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  submitted_at TIMESTAMP NULL DEFAULT NULL,
  expires_at TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_attempts_user_test (user_id, mock_test_id),
  INDEX idx_attempts_retention (submitted_at, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS exam_answers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attempt_id INT NOT NULL,
  question_id INT NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  option_order VARCHAR(4) NOT NULL DEFAULT 'ABCD',
  selected_option ENUM('A', 'B', 'C', 'D') NULL DEFAULT NULL,
  status ENUM('NOT_ANSWERED', 'ANSWERED', 'MARKED_REVIEW') NOT NULL DEFAULT 'NOT_ANSWERED',
  UNIQUE KEY uniq_attempt_question (attempt_id, question_id),
  FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES mock_questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
