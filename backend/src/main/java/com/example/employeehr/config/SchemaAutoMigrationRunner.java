package com.example.employeehr.config;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Ensures V2/V3/V4/V5 schema tables, columns, and ENUM values exist on startup
 * when Flyway auto-migration is disabled in local environments.
 */
@Component
public class SchemaAutoMigrationRunner implements ApplicationRunner {
    private static final Map<String, String> REQUIRED_USER_COLUMNS = new LinkedHashMap<>();

    static {
        // V3 columns
        REQUIRED_USER_COLUMNS.put("reviewed_by_hr_user_id", "BIGINT NULL");
        REQUIRED_USER_COLUMNS.put("reviewed_at", "TIMESTAMP NULL");
        REQUIRED_USER_COLUMNS.put("review_reason", "VARCHAR(500) NULL");
        // V4 columns
        REQUIRED_USER_COLUMNS.put("gender", "VARCHAR(32) NULL");
        REQUIRED_USER_COLUMNS.put("date_of_birth", "DATE NULL");
        REQUIRED_USER_COLUMNS.put("residential_address", "VARCHAR(500) NULL");
        REQUIRED_USER_COLUMNS.put("mobile_number", "VARCHAR(32) NULL");
        REQUIRED_USER_COLUMNS.put("assigned_manager_user_id", "BIGINT NULL");
        // V5 columns
        REQUIRED_USER_COLUMNS.put("first_name", "VARCHAR(80) NULL");
        REQUIRED_USER_COLUMNS.put("last_name", "VARCHAR(80) NULL");
        REQUIRED_USER_COLUMNS.put("job_role", "VARCHAR(120) NULL");
        REQUIRED_USER_COLUMNS.put("age", "INT NULL");
        REQUIRED_USER_COLUMNS.put("resume_file_name", "VARCHAR(255) NULL");
        REQUIRED_USER_COLUMNS.put("resume_content_type", "VARCHAR(100) NULL");
        REQUIRED_USER_COLUMNS.put("resume_file_size", "BIGINT NULL");
        REQUIRED_USER_COLUMNS.put("resume_data", "LONGTEXT NULL");
    }

    private static final Logger log = LoggerFactory.getLogger(SchemaAutoMigrationRunner.class);
    private final JdbcTemplate jdbc;

