-- Drop the database if it exists (WARNING: This will delete all data)
DROP DATABASE IF EXISTS scsp_database;

-- Create fresh database
CREATE DATABASE scsp_database;
USE scsp_database;

-- ============================================================
-- 1. USERS TABLE (Authentication) - UPDATED WITH PASSWORD_HASH
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
    email VARCHAR(255) UNIQUE,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    password_hash VARCHAR(255), -- ADDED THIS LINE
    profile_image_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. SESSIONS TABLE (For Authentication)
-- ============================================================
CREATE TABLE IF NOT EXISTS sessions (
    sid VARCHAR(255) PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP NOT NULL,
    
    INDEX idx_expire (expire)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. DEPARTMENTS TABLE (Added for proper structure)
-- ============================================================
CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE KEY uk_name (name),
    INDEX idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. PROFILES TABLE (Extended User Information)
-- ============================================================
CREATE TABLE IF NOT EXISTS profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    role ENUM('student', 'staff', 'admin', 'dept_head') DEFAULT 'student' NOT NULL,
    department VARCHAR(255),
    department_id INT NULL,
    phone_number VARCHAR(20),
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_role (role),
    INDEX idx_department_id (department_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 5. SERVICE REQUESTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS service_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category ENUM('IT', 'Transport', 'Hostel', 'Maintenance') NOT NULL,
    priority ENUM('Low', 'Medium', 'High') DEFAULT 'Low' NOT NULL,
    status ENUM('Open', 'In Progress', 'Resolved', 'Closed') DEFAULT 'Open' NOT NULL,
    student_id VARCHAR(36) NOT NULL,
    assigned_to VARCHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_student_id (student_id),
    INDEX idx_category (category),
    INDEX idx_status (status),
    INDEX idx_priority (priority),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. APPOINTMENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS appointments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    student_id VARCHAR(36) NOT NULL,
    staff_id VARCHAR(36),
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NULL,
    status ENUM('Pending', 'Approved', 'Rejected', 'Completed') DEFAULT 'Pending' NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (staff_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_student_id (student_id),
    INDEX idx_staff_id (staff_id),
    INDEX idx_start_time (start_time),
    INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. NOTIFICATIONS TABLE (Simulated Email/SMS)
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    message TEXT NOT NULL,
    type ENUM('email', 'sms') NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_id (user_id),
    INDEX idx_is_read (is_read),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 8. AUDIT LOG TABLE (For Compliance & Tracking)
-- ============================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(36),
    action VARCHAR(100) NOT NULL,
    table_name VARCHAR(100) NOT NULL,
    record_id INT,
    old_values JSON,
    new_values JSON,
    ip_address VARCHAR(45),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user_id (user_id),
    INDEX idx_action (action),
    INDEX idx_table_name (table_name),
    INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 9. SLA CONFIGURATIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS sla_configurations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category ENUM('IT', 'Transport', 'Hostel', 'Maintenance') NOT NULL,
    priority ENUM('Low', 'Medium', 'High') NOT NULL,
    response_time_hours INT NOT NULL COMMENT 'Expected first response time in hours',
    resolution_time_hours INT NOT NULL COMMENT 'Expected resolution time in hours',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    UNIQUE KEY uk_category_priority (category, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SAMPLE DATA
-- ============================================================

-- Insert sample departments FIRST
INSERT INTO departments (name, description) VALUES
('Computer Science', 'Department of Computer Science and Software Engineering'),
('Electrical Engineering', 'Department of Electrical and Electronic Engineering'),
('Mechanical Engineering', 'Department of Mechanical Engineering'),
('Business Administration', 'Department of Business Administration and Management'),
('IT Department', 'Information Technology Support Department'),
('Transport Department', 'University Transport Services'),
('Hostel Management', 'Student Hostel Administration'),
('Maintenance', 'Campus Maintenance and Facilities'),
('Administration', 'University Administration Office');

-- SAMPLE DATA - ALL Demo Users with @wecuw.edu domain
-- Password for all: password123 (hash: $2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2)
INSERT INTO users (id, email, first_name, last_name, password_hash) VALUES
('admin-001', 'admin@wecuw.edu', 'Admin', 'User', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2'),
('staff-001', 'staff@wecuw.edu', 'Staff', 'Member', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2'),
('staff-002', 'it.support@wecuw.edu', 'Mike', 'Johnson', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2'),
('student-001', 'student1@wecuw.edu', 'John', 'Doe', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2'),
('student-002', 'student2@wecuw.edu', 'Jane', 'Smith', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2'),
('student-003', 'student3@wecuw.edu', 'Robert', 'Wilson', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2'),
('student-004', 'student4@wecuw.edu', 'Sarah', 'Brown', '$2a$10$N9qo8uLOickgx2ZMRZoMy.MrqK4Z6x2qHZ5Q9Z6b6X8QKQ1q2YqW2');

-- Create profiles for ALL demo users with proper department_id mapping
INSERT INTO profiles (user_id, role, department, department_id, phone_number) VALUES
('admin-001', 'admin', 'Administration', (SELECT id FROM departments WHERE name = 'Administration'), NULL),
('staff-001', 'staff', 'IT Department', (SELECT id FROM departments WHERE name = 'IT Department'), NULL),
('staff-002', 'staff', 'IT Support', (SELECT id FROM departments WHERE name = 'IT Department'), NULL),
('student-001', 'student', 'Computer Science', (SELECT id FROM departments WHERE name = 'Computer Science'), NULL),
('student-002', 'student', 'Electrical Engineering', (SELECT id FROM departments WHERE name = 'Electrical Engineering'), NULL),
('student-003', 'student', 'Mechanical Engineering', (SELECT id FROM departments WHERE name = 'Mechanical Engineering'), NULL),
('student-004', 'student', 'Business Administration', (SELECT id FROM departments WHERE name = 'Business Administration'), NULL);

-- SAMPLE DATA - SLA Configurations
INSERT INTO sla_configurations (category, priority, response_time_hours, resolution_time_hours) VALUES
('IT', 'High', 1, 4),
('IT', 'Medium', 4, 24),
('IT', 'Low', 8, 48),
('Transport', 'High', 2, 8),
('Transport', 'Medium', 6, 24),
('Transport', 'Low', 12, 48),
('Hostel', 'High', 1, 4),
('Hostel', 'Medium', 4, 24),
('Hostel', 'Low', 8, 48),
('Maintenance', 'High', 2, 8),
('Maintenance', 'Medium', 8, 48),
('Maintenance', 'Low', 24, 72);

-- SAMPLE DATA - Demo Service Requests
INSERT INTO service_requests (title, description, category, priority, status, student_id, assigned_to) VALUES
('WiFi not working in Hostel Block A', 'Unable to connect to university WiFi. Getting authentication error.', 'IT', 'High', 'In Progress', 'student-001', 'staff-001'),
('Bus route change request', 'Need to change my pickup point from Main Gate to Science Block.', 'Transport', 'Low', 'Open', 'student-001', NULL),
('AC repair in Room 205', 'Air conditioner making unusual noise and not cooling properly.', 'Hostel', 'Medium', 'Open', 'student-002', NULL),
('Projector not working in Lab 3', 'The projector displays blurry image. Need urgent repair for tomorrow class.', 'Maintenance', 'High', 'Resolved', 'student-002', 'staff-001'),
('Software installation request', 'Need MATLAB installed on Lab computers for project work.', 'IT', 'Medium', 'Open', 'student-001', NULL),
('Laptop not connecting to WiFi', 'Cannot connect to campus WiFi on my personal laptop', 'IT', 'Medium', 'Open', 'student-003', 'staff-002'),
('Bus timing issue', 'Morning bus arrives 15 minutes late every day', 'Transport', 'Low', 'Open', 'student-004', NULL),
('Hostel bathroom leak', 'Bathroom tap leaking in Room 305, Block B', 'Maintenance', 'High', 'In Progress', 'student-003', NULL),
('Library printer not working', 'Printer in library shows paper jam error', 'Maintenance', 'Medium', 'Resolved', 'student-004', 'staff-001'),
('Software license request', 'Need access to AutoCAD for engineering project', 'IT', 'High', 'Open', 'student-003', 'staff-002'),
('Hostel room temperature issue', 'Room heater not working properly', 'Hostel', 'Medium', 'In Progress', 'student-004', NULL);

-- SAMPLE DATA - Demo Appointments
INSERT INTO appointments (title, description, student_id, staff_id, start_time, end_time, status) VALUES
('IT Support Consultation', 'Discuss network access issues', 'student-001', 'staff-001', DATE_ADD(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 1 DAY) + INTERVAL 1 HOUR, 'Approved'),
('Hostel Room Change Discussion', 'Request for room change due to roommate issues', 'student-002', NULL, DATE_ADD(NOW(), INTERVAL 2 DAY), DATE_ADD(NOW(), INTERVAL 2 DAY) + INTERVAL 30 MINUTE, 'Pending'),
('IT Software Installation', 'Need help installing engineering software', 'student-003', 'staff-002', DATE_ADD(NOW(), INTERVAL 3 DAY), DATE_ADD(NOW(), INTERVAL 3 DAY) + INTERVAL 1 HOUR, 'Pending'),
('Hostel Complaint Discussion', 'Discuss ongoing hostel maintenance issues', 'student-004', NULL, DATE_ADD(NOW(), INTERVAL 1 DAY), DATE_ADD(NOW(), INTERVAL 1 DAY) + INTERVAL 30 MINUTE, 'Pending');

-- ============================================================
-- VIEWS FOR REPORTING
-- ============================================================

-- View: Request Statistics by Category
CREATE OR REPLACE VIEW v_request_stats_by_category AS
SELECT 
    category,
    COUNT(*) as total_requests,
    SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) as open_count,
    SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) as in_progress_count,
    SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved_count,
    SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END) as closed_count
FROM service_requests
GROUP BY category;

-- View: User Request Summary
CREATE OR REPLACE VIEW v_user_request_summary AS
SELECT 
    u.id as user_id,
    CONCAT(u.first_name, ' ', u.last_name) as full_name,
    u.email,
    p.role,
    p.department,
    COUNT(sr.id) as total_requests,
    SUM(CASE WHEN sr.status IN ('Open', 'In Progress') THEN 1 ELSE 0 END) as pending_requests
FROM users u
LEFT JOIN profiles p ON u.id = p.user_id
LEFT JOIN service_requests sr ON u.id = sr.student_id
GROUP BY u.id, u.first_name, u.last_name, u.email, p.role, p.department;

-- View: SLA Compliance Report
CREATE OR REPLACE VIEW v_sla_compliance AS
SELECT 
    sr.id,
    sr.title,
    sr.category,
    sr.priority,
    sr.status,
    sr.created_at,
    sr.resolved_at,
    sla.resolution_time_hours as sla_hours,
    CASE 
        WHEN sr.resolved_at IS NOT NULL THEN 
            TIMESTAMPDIFF(HOUR, sr.created_at, sr.resolved_at)
        ELSE 
            TIMESTAMPDIFF(HOUR, sr.created_at, NOW())
    END as actual_hours,
    CASE 
        WHEN sr.resolved_at IS NOT NULL AND 
             TIMESTAMPDIFF(HOUR, sr.created_at, sr.resolved_at) <= sla.resolution_time_hours 
        THEN 'Compliant'
        WHEN sr.resolved_at IS NULL AND 
             TIMESTAMPDIFF(HOUR, sr.created_at, NOW()) > sla.resolution_time_hours 
        THEN 'Breached'
        ELSE 'Within SLA'
    END as sla_status
FROM service_requests sr
JOIN sla_configurations sla ON sr.category = sla.category AND sr.priority = sla.priority;

-- ============================================================
-- STORED PROCEDURES
-- ============================================================

-- Procedure: Get Dashboard Statistics
DELIMITER //
CREATE PROCEDURE sp_get_dashboard_stats()
BEGIN
    SELECT 
        COUNT(*) as total_requests,
        SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) as pending_requests,
        SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolved_requests,
        ROUND(AVG(
            CASE 
                WHEN resolved_at IS NOT NULL 
                THEN TIMESTAMPDIFF(HOUR, created_at, resolved_at)
                ELSE NULL 
            END
        ), 1) as avg_resolution_time_hours
    FROM service_requests;
END //
DELIMITER ;

-- Procedure: Get Requests by User
DELIMITER //
CREATE PROCEDURE sp_get_user_requests(IN p_user_id VARCHAR(36))
BEGIN
    SELECT 
        sr.*,
        CONCAT(u.first_name, ' ', u.last_name) as student_name,
        CONCAT(a.first_name, ' ', a.last_name) as assigned_to_name
    FROM service_requests sr
    JOIN users u ON sr.student_id = u.id
    LEFT JOIN users a ON sr.assigned_to = a.id
    WHERE sr.student_id = p_user_id OR p_user_id IS NULL
    ORDER BY sr.created_at DESC;
END //
DELIMITER ;

-- ============================================================
-- TRIGGERS FOR AUDIT LOGGING
-- ============================================================

-- Trigger: Log service request changes
DELIMITER //
CREATE TRIGGER tr_service_request_audit
AFTER UPDATE ON service_requests
FOR EACH ROW
BEGIN
    INSERT INTO audit_logs (user_id, action, table_name, record_id, old_values, new_values)
    VALUES (
        NEW.assigned_to,
        'UPDATE',
        'service_requests',
        NEW.id,
        JSON_OBJECT(
            'status', OLD.status,
            'priority', OLD.priority,
            'assigned_to', OLD.assigned_to
        ),
        JSON_OBJECT(
            'status', NEW.status,
            'priority', NEW.priority,
            'assigned_to', NEW.assigned_to
        )
    );
    
    -- Set resolved_at when status changes to Resolved
    IF NEW.status = 'Resolved' AND OLD.status != 'Resolved' THEN
        UPDATE service_requests SET resolved_at = NOW() WHERE id = NEW.id;
    END IF;
END //
DELIMITER ;

-- ============================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================
-- Additional composite indexes for common queries
CREATE INDEX idx_requests_status_category ON service_requests(status, category);
CREATE INDEX idx_requests_student_status ON service_requests(student_id, status);
CREATE INDEX idx_appointments_student_date ON appointments(student_id, start_time);

-- ============================================================
-- FINAL VERIFICATION
-- ============================================================
SELECT 
    u.id, 
    u.email, 
    u.first_name, 
    u.last_name, 
    p.role, 
    p.department,
    d.name as department_name,
    CASE WHEN u.password_hash IS NOT NULL THEN '✓' ELSE '✗' END as has_password
FROM users u
LEFT JOIN profiles p ON u.id = p.user_id
LEFT JOIN departments d ON p.department_id = d.id
ORDER BY 
    CASE p.role 
        WHEN 'admin' THEN 1
        WHEN 'staff' THEN 2
        WHEN 'dept_head' THEN 3
        ELSE 4
    END,
    u.email;

-- Count users by role
SELECT p.role, COUNT(*) as user_count
FROM users u
JOIN profiles p ON u.id = p.user_id
GROUP BY p.role;

-- Count service requests
SELECT COUNT(*) as total_requests FROM service_requests;
SELECT status, COUNT(*) FROM service_requests GROUP BY status;

-- Verify departments
SELECT * FROM departments;



-- ============================================================
-- EMAIL TEMPLATES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS email_templates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body_template TEXT NOT NULL,
    variables JSON COMMENT 'JSON array of template variables',
    category ENUM('request', 'appointment', 'system', 'department', 'security') DEFAULT 'system',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    UNIQUE KEY uk_template_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- EMAIL QUEUE TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS email_queue (
    id INT AUTO_INCREMENT PRIMARY KEY,
    to_email VARCHAR(255) NOT NULL,
    to_user_id VARCHAR(36),
    subject VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    template_id INT,
    status ENUM('pending', 'processing', 'sent', 'failed', 'retrying') DEFAULT 'pending',
    priority ENUM('low', 'normal', 'high', 'urgent') DEFAULT 'normal',
    retry_count INT DEFAULT 0,
    max_retries INT DEFAULT 3,
    error_message TEXT,
    sent_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (template_id) REFERENCES email_templates(id) ON DELETE SET NULL,
    INDEX idx_email_status (status, priority, scheduled_for),
    INDEX idx_email_user (to_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- EMAIL ATTACHMENTS TABLE (Optional)
-- ============================================================
CREATE TABLE IF NOT EXISTS email_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email_queue_id INT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    mime_type VARCHAR(100),
    file_size INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (email_queue_id) REFERENCES email_queue(id) ON DELETE CASCADE,
    INDEX idx_email_attachment (email_queue_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- SAMPLE EMAIL TEMPLATES
-- ============================================================
INSERT INTO email_templates (name, subject, body_template, variables, category) VALUES
('request_submitted', 'Service Request Submitted - #{request_id}', 
'<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
    <h2 style="color: #2563eb;">Service Request Submitted</h2>
    <p>Dear #{user_name},</p>
    <p>Your service request has been successfully submitted.</p>
    <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p><strong>Request ID:</strong> #{request_id}</p>
        <p><strong>Category:</strong> #{category}</p>
        <p><strong>Priority:</strong> #{priority}</p>
        <p><strong>Description:</strong> #{description}</p>
    </div>
    <p>You can track your request status at: <a href="#{portal_url}">Campus Service Portal</a></p>
    <p>Best regards,<br>Campus Service Team</p>
</div>',
'["request_id", "user_name", "category", "priority", "description", "portal_url"]', 'request'),

('request_assigned', 'Request #{request_id} Assigned to Staff', 
'<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
    <h2 style="color: #10b981;">Request Assigned</h2>
    <p>Dear #{user_name},</p>
    <p>Your service request has been assigned to a staff member.</p>
    <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p><strong>Request ID:</strong> #{request_id}</p>
        <p><strong>Assigned To:</strong> #{assigned_to}</p>
        <p><strong>Expected Resolution:</strong> #{expected_time}</p>
    </div>
    <p>Track progress: <a href="#{portal_url}/requests/#{request_id}">View Request</a></p>
</div>',
'["request_id", "user_name", "assigned_to", "expected_time", "portal_url"]', 'request'),

('appointment_confirmed', 'Appointment Confirmed - #{appointment_title}', 
'<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
    <h2 style="color: #8b5cf6;">Appointment Confirmed</h2>
    <p>Dear #{user_name},</p>
    <p>Your appointment has been confirmed.</p>
    <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p><strong>Title:</strong> #{appointment_title}</p>
        <p><strong>Date & Time:</strong> #{appointment_time}</p>
        <p><strong>With:</strong> #{staff_name}</p>
        <p><strong>Location:</strong> #{location}</p>
    </div>
    <p><a href="#{portal_url}/appointments">View All Appointments</a></p>
</div>',
'["user_name", "appointment_title", "appointment_time", "staff_name", "location", "portal_url"]', 'appointment'),

('appointment_reminder', 'Reminder: Appointment Tomorrow - #{appointment_title}', 
'<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
    <h2 style="color: #f59e0b;">Appointment Reminder</h2>
    <p>Dear #{user_name},</p>
    <p>This is a reminder for your upcoming appointment.</p>
    <div style="background-color: #fef3c7; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p><strong>Title:</strong> #{appointment_title}</p>
        <p><strong>Date & Time:</strong> #{appointment_time}</p>
        <p><strong>With:</strong> #{staff_name}</p>
        <p><strong>Location:</strong> #{location}</p>
    </div>
    <p>Please arrive 5 minutes early.</p>
</div>',
'["user_name", "appointment_title", "appointment_time", "staff_name", "location"]', 'appointment'),

('welcome_email', 'Welcome to Smart Campus Service Portal', 
'<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
    <h2 style="color: #3b82f6;">Welcome to SCSP!</h2>
    <p>Dear #{user_name},</p>
    <p>Welcome to the Smart Campus Service Portal. Your account has been successfully created.</p>
    <div style="background-color: #eff6ff; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
        <p><strong>Your Login Details:</strong></p>
        <p>Email: #{user_email}</p>
        <p>Role: #{user_role}</p>
    </div>
    <p><a href="#{portal_url}" style="display: inline-block; padding: 10px 20px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 5px;">Access Your Dashboard</a></p>
    <p>Need help? Contact support at support@wecuw.edu</p>
</div>',
'["user_name", "user_email", "user_role", "portal_url"]', 'system');

-- Add email column to notifications if not exists
ALTER TABLE notifications 
ADD COLUMN email_sent BOOLEAN DEFAULT FALSE,
ADD COLUMN email_sent_at TIMESTAMP NULL,
ADD INDEX idx_notifications_email (email_sent, created_at);

-- Add notification preferences for email
CREATE TABLE IF NOT EXISTS notification_preferences (
    id INT PRIMARY KEY AUTO_INCREMENT, -- Added a primary key
    user_id INT NOT NULL,               -- Likely needed to link to a user
    immediate_email BOOLEAN DEFAULT TRUE,
    digest_email BOOLEAN DEFAULT FALSE,
    digest_frequency ENUM('daily', 'weekly') DEFAULT 'daily',
    last_digest_sent TIMESTAMP NULL
);


-- Add portal URL configuration
CREATE TABLE IF NOT EXISTS system_config (
    id INT AUTO_INCREMENT PRIMARY KEY,
    config_key VARCHAR(100) UNIQUE NOT NULL,
    config_value TEXT,
    description VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO system_config (config_key, config_value, description) VALUES
('portal_url', 'http://localhost:3000', 'Base URL for the portal'),
('email_from', 'noreply@wecuw.edu', 'Default sender email'),
('email_from_name', 'Smart Campus Service Portal', 'Default sender name'),
('smtp_host', 'localhost', 'SMTP server host'),
('smtp_port', '1025', 'SMTP server port (1025 for MailDev)'),
('smtp_secure', 'false', 'Use SSL/TLS'),
('email_retry_delay', '300', 'Retry delay in seconds');
CREATE TABLE IF NOT EXISTS email_queue (
    id INT AUTO_INCREMENT PRIMARY KEY,
    to_email VARCHAR(255) NOT NULL,
    to_user_id VARCHAR(36),
    subject VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    template_id INT,
    priority ENUM('low', 'normal', 'high', 'urgent') DEFAULT 'normal',
    status ENUM('pending', 'processing', 'sent', 'failed', 'retrying') DEFAULT 'pending',
    retry_count INT DEFAULT 0,
    max_retries INT DEFAULT 3,
    error_message TEXT,
    scheduled_for DATETIME,
    sent_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX idx_to_user (to_user_id),
    INDEX idx_created (created_at),
    FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE SET NULL
);