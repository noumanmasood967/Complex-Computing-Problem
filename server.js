// ============================================================
// Smart Campus Service Portal (SCSP) - Enhanced Server
// University of Wah - SE-426 Software Project Management
// ============================================================

require('dotenv').config();
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const mysql = require('mysql2/promise');
const cors = require('cors');
const nodemailer = require('nodemailer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// Database Connection Pool
// ============================================================
const pool = mysql.createPool({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',  // Empty password for local development
    database: 'scsp_database',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Test database connection
async function testConnection() {
    try {
        const connection = await pool.getConnection();
        console.log('✅ Database connected successfully');
        connection.release();
    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        process.exit(1);
    }
}

// ============================================================
// Session Store Configuration
// ============================================================
const sessionStore = new MySQLStore({
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: '',  // Empty password for local development
    database: 'scsp_database',
    createDatabaseTable: true,
    schema: {
        tableName: 'sessions',
        columnNames: {
            session_id: 'sid',
            expires: 'expire',
            data: 'sess'
        }
    }
});

// ============================================================
// Email Service Class
// ============================================================
class EmailService {
    constructor() {
        this.config = {};
        this.initialize();
    }

    async initialize() {
        try {
            // Load email configuration from database
            const [configRows] = await pool.execute(
                'SELECT config_key, config_value FROM system_config WHERE config_key LIKE "email_%"'
            );
            
            this.config = {};
            configRows.forEach(row => {
                this.config[row.config_key] = row.config_value;
            });
            
            console.log('✅ Email service initialized');
            
        } catch (error) {
            console.warn('⚠️ Could not load email configuration:', error.message);
            // Set defaults
            this.config = {
                email_from: 'noreply@wecuw.edu',
                email_from_name: 'Smart Campus Service Portal',
                portal_url: 'http://localhost:3000'
            };
        }
    }

    // Queue email for sending (store in database)
    async queueEmail(toEmail, toUserId, subject, body, templateId = null, priority = 'normal', scheduledFor = null) {
        try {
            const [result] = await pool.execute(
                `INSERT INTO email_queue 
                 (to_email, to_user_id, subject, body, template_id, priority, scheduled_for, status, created_at) 
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
                [toEmail, toUserId, subject, body, templateId, priority, scheduledFor || new Date()]
            );
            
            console.log(`📧 Email queued for ${toEmail}: ${subject}`);
            return result.insertId;
        } catch (error) {
            console.error('Queue email error:', error);
            return null;
        }
    }

    // Get email statistics
    async getEmailStats() {
        try {
            const [stats] = await pool.execute(`
                SELECT 
                    COUNT(*) as total,
                    SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
                    SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
                    SUM(CASE WHEN status IN ('pending', 'processing', 'retrying') THEN 1 ELSE 0 END) as pending,
                    DATE(created_at) as date
                FROM email_queue 
                WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                GROUP BY DATE(created_at)
                ORDER BY date DESC
            `);
            
            return stats;
        } catch (error) {
            console.error('Get email stats error:', error);
            return [];
        }
    }

    // Get all queued emails (admin view)
    async getAllEmails(limit = 100) {
        try {
            const [emails] = await pool.execute(`
                SELECT eq.*, u.first_name, u.last_name 
                FROM email_queue eq
                LEFT JOIN users u ON eq.to_user_id = u.id
                ORDER BY eq.created_at DESC 
                LIMIT ?`,
                [limit]
            );
            
            return emails;
        } catch (error) {
            console.error('Get all emails error:', error);
            return [];
        }
    }

    // Get user's emails
    async getUserEmails(userId, limit = 50) {
        try {
            const [emails] = await pool.execute(`
                SELECT * FROM email_queue 
                WHERE to_user_id = ? 
                ORDER BY created_at DESC 
                LIMIT ?`,
                [userId, limit]
            );
            
            return emails;
        } catch (error) {
            console.error('Get user emails error:', error);
            return [];
        }
    }

    // Send welcome email
    async sendWelcomeEmail(userId, email, firstName, lastName, role) {
        try {
            const portalUrl = this.config.portal_url || 'http://localhost:3000';
            const subject = 'Welcome to Smart Campus Service Portal';
            const body = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #3b82f6; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
                        .content { background-color: #f9fafb; padding: 20px; border-radius: 0 0 8px 8px; }
                        .button { display: inline-block; padding: 10px 20px; background-color: #3b82f6; color: white; text-decoration: none; border-radius: 5px; }
                        .footer { margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 12px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h2>Smart Campus Service Portal</h2>
                        </div>
                        <div class="content">
                            <h3>Welcome ${firstName} ${lastName}!</h3>
                            <p>Your account has been successfully created.</p>
                            <div style="background-color: #eff6ff; padding: 15px; border-radius: 5px; margin: 15px 0;">
                                <p><strong>Account Details:</strong></p>
                                <p>Email: ${email}</p>
                                <p>Role: ${role}</p>
                            </div>
                            <p>You can now access the portal and submit service requests, book appointments, and track your tickets.</p>
                            <p>
                                <a href="${portalUrl}" class="button">Go to Portal</a>
                            </p>
                        </div>
                        <div class="footer">
                            <p>This is an automated email from Smart Campus Service Portal.</p>
                            <p>© ${new Date().getFullYear()} University of Wah. All rights reserved.</p>
                        </div>
                    </div>
                </body>
                </html>
            `;
            
            const emailId = await this.queueEmail(email, userId, subject, body, null, 'normal');
            
            // Mark as sent immediately (simulated)
            await pool.execute(
                'UPDATE email_queue SET status = "sent", sent_at = NOW() WHERE id = ?',
                [emailId]
            );
            
            return true;
        } catch (error) {
            console.error('Send welcome email error:', error);
            return false;
        }
    }

    // Send request notification
    async sendRequestNotification(userId, requestId, title, category, priority) {
        try {
            // Get user email
            const [users] = await pool.execute(
                'SELECT email, first_name, last_name FROM users WHERE id = ?',
                [userId]
            );
            
            if (users.length === 0) return false;
            
            const user = users[0];
            const portalUrl = this.config.portal_url || 'http://localhost:3000';
            
            const subject = `Service Request Submitted - #${requestId}`;
            const body = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #2563eb;">Service Request Submitted</h2>
                    <p>Dear ${user.first_name},</p>
                    <p>Your service request has been successfully submitted.</p>
                    <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
                        <p><strong>Request ID:</strong> #${requestId}</p>
                        <p><strong>Title:</strong> ${title}</p>
                        <p><strong>Category:</strong> ${category}</p>
                        <p><strong>Priority:</strong> ${priority}</p>
                    </div>
                    <p>You can track your request status at: <a href="${portalUrl}">Campus Service Portal</a></p>
                    <p>Best regards,<br>Campus Service Team</p>
                </div>
            `;
            
            const emailId = await this.queueEmail(
                user.email,
                userId,
                subject,
                body,
                null,
                priority === 'High' ? 'high' : 'normal'
            );
            
            await pool.execute(
                'UPDATE email_queue SET status = "sent", sent_at = NOW() WHERE id = ?',
                [emailId]
            );
            
            return true;
        } catch (error) {
            console.error('Send request notification error:', error);
            return false;
        }
    }
}

// Create email service instance
const emailService = new EmailService();

// ============================================================
// Middleware Configuration
// ============================================================
app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET || 'scsp_secret_key_2026',
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: false, // Set to true in production with HTTPS
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    },
    name: 'scsp.sid'
}));

// Serve static files
app.use(express.static(path.join(__dirname)));

// ============================================================
// Helper Functions
// ============================================================

// Create notification
async function createNotification(userId, message, type = 'email', metadata = {}) {
    try {
        const [result] = await pool.execute(
            `INSERT INTO notifications (user_id, message, type, metadata, created_at) 
             VALUES (?, ?, ?, ?, NOW())`,
            [userId, message, type, JSON.stringify(metadata)]
        );
        
        console.log(`📢 Notification created for user ${userId}: ${message}`);
        return result.insertId;
    } catch (error) {
        console.error('Create notification error:', error);
        return null;
    }
}

// Authentication middleware
function requireAuth(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ message: 'Unauthorized. Please login first.' });
    }
    next();
}

// Role-based middleware
function requireRole(roles) {
    return async (req, res, next) => {
        if (!req.session.userId) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        
        try {
            const [rows] = await pool.execute(
                'SELECT role FROM profiles WHERE user_id = ?',
                [req.session.userId]
            );
            
            if (rows.length === 0 || !roles.includes(rows[0].role)) {
                return res.status(403).json({ message: 'Access denied. Insufficient permissions.' });
            }
            
            next();
        } catch (error) {
            console.error('Role check error:', error);
            res.status(500).json({ message: 'Internal server error' });
        }
    };
}

// Department head middleware
function requireDeptHead(req, res, next) {
    return requireRole(['dept_head', 'admin'])(req, res, next);
}

// ============================================================
// API Routes
// ============================================================

// Health check
app.get('/api/health', async (req, res) => {
    try {
        await pool.execute('SELECT 1');
        res.json({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            database: 'connected',
            version: '1.0.0'
        });
    } catch (error) {
        res.status(500).json({
            status: 'unhealthy',
            timestamp: new Date().toISOString(),
            database: 'disconnected'
        });
    }
});

// Serve HTML file
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// ============================================================
// Authentication Routes
// ============================================================

// Register new user
app.post('/api/register', async (req, res) => {
    try {
        const { email, password, firstName, lastName, role, department, phoneNumber } = req.body;
        
        // Validate input
        if (!email || !password) {
            return res.status(400).json({ message: 'Email and password are required' });
        }
        
        // Check if user exists
        const [existingUsers] = await pool.execute(
            'SELECT id FROM users WHERE email = ?',
            [email]
        );
        
        if (existingUsers.length > 0) {
            return res.status(409).json({ message: 'User with this email already exists' });
        }
        
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);
        const userId = uuidv4();
        
        // Create user
        await pool.execute(
            'INSERT INTO users (id, email, first_name, last_name, password_hash) VALUES (?, ?, ?, ?, ?)',
            [userId, email, firstName || null, lastName || null, hashedPassword]
        );
        
        // Get department_id if provided
        let departmentId = null;
        if (department) {
            const [deptRows] = await pool.execute(
                'SELECT id FROM departments WHERE name LIKE ?',
                [`%${department}%`]
            );
            if (deptRows.length > 0) {
                departmentId = deptRows[0].id;
            }
        }
        
        // Create profile
        const userRole = role || 'student';
        await pool.execute(
            'INSERT INTO profiles (user_id, role, department, department_id, phone_number) VALUES (?, ?, ?, ?, ?)',
            [userId, userRole, department || null, departmentId, phoneNumber || null]
        );
        
        // Create notification preferences
        await pool.execute(
            'INSERT INTO notification_preferences (user_id, email_notifications, sms_notifications, immediate_email) VALUES (?, TRUE, FALSE, TRUE)',
            [userId]
        );
        
        // Send welcome email
        await emailService.sendWelcomeEmail(userId, email, firstName || 'User', lastName || '', userRole);
        
        // Set session
        req.session.userId = userId;
        req.session.email = email;
        
        res.status(201).json({
            success: true,
            user: {
                id: userId,
                email: email,
                firstName: firstName,
                lastName: lastName,
                role: userRole
            },
            message: 'Account created successfully'
        });
        
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ message: 'Email and password are required' });
        }
        
        // Find user
        const [users] = await pool.execute(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );
        
        if (users.length === 0) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        
        const user = users[0];
        
        // Verify password
        if (!user.password_hash) {
            return res.status(401).json({ message: 'Account not properly set up' });
        }
        
        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }
        
        // Set session
        req.session.userId = user.id;
        req.session.email = email;
        
        res.json({
            success: true,
            user: {
                id: user.id,
                email: user.email,
                firstName: user.first_name,
                lastName: user.last_name
            }
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Logout
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ message: 'Logout failed' });
        }
        res.clearCookie('scsp.sid');
        res.json({ success: true, message: 'Logged out successfully' });
    });
});

// Get current user
app.get('/api/auth/user', requireAuth, async (req, res) => {
    try {
        const [users] = await pool.execute(
            'SELECT * FROM users WHERE id = ?',
            [req.session.userId]
        );
        
        if (users.length === 0) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        const user = users[0];
        res.json({
            id: user.id,
            email: user.email,
            firstName: user.first_name,
            lastName: user.last_name
        });
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// User Profile Routes
// ============================================================

// Get user profile
app.get('/api/profiles/me', requireAuth, async (req, res) => {
    try {
        const [profiles] = await pool.execute(
            `SELECT p.*, u.email, u.first_name, u.last_name, d.name as department_name 
             FROM profiles p 
             JOIN users u ON p.user_id = u.id 
             LEFT JOIN departments d ON p.department_id = d.id
             WHERE p.user_id = ?`,
            [req.session.userId]
        );
        
        if (profiles.length === 0) {
            return res.status(404).json({ message: 'Profile not found' });
        }
        
        const profile = profiles[0];
        res.json({
            userId: profile.user_id,
            email: profile.email,
            firstName: profile.first_name,
            lastName: profile.last_name,
            role: profile.role,
            department: profile.department,
            departmentId: profile.department_id,
            departmentName: profile.department_name,
            phoneNumber: profile.phone_number
        });
        
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get all departments
app.get('/api/departments', async (req, res) => {
    try {
        const [departments] = await pool.execute(
            'SELECT * FROM departments ORDER BY name'
        );
        res.json(departments);
    } catch (error) {
        console.error('Get departments error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Service Request Routes
// ============================================================

// Get user's service requests
app.get('/api/service-requests', requireAuth, async (req, res) => {
    try {
        const { category, status } = req.query;
        
        // Get user role
        const [profileRows] = await pool.execute(
            'SELECT role FROM profiles WHERE user_id = ?',
            [req.session.userId]
        );
        
        const userRole = profileRows[0]?.role || 'student';
        
        let query = `
            SELECT sr.*, 
                   u.email as student_email,
                   u.first_name as student_first_name,
                   u.last_name as student_last_name,
                   a.email as assigned_email,
                   a.first_name as assigned_first_name,
                   a.last_name as assigned_last_name
            FROM service_requests sr
            JOIN users u ON sr.student_id = u.id
            LEFT JOIN users a ON sr.assigned_to = a.id
        `;
        const params = [];
        
        if (userRole === 'student') {
            query += ' WHERE sr.student_id = ?';
            params.push(req.session.userId);
        } else {
            query += ' WHERE 1=1';
        }
        
        if (category) {
            query += ' AND sr.category = ?';
            params.push(category);
        }
        
        if (status) {
            query += ' AND sr.status = ?';
            params.push(status);
        }
        
        query += ' ORDER BY sr.created_at DESC';
        
        const [requests] = await pool.execute(query, params);
        
        const formattedRequests = requests.map(req => ({
            id: req.id,
            title: req.title,
            description: req.description,
            category: req.category,
            priority: req.priority,
            status: req.status,
            createdAt: req.created_at,
            updatedAt: req.updated_at,
            resolvedAt: req.resolved_at,
            student: {
                id: req.student_id,
                email: req.student_email,
                firstName: req.student_first_name,
                lastName: req.student_last_name
            },
            assignedTo: req.assigned_email ? {
                id: req.assigned_to,
                email: req.assigned_email,
                firstName: req.assigned_first_name,
                lastName: req.assigned_last_name
            } : null,
            canManage: userRole !== 'student'
        }));
        
        res.json(formattedRequests);
        
    } catch (error) {
        console.error('Get requests error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Create new service request
app.post('/api/service-requests', requireAuth, async (req, res) => {
    try {
        const { title, description, category, priority } = req.body;
        
        if (!title || !description || !category || !priority) {
            return res.status(400).json({ message: 'All fields are required' });
        }
        
        const [result] = await pool.execute(
            `INSERT INTO service_requests 
             (title, description, category, priority, status, student_id) 
             VALUES (?, ?, ?, ?, 'Open', ?)`,
            [title, description, category, priority, req.session.userId]
        );
        
        const requestId = result.insertId;
        
        // Send notification email
        await emailService.sendRequestNotification(req.session.userId, requestId, title, category, priority);
        
        // Create notification
        await createNotification(
            req.session.userId,
            `Your ${category} request "${title}" has been submitted successfully.`,
            'email',
            {
                requestId: requestId,
                category: category,
                priority: priority,
                action: 'view_request'
            }
        );
        
        // Get the created request
        const [requests] = await pool.execute(
            'SELECT * FROM service_requests WHERE id = ?',
            [requestId]
        );
        
        res.status(201).json({
            id: requestId,
            title: requests[0].title,
            description: requests[0].description,
            category: requests[0].category,
            priority: requests[0].priority,
            status: requests[0].status,
            createdAt: requests[0].created_at,
            message: 'Service request created successfully'
        });
        
    } catch (error) {
        console.error('Create request error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Update service request
app.put('/api/service-requests/:id', requireAuth, async (req, res) => {
    try {
        const { status, assignedTo } = req.body;
        
        // Check permissions
        const [profileRows] = await pool.execute(
            'SELECT role FROM profiles WHERE user_id = ?',
            [req.session.userId]
        );
        
        const userRole = profileRows[0]?.role || 'student';
        if (userRole === 'student') {
            return res.status(403).json({ message: 'Only staff can update requests' });
        }
        
        // Build update query
        const updateFields = [];
        const updateValues = [];
        
        if (status) {
            updateFields.push('status = ?');
            updateValues.push(status);
            
            if (status === 'Resolved') {
                updateFields.push('resolved_at = NOW()');
            }
        }
        
        if (assignedTo !== undefined) {
            updateFields.push('assigned_to = ?');
            updateValues.push(assignedTo || null);
        }
        
        if (updateFields.length === 0) {
            return res.status(400).json({ message: 'No fields to update' });
        }
        
        updateValues.push(req.params.id);
        
        await pool.execute(
            `UPDATE service_requests 
             SET ${updateFields.join(', ')}, updated_at = NOW() 
             WHERE id = ?`,
            updateValues
        );
        
        res.json({ 
            success: true, 
            message: 'Request updated successfully'
        });
        
    } catch (error) {
        console.error('Update request error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Appointment Routes
// ============================================================

// Get user appointments
app.get('/api/appointments', requireAuth, async (req, res) => {
    try {
        const [appointments] = await pool.execute(
            `SELECT a.*, 
                    u.email as student_email,
                    u.first_name as student_first_name,
                    u.last_name as student_last_name,
                    s.email as staff_email,
                    s.first_name as staff_first_name,
                    s.last_name as staff_last_name
             FROM appointments a
             JOIN users u ON a.student_id = u.id
             LEFT JOIN users s ON a.staff_id = s.id
             WHERE a.student_id = ?
             ORDER BY a.start_time ASC`,
            [req.session.userId]
        );
        
        const formattedAppointments = appointments.map(apt => ({
            id: apt.id,
            title: apt.title,
            description: apt.description,
            startTime: apt.start_time,
            endTime: apt.end_time,
            status: apt.status,
            createdAt: apt.created_at,
            student: {
                email: apt.student_email,
                firstName: apt.student_first_name,
                lastName: apt.student_last_name
            },
            staff: apt.staff_email ? {
                email: apt.staff_email,
                firstName: apt.staff_first_name,
                lastName: apt.staff_last_name
            } : null
        }));
        
        res.json(formattedAppointments);
        
    } catch (error) {
        console.error('Get appointments error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Create new appointment
app.post('/api/appointments', requireAuth, async (req, res) => {
    try {
        const { title, description, startTime, endTime } = req.body;
        
        if (!title || !startTime) {
            return res.status(400).json({ message: 'Title and start time are required' });
        }
        
        // Auto-assign staff based on availability
        const [availableStaff] = await pool.execute(
            `SELECT u.id 
             FROM users u 
             JOIN profiles p ON u.id = p.user_id 
             WHERE p.role IN ('staff', 'admin')
             ORDER BY RAND() 
             LIMIT 1`
        );
        
        const staffId = availableStaff.length > 0 ? availableStaff[0].id : null;
        
        const [result] = await pool.execute(
            `INSERT INTO appointments 
             (title, description, student_id, staff_id, start_time, end_time, status) 
             VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
            [title, description, req.session.userId, staffId, startTime, endTime || null]
        );
        
        // Create notification
        await createNotification(
            req.session.userId,
            `Appointment "${title}" has been scheduled for ${new Date(startTime).toLocaleDateString()}.`,
            'email',
            {
                appointmentId: result.insertId,
                title: title,
                startTime: startTime,
                action: 'view_appointment'
            }
        );
        
        res.status(201).json({
            id: result.insertId,
            title: title,
            description: description,
            startTime: startTime,
            endTime: endTime,
            status: 'Pending',
            staffAssigned: staffId ? true : false,
            message: 'Appointment created successfully'
        });
        
    } catch (error) {
        console.error('Create appointment error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Dashboard Statistics
// ============================================================

// Get dashboard stats
app.get('/api/stats', requireAuth, async (req, res) => {
    try {
        // Get user's role-based stats
        const [profileRows] = await pool.execute(
            'SELECT role FROM profiles WHERE user_id = ?',
            [req.session.userId]
        );
        
        const userRole = profileRows[0]?.role || 'student';
        
        let statsQuery = '';
        let statsParams = [];
        
        if (userRole === 'student') {
            statsQuery = `
                SELECT 
                    COUNT(*) as totalRequests,
                    SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) as pendingRequests,
                    SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolvedRequests,
                    ROUND(AVG(
                        CASE 
                            WHEN resolved_at IS NOT NULL 
                            THEN TIMESTAMPDIFF(HOUR, created_at, resolved_at)
                            ELSE NULL 
                        END
                    ), 1) as avgResolutionTime
                FROM service_requests 
                WHERE student_id = ?
            `;
            statsParams = [req.session.userId];
        } else {
            statsQuery = `
                SELECT 
                    COUNT(*) as totalRequests,
                    SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) as pendingRequests,
                    SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) as resolvedRequests,
                    ROUND(AVG(
                        CASE 
                            WHEN resolved_at IS NOT NULL 
                            THEN TIMESTAMPDIFF(HOUR, created_at, resolved_at)
                            ELSE NULL 
                        END
                    ), 1) as avgResolutionTime
                FROM service_requests
            `;
        }
        
        const [statsResult] = await pool.execute(statsQuery, statsParams);
        
        // Get requests by category
        let categoryQuery = '';
        let categoryParams = [];
        
        if (userRole === 'student') {
            categoryQuery = `
                SELECT 
                    category,
                    COUNT(*) as value
                FROM service_requests 
                WHERE student_id = ?
                GROUP BY category
            `;
            categoryParams = [req.session.userId];
        } else {
            categoryQuery = `
                SELECT 
                    category,
                    COUNT(*) as value
                FROM service_requests 
                GROUP BY category
            `;
        }
        
        const [categoryResult] = await pool.execute(categoryQuery, categoryParams);
        
        const requestsByCategory = categoryResult.map(row => ({
            name: row.category,
            value: row.value
        }));
        
        res.json({
            totalRequests: statsResult[0].totalRequests || 0,
            pendingRequests: statsResult[0].pendingRequests || 0,
            resolvedRequests: statsResult[0].resolvedRequests || 0,
            avgResolutionTime: statsResult[0].avgResolutionTime || 0,
            requestsByCategory
        });
        
    } catch (error) {
        console.error('Get stats error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Staff Dashboard Routes
// ============================================================

// Get all service requests (staff/admin view)
app.get('/api/all-service-requests', requireRole(['staff', 'admin', 'dept_head']), async (req, res) => {
    try {
        const { category, status, assigned } = req.query;
        
        let query = `
            SELECT sr.*, 
                   u.email as student_email,
                   u.first_name as student_first_name,
                   u.last_name as student_last_name,
                   a.email as assigned_email,
                   a.first_name as assigned_first_name,
                   a.last_name as assigned_last_name
            FROM service_requests sr
            JOIN users u ON sr.student_id = u.id
            LEFT JOIN users a ON sr.assigned_to = a.id
            WHERE 1=1
        `;
        const params = [];
        
        if (category) {
            query += ' AND sr.category = ?';
            params.push(category);
        }
        
        if (status) {
            query += ' AND sr.status = ?';
            params.push(status);
        }
        
        if (assigned === 'me') {
            query += ' AND sr.assigned_to = ?';
            params.push(req.session.userId);
        } else if (assigned === 'unassigned') {
            query += ' AND sr.assigned_to IS NULL';
        }
        
        query += ` ORDER BY 
            CASE sr.priority 
                WHEN "High" THEN 1 
                WHEN "Medium" THEN 2 
                WHEN "Low" THEN 3 
            END,
            sr.created_at DESC`;
        
        const [requests] = await pool.execute(query, params);
        
        const formattedRequests = requests.map(req => ({
            id: req.id,
            title: req.title,
            description: req.description,
            category: req.category,
            priority: req.priority,
            status: req.status,
            createdAt: req.created_at,
            updatedAt: req.updated_at,
            resolvedAt: req.resolved_at,
            student: {
                id: req.student_id,
                email: req.student_email,
                firstName: req.student_first_name,
                lastName: req.student_last_name
            },
            assignedTo: req.assigned_email ? {
                id: req.assigned_to,
                email: req.assigned_email,
                firstName: req.assigned_first_name,
                lastName: req.assigned_last_name
            } : null
        }));
        
        res.json(formattedRequests);
        
    } catch (error) {
        console.error('Get all requests error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Department Dashboard Routes
// ============================================================

// Get department statistics
app.get('/api/department/stats', requireDeptHead, async (req, res) => {
    try {
        // Get department head's department
        const [profileRows] = await pool.execute(
            'SELECT department_id FROM profiles WHERE user_id = ?',
            [req.session.userId]
        );
        
        if (profileRows.length === 0 || !profileRows[0].department_id) {
            return res.status(400).json({ message: 'No department assigned' });
        }
        
        const departmentId = profileRows[0].department_id;
        
        // Get department statistics
        const [statsResult] = await pool.execute(
            `SELECT 
                COUNT(*) as totalRequests,
                SUM(CASE WHEN sr.status = 'Open' THEN 1 ELSE 0 END) as pendingRequests,
                SUM(CASE WHEN sr.status = 'In Progress' THEN 1 ELSE 0 END) as inProgressRequests,
                SUM(CASE WHEN sr.status = 'Resolved' THEN 1 ELSE 0 END) as resolvedRequests,
                AVG(CASE 
                    WHEN sr.resolved_at IS NOT NULL 
                    THEN TIMESTAMPDIFF(HOUR, sr.created_at, sr.resolved_at)
                    ELSE NULL 
                END) as avgResolutionHours,
                COUNT(DISTINCT sr.student_id) as uniqueStudents,
                COUNT(DISTINCT sr.assigned_to) as assignedStaff
            FROM service_requests sr
            JOIN profiles p ON sr.student_id = p.user_id
            WHERE p.department_id = ?`,
            [departmentId]
        );
        
        // Get category breakdown
        const [categoryResult] = await pool.execute(
            `SELECT 
                sr.category,
                COUNT(*) as count,
                sr.status
            FROM service_requests sr
            JOIN profiles p ON sr.student_id = p.user_id
            WHERE p.department_id = ?
            GROUP BY sr.category, sr.status
            ORDER BY sr.category, sr.status`,
            [departmentId]
        );
        
        // Get recent requests
        const [recentRequests] = await pool.execute(
            `SELECT 
                sr.id,
                sr.title,
                sr.category,
                sr.priority,
                sr.status,
                sr.created_at,
                u.first_name,
                u.last_name
            FROM service_requests sr
            JOIN users u ON sr.student_id = u.id
            JOIN profiles p ON u.id = p.user_id
            WHERE p.department_id = ?
            ORDER BY sr.created_at DESC
            LIMIT 10`,
            [departmentId]
        );
        
        res.json({
            departmentId,
            stats: {
                totalRequests: statsResult[0].totalRequests || 0,
                pendingRequests: statsResult[0].pendingRequests || 0,
                inProgressRequests: statsResult[0].inProgressRequests || 0,
                resolvedRequests: statsResult[0].resolvedRequests || 0,
                avgResolutionHours: Math.round(statsResult[0].avgResolutionHours || 0),
                uniqueStudents: statsResult[0].uniqueStudents || 0,
                assignedStaff: statsResult[0].assignedStaff || 0
            },
            categoryBreakdown: categoryResult,
            recentRequests: recentRequests
        });
        
    } catch (error) {
        console.error('Get department stats error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get department members
app.get('/api/department/members', requireDeptHead, async (req, res) => {
    try {
        const [profileRows] = await pool.execute(
            'SELECT department_id FROM profiles WHERE user_id = ?',
            [req.session.userId]
        );
        
        if (profileRows.length === 0 || !profileRows[0].department_id) {
            return res.status(400).json({ message: 'No department assigned' });
        }
        
        const departmentId = profileRows[0].department_id;
        
        const [members] = await pool.execute(
            `SELECT 
                u.id,
                u.email,
                u.first_name,
                u.last_name,
                p.role,
                p.phone_number,
                COUNT(sr.id) as total_requests,
                SUM(CASE WHEN sr.status IN ('Open', 'In Progress') THEN 1 ELSE 0 END) as pending_requests
            FROM users u
            JOIN profiles p ON u.id = p.user_id
            LEFT JOIN service_requests sr ON u.id = sr.assigned_to
            WHERE p.department_id = ?
            GROUP BY u.id, u.email, u.first_name, u.last_name, p.role, p.phone_number
            ORDER BY 
                CASE p.role 
                    WHEN 'dept_head' THEN 1
                    WHEN 'staff' THEN 2
                    WHEN 'student' THEN 3
                    ELSE 4
                END,
                u.first_name`,
            [departmentId]
        );
        
        res.json(members);
        
    } catch (error) {
        console.error('Get department members error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Notification Routes
// ============================================================

// Get notifications
app.get('/api/notifications', requireAuth, async (req, res) => {
    try {
        const [notifications] = await pool.execute(
            'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
            [req.session.userId]
        );
        
        const formattedNotifications = notifications.map(notif => ({
            id: notif.id,
            message: notif.message,
            type: notif.type,
            metadata: notif.metadata ? JSON.parse(notif.metadata) : {},
            isRead: notif.is_read,
            createdAt: notif.created_at
        }));
        
        res.json(formattedNotifications);
        
    } catch (error) {
        console.error('Get notifications error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get unread notifications count
app.get('/api/notifications/count', requireAuth, async (req, res) => {
    try {
        const [countResult] = await pool.execute(
            'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = FALSE',
            [req.session.userId]
        );
        
        res.json({ count: countResult[0].count || 0 });
        
    } catch (error) {
        console.error('Get notification count error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Mark notification as read
app.put('/api/notifications/:id/read', requireAuth, async (req, res) => {
    try {
        await pool.execute(
            'UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?',
            [req.params.id, req.session.userId]
        );
        
        res.json({ success: true });
        
    } catch (error) {
        console.error('Mark notification read error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Mark all notifications as read
app.put('/api/notifications/mark-all-read', requireAuth, async (req, res) => {
    try {
        await pool.execute(
            'UPDATE notifications SET is_read = TRUE WHERE user_id = ?',
            [req.session.userId]
        );
        
        res.json({ success: true });
        
    } catch (error) {
        console.error('Mark all notifications read error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Email Management Routes
// ============================================================

// Get email statistics
app.get('/api/emails/stats', requireRole(['admin']), async (req, res) => {
    try {
        const stats = await emailService.getEmailStats();
        res.json(stats);
    } catch (error) {
        console.error('Get email stats error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Get all emails (admin only)
app.get('/api/emails/all', requireRole(['admin']), async (req, res) => {
    try {
        const emails = await emailService.getAllEmails();
        res.json(emails);
    } catch (error) {
        console.error('Get all emails error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Send test email
app.post('/api/emails/test', requireAuth, async (req, res) => {
    try {
        const { toEmail, subject, message } = req.body;
        
        if (!toEmail || !subject) {
            return res.status(400).json({ message: 'Email and subject are required' });
        }
        
        const emailId = await emailService.queueEmail(
            toEmail,
            req.session.userId,
            subject,
            `<p>${message || 'This is a test email from SCSP'}</p>`,
            null,
            'normal'
        );
        
        if (emailId) {
            // Mark as sent for simulation
            await pool.execute(
                'UPDATE email_queue SET status = "sent", sent_at = NOW() WHERE id = ?',
                [emailId]
            );
            
            res.json({ 
                success: true, 
                message: 'Test email sent (simulated)',
                emailId: emailId
            });
        } else {
            res.status(500).json({ message: 'Failed to send test email' });
        }
        
    } catch (error) {
        console.error('Send test email error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// ============================================================
// Demo Credentials
// ============================================================

app.get('/api/demo-credentials', (req, res) => {
    res.json({
        demoAccounts: [
            { email: 'admin@wecuw.edu', password: 'password123', role: 'admin' },
            { email: 'staff@wecuw.edu', password: 'password123', role: 'staff' },
            { email: 'it.support@wecuw.edu', password: 'password123', role: 'staff' },
            { email: 'student1@wecuw.edu', password: 'password123', role: 'student' },
            { email: 'student2@wecuw.edu', password: 'password123', role: 'student' },
            { email: 'student3@wecuw.edu', password: 'password123', role: 'student' },
            { email: 'student4@wecuw.edu', password: 'password123', role: 'student' }
        ],
        instructions: 'All demo accounts use the same password: password123'
    });
});

// ============================================================
// Error Handling
// ============================================================

// 404 handler
app.use((req, res) => {
    res.status(404).json({ message: 'Endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Server error:', err);
    res.status(500).json({ 
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

// ============================================================
// Server Startup
// ============================================================
async function startServer() {
    await testConnection();
    
    app.listen(PORT, () => {
        console.log(`🚀 Smart Campus Service Portal Server running`);
        console.log(`🌐 http://localhost:${PORT}`);
        console.log(`📊 Database: scsp_database`);
        console.log(`🔐 Authentication: Enabled`);
        console.log(`📧 Email Service: Simulated (Database Only)`);
     
        console.log(`\n✅ Project Management Features:`);
        console.log(`   • Role-based Access Control`);
        console.log(`   • Service Request Management`);
        console.log(`   • Appointment Scheduling`);
        console.log(`   • Email/SMS Notifications (Simulated)`);
        console.log(`   • Department Management`);
        console.log(`   • Analytics & Reporting`);
    });
}

startServer();

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    pool.end(() => {
        console.log('Database pool closed.');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('SIGINT received. Shutting down gracefully...');
    pool.end(() => {
        console.log('Database pool closed.');
        process.exit(0);
    });
});