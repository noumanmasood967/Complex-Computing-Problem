# Smart Campus Service Portal - Database Setup

## MySQL Local Setup Instructions

### Prerequisites
- MySQL Server 8.0+ installed locally
- MySQL Workbench or command-line client

### Installation Steps

1. **Start MySQL Server**
   ```bash
   # On Windows
   net start mysql
   
   # On Linux/Mac
   sudo systemctl start mysql
   ```

2. **Import the Schema**
   ```bash
   mysql -u root -p < database/mysql_schema.sql
   ```
   
   Or using MySQL Workbench:
   - Open MySQL Workbench
   - Connect to your local server
   - File > Open SQL Script > Select `mysql_schema.sql`
   - Execute the script

3. **Verify Installation**
   ```sql
   USE scsp_database;
   SHOW TABLES;
   ```

### Database Structure

| Table | Description |
|-------|-------------|
| `users` | User accounts (authentication) |
| `sessions` | Session storage for auth |
| `profiles` | Extended user info with roles |
| `service_requests` | IT, Transport, Hostel, Maintenance requests |
| `appointments` | Booking appointments with staff |
| `notifications` | Email/SMS notification logs |
| `audit_logs` | Activity tracking for compliance |
| `sla_configurations` | SLA timelines by category/priority |

### User Roles
- **student** - Can create requests, book appointments
- **staff** - Can update request status, approve appointments
- **admin** - Full access to all features
- **dept_head** - Department-level management

### Views Available
- `v_request_stats_by_category` - Request counts by category
- `v_user_request_summary` - Per-user request summary
- `v_sla_compliance` - SLA breach/compliance report

### Stored Procedures
- `sp_get_dashboard_stats()` - Get dashboard KPIs
- `sp_get_user_requests(user_id)` - Get requests for a user

### Connection String Example
```
mysql://scsp_app:password@localhost:3306/scsp_database
```

### Environment Variables
```env
DB_HOST=localhost
DB_PORT=3306
DB_NAME=scsp_database
DB_USER=scsp_app
DB_PASSWORD=your_secure_password
```
