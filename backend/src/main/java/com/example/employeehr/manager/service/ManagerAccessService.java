package com.example.employeehr.manager.service;

import com.example.employeehr.auth.service.EmailService;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ManagerAccessService {
    public static final Set<String> PERMISSIONS = Set.of(
            "VIEW_ASSIGNED_EMPLOYEES",
            "UPDATE_ASSIGNED_EMPLOYEE_PROFILE",
            "VIEW_ASSIGNED_ATTENDANCE",
            "REVIEW_ASSIGNED_LEAVE");

    private final JdbcTemplate jdbc;
    private final EmailService emailService;

    public ManagerAccessService(JdbcTemplate jdbc, EmailService emailService) {
        this.jdbc = jdbc;
        this.emailService = emailService;
    }

    public boolean isApprovedManager(long userId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM manager_access_requests r JOIN users u ON u.user_id = r.requesting_user_id " +
                        "WHERE r.requesting_user_id = ? AND r.status = 'APPROVED' AND u.status = 'ACTIVE'",
                Integer.class, userId);
        return count != null && count > 0;
    }

    public List<String> permissions(long managerId) {
        return jdbc.queryForList(
                "SELECT permission_code FROM manager_permissions WHERE manager_user_id = ? AND revoked_at IS NULL ORDER BY permission_code",
                String.class, managerId);
    }

    public boolean hasPermission(long managerId, String permission) {
        return PERMISSIONS.contains(permission) && isApprovedManager(managerId)
                && !jdbc.queryForList(
                        "SELECT permission_code FROM manager_permissions WHERE manager_user_id = ? AND permission_code = ? AND revoked_at IS NULL",
                        String.class, managerId, permission).isEmpty();
    }

    public boolean isAssigned(long managerId, long employeeId) {
        return !jdbc.queryForList(
                "SELECT assignment_id FROM manager_employee_assignments WHERE manager_user_id = ? AND employee_user_id = ? AND revoked_at IS NULL",
                Long.class, managerId, employeeId).isEmpty();
    }

    @Transactional
    public void request(long userId) {
        request(userId, null);
    }

    @Transactional
    public void request(long userId, String reason) {
        if (!isActiveEmployee(userId)) throw new IllegalArgumentException("Only active employees may request manager access.");
        Integer pending = jdbc.queryForObject(
                "SELECT COUNT(*) FROM manager_access_requests WHERE requesting_user_id = ? AND status = 'PENDING'",
                Integer.class, userId);
        if (pending != null && pending > 0) throw new IllegalArgumentException("A manager-access request is already pending.");
        String cleanReason = (reason != null && !reason.isBlank()) ? reason.trim() : null;
        if (cleanReason != null && cleanReason.length() > 500) cleanReason = cleanReason.substring(0, 500);
        jdbc.update("INSERT INTO manager_access_requests (requesting_user_id, status, review_reason) VALUES (?, 'PENDING', ?)", userId, cleanReason);
    }

    public List<AccessRequest> ownRequests(long userId) {
        try {
            return jdbc.query("""
                    SELECT r.request_id, r.status, r.submitted_at, r.reviewed_at, r.review_reason,
                           u.user_id, u.name, u.email, u.employee_id,
                           hr.user_id, hr.name,
                           u.job_role, u.age, u.gender, u.resume_file_name, u.mobile_number
                    FROM manager_access_requests r
                    LEFT JOIN users u ON u.user_id = r.requesting_user_id
                    LEFT JOIN users hr ON hr.user_id = r.reviewed_by_hr_user_id
                    WHERE r.requesting_user_id = ?
                    ORDER BY r.submitted_at DESC
                    """,
                    (rs, row) -> mapAccessRequest(rs), userId);
        } catch (org.springframework.jdbc.BadSqlGrammarException ex) {
            return jdbc.query("""
                    SELECT r.request_id, r.status, r.submitted_at, r.reviewed_at, r.review_reason,
                           u.user_id, u.name, u.email, u.employee_id,
                           hr.user_id, hr.name
                    FROM manager_access_requests r
                    LEFT JOIN users u ON u.user_id = r.requesting_user_id
                    LEFT JOIN users hr ON hr.user_id = r.reviewed_by_hr_user_id
                    WHERE r.requesting_user_id = ?
                    ORDER BY r.submitted_at DESC
                    """,
                    (rs, row) -> mapAccessRequest(rs), userId);
        }
    }

    public List<EmployeeView> assignedEmployees(long managerId) {
        requirePermission(managerId, "VIEW_ASSIGNED_EMPLOYEES");
        try {
            return jdbc.query(
                    "SELECT u.user_id, u.name, u.email, u.employee_id, u.status, u.first_name, u.last_name, u.job_role, u.age, u.gender, u.resume_file_name, u.mobile_number " +
                            "FROM users u " +
                            "JOIN manager_employee_assignments a ON a.employee_user_id = u.user_id " +
                            "WHERE a.manager_user_id = ? AND a.revoked_at IS NULL ORDER BY u.name",
                    (rs, row) -> new EmployeeView(
                            rs.getLong(1), rs.getString(2), rs.getString(3),
                            rs.getString(4), rs.getString(5), rs.getString(6),
                            rs.getString(7), rs.getString(8),
                            rs.getObject(9) != null ? rs.getInt(9) : null,
                            rs.getString(10), rs.getString(11), rs.getString(12)),
                    managerId);
        } catch (org.springframework.jdbc.BadSqlGrammarException ex) {
            return jdbc.query(
                    "SELECT u.user_id, u.name, u.email, u.employee_id, u.status FROM users u " +
                            "JOIN manager_employee_assignments a ON a.employee_user_id = u.user_id " +
                            "WHERE a.manager_user_id = ? AND a.revoked_at IS NULL ORDER BY u.name",
                    (rs, row) -> new EmployeeView(rs.getLong(1), rs.getString(2), rs.getString(3),
                            rs.getString(4), rs.getString(5)), managerId);
        }
    }

    public EmployeeView assignedEmployee(long managerId, long employeeId) {
        requireAssigned(managerId, employeeId, "VIEW_ASSIGNED_EMPLOYEES");
        List<EmployeeView> employees;
        try {
            employees = jdbc.query(
                    "SELECT user_id, name, email, employee_id, status, first_name, last_name, job_role, age, gender, resume_file_name, mobile_number FROM users WHERE user_id = ?",
                    (rs, row) -> new EmployeeView(
                            rs.getLong(1), rs.getString(2), rs.getString(3),
                            rs.getString(4), rs.getString(5), rs.getString(6),
                            rs.getString(7), rs.getString(8),
                            rs.getObject(9) != null ? rs.getInt(9) : null,
                            rs.getString(10), rs.getString(11), rs.getString(12)),
                    employeeId);
        } catch (org.springframework.jdbc.BadSqlGrammarException ex) {
            employees = jdbc.query(
                    "SELECT user_id, name, email, employee_id, status FROM users WHERE user_id = ?",
                    (rs, row) -> new EmployeeView(rs.getLong(1), rs.getString(2), rs.getString(3),
                            rs.getString(4), rs.getString(5)), employeeId);
        }
        if (employees.isEmpty()) throw new IllegalArgumentException("Employee not found.");
        return employees.getFirst();
    }

    @Transactional
    public void updateAssignedEmployee(long managerId, long employeeId, String name, String employeeIdValue) {
        requireAssigned(managerId, employeeId, "UPDATE_ASSIGNED_EMPLOYEE_PROFILE");
        if (name == null || name.isBlank() || name.length() > 160) throw new IllegalArgumentException("Name is invalid.");
        if (employeeIdValue != null && employeeIdValue.length() > 64) throw new IllegalArgumentException("Employee ID is invalid.");
        jdbc.update("UPDATE users SET name = ?, employee_id = ? WHERE user_id = ? AND role = 'EMPLOYEE'",
                name.trim(), employeeIdValue == null || employeeIdValue.isBlank() ? null : employeeIdValue.trim(), employeeId);
    }

    public boolean isAssignedRegistration(long managerId, long employeeId) {
        try {
            return !jdbc.queryForList(
                    "SELECT user_id FROM users WHERE user_id = ? AND assigned_manager_user_id = ?",
                    Long.class, employeeId, managerId).isEmpty();
        } catch (Exception ignored) {
            return false;
        }
    }

    public List<PendingRegistrationView> pendingRegistrations(long managerId) {
        if (!isApprovedManager(managerId)) {
            throw new org.springframework.security.access.AccessDeniedException("Approved manager access required.");
        }
        try {
            return jdbc.query("""
                    SELECT user_id, name, email, role, status, created_at, email_verified_at,
                           first_name, last_name, job_role, age, gender, resume_file_name, mobile_number
                    FROM users
                    WHERE assigned_manager_user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'
                    ORDER BY created_at ASC
                    """,
                    (rs, row) -> new PendingRegistrationView(
                            rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                            rs.getTimestamp(6) != null ? rs.getTimestamp(6).toInstant() : null,
                            rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null,
                            rs.getString(8), rs.getString(9), rs.getString(10),
                            rs.getObject(11) != null ? rs.getInt(11) : null,
                            rs.getString(12), rs.getString(13), rs.getString(14)
                    ), managerId);
        } catch (org.springframework.jdbc.BadSqlGrammarException ex) {
            return jdbc.query("""
                    SELECT user_id, name, email, role, status, created_at, email_verified_at
                    FROM users
                    WHERE assigned_manager_user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'
                    ORDER BY created_at ASC
                    """,
                    (rs, row) -> new PendingRegistrationView(
                            rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                            rs.getTimestamp(6) != null ? rs.getTimestamp(6).toInstant() : null,
                            rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null
                    ), managerId);
        }
    }

    @Transactional
    public void approveRegistration(long managerId, long employeeId) {
        if (!isApprovedManager(managerId)) {
            throw new org.springframework.security.access.AccessDeniedException("Approved manager access required.");
        }
        var employees = jdbc.query(
                "SELECT user_id, name, email, role, status FROM users WHERE user_id = ? AND assigned_manager_user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'",
                (rs, row) -> new EmployeeView(rs.getLong(1), rs.getString(2), rs.getString(3), null, rs.getString(5)),
                employeeId, managerId);
        if (employees.isEmpty()) {
            throw new IllegalArgumentException("Registration not found or not assigned to this manager.");
        }
        EmployeeView target = employees.getFirst();

        int updated = jdbc.update(
                "UPDATE users SET status = 'ACTIVE', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = NULL, updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND assigned_manager_user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'",
                managerId, employeeId, managerId);
        if (updated == 0) {
            throw new IllegalArgumentException("Registration is not pending or cannot be approved.");
        }

        // Establish the formal manager-employee assignment without granting any new manager permissions
        try {
            jdbc.update(
                    "INSERT INTO manager_employee_assignments (manager_user_id, employee_user_id, assigned_by_hr_user_id) VALUES (?, ?, ?)",
                    managerId, employeeId, managerId);
        } catch (DuplicateKeyException ignored) {
            // Assignment already exists
        }

        if (emailService != null) {
            try {
                emailService.sendApprovalNotification(target.email(), target.name());
            } catch (Exception ignored) {
                // Non-blocking email
            }
        }
    }

    @Transactional
    public void rejectRegistration(long managerId, long employeeId, String reason) {
        if (!isApprovedManager(managerId)) {
            throw new org.springframework.security.access.AccessDeniedException("Approved manager access required.");
        }
        var employees = jdbc.query(
                "SELECT user_id, name, email, role, status FROM users WHERE user_id = ? AND assigned_manager_user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'",
                (rs, row) -> new EmployeeView(rs.getLong(1), rs.getString(2), rs.getString(3), null, rs.getString(5)),
                employeeId, managerId);
        if (employees.isEmpty()) {
            throw new IllegalArgumentException("Registration not found or not assigned to this manager.");
        }
        EmployeeView target = employees.getFirst();
        String cleanReason = (reason != null && !reason.isBlank()) ? reason.trim() : "Registration not approved by assigned manager.";
        if (cleanReason.length() > 500) cleanReason = cleanReason.substring(0, 500);

        int updated = jdbc.update(
                "UPDATE users SET status = 'REJECTED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND assigned_manager_user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'",
                managerId, cleanReason, employeeId, managerId);
        if (updated == 0) {
            throw new IllegalArgumentException("Registration is not pending or cannot be rejected.");
        }
        jdbc.update("UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL", employeeId);

        if (emailService != null) {
            try {
                emailService.sendRejectionNotification(target.email(), target.name(), cleanReason);
            } catch (Exception ignored) {
                // Non-blocking email
            }
        }
    }

    public void requirePermission(long managerId, String permission) {
        if (!hasPermission(managerId, permission)) throw new org.springframework.security.access.AccessDeniedException("Manager permission required.");
    }

    private void requireAssigned(long managerId, long employeeId, String permission) {
        requirePermission(managerId, permission);
        if (!isAssigned(managerId, employeeId)) throw new org.springframework.security.access.AccessDeniedException("Employee is not assigned to this manager.");
    }

    private boolean isActiveEmployee(long userId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM users WHERE user_id = ? AND role = 'EMPLOYEE' AND status = 'ACTIVE'",
                Integer.class, userId);
        return count != null && count > 0;
    }

    public static AccessRequest mapAccessRequest(java.sql.ResultSet rs) throws java.sql.SQLException {
        long id = rs.getLong(1);
        String status = rs.getString(2);
        Instant submittedAt = rs.getTimestamp(3) != null ? rs.getTimestamp(3).toInstant() : Instant.now();
        Instant reviewedAt = rs.getTimestamp(4) != null ? rs.getTimestamp(4).toInstant() : null;
        String reason = rs.getString(5);

        Long requesterUserId = null;
        String requesterName = null;
        String requesterEmail = null;
        String requesterEmployeeId = null;
        Long reviewerHrUserId = null;
        String reviewerName = null;
        String jobRole = null;
        Integer age = null;
        String gender = null;
        String resumeFileName = null;
        String mobileNumber = null;

        try {
            int colCount = rs.getMetaData().getColumnCount();
            if (colCount >= 6 && rs.getObject(6) != null) requesterUserId = rs.getLong(6);
            if (colCount >= 7) requesterName = rs.getString(7);
            if (colCount >= 8) requesterEmail = rs.getString(8);
            if (colCount >= 9) requesterEmployeeId = rs.getString(9);
            if (colCount >= 10 && rs.getObject(10) != null) reviewerHrUserId = rs.getLong(10);
            if (colCount >= 11) reviewerName = rs.getString(11);
            if (colCount >= 12) jobRole = rs.getString(12);
            if (colCount >= 13 && rs.getObject(13) != null) age = rs.getInt(13);
            if (colCount >= 14) gender = rs.getString(14);
            if (colCount >= 15) resumeFileName = rs.getString(15);
            if (colCount >= 16) mobileNumber = rs.getString(16);
        } catch (Exception ignored) {}

        boolean isDirectSignup = reason != null && reason.contains("Manager Registration");
        String requestType = isDirectSignup ? "Direct Manager Registration" : "Manager Access Request";
        String requestedPermissions = "Standard Manager Access (View assigned employees, update profile, view attendance, review leave)";

        return new AccessRequest(
                id, status, submittedAt, reviewedAt, reason,
                requesterUserId, requesterName, requesterEmail, requesterEmployeeId,
                reviewerHrUserId, reviewerName, requestType, requestedPermissions,
                jobRole, age, gender, resumeFileName, mobileNumber
        );
    }

    public record AccessRequest(
            long id,
            String status,
            Instant submittedAt,
            Instant reviewedAt,
            String reviewReason,
            Long requesterUserId,
            String requesterName,
            String requesterEmail,
            String requesterEmployeeId,
            Long reviewerHrUserId,
            String reviewerName,
            String requestType,
            String requestedPermissions,
            String jobRole,
            Integer age,
            String gender,
            String resumeFileName,
            String mobileNumber) {

        public AccessRequest(long id, String status, Instant submittedAt, Instant reviewedAt, String reviewReason,
                Long requesterUserId, String requesterName, String requesterEmail, String requesterEmployeeId,
                Long reviewerHrUserId, String reviewerName, String requestType, String requestedPermissions,
                String jobRole, Integer age, String gender, String resumeFileName) {
            this(id, status, submittedAt, reviewedAt, reviewReason, requesterUserId, requesterName, requesterEmail,
                    requesterEmployeeId, reviewerHrUserId, reviewerName, requestType, requestedPermissions,
                    jobRole, age, gender, resumeFileName, null);
        }

        public AccessRequest(long id, String status, Instant submittedAt, Instant reviewedAt, String reviewReason,
                Long requesterUserId, String requesterName, String requesterEmail, String requesterEmployeeId,
                Long reviewerHrUserId, String reviewerName, String requestType, String requestedPermissions) {
            this(id, status, submittedAt, reviewedAt, reviewReason, requesterUserId, requesterName, requesterEmail,
                    requesterEmployeeId, reviewerHrUserId, reviewerName, requestType, requestedPermissions,
                    null, null, null, null, null);
        }

        public AccessRequest(long id, String status, Instant submittedAt, Instant reviewedAt, String reviewReason) {
            this(id, status, submittedAt, reviewedAt, reviewReason, null, null, null, null, null, null, null, null,
                    null, null, null, null, null);
        }
    }

    public record EmployeeView(
            long id, String name, String email, String employeeId, String status,
            String firstName, String lastName, String jobRole, Integer age, String gender,
            String resumeFileName, String mobileNumber) {
        public EmployeeView(long id, String name, String email, String employeeId, String status) {
            this(id, name, email, employeeId, status, null, null, null, null, null, null, null);
        }
    }

    public record PendingRegistrationView(
            long id, String name, String email, String role, String status,
            Instant createdAt, Instant emailVerifiedAt,
            String firstName, String lastName, String jobRole, Integer age, String gender,
            String resumeFileName, String mobileNumber) {
        public PendingRegistrationView(long id, String name, String email, String role, String status,
                Instant createdAt, Instant emailVerifiedAt) {
            this(id, name, email, role, status, createdAt, emailVerifiedAt, null, null, null, null, null, null, null);
        }
    }
}
