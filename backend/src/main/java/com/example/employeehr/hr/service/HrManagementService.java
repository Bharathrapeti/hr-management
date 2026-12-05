package com.example.employeehr.hr.service;

import com.example.employeehr.auth.service.EmailService;
import com.example.employeehr.auth.service.OtpService;
import com.example.employeehr.config.SchemaAutoMigrationRunner;
import com.example.employeehr.manager.service.ManagerAccessService;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class HrManagementService {
    private final JdbcTemplate jdbc;
    private final ManagerAccessService managerAccessService;
    private final OtpService otpService;
    private final EmailService emailService;
    @Autowired(required = false)
    private SchemaAutoMigrationRunner schemaMigrationRunner;

    public HrManagementService(JdbcTemplate jdbc, ManagerAccessService managerAccessService,
            OtpService otpService, EmailService emailService) {
        this.jdbc = jdbc;
        this.managerAccessService = managerAccessService;
        this.otpService = otpService;
        this.emailService = emailService;
    }

    public List<UserView> users() {
        try {
            return queryFullUsers();
        } catch (BadSqlGrammarException ex) {
            if (schemaMigrationRunner != null && schemaMigrationRunner.ensureUserSchemaReady()) {
                try {
                    return queryFullUsers();
                } catch (BadSqlGrammarException ignored) {}
            }
            try {
                return jdbc.query(
                        "SELECT user_id, name, email, role, status, employee_id, first_name, last_name, job_role, age, gender, resume_file_name FROM users ORDER BY name",
                        (rs, row) -> new UserView(
                                rs.getLong(1),
                                rs.getString(2),
                                rs.getString(3),
                                rs.getString(4),
                                rs.getString(5),
                                rs.getString(6),
                                rs.getString(7),
                                rs.getString(8),
                                rs.getString(9),
                                rs.getObject(10) != null ? rs.getInt(10) : null,
                                rs.getString(11),
                                rs.getString(12)
                        ));
            } catch (BadSqlGrammarException ex2) {
                return jdbc.query("SELECT user_id, name, email, role, status, employee_id FROM users ORDER BY name",
                        (rs, row) -> new UserView(rs.getLong(1), rs.getString(2), rs.getString(3),
                                rs.getString(4), rs.getString(5), rs.getString(6)));
            }
        }
    }

    private List<UserView> queryFullUsers() {
        return jdbc.query(
                "SELECT user_id, name, email, role, status, employee_id, first_name, last_name, job_role, age, gender, resume_file_name, mobile_number FROM users ORDER BY name",
                (rs, row) -> new UserView(
                        rs.getLong(1),
                        rs.getString(2),
                        rs.getString(3),
                        rs.getString(4),
                        rs.getString(5),
                        rs.getString(6),
                        rs.getString(7),
                        rs.getString(8),
                        rs.getString(9),
                        rs.getObject(10) != null ? rs.getInt(10) : null,
                        rs.getString(11),
                        rs.getString(12),
                        rs.getString(13)
                ));
    }

    public List<UserView> eligibleManagers() {
        return jdbc.query("""
                SELECT DISTINCT u.user_id, u.name, u.email, u.role, u.status, u.employee_id
                FROM users u
                JOIN manager_access_requests r ON r.requesting_user_id = u.user_id
                WHERE u.role = 'EMPLOYEE' AND u.status = 'ACTIVE' AND r.status = 'APPROVED'
                ORDER BY u.name
                """, (rs, row) -> new UserView(rs.getLong(1), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getString(5), rs.getString(6)));
    }

    public List<ManagerSummaryView> managers() {
        try {
            return queryFullManagers();
        } catch (BadSqlGrammarException ex) {
            if (schemaMigrationRunner != null && schemaMigrationRunner.ensureUserSchemaReady()) {
                try {
                    return queryFullManagers();
                } catch (BadSqlGrammarException ignored) {}
            }
            try {
                return jdbc.query("""
                        SELECT DISTINCT u.user_id, u.name, u.email, u.role, u.status, u.employee_id
                        FROM users u
                        JOIN manager_access_requests r ON r.requesting_user_id = u.user_id
                        WHERE u.role = 'EMPLOYEE' AND r.status = 'APPROVED'
                        ORDER BY u.name
                        """, (rs, row) -> {
                            long mgrId = rs.getLong(1);
                            List<String> perms = List.of();
                            try {
                                perms = permissions(mgrId);
                            } catch (Exception ignored) {}
                            int assignedCount = 0;
                            try {
                                Integer count = jdbc.queryForObject(
                                        "SELECT COUNT(*) FROM manager_employee_assignments WHERE manager_user_id = ?",
                                        Integer.class, mgrId);
                                assignedCount = count != null ? count : 0;
                            } catch (Exception ignored) {}
                            return new ManagerSummaryView(
                                    mgrId,
                                    rs.getString(2),
                                    rs.getString(3),
                                    rs.getString(4),
                                    rs.getString(5),
                                    rs.getString(6),
                                    assignedCount,
                                    perms
                            );
                        });
            } catch (BadSqlGrammarException ex2) {
                return List.of();
            }
        }
    }

    private List<ManagerSummaryView> queryFullManagers() {
        return jdbc.query("""
                SELECT DISTINCT u.user_id, u.name, u.email, u.role, u.status, u.employee_id,
                       u.first_name, u.last_name, u.job_role, u.age, u.gender, u.resume_file_name, u.mobile_number
                FROM users u
                JOIN manager_access_requests r ON r.requesting_user_id = u.user_id
                WHERE u.role = 'EMPLOYEE' AND r.status = 'APPROVED'
                ORDER BY u.name
                """, (rs, row) -> {
                    long mgrId = rs.getLong(1);
                    List<String> perms = List.of();
                    try {
                        perms = permissions(mgrId);
                    } catch (Exception ignored) {}
                    int assignedCount = 0;
                    try {
                        Integer count = jdbc.queryForObject(
                                "SELECT COUNT(*) FROM manager_employee_assignments WHERE manager_user_id = ? AND revoked_at IS NULL",
                                Integer.class, mgrId);
                        assignedCount = count != null ? count : 0;
                    } catch (Exception ignored) {}
                    return new ManagerSummaryView(
                            mgrId,
                            rs.getString(2),
                            rs.getString(3),
                            rs.getString(4),
                            rs.getString(5),
                            rs.getString(6),
                            assignedCount,
                            perms,
                            rs.getString(7),
                            rs.getString(8),
                            rs.getString(9),
                            rs.getObject(10) != null ? rs.getInt(10) : null,
                            rs.getString(11),
                            rs.getString(12),
                            rs.getString(13)
                    );
                });
    }

    @Transactional
    public void createOrPromoteManager(String name, String email, String department, long actorId) {
        ensureHr(actorId);
        if (email == null || email.isBlank()) throw new IllegalArgumentException("Email is required.");
        String cleanEmail = email.trim().toLowerCase();
        record ExistingUser(long userId, String status) {}
        var existing = jdbc.query("SELECT user_id, status FROM users WHERE LOWER(email) = LOWER(?)",
                (rs, row) -> new ExistingUser(rs.getLong(1), rs.getString(2)), cleanEmail);
        long userId;
        if (existing.isEmpty()) {
            String cleanName = (name != null && !name.isBlank()) ? name.trim() : "Manager";
            String[] nameParts = cleanName.split("\\s+", 2);
            String firstName = nameParts[0].length() > 80 ? nameParts[0].substring(0, 80) : nameParts[0];
            String lastName = nameParts.length > 1 ? (nameParts[1].length() > 80 ? nameParts[1].substring(0, 80) : nameParts[1]) : null;
            String empId = generateNextEmployeeId();
            var key = new org.springframework.jdbc.support.GeneratedKeyHolder();
            try {
                jdbc.update(connection -> {
                    var statement = connection.prepareStatement(
                            "INSERT INTO users (name, first_name, last_name, email, password_hash, role, status, employee_id, job_role) VALUES (?, ?, ?, ?, ?, 'EMPLOYEE', 'ACTIVE', ?, 'Manager')",
                            java.sql.Statement.RETURN_GENERATED_KEYS);
                    statement.setString(1, cleanName);
                    statement.setString(2, firstName);
                    statement.setString(3, lastName);
                    statement.setString(4, cleanEmail);
                    statement.setString(5, "INVITATION_PENDING");
                    statement.setString(6, empId);
                    return statement;
                }, key);
            } catch (BadSqlGrammarException ex) {
                jdbc.update(connection -> {
                    var statement = connection.prepareStatement(
                            "INSERT INTO users (name, email, password_hash, role, status, employee_id) VALUES (?, ?, ?, 'EMPLOYEE', 'ACTIVE', ?)",
                            java.sql.Statement.RETURN_GENERATED_KEYS);
                    statement.setString(1, cleanName);
                    statement.setString(2, cleanEmail);
                    statement.setString(3, "INVITATION_PENDING");
                    statement.setString(4, empId);
                    return statement;
                }, key);
            }
            userId = key.getKey().longValue();
        } else {
            userId = existing.getFirst().userId();
            jdbc.update("UPDATE users SET status = 'ACTIVE' WHERE user_id = ?", userId);
        }

        var requests = jdbc.queryForList(
                "SELECT request_id FROM manager_access_requests WHERE requesting_user_id = ? AND status = 'APPROVED'",
                Long.class, userId);
        if (requests.isEmpty()) {
            int promotedPending = jdbc.update(
                    "UPDATE manager_access_requests SET status = 'APPROVED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = 'Promoted directly by HR.' WHERE requesting_user_id = ? AND status = 'PENDING'",
                    actorId, userId);
            if (promotedPending == 0) {
                jdbc.update(
                        "INSERT INTO manager_access_requests (requesting_user_id, status, reviewed_by_hr_user_id, reviewed_at, review_reason) VALUES (?, 'APPROVED', ?, UTC_TIMESTAMP(), 'Promoted directly by HR.')",
                        userId, actorId);
            }
        }

        List<String> existingPerms = List.of();
        try {
            existingPerms = permissions(userId);
        } catch (Exception ignored) {}

        for (String perm : List.of("VIEW_ASSIGNED_EMPLOYEES", "REVIEW_ASSIGNED_LEAVE", "VIEW_ASSIGNED_ATTENDANCE", "UPDATE_ASSIGNED_EMPLOYEE_PROFILE")) {
            if (!existingPerms.contains(perm)) {
                try {
                    grantPermission(userId, perm, actorId);
                } catch (Exception ignored) {}
            }
        }
    }

    public UserView user(long userId) {
        var users = jdbc.query("SELECT user_id, name, email, role, status, employee_id FROM users WHERE user_id = ?",
                (rs, row) -> new UserView(rs.getLong(1), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getString(5), rs.getString(6)), userId);
        if (users.isEmpty()) throw new IllegalArgumentException("User not found.");
        return users.getFirst();
    }

    public List<String> permissions(long managerId) {
        return managerAccessService.permissions(managerId);
    }

    public PersonalDetailsView getPersonalDetails(long userId) {
        try {
            var list = queryFullPersonalDetails(userId);
            if (!list.isEmpty()) {
                return list.getFirst();
            }
            var legacy = queryLegacyPersonalDetails(userId);
            if (!legacy.isEmpty()) {
                return legacy.getFirst();
            }
            throw new IllegalArgumentException("User not found.");
        } catch (BadSqlGrammarException ex) {
            if (schemaMigrationRunner != null && schemaMigrationRunner.ensureUserSchemaReady()) {
                try {
                    var list = queryFullPersonalDetails(userId);
                    if (!list.isEmpty()) {
                        return list.getFirst();
                    }
                } catch (BadSqlGrammarException ignored) {}
            }
            try {
                var legacy = queryLegacyPersonalDetails(userId);
                if (legacy.isEmpty()) throw new IllegalArgumentException("User not found.");
                return legacy.getFirst();
            } catch (BadSqlGrammarException ex2) {
                if (isMissingColumnError(ex2, "gender")
                        || isMissingColumnError(ex2, "date_of_birth")
                        || isMissingColumnError(ex2, "residential_address")
                        || isMissingColumnError(ex2, "mobile_number")) {
                    return fallbackPersonalDetails(userId);
                }
                throw ex2;
            }
        }
    }

    private List<PersonalDetailsView> queryFullPersonalDetails(long userId) {
        return jdbc.query(
                "SELECT user_id, employee_id, name, email, gender, date_of_birth, residential_address, mobile_number, role, status, first_name, last_name, job_role, resume_file_name, age FROM users WHERE user_id = ?",
                (rs, row) -> {
                    String empId = rs.getString(2);
                    if (empId == null || empId.isBlank()) {
                        empId = generateNextEmployeeId();
                        try {
                            jdbc.update("UPDATE users SET employee_id = ? WHERE user_id = ? AND (employee_id IS NULL OR employee_id = '')", empId, rs.getLong(1));
                        } catch (Exception ignored) {}
                    }
                    java.sql.Date dob = rs.getDate(6);
                    LocalDate localDob = dob != null ? dob.toLocalDate() : null;
                    Integer age = rs.getObject(15) != null ? rs.getInt(15) : (localDob != null ? Period.between(localDob, LocalDate.now()).getYears() : null);
                    return new PersonalDetailsView(
                            rs.getLong(1),
                            empId,
                            rs.getString(3),
                            rs.getString(4),
                            rs.getString(5),
                            localDob,
                            age,
                            rs.getString(7),
                            rs.getString(8),
                            rs.getString(9),
                            rs.getString(10),
                            rs.getString(11),
                            rs.getString(12),
                            rs.getString(13),
                            rs.getString(14)
                    );
                }, userId);
    }

    private List<PersonalDetailsView> queryLegacyPersonalDetails(long userId) {
        return jdbc.query(
                "SELECT user_id, employee_id, name, email, gender, date_of_birth, residential_address, mobile_number, role, status FROM users WHERE user_id = ?",
                (rs, row) -> {
                    String empId = rs.getString(2);
                    if (empId == null || empId.isBlank()) {
                        empId = generateNextEmployeeId();
                        try {
                            jdbc.update("UPDATE users SET employee_id = ? WHERE user_id = ? AND (employee_id IS NULL OR employee_id = '')", empId, rs.getLong(1));
                        } catch (Exception ignored) {}
                    }
                    java.sql.Date dob = rs.getDate(6);
                    LocalDate localDob = dob != null ? dob.toLocalDate() : null;
                    Integer age = localDob != null ? Period.between(localDob, LocalDate.now()).getYears() : null;
                    return new PersonalDetailsView(
                            rs.getLong(1),
                            empId,
                            rs.getString(3),
                            rs.getString(4),
                            rs.getString(5),
                            localDob,
                            age,
                            rs.getString(7),
                            rs.getString(8),
                            rs.getString(9),
                            rs.getString(10)
                    );
                }, userId);
    }

    public record UserResume(String fileName, String contentType, byte[] data) {}

    public UserResume getUserResume(String identifier) {
        if (identifier == null || identifier.isBlank()) return null;
        String trimmed = identifier.trim();
        Long userId = null;
        try {
            long parsedId = Long.parseLong(trimmed);
            var found = jdbc.query("SELECT user_id FROM users WHERE user_id = ?", (rs, row) -> rs.getLong(1), parsedId);
            if (!found.isEmpty()) {
                userId = found.getFirst();
            } else {
                var foundFromRequest = jdbc.query("SELECT requesting_user_id FROM manager_access_requests WHERE request_id = ?",
                        (rs, row) -> rs.getLong(1), parsedId);
                if (!foundFromRequest.isEmpty()) {
                    userId = foundFromRequest.getFirst();
                }
            }
        } catch (NumberFormatException ignored) {}

        if (userId == null) {
            var foundByEmpId = jdbc.query("SELECT user_id FROM users WHERE employee_id = ?",
                    (rs, row) -> rs.getLong(1), trimmed);
            if (!foundByEmpId.isEmpty()) {
                userId = foundByEmpId.getFirst();
            } else {
                var foundByEmail = jdbc.query("SELECT user_id FROM users WHERE LOWER(email) = LOWER(?)",
                        (rs, row) -> rs.getLong(1), trimmed);
                if (!foundByEmail.isEmpty()) {
                    userId = foundByEmail.getFirst();
                }
            }
        }

        if (userId == null) return null;

        try {
            var list = jdbc.query(
                    "SELECT resume_file_name, resume_content_type, resume_data FROM users WHERE user_id = ?",
                    (rs, row) -> {
                        String name = rs.getString(1);
                        String type = rs.getString(2);
                        String rawData = rs.getString(3);
                        if (rawData == null || rawData.isBlank()) return null;
                        byte[] bytes = decodeResumeBytes(rawData);
                        return new UserResume(name, inferResumeContentType(name, type), bytes);
                    }, userId);
            return list.isEmpty() ? null : list.getFirst();
        } catch (Exception ex) {
            return null;
        }
    }

    @Transactional
    public ResumeUploadView updateOwnResume(long userId, String fileName, String contentType, Long fileSize, String resumeData) {
        if (fileName == null || fileName.isBlank()) {
            throw new IllegalArgumentException("Resume file name is required.");
        }
        if (resumeData == null || resumeData.isBlank()) {
            throw new IllegalArgumentException("Resume file data is required.");
        }
        String cleanName = fileName.trim();
        if (cleanName.length() > 255) {
            cleanName = cleanName.substring(0, 255);
        }
        String lowerName = cleanName.toLowerCase();
        if (!lowerName.endsWith(".pdf") && !lowerName.endsWith(".doc") && !lowerName.endsWith(".docx")) {
            throw new IllegalArgumentException("Please upload a PDF, DOC, or DOCX resume.");
        }

        byte[] decoded;
        try {
            decoded = decodeBase64Payload(resumeData);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Invalid resume file encoding.");
        }
        if (decoded.length == 0) {
            throw new IllegalArgumentException("Uploaded resume file is empty.");
        }
        if (decoded.length > 10 * 1024 * 1024) {
            throw new IllegalArgumentException("Resume file size must not exceed 10MB.");
        }

        String cleanType = inferResumeContentType(cleanName, contentType);
        if (cleanType.length() > 100) {
            cleanType = cleanType.substring(0, 100);
        }
        long effectiveSize = (fileSize != null && fileSize > 0) ? fileSize : decoded.length;

        int updated;
        try {
            updated = jdbc.update(
                    "UPDATE users SET resume_file_name = ?, resume_content_type = ?, resume_file_size = ?, resume_data = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ?",
                    cleanName, cleanType, effectiveSize, resumeData, userId);
        } catch (BadSqlGrammarException ex) {
            if (schemaMigrationRunner != null && schemaMigrationRunner.ensureUserSchemaReady()) {
                updated = jdbc.update(
                        "UPDATE users SET resume_file_name = ?, resume_content_type = ?, resume_file_size = ?, resume_data = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ?",
                        cleanName, cleanType, effectiveSize, resumeData, userId);
            } else {
                throw ex;
            }
        }
        if (updated == 0) {
            throw new IllegalArgumentException("User not found.");
        }
        return new ResumeUploadView(cleanName, cleanType, effectiveSize, true);
    }

    public static byte[] decodeBase64Payload(String rawData) {
        String payload = rawData.contains(",")
                ? rawData.substring(rawData.indexOf(",") + 1).trim()
                : rawData.trim();
        return java.util.Base64.getMimeDecoder().decode(payload);
    }

    public static byte[] decodeResumeBytes(String rawData) {
        if (rawData.contains(",")) {
            return decodeBase64Payload(rawData);
        }
        try {
            return java.util.Base64.getMimeDecoder().decode(rawData.trim());
        } catch (Exception e) {
            return rawData.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        }
    }

    public static String inferResumeContentType(String fileName, String rawContentType) {
        if (rawContentType != null && !rawContentType.isBlank()
                && !"application/octet-stream".equalsIgnoreCase(rawContentType.trim())) {
            return rawContentType.trim();
        }
        if (fileName != null) {
            String lower = fileName.toLowerCase();
            if (lower.endsWith(".docx")) {
                return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            }
            if (lower.endsWith(".doc")) {
                return "application/msword";
            }
        }
        return "application/pdf";
    }

    public static ResponseEntity<byte[]> toResumeResponseEntity(String fileName, String contentType, byte[] data, boolean download) {
        if (data == null) {
            return ResponseEntity.notFound().build();
        }
        String resolvedType = inferResumeContentType(fileName, contentType);
        String resolvedName = (fileName != null && !fileName.isBlank() ? fileName.trim() : "resume.pdf")
                .replaceAll("[\\r\\n\"\\\\]", "_");
        String dispositionType = download ? "attachment" : "inline";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, resolvedType)
                .header(HttpHeaders.CONTENT_DISPOSITION, dispositionType + "; filename=\"" + resolvedName + "\"")
                .body(data);
    }

    private PersonalDetailsView fallbackPersonalDetails(long userId) {
        var list = jdbc.query(
                "SELECT user_id, employee_id, name, email, role, status FROM users WHERE user_id = ?",
                (rs, row) -> {
                    String empId = rs.getString(2);
                    if (empId == null || empId.isBlank()) {
                        empId = generateNextEmployeeId();
                        try {
                            jdbc.update("UPDATE users SET employee_id = ? WHERE user_id = ? AND (employee_id IS NULL OR employee_id = '')", empId, rs.getLong(1));
                        } catch (Exception ignored) {}
                    }
                    return new PersonalDetailsView(
                            rs.getLong(1),
                            empId,
                            rs.getString(3),
                            rs.getString(4),
                            null,
                            null,
                            null,
                            null,
                            null,
                            rs.getString(5),
                            rs.getString(6)
                    );
                }, userId);
        if (list.isEmpty()) throw new IllegalArgumentException("User not found.");
        return list.getFirst();
    }

    public static String normalizeGender(String rawGender) {
        if (rawGender == null || rawGender.isBlank()) {
            return null;
        }
        String normalized = rawGender.trim().toUpperCase()
                .replace('-', '_')
                .replaceAll("\\s+", "_");
        if (!List.of("MALE", "FEMALE", "NON_BINARY", "PREFER_NOT_TO_SAY", "OTHER").contains(normalized)) {
            throw new IllegalArgumentException("Gender value is invalid.");
        }
        return normalized;
    }

    @Transactional
    public void updatePersonalDetails(long targetUserId, String name, String gender, LocalDate dateOfBirth, String residentialAddress, String mobileNumber, long actorId) {
        ensureHr(actorId);
        throw new org.springframework.security.access.AccessDeniedException(
                "HR administrators have read-only access to employee personal details and cannot edit them.");
    }

    @Transactional
    public PersonalDetailsView updateOwnPersonalDetails(long userId, String name, String gender, LocalDate dateOfBirth, String residentialAddress, String mobileNumber) {
        String cleanName = name != null && !name.isBlank() ? name.trim() : null;
        if (cleanName != null && cleanName.length() > 160) {
            throw new IllegalArgumentException("Name must not exceed 160 characters.");
        }
        String normalizedGender = normalizeGender(gender);
        String cleanAddress = residentialAddress != null && !residentialAddress.isBlank() ? residentialAddress.trim() : null;
        if (cleanAddress != null && cleanAddress.length() > 500) {
            cleanAddress = cleanAddress.substring(0, 500);
        }
        String cleanMobile = mobileNumber != null && !mobileNumber.isBlank() ? mobileNumber.trim() : null;
        if (cleanMobile != null && cleanMobile.length() > 32) {
            cleanMobile = cleanMobile.substring(0, 32);
        }

        String firstName = null;
        String lastName = null;
        if (cleanName != null) {
            String[] parts = cleanName.split("\\s+", 2);
            firstName = parts[0].length() > 80 ? parts[0].substring(0, 80) : parts[0];
            lastName = parts.length > 1 ? (parts[1].length() > 80 ? parts[1].substring(0, 80) : parts[1]) : null;
        }

        int updated;
        try {
            updated = executeUpdateOwnPersonalDetails(cleanName, firstName, lastName, normalizedGender, dateOfBirth, cleanAddress, cleanMobile, userId);
        } catch (BadSqlGrammarException ex) {
            if (schemaMigrationRunner != null && schemaMigrationRunner.ensureUserSchemaReady()) {
                updated = executeUpdateOwnPersonalDetails(cleanName, firstName, lastName, normalizedGender, dateOfBirth, cleanAddress, cleanMobile, userId);
            } else {
                throw ex;
            }
        }
        if (updated == 0) {
            throw new IllegalArgumentException("User not found.");
        }
        return getPersonalDetails(userId);
    }

    private int executeUpdateOwnPersonalDetails(
            String cleanName, String firstName, String lastName, String normalizedGender,
            LocalDate dateOfBirth, String cleanAddress, String cleanMobile, long userId) {
        return jdbc.update("""
                UPDATE users
                SET name = COALESCE(?, name),
                    first_name = COALESCE(?, first_name),
                    last_name = COALESCE(?, last_name),
                    gender = COALESCE(?, gender),
                    date_of_birth = COALESCE(?, date_of_birth),
                    residential_address = ?,
                    mobile_number = COALESCE(?, mobile_number),
                    updated_at = UTC_TIMESTAMP()
                WHERE user_id = ?
                """,
                cleanName,
                firstName,
                lastName,
                normalizedGender,
                dateOfBirth != null ? java.sql.Date.valueOf(dateOfBirth) : null,
                cleanAddress,
                cleanMobile,
                userId);
    }

    @Transactional
    public void updateEmployee(long userId, String name, String employeeId, long actorId) {
        ensureHr(actorId);
        if (name == null || name.isBlank() || name.length() > 160) throw new IllegalArgumentException("Name is invalid.");
        if (employeeId != null && employeeId.length() > 64) throw new IllegalArgumentException("Employee ID is invalid.");
        jdbc.update("UPDATE users SET name = ?, employee_id = ? WHERE user_id = ? AND role = 'EMPLOYEE'",
                name.trim(), employeeId == null || employeeId.isBlank() ? null : employeeId.trim(), userId);
    }

    public synchronized String generateNextEmployeeId() {
        try {
            List<String> existingIds = jdbc.queryForList(
                    "SELECT employee_id FROM users WHERE employee_id IS NOT NULL", String.class);
            long highest = 1042;
            for (String id : existingIds) {
                if (id != null && id.startsWith("EMP-")) {
                    try {
                        long num = Long.parseLong(id.substring(4).trim());
                        if (num > highest) {
                            highest = num;
                        }
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
            long candidateNum = highest + 1;
            while (true) {
                String candidate = String.format("EMP-%04d", candidateNum);
                if (!existingIds.contains(candidate)) {
                    return candidate;
                }
                candidateNum++;
            }
        } catch (Exception ex) {
            return "EMP-" + System.currentTimeMillis();
        }
    }

    @Transactional
    public void createEmployee(String name, String email, long actorId) {
        if (name == null || name.isBlank() || name.length() > 160) throw new IllegalArgumentException("Name is invalid.");
        if (email == null || email.isBlank() || email.length() > 320) throw new IllegalArgumentException("Email is invalid.");
        try {
            String empId = generateNextEmployeeId();
            var key = new org.springframework.jdbc.support.GeneratedKeyHolder();
            jdbc.update(connection -> {
                var statement = connection.prepareStatement(
                        "INSERT INTO users (name, email, password_hash, role, status, employee_id) VALUES (?, ?, ?, 'EMPLOYEE', 'INACTIVE', ?)",
                        java.sql.Statement.RETURN_GENERATED_KEYS);
                statement.setString(1, name.trim());
                statement.setString(2, email.trim().toLowerCase());
                statement.setString(3, "INVITATION_PENDING");
                statement.setString(4, empId);
                return statement;
            }, key);
            if (key.getKey() == null) throw new IllegalStateException("Unable to create employee.");
            otpService.issue(key.getKey().longValue(), email.trim().toLowerCase(), "HR_INVITATION");
        } catch (DuplicateKeyException exception) {
            throw new IllegalArgumentException("Unable to create employee account.");
        }
    }

    public List<RegistrationView> registrations() {
        try {
            return queryFullRegistrations();
        } catch (BadSqlGrammarException ex) {
            if (schemaMigrationRunner != null && schemaMigrationRunner.ensureUserSchemaReady()) {
                try {
                    return queryFullRegistrations();
                } catch (BadSqlGrammarException ignored) {}
            }
            if (isMissingColumnError(ex, "first_name")
                    || isMissingColumnError(ex, "last_name")
                    || isMissingColumnError(ex, "job_role")
                    || isMissingColumnError(ex, "age")
                    || isMissingColumnError(ex, "gender")
                    || isMissingColumnError(ex, "resume_file_name")
                    || isMissingColumnError(ex, "mobile_number")) {
                try {
                    return fallbackRegistrationsWithAssignedManager();
                } catch (BadSqlGrammarException ex2) {
                    if (isMissingColumnError(ex2, "assigned_manager_user_id")) {
                        return fallbackRegistrations();
                    }
                    throw ex2;
                }
            } else if (isMissingColumnError(ex, "assigned_manager_user_id")) {
                return fallbackRegistrations();
            }
            throw ex;
        }
    }

    private List<RegistrationView> queryFullRegistrations() {
        return jdbc.query("""
                SELECT u.user_id, u.name, u.email, u.role, u.status, u.created_at, u.email_verified_at,
                       u.reviewed_by_hr_user_id, r.name, u.reviewed_at, u.review_reason,
                       u.assigned_manager_user_id, m.name,
                       CASE
                           WHEN u.status <> 'PENDING_APPROVAL' THEN FALSE
                           WHEN u.assigned_manager_user_id IS NULL THEN TRUE
                           WHEN m.status <> 'ACTIVE' THEN TRUE
                           WHEN (SELECT COUNT(*) FROM manager_access_requests mar WHERE mar.requesting_user_id = u.assigned_manager_user_id AND mar.status = 'APPROVED') = 0 THEN TRUE
                           ELSE FALSE
                       END AS needs_hr_review,
                       u.first_name, u.last_name, u.job_role, u.age, u.gender, u.resume_file_name, u.mobile_number
                FROM users u
                LEFT JOIN users r ON r.user_id = u.reviewed_by_hr_user_id
                LEFT JOIN users m ON m.user_id = u.assigned_manager_user_id
                WHERE u.role = 'EMPLOYEE' AND (u.review_reason IS NULL OR u.review_reason NOT LIKE 'MANAGER%')
                ORDER BY
                    CASE WHEN u.status = 'PENDING_APPROVAL' THEN 1 ELSE 2 END,
                    u.created_at DESC
                """,
                (rs, row) -> new RegistrationView(
                        rs.getLong(1),
                        rs.getString(2),
                        rs.getString(3),
                        rs.getString(4),
                        rs.getString(5),
                        rs.getTimestamp(6) != null ? rs.getTimestamp(6).toInstant() : null,
                        rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null,
                        rs.getObject(8) != null ? rs.getLong(8) : null,
                        rs.getString(9),
                        rs.getTimestamp(10) != null ? rs.getTimestamp(10).toInstant() : null,
                        rs.getString(11),
                        rs.getObject(12) != null ? rs.getLong(12) : null,
                        rs.getString(13),
                        rs.getBoolean(14),
                        rs.getString(15),
                        rs.getString(16),
                        rs.getString(17),
                        rs.getObject(18) != null ? rs.getInt(18) : null,
                        rs.getString(19),
                        rs.getString(20),
                        rs.getString(21)
                ));
    }

    private List<RegistrationView> fallbackRegistrationsWithAssignedManager() {
        return jdbc.query("""
                SELECT u.user_id, u.name, u.email, u.role, u.status, u.created_at, u.email_verified_at,
                       u.reviewed_by_hr_user_id, r.name, u.reviewed_at, u.review_reason,
                       u.assigned_manager_user_id, m.name,
                       CASE
                           WHEN u.status <> 'PENDING_APPROVAL' THEN FALSE
                           WHEN u.assigned_manager_user_id IS NULL THEN TRUE
                           WHEN m.status <> 'ACTIVE' THEN TRUE
                           WHEN (SELECT COUNT(*) FROM manager_access_requests mar WHERE mar.requesting_user_id = u.assigned_manager_user_id AND mar.status = 'APPROVED') = 0 THEN TRUE
                           ELSE FALSE
                       END AS needs_hr_review
                FROM users u
                LEFT JOIN users r ON r.user_id = u.reviewed_by_hr_user_id
                LEFT JOIN users m ON m.user_id = u.assigned_manager_user_id
                WHERE u.role = 'EMPLOYEE' AND (u.review_reason IS NULL OR u.review_reason NOT LIKE 'MANAGER%')
                ORDER BY
                    CASE WHEN u.status = 'PENDING_APPROVAL' THEN 1 ELSE 2 END,
                    u.created_at DESC
                """,
                (rs, row) -> new RegistrationView(
                        rs.getLong(1),
                        rs.getString(2),
                        rs.getString(3),
                        rs.getString(4),
                        rs.getString(5),
                        rs.getTimestamp(6) != null ? rs.getTimestamp(6).toInstant() : null,
                        rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null,
                        rs.getObject(8) != null ? rs.getLong(8) : null,
                        rs.getString(9),
                        rs.getTimestamp(10) != null ? rs.getTimestamp(10).toInstant() : null,
                        rs.getString(11),
                        rs.getObject(12) != null ? rs.getLong(12) : null,
                        rs.getString(13),
                        rs.getBoolean(14)
                ));
    }

    private List<RegistrationView> fallbackRegistrations() {
        return jdbc.query("""
                SELECT u.user_id, u.name, u.email, u.role, u.status, u.created_at, u.email_verified_at,
                       u.reviewed_by_hr_user_id, r.name, u.reviewed_at, u.review_reason
                FROM users u
                LEFT JOIN users r ON r.user_id = u.reviewed_by_hr_user_id
                WHERE u.role = 'EMPLOYEE' AND (u.review_reason IS NULL OR u.review_reason NOT LIKE 'MANAGER%')
                ORDER BY
                    CASE WHEN u.status = 'PENDING_APPROVAL' THEN 1 ELSE 2 END,
                    u.created_at DESC
                """,
                (rs, row) -> {
                    String status = rs.getString(5);
                    return new RegistrationView(
                            rs.getLong(1),
                            rs.getString(2),
                            rs.getString(3),
                            rs.getString(4),
                            status,
                            rs.getTimestamp(6) != null ? rs.getTimestamp(6).toInstant() : null,
                            rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null,
                            rs.getObject(8) != null ? rs.getLong(8) : null,
                            rs.getString(9),
                            rs.getTimestamp(10) != null ? rs.getTimestamp(10).toInstant() : null,
                            rs.getString(11),
                            null,
                            null,
                            "PENDING_APPROVAL".equals(status)
                    );
                });
    }

    @Transactional
    public void assignRegistrationManager(long employeeUserId, long managerUserId, long actorId) {
        ensureHr(actorId);
        if (employeeUserId == managerUserId) {
            throw new IllegalArgumentException("A manager cannot be assigned to review their own registration.");
        }
        UserView employee = user(employeeUserId);
        if (!"EMPLOYEE".equals(employee.role())) {
            throw new IllegalArgumentException("Only employee accounts can be assigned to a manager.");
        }
        if (!"PENDING_APPROVAL".equals(employee.status())) {
            throw new IllegalArgumentException("Only registrations in pending approval status can be assigned.");
        }
        UserView manager = user(managerUserId);
        if (!"EMPLOYEE".equals(manager.role()) || !"ACTIVE".equals(manager.status())) {
            throw new IllegalArgumentException("Assigned manager must be an active employee.");
        }
        if (!managerAccessService.isApprovedManager(managerUserId)) {
            throw new IllegalArgumentException("Assigned manager must have approved manager access.");
        }

        int updated = jdbc.update(
                "UPDATE users SET assigned_manager_user_id = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND status = 'PENDING_APPROVAL'",
                managerUserId, employeeUserId);
        if (updated == 0) {
            throw new IllegalArgumentException("Registration is not pending or cannot be assigned.");
        }

        // Send non-blocking notification to the manager
        try {
            emailService.sendManagerAssignmentNotification(manager.email(), manager.name(), employee.name(), employee.email());
        } catch (Exception ignored) {
            // Non-blocking: Email failure must not rollback assignment or activate employee
        }
    }

    @Transactional
    public void approveEmployee(long userId, long actorId) {
        ensureHr(actorId);
        UserView target = user(userId);
        if (!"EMPLOYEE".equals(target.role())) {
            throw new IllegalArgumentException("Only employee accounts can be approved through employee registrations.");
        }
        if (!"PENDING_APPROVAL".equals(target.status())) {
            throw new IllegalArgumentException("Only registrations in pending approval status can be approved.");
        }
        int updated = jdbc.update(
                "UPDATE users SET status = 'ACTIVE', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = NULL, updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'",
                actorId, userId);
        if (updated == 0) {
            throw new IllegalArgumentException("Registration is not pending or cannot be approved.");
        }
        if (target.employeeId() == null || target.employeeId().isBlank()) {
            String empId = generateNextEmployeeId();
            try {
                jdbc.update("UPDATE users SET employee_id = ? WHERE user_id = ? AND (employee_id IS NULL OR employee_id = '')", empId, userId);
            } catch (Exception ignored) {}
        }
        sendSafeApprovalNotification(target.email(), target.name());
    }

    @Transactional
    public void rejectEmployee(long userId, long actorId, String reason) {
        ensureHr(actorId);
        if (userId == actorId || isHr(userId)) {
            throw new IllegalArgumentException("HR administrator accounts cannot be rejected.");
        }
        UserView target = user(userId);
        if (!"EMPLOYEE".equals(target.role())) {
            throw new IllegalArgumentException("Only employee registrations can be rejected.");
        }
        if (!"PENDING_APPROVAL".equals(target.status())) {
            throw new IllegalArgumentException("Only registrations in pending approval status can be rejected.");
        }
        String cleanReason = (reason != null && !reason.isBlank()) ? reason.trim() : "Registration request was not approved by HR.";
        if (cleanReason.length() > 500) {
            cleanReason = cleanReason.substring(0, 500);
        }
        int updated = jdbc.update(
                "UPDATE users SET status = 'REJECTED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND status = 'PENDING_APPROVAL' AND role = 'EMPLOYEE'",
                actorId, cleanReason, userId);
        if (updated == 0) {
            throw new IllegalArgumentException("Registration is not pending or cannot be rejected.");
        }
        jdbc.update("UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL", userId);
        sendSafeRejectionNotification(target.email(), target.name(), cleanReason);
    }

    @Transactional
    public void submitCorrectionRequest(long employeeUserId, String requestedChanges) {
        if (requestedChanges == null || requestedChanges.isBlank() || requestedChanges.length() > 2000) {
            throw new IllegalArgumentException("Requested changes description is required (up to 2000 characters).");
        }
        jdbc.update("INSERT INTO employee_correction_requests (employee_user_id, requested_changes, status) VALUES (?, ?, 'PENDING')",
                employeeUserId, requestedChanges.trim());
    }

    public List<CorrectionRequestView> employeeCorrectionRequests(long employeeUserId) {
        try {
            return jdbc.query("""
                    SELECT c.request_id, c.employee_user_id, u.name, u.email, c.requested_changes, c.status,
                           c.created_at, c.resolved_by_hr_user_id, r.name, c.resolved_at, c.resolution_note
                    FROM employee_correction_requests c
                    JOIN users u ON u.user_id = c.employee_user_id
                    LEFT JOIN users r ON r.user_id = c.resolved_by_hr_user_id
                    WHERE c.employee_user_id = ?
                    ORDER BY c.created_at DESC
                    """,
                    (rs, row) -> new CorrectionRequestView(
                            rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                            rs.getString(5), rs.getString(6),
                            rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null,
                            rs.getObject(8) != null ? rs.getLong(8) : null,
                            rs.getString(9),
                            rs.getTimestamp(10) != null ? rs.getTimestamp(10).toInstant() : null,
                            rs.getString(11)
                    ), employeeUserId);
        } catch (BadSqlGrammarException ex) {
            if (isMissingTableError(ex, "employee_correction_requests")) {
                return List.of();
            }
            throw ex;
        }
    }

    public List<CorrectionRequestView> allCorrectionRequests() {
        try {
            return jdbc.query("""
                    SELECT c.request_id, c.employee_user_id, u.name, u.email, c.requested_changes, c.status,
                           c.created_at, c.resolved_by_hr_user_id, r.name, c.resolved_at, c.resolution_note
                    FROM employee_correction_requests c
                    JOIN users u ON u.user_id = c.employee_user_id
                    LEFT JOIN users r ON r.user_id = c.resolved_by_hr_user_id
                    ORDER BY
                        CASE WHEN c.status = 'PENDING' THEN 1 ELSE 2 END,
                        c.created_at DESC
                    """,
                    (rs, row) -> new CorrectionRequestView(
                            rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4),
                            rs.getString(5), rs.getString(6),
                            rs.getTimestamp(7) != null ? rs.getTimestamp(7).toInstant() : null,
                            rs.getObject(8) != null ? rs.getLong(8) : null,
                            rs.getString(9),
                            rs.getTimestamp(10) != null ? rs.getTimestamp(10).toInstant() : null,
                            rs.getString(11)
                    ));
        } catch (BadSqlGrammarException ex) {
            if (isMissingTableError(ex, "employee_correction_requests")) {
                return List.of();
            }
            throw ex;
        }
    }

    @Transactional
    public void resolveCorrectionRequest(long requestId, String resolutionNote, long actorId) {
        ensureHr(actorId);
        String cleanNote = (resolutionNote != null && !resolutionNote.isBlank()) ? resolutionNote.trim() : "Resolved by HR.";
        if (cleanNote.length() > 500) cleanNote = cleanNote.substring(0, 500);
        int updated = jdbc.update(
                "UPDATE employee_correction_requests SET status = 'RESOLVED', resolved_by_hr_user_id = ?, resolved_at = UTC_TIMESTAMP(), resolution_note = ? WHERE request_id = ? AND status = 'PENDING'",
                actorId, cleanNote, requestId);
        if (updated == 0) throw new IllegalArgumentException("Correction request is not pending or not found.");
    }

    @Transactional
    public void dismissCorrectionRequest(long requestId, String resolutionNote, long actorId) {
        ensureHr(actorId);
        String cleanNote = (resolutionNote != null && !resolutionNote.isBlank()) ? resolutionNote.trim() : "Dismissed by HR.";
        if (cleanNote.length() > 500) cleanNote = cleanNote.substring(0, 500);
        int updated = jdbc.update(
                "UPDATE employee_correction_requests SET status = 'DISMISSED', resolved_by_hr_user_id = ?, resolved_at = UTC_TIMESTAMP(), resolution_note = ? WHERE request_id = ? AND status = 'PENDING'",
                actorId, cleanNote, requestId);
        if (updated == 0) throw new IllegalArgumentException("Correction request is not pending or not found.");
    }

    private void sendSafeApprovalNotification(String email, String name) {
        try {
            emailService.sendApprovalNotification(email, name);
        } catch (Exception ignored) {
            // Email failure must never rollback database decision
        }
    }

    private void sendSafeRejectionNotification(String email, String name, String reason) {
        try {
            emailService.sendRejectionNotification(email, name, reason);
        } catch (Exception ignored) {
            // Email failure must never rollback database decision
        }
    }

    @Transactional
    public void approve(long requestId, long actorId) {
        ensureHr(actorId);
        List<Long> requestingUserIds = jdbc.queryForList(
                "SELECT requesting_user_id FROM manager_access_requests WHERE request_id = ? AND status = 'PENDING'",
                Long.class, requestId);
        int updated = jdbc.update(
                "UPDATE manager_access_requests SET status = 'APPROVED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP() WHERE request_id = ? AND status = 'PENDING' AND requesting_user_id <> ?",
                actorId, requestId, actorId);
        if (updated == 0) throw new IllegalArgumentException("Request is not pending or cannot be approved.");
        if (!requestingUserIds.isEmpty()) {
            jdbc.update("UPDATE users SET status = 'ACTIVE', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND status = 'PENDING_APPROVAL'",
                    actorId, requestingUserIds.getFirst());
        }
    }

    @Transactional
    public void reject(long requestId, long actorId, String reason) {
        ensureHr(actorId);
        String cleanReason = truncateReason(reason);
        List<Long> requestingUserIds = jdbc.queryForList(
                "SELECT requesting_user_id FROM manager_access_requests WHERE request_id = ? AND status = 'PENDING'",
                Long.class, requestId);
        int updated = jdbc.update(
                "UPDATE manager_access_requests SET status = 'REJECTED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = ? WHERE request_id = ? AND status = 'PENDING' AND requesting_user_id <> ?",
                actorId, cleanReason, requestId, actorId);
        if (updated == 0) throw new IllegalArgumentException("Request is not pending or cannot be rejected.");
        if (!requestingUserIds.isEmpty()) {
            jdbc.update("UPDATE users SET status = 'REJECTED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = ?, updated_at = UTC_TIMESTAMP() WHERE user_id = ? AND status = 'PENDING_APPROVAL'",
                    actorId, cleanReason, requestingUserIds.getFirst());
        }
    }

    @Transactional
    public void revoke(long userId, long actorId, String reason) {
        ensureHr(actorId);
        String cleanReason = truncateReason(reason);
        int updated = jdbc.update(
                "UPDATE manager_access_requests SET status = 'REVOKED', reviewed_by_hr_user_id = ?, reviewed_at = UTC_TIMESTAMP(), review_reason = ? WHERE requesting_user_id = ? AND status = 'APPROVED'",
                actorId, cleanReason, userId);
        if (updated == 0) throw new IllegalArgumentException("Active manager access was not found.");
    }

    @Transactional
    public void grantPermission(long managerId, String permission, long actorId) {
        ensureHr(actorId);
        ensureApprovedManager(managerId);
        if (!ManagerAccessService.PERMISSIONS.contains(permission)) throw new IllegalArgumentException("Permission is not allowed.");
        try {
            jdbc.update("INSERT INTO manager_permissions (manager_user_id, permission_code, granted_by_hr_user_id) VALUES (?, ?, ?)",
                    managerId, permission, actorId);
            jdbc.update("INSERT INTO manager_permission_audit (manager_user_id, permission_code, action, changed_by_hr_user_id) VALUES (?, ?, 'GRANTED', ?)",
                    managerId, permission, actorId);
        } catch (DuplicateKeyException exception) {
            throw new IllegalArgumentException("Permission is already active.");
        }
    }

    @Transactional
    public void revokePermission(long managerId, String permission, long actorId, String reason) {
        ensureHr(actorId);
        String cleanReason = truncateReason(reason);
        int updated = jdbc.update(
                "UPDATE manager_permissions SET revoked_at = UTC_TIMESTAMP(), revoked_by_hr_user_id = ?, revoke_reason = ? WHERE manager_user_id = ? AND permission_code = ? AND revoked_at IS NULL",
                actorId, cleanReason, managerId, permission);
        if (updated == 0) throw new IllegalArgumentException("Active permission was not found.");
        jdbc.update("INSERT INTO manager_permission_audit (manager_user_id, permission_code, action, changed_by_hr_user_id, reason) VALUES (?, ?, 'REVOKED', ?, ?)",
                managerId, permission, actorId, cleanReason);
    }

    @Transactional
    public void assign(long managerId, long employeeId, long actorId) {
        ensureHr(actorId);
        ensureApprovedManager(managerId);
        if (managerId == employeeId) throw new IllegalArgumentException("A manager cannot be assigned to themselves.");
        user(employeeId); // Ensure target employee exists before inserting FK reference
        try {
            jdbc.update("INSERT INTO manager_employee_assignments (manager_user_id, employee_user_id, assigned_by_hr_user_id) VALUES (?, ?, ?)",
                    managerId, employeeId, actorId);
            jdbc.update("INSERT INTO manager_assignment_audit (manager_user_id, employee_user_id, action, changed_by_hr_user_id) VALUES (?, ?, 'ASSIGNED', ?)",
                    managerId, employeeId, actorId);
        } catch (DuplicateKeyException exception) {
            throw new IllegalArgumentException("Assignment is already active.");
        }
    }

    @Transactional
    public void unassign(long managerId, long employeeId, long actorId, String reason) {
        ensureHr(actorId);
        String cleanReason = truncateReason(reason);
        int updated = jdbc.update(
                "UPDATE manager_employee_assignments SET revoked_at = UTC_TIMESTAMP(), revoked_by_hr_user_id = ?, revoke_reason = ? WHERE manager_user_id = ? AND employee_user_id = ? AND revoked_at IS NULL",
                actorId, cleanReason, managerId, employeeId);
        if (updated == 0) throw new IllegalArgumentException("Active assignment was not found.");
        jdbc.update("INSERT INTO manager_assignment_audit (manager_user_id, employee_user_id, action, changed_by_hr_user_id, reason) VALUES (?, ?, 'REVOKED', ?, ?)",
                managerId, employeeId, actorId, cleanReason);
    }

    private static String truncateReason(String reason) {
        if (reason == null) return null;
        String trimmed = reason.trim();
        return trimmed.length() > 500 ? trimmed.substring(0, 500) : trimmed;
    }

    @Transactional
    public void deactivate(long userId, long actorId) {
        ensureHr(actorId);
        Integer lastHr = jdbc.queryForObject(
                "SELECT COUNT(*) FROM users WHERE role = 'HR_ADMIN' AND status = 'ACTIVE' AND user_id <> ?",
                Integer.class, userId);
        if (isHr(userId) && (lastHr == null || lastHr == 0)) throw new IllegalArgumentException("The last active HR account cannot be deactivated.");
        jdbc.update("UPDATE users SET status = 'INACTIVE', updated_at = UTC_TIMESTAMP() WHERE user_id = ?", userId);
        jdbc.update("UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL", userId);
    }

    @Transactional
    public void deactivateSelf(long userId) {
        var users = jdbc.query("SELECT role FROM users WHERE user_id = ?", (rs, row) -> rs.getString(1), userId);
        if (users.isEmpty()) throw new IllegalArgumentException("User not found.");
        if ("HR_ADMIN".equals(users.getFirst())) {
            Integer lastHr = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE role = 'HR_ADMIN' AND status = 'ACTIVE' AND user_id <> ?",
                    Integer.class, userId);
            if (lastHr == null || lastHr == 0) throw new IllegalArgumentException("The last active HR account cannot be deactivated.");
        }
        jdbc.update("UPDATE users SET status = 'INACTIVE', updated_at = UTC_TIMESTAMP() WHERE user_id = ?", userId);
        jdbc.update("UPDATE auth_sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND revoked_at IS NULL", userId);
    }

    @Transactional
    public void deleteSelf(long userId, String confirmation) {
        if (!"Delete".equals(confirmation)) {
            throw new IllegalArgumentException("Confirmation word 'Delete' must match exactly.");
        }
        var users = jdbc.query("SELECT email, role FROM users WHERE user_id = ?",
                (rs, row) -> new String[]{rs.getString(1), rs.getString(2)}, userId);
        if (users.isEmpty()) throw new IllegalArgumentException("User not found.");
        String[] userRow = users.getFirst();
        String email = userRow[0];
        String role = userRow[1];

        if ("HR_ADMIN".equals(role)) {
            Integer lastHr = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE role = 'HR_ADMIN' AND status = 'ACTIVE' AND user_id <> ?",
                    Integer.class, userId);
            if (lastHr == null || lastHr == 0) {
                throw new IllegalArgumentException("The last active HR account cannot be deleted.");
            }
        }

        executePermanentUserDeletion(userId, email);
    }

    private record ResolvedUser(long userId, String email, String role) {}

    @Transactional
    public void deleteUserByHr(String identifier, long actorId, String confirmation) {
        ensureHr(actorId);
        if (!"Delete".equals(confirmation)) {
            throw new IllegalArgumentException("Confirmation word 'Delete' must match exactly.");
        }
        if (identifier == null || identifier.isBlank()) {
            throw new IllegalArgumentException("User identifier is required.");
        }
        String trimmed = identifier.trim();

        ResolvedUser resolvedUser = null;

        // 1. Resolve user ID: try numeric user_id
        try {
            long parsedId = Long.parseLong(trimmed);
            var found = jdbc.query("SELECT user_id, email, role FROM users WHERE user_id = ?",
                    (rs, row) -> new ResolvedUser(rs.getLong(1), rs.getString(2), rs.getString(3)), parsedId);
            if (!found.isEmpty()) {
                resolvedUser = found.getFirst();
            } else {
                // If not matched as user_id, check if numeric identifier matches manager_access_requests request_id
                var foundFromRequest = jdbc.query("SELECT requesting_user_id FROM manager_access_requests WHERE request_id = ?",
                        (rs, row) -> rs.getLong(1), parsedId);
                if (!foundFromRequest.isEmpty()) {
                    long reqUserId = foundFromRequest.getFirst();
                    var userFound = jdbc.query("SELECT user_id, email, role FROM users WHERE user_id = ?",
                            (rs, row) -> new ResolvedUser(rs.getLong(1), rs.getString(2), rs.getString(3)), reqUserId);
                    if (!userFound.isEmpty()) {
                        resolvedUser = userFound.getFirst();
                    }
                }
            }
        } catch (NumberFormatException ignored) {}

        // 2. Try employee_id (e.g. "EMP-1042")
        if (resolvedUser == null) {
            var found = jdbc.query("SELECT user_id, email, role FROM users WHERE employee_id = ?",
                    (rs, row) -> new ResolvedUser(rs.getLong(1), rs.getString(2), rs.getString(3)), trimmed);
            if (!found.isEmpty()) {
                resolvedUser = found.getFirst();
            }
        }

        // 3. Try email (case-insensitive)
        if (resolvedUser == null) {
            var found = jdbc.query("SELECT user_id, email, role FROM users WHERE LOWER(email) = LOWER(?)",
                    (rs, row) -> new ResolvedUser(rs.getLong(1), rs.getString(2), rs.getString(3)), trimmed);
            if (!found.isEmpty()) {
                resolvedUser = found.getFirst();
            }
        }

        // 4. If user is found in the database, execute permanent deletion
        if (resolvedUser != null) {
            if ("HR_ADMIN".equals(resolvedUser.role())) {
                Integer lastHr = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM users WHERE role = 'HR_ADMIN' AND status = 'ACTIVE' AND user_id <> ?",
                        Integer.class, resolvedUser.userId());
                if (lastHr == null || lastHr == 0) {
                    throw new IllegalArgumentException("The last active HR account cannot be deleted.");
                }
            }
            executePermanentUserDeletion(resolvedUser.userId(), resolvedUser.email());
        }
    }

    @Transactional
    public void deleteUserByHr(long userId, long actorId, String confirmation) {
        deleteUserByHr(String.valueOf(userId), actorId, confirmation);
    }

    private void executePermanentUserDeletion(long userId, String email) {
        // 1. Clear manager assignments on other users if this user was their assigned manager
        try {
            jdbc.update("UPDATE users SET assigned_manager_user_id = NULL WHERE assigned_manager_user_id = ?", userId);
        } catch (BadSqlGrammarException ignored) {}

        // 2. Clear reviewer references on other users if this user was reviewer
        try {
            jdbc.update("UPDATE users SET reviewed_by_hr_user_id = NULL WHERE reviewed_by_hr_user_id = ?", userId);
        } catch (BadSqlGrammarException ignored) {}

        // 3. Clear employee correction requests
        try {
            jdbc.update("DELETE FROM employee_correction_requests WHERE employee_user_id = ?", userId);
            jdbc.update("UPDATE employee_correction_requests SET resolved_by_hr_user_id = NULL WHERE resolved_by_hr_user_id = ?", userId);
        } catch (BadSqlGrammarException ignored) {}

        // 4. Delete manager employee assignments and audit logs (handling all FK references)
        try {
            jdbc.update("UPDATE manager_employee_assignments SET revoked_by_hr_user_id = NULL WHERE revoked_by_hr_user_id = ?", userId);
            jdbc.update("DELETE FROM manager_employee_assignments WHERE manager_user_id = ? OR employee_user_id = ? OR assigned_by_hr_user_id = ?", userId, userId, userId);
            jdbc.update("DELETE FROM manager_assignment_audit WHERE manager_user_id = ? OR employee_user_id = ? OR changed_by_hr_user_id = ?", userId, userId, userId);
        } catch (BadSqlGrammarException ignored) {}

        // 5. Delete manager permissions and audit logs (handling all FK references)
        try {
            jdbc.update("UPDATE manager_permissions SET revoked_by_hr_user_id = NULL WHERE revoked_by_hr_user_id = ?", userId);
            jdbc.update("DELETE FROM manager_permissions WHERE manager_user_id = ? OR granted_by_hr_user_id = ?", userId, userId);
            jdbc.update("DELETE FROM manager_permission_audit WHERE manager_user_id = ? OR changed_by_hr_user_id = ?", userId, userId);
        } catch (BadSqlGrammarException ignored) {}

        // 6. Delete manager access requests (both as requester and clear reviewer)
        try {
            jdbc.update("DELETE FROM manager_access_requests WHERE requesting_user_id = ?", userId);
            jdbc.update("UPDATE manager_access_requests SET reviewed_by_hr_user_id = NULL WHERE reviewed_by_hr_user_id = ?", userId);
        } catch (BadSqlGrammarException ignored) {}

        // 7. Delete authentication sessions, OTPs, and login attempts
        jdbc.update("DELETE FROM auth_sessions WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM auth_otps WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM auth_otp_requests WHERE user_id = ?", userId);
        if (email != null && !email.isBlank()) {
            jdbc.update("DELETE FROM auth_login_attempts WHERE email = ?", email);
        }

        // 8. Delete user record
        int deleted = jdbc.update("DELETE FROM users WHERE user_id = ?", userId);
        if (deleted == 0) {
            throw new IllegalArgumentException("User could not be deleted.");
        }
    }

    @Transactional
    public void activate(long userId, long actorId) {
        ensureHr(actorId);
        var users = jdbc.query("SELECT status FROM users WHERE user_id = ?", (rs, row) -> rs.getString(1), userId);
        if (users.isEmpty()) throw new IllegalArgumentException("User not found.");
        if ("PENDING_APPROVAL".equals(users.getFirst())) {
            approveEmployee(userId, actorId);
            return;
        }
        jdbc.update("UPDATE users SET status = 'ACTIVE', updated_at = UTC_TIMESTAMP() WHERE user_id = ?", userId);
    }

    public List<ManagerAccessService.AccessRequest> requests() {
        try {
            return jdbc.query("""
                    SELECT r.request_id, r.status, r.submitted_at, r.reviewed_at, r.review_reason,
                           u.user_id, u.name, u.email, u.employee_id,
                           hr.user_id, hr.name,
                           u.job_role, u.age, u.gender, u.resume_file_name, u.mobile_number
                    FROM manager_access_requests r
                    LEFT JOIN users u ON u.user_id = r.requesting_user_id
                    LEFT JOIN users hr ON hr.user_id = r.reviewed_by_hr_user_id
                    ORDER BY r.submitted_at DESC
                    """,
                    (rs, row) -> ManagerAccessService.mapAccessRequest(rs));
        } catch (BadSqlGrammarException ex) {
            return jdbc.query("""
                    SELECT r.request_id, r.status, r.submitted_at, r.reviewed_at, r.review_reason,
                           u.user_id, u.name, u.email, u.employee_id,
                           hr.user_id, hr.name
                    FROM manager_access_requests r
                    LEFT JOIN users u ON u.user_id = r.requesting_user_id
                    LEFT JOIN users hr ON hr.user_id = r.reviewed_by_hr_user_id
                    ORDER BY r.submitted_at DESC
                    """,
                    (rs, row) -> ManagerAccessService.mapAccessRequest(rs));
        }
    }

    public List<ManagerAccessService.EmployeeView> assignments(long managerId) {
        return jdbc.query("SELECT u.user_id, u.name, u.email, u.employee_id, u.status FROM users u JOIN manager_employee_assignments a ON a.employee_user_id = u.user_id WHERE a.manager_user_id = ? AND a.revoked_at IS NULL",
                (rs, row) -> new ManagerAccessService.EmployeeView(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)), managerId);
    }

    private void ensureHr(long actorId) {
        if (!isHr(actorId)) throw new org.springframework.security.access.AccessDeniedException("HR authorization required.");
    }

    private boolean isHr(long userId) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE user_id = ? AND role = 'HR_ADMIN' AND status = 'ACTIVE'", Integer.class, userId);
        return count != null && count > 0;
    }

    private void ensureApprovedManager(long userId) {
        if (!managerAccessService.isApprovedManager(userId)) throw new IllegalArgumentException("Manager access is not approved.");
    }

    static boolean isMissingColumnError(BadSqlGrammarException ex, String columnName) {
        if (ex == null) {
            return false;
        }
        java.sql.SQLException sqlEx = ex.getSQLException();
        if (sqlEx != null) {
            if (sqlEx.getErrorCode() == 1054 || "42S22".equalsIgnoreCase(sqlEx.getSQLState())) {
                String sqlMsg = sqlEx.getMessage();
                return sqlMsg == null || sqlMsg.toLowerCase().contains(columnName.toLowerCase());
            }
        }
        String msg = ex.getMessage();
        return msg != null && msg.toLowerCase().contains("column") && msg.toLowerCase().contains(columnName.toLowerCase());
    }

    static boolean isMissingTableError(BadSqlGrammarException ex, String tableName) {
        if (ex == null) {
            return false;
        }
        java.sql.SQLException sqlEx = ex.getSQLException();
        if (sqlEx != null) {
            if (sqlEx.getErrorCode() == 1146 || "42S02".equalsIgnoreCase(sqlEx.getSQLState())) {
                String sqlMsg = sqlEx.getMessage();
                return sqlMsg == null || sqlMsg.toLowerCase().contains(tableName.toLowerCase());
            }
        }
        String msg = ex.getMessage();
        return msg != null && (msg.toLowerCase().contains("table") || msg.toLowerCase().contains("not found"))
                && msg.toLowerCase().contains(tableName.toLowerCase());
    }

    public record UserView(
            long id, String name, String email, String role, String status, String employeeId,
            String firstName, String lastName, String jobRole, Integer age, String gender, String resumeFileName,
            String mobileNumber) {
        public UserView(long id, String name, String email, String role, String status, String employeeId,
                String firstName, String lastName, String jobRole, Integer age, String gender, String resumeFileName) {
            this(id, name, email, role, status, employeeId, firstName, lastName, jobRole, age, gender, resumeFileName, null);
        }

        public UserView(long id, String name, String email, String role, String status, String employeeId) {
            this(id, name, email, role, status, employeeId, null, null, null, null, null, null, null);
        }
    }
    public record ManagerSummaryView(
            long id, String name, String email, String role, String status, String employeeId,
            int assignedCount, List<String> permissions,
            String firstName, String lastName, String jobRole, Integer age, String gender, String resumeFileName,
            String mobileNumber) {
        public ManagerSummaryView(long id, String name, String email, String role, String status, String employeeId,
                int assignedCount, List<String> permissions,
                String firstName, String lastName, String jobRole, Integer age, String gender, String resumeFileName) {
            this(id, name, email, role, status, employeeId, assignedCount, permissions, firstName, lastName, jobRole, age, gender, resumeFileName, null);
        }

        public ManagerSummaryView(long id, String name, String email, String role, String status, String employeeId,
                int assignedCount, List<String> permissions) {
            this(id, name, email, role, status, employeeId, assignedCount, permissions, null, null, null, null, null, null, null);
        }
    }
    public record RegistrationView(
            long id, String name, String email, String role, String status, Instant createdAt, Instant emailVerifiedAt,
            Long reviewedByHrUserId, String reviewerName, Instant reviewedAt, String reviewReason,
            Long assignedManagerUserId, String assignedManagerName, boolean needsHrReview,
            String firstName, String lastName, String jobRole, Integer age, String gender, String resumeFileName,
            String mobileNumber) {
        public RegistrationView(long id, String name, String email, String role, String status, Instant createdAt, Instant emailVerifiedAt,
                Long reviewedByHrUserId, String reviewerName, Instant reviewedAt, String reviewReason,
                Long assignedManagerUserId, String assignedManagerName, boolean needsHrReview,
                String firstName, String lastName, String jobRole, Integer age, String gender, String resumeFileName) {
            this(id, name, email, role, status, createdAt, emailVerifiedAt, reviewedByHrUserId, reviewerName, reviewedAt,
                    reviewReason, assignedManagerUserId, assignedManagerName, needsHrReview, firstName, lastName,
                    jobRole, age, gender, resumeFileName, null);
        }

        public RegistrationView(long id, String name, String email, String role, String status, Instant createdAt, Instant emailVerifiedAt,
                Long reviewedByHrUserId, String reviewerName, Instant reviewedAt, String reviewReason,
                Long assignedManagerUserId, String assignedManagerName, boolean needsHrReview) {
            this(id, name, email, role, status, createdAt, emailVerifiedAt, reviewedByHrUserId, reviewerName, reviewedAt,
                    reviewReason, assignedManagerUserId, assignedManagerName, needsHrReview, null, null, null, null, null, null, null);
        }
    }
    public record PersonalDetailsView(
            long userId, String employeeId, String name, String email, String gender, LocalDate dateOfBirth,
            Integer age, String residentialAddress, String mobileNumber, String role, String status,
            String firstName, String lastName, String jobRole, String resumeFileName) {
        public PersonalDetailsView(long userId, String employeeId, String name, String email, String gender, LocalDate dateOfBirth,
                Integer age, String residentialAddress, String mobileNumber, String role, String status) {
            this(userId, employeeId, name, email, gender, dateOfBirth, age, residentialAddress, mobileNumber, role, status, null, null, null, null);
        }
    }
    public record CorrectionRequestView(long requestId, long employeeUserId, String employeeName, String employeeEmail, String requestedChanges, String status, Instant createdAt, Long resolvedByHrUserId, String resolverName, Instant resolvedAt, String resolutionNote) {}
    public record ResumeUploadView(String resumeFileName, String resumeContentType, Long resumeFileSize, boolean hasResume) {}
}