    public SchemaAutoMigrationRunner(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        DataSource dataSource = jdbc.getDataSource();
        if (dataSource == null) {
            return;
        }
        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData metaData = connection.getMetaData();
            String catalog = connection.getCatalog();
            if (catalog == null || catalog.isBlank()) {
                try {
                    catalog = jdbc.queryForObject("SELECT DATABASE()", String.class);
                } catch (Exception ignored) {
                }
            }
            if (!hasTable(metaData, catalog, "users")) {
                return;
            }

            ensureUserColumns(metaData, catalog);
            ensureMysqlEnumColumns(metaData, catalog);
            ensureCorrectionRequestsTable(metaData, catalog);
            ensureManagerTables(metaData, catalog);
        } catch (Exception ex) {
            log.warn("Schema auto-migration safety check encountered an issue: {}", ex.getMessage());
        }
    }

    public synchronized boolean ensureUserSchemaReady() {
        try {
            var dataSource = jdbc.getDataSource();
            if (dataSource == null) {
                return false;
            }
            try (var connection = dataSource.getConnection()) {
                var metaData = connection.getMetaData();
                String catalog = resolveCatalog(connection);
                if (!hasTable(metaData, catalog, "users")) {
                    return false;
                }
                ensureUserColumns(metaData, catalog);
                ensureResumeDataLongText();
                return true;
            }
        } catch (Exception ex) {
            log.error("Failed to verify or migrate users schema: {}", ex.getMessage());
            return false;
        }
    }

    private String resolveCatalog(java.sql.Connection connection) {
        try {
            String catalog = connection.getCatalog();
            if (catalog != null && !catalog.isBlank()) {
                return catalog;
            }
        } catch (Exception ignored) {}
        try {
            return jdbc.queryForObject("SELECT DATABASE()", String.class);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void ensureResumeDataLongText() {
        try {
            var types = jdbc.queryForList(
                    "SELECT LOWER(DATA_TYPE) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'users' AND LOWER(COLUMN_NAME) = 'resume_data'",
                    String.class);
            if (!types.isEmpty() && !"longtext".equalsIgnoreCase(types.getFirst())) {
                jdbc.execute("ALTER TABLE users MODIFY resume_data LONGTEXT NULL");
            }
        } catch (Exception ignored) {}
    }

    private void ensureUserColumns(DatabaseMetaData metaData, String catalog) throws Exception {
        Set<String> existingColumns = loadColumns(metaData, catalog, "users");
        boolean convertedRowFormat = false;
        for (Map.Entry<String, String> entry : REQUIRED_USER_COLUMNS.entrySet()) {
            if (!existingColumns.contains(entry.getKey().toLowerCase())) {
                String alterSql = "ALTER TABLE users ADD COLUMN " + entry.getKey() + " " + entry.getValue();
                try {
                    jdbc.execute(alterSql);
                } catch (Exception ex) {
                    String msg = ex.getMessage() != null ? ex.getMessage() : "";
                    String lowerMsg = msg.toLowerCase();
                    if (lowerMsg.contains("duplicate column") || lowerMsg.contains("1060")) {
                        continue;
                    }
                    if (!convertedRowFormat && (lowerMsg.contains("row size too large") || lowerMsg.contains("1118"))) {
                        try {
                            jdbc.execute("ALTER TABLE users ROW_FORMAT=DYNAMIC");
                            convertedRowFormat = true;
                            jdbc.execute(alterSql);
                            continue;
                        } catch (Exception retryEx) {
                            log.error("Failed to convert users row format or add column users.{}: {}", entry.getKey(), retryEx.getMessage());
                            continue;
                        }
                    }
                    log.error("Could not add column users.{}: {}", entry.getKey(), msg);
                }
            }
        }
    }

    private void ensureMysqlEnumColumns(DatabaseMetaData metaData, String catalog) {
        try {
            String product = metaData.getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("mysql")) {
                return;
            }
            if (catalog != null && !catalog.isBlank()) {
                var statusTypes = jdbc.queryForList(
                        "SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'status'",
                        String.class, catalog);
                if (!statusTypes.isEmpty()) {
                    String colType = statusTypes.getFirst();
                    if (colType != null && colType.toLowerCase().startsWith("enum(")
                            && (!colType.contains("PENDING_APPROVAL") || !colType.contains("REJECTED"))) {
                        jdbc.execute("ALTER TABLE users MODIFY status ENUM('ACTIVE', 'INACTIVE', 'PENDING_APPROVAL', 'REJECTED') NOT NULL DEFAULT 'INACTIVE'");
                    }
                }

                var resumeDataTypes = jdbc.queryForList(
                        "SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'resume_data'",
                        String.class, catalog);
                if (!resumeDataTypes.isEmpty()) {
                    String dataType = resumeDataTypes.getFirst();
                    if (dataType != null && !"longtext".equalsIgnoreCase(dataType)) {
                        jdbc.execute("ALTER TABLE users MODIFY resume_data LONGTEXT NULL");
                    }
                }

                for (String otpTable : new String[] {"auth_otps", "auth_otp_requests"}) {
                    var purposeTypes = jdbc.queryForList(
                            "SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'purpose'",
                            String.class, catalog, otpTable);
                    if (!purposeTypes.isEmpty()) {
                        String colType = purposeTypes.getFirst();
                        if (colType != null && colType.toLowerCase().startsWith("enum(")
                                && !colType.contains("HR_INVITATION")) {
                            jdbc.execute("ALTER TABLE " + otpTable + " MODIFY purpose ENUM('SIGNUP', 'PASSWORD_RESET', 'HR_INVITATION') NOT NULL");
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void ensureCorrectionRequestsTable(DatabaseMetaData metaData, String catalog) throws Exception {
        if (!hasTable(metaData, catalog, "employee_correction_requests")) {
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS employee_correction_requests (
                            request_id BIGINT PRIMARY KEY AUTO_INCREMENT,
                            employee_user_id BIGINT NOT NULL,
                            requested_changes TEXT NOT NULL,
                            status ENUM('PENDING', 'RESOLVED', 'DISMISSED') NOT NULL DEFAULT 'PENDING',
                            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            resolved_by_hr_user_id BIGINT NULL,
                            resolved_at TIMESTAMP NULL,
                            resolution_note VARCHAR(500) NULL,
                            CONSTRAINT fk_correction_employee FOREIGN KEY (employee_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_correction_resolver FOREIGN KEY (resolved_by_hr_user_id) REFERENCES users(user_id),
                            INDEX idx_correction_status (status, created_at),
                            INDEX idx_correction_employee (employee_user_id, status)
                        )
                        """);
            } catch (Exception ignored) {
            }
        }
    }

    private void ensureManagerTables(DatabaseMetaData metaData, String catalog) throws Exception {
        if (!hasTable(metaData, catalog, "manager_access_requests")) {
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS manager_access_requests (
                            request_id BIGINT PRIMARY KEY AUTO_INCREMENT,
                            requesting_user_id BIGINT NOT NULL,
                            status ENUM('PENDING', 'APPROVED', 'REJECTED', 'REVOKED') NOT NULL,
                            submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            reviewed_by_hr_user_id BIGINT NULL,
                            reviewed_at TIMESTAMP NULL,
                            review_reason VARCHAR(500) NULL,
                            pending_user_id BIGINT GENERATED ALWAYS AS (
                                CASE WHEN status = 'PENDING' THEN requesting_user_id ELSE NULL END
                            ) STORED UNIQUE,
                            CONSTRAINT fk_manager_requests_user FOREIGN KEY (requesting_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_requests_reviewer FOREIGN KEY (reviewed_by_hr_user_id) REFERENCES users(user_id),
                            INDEX idx_manager_requests_status (status, submitted_at),
                            INDEX idx_manager_requests_user (requesting_user_id, status)
                        )
                        """);
            } catch (Exception ignored) {
            }
        }
        if (!hasTable(metaData, catalog, "manager_permissions")) {
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS manager_permissions (
                            permission_id BIGINT PRIMARY KEY AUTO_INCREMENT,
                            manager_user_id BIGINT NOT NULL,
                            permission_code VARCHAR(80) NOT NULL,
                            granted_by_hr_user_id BIGINT NOT NULL,
                            granted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            revoked_at TIMESTAMP NULL,
                            revoked_by_hr_user_id BIGINT NULL,
                            revoke_reason VARCHAR(500) NULL,
                            active_permission_key TINYINT GENERATED ALWAYS AS (
                                CASE WHEN revoked_at IS NULL THEN 1 ELSE NULL END
                            ) STORED,
                            CONSTRAINT fk_manager_permissions_manager FOREIGN KEY (manager_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_permissions_granter FOREIGN KEY (granted_by_hr_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_permissions_revoker FOREIGN KEY (revoked_by_hr_user_id) REFERENCES users(user_id),
                            UNIQUE KEY uq_manager_active_permission (manager_user_id, permission_code, active_permission_key),
                            INDEX idx_manager_permissions_lookup (manager_user_id, revoked_at)
                        )
                        """);
            } catch (Exception ignored) {
            }
        }
        if (!hasTable(metaData, catalog, "manager_employee_assignments")) {
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS manager_employee_assignments (
                            assignment_id BIGINT PRIMARY KEY AUTO_INCREMENT,
                            manager_user_id BIGINT NOT NULL,
                            employee_user_id BIGINT NOT NULL,
                            assigned_by_hr_user_id BIGINT NOT NULL,
                            assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            revoked_at TIMESTAMP NULL,
                            revoked_by_hr_user_id BIGINT NULL,
                            revoke_reason VARCHAR(500) NULL,
                            active_assignment_key TINYINT GENERATED ALWAYS AS (
                                CASE WHEN revoked_at IS NULL THEN 1 ELSE NULL END
                            ) STORED,
                            CONSTRAINT fk_manager_assignments_manager FOREIGN KEY (manager_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_assignments_employee FOREIGN KEY (employee_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_assignments_granter FOREIGN KEY (assigned_by_hr_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_assignments_revoker FOREIGN KEY (revoked_by_hr_user_id) REFERENCES users(user_id),
                            UNIQUE KEY uq_manager_active_assignment (manager_user_id, employee_user_id, active_assignment_key),
                            INDEX idx_manager_assignments_manager (manager_user_id, revoked_at),
                            INDEX idx_manager_assignments_employee (employee_user_id, revoked_at)
                        )
                        """);
            } catch (Exception ignored) {
            }
        }
        if (!hasTable(metaData, catalog, "manager_permission_audit")) {
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS manager_permission_audit (
                            audit_id BIGINT PRIMARY KEY AUTO_INCREMENT,
                            manager_user_id BIGINT NOT NULL,
                            permission_code VARCHAR(80) NOT NULL,
                            action ENUM('GRANTED', 'REVOKED') NOT NULL,
                            changed_by_hr_user_id BIGINT NOT NULL,
                            changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            reason VARCHAR(500) NULL,
                            CONSTRAINT fk_manager_permission_audit_manager FOREIGN KEY (manager_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_permission_audit_actor FOREIGN KEY (changed_by_hr_user_id) REFERENCES users(user_id),
                            INDEX idx_manager_permission_audit_manager (manager_user_id, changed_at)
                        )
                        """);
            } catch (Exception ignored) {
            }
        }
        if (!hasTable(metaData, catalog, "manager_assignment_audit")) {
            try {
                jdbc.execute("""
                        CREATE TABLE IF NOT EXISTS manager_assignment_audit (
                            audit_id BIGINT PRIMARY KEY AUTO_INCREMENT,
                            manager_user_id BIGINT NOT NULL,
                            employee_user_id BIGINT NOT NULL,
                            action ENUM('ASSIGNED', 'REVOKED') NOT NULL,
                            changed_by_hr_user_id BIGINT NOT NULL,
                            changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                            reason VARCHAR(500) NULL,
                            CONSTRAINT fk_manager_assignment_audit_manager FOREIGN KEY (manager_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_assignment_audit_employee FOREIGN KEY (employee_user_id) REFERENCES users(user_id),
                            CONSTRAINT fk_manager_assignment_audit_actor FOREIGN KEY (changed_by_hr_user_id) REFERENCES users(user_id),
                            INDEX idx_manager_assignment_audit_manager (manager_user_id, changed_at)
                        )
                        """);
            } catch (Exception ignored) {
            }
        }
    }

    private boolean hasTable(DatabaseMetaData metaData, String catalog, String tableName) throws Exception {
        for (String candidate : new String[] {tableName.toLowerCase(), tableName.toUpperCase()}) {
            try (ResultSet rs = metaData.getTables(catalog, null, candidate, new String[] {"TABLE"})) {
                if (rs.next()) {
                    return true;
                }
            }
        }
        try {
            Integer count = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = COALESCE(NULLIF(?, ''), DATABASE()) AND LOWER(TABLE_NAME) = LOWER(?)",
                    Integer.class, catalog, tableName);
            return count != null && count > 0;
        } catch (Exception ignored) {
            return false;
        }
    }

    private Set<String> loadColumns(DatabaseMetaData metaData, String catalog, String tableName) throws Exception {
        Set<String> columns = new HashSet<>();
        try {
            var infoCols = jdbc.queryForList(
                    "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = COALESCE(NULLIF(?, ''), DATABASE()) AND LOWER(TABLE_NAME) = LOWER(?)",
                    String.class, catalog, tableName);
            for (String col : infoCols) {
                if (col != null) {
                    columns.add(col.toLowerCase());
                }
            }
        } catch (Exception ignored) {
        }
        for (String candidate : new String[] {tableName.toLowerCase(), tableName.toUpperCase()}) {
            try (ResultSet rs = metaData.getColumns(catalog, null, candidate, null)) {
                while (rs.next()) {
                    String colName = rs.getString("COLUMN_NAME");
                    if (colName != null) {
                        columns.add(colName.toLowerCase());
                    }
                }
            }
        }
        return columns;
    }
}
