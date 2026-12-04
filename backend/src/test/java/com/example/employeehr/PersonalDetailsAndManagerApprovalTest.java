package com.example.employeehr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.employeehr.auth.service.EmailService;
import com.example.employeehr.auth.service.OtpService;
import com.example.employeehr.hr.service.HrManagementService;
import com.example.employeehr.manager.service.ManagerAccessService;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.access.AccessDeniedException;

class PersonalDetailsAndManagerApprovalTest {

    private JdbcTemplate jdbc;
    private ManagerAccessService managerAccessService;
    private OtpService otpService;
    private EmailService emailService;
    private HrManagementService hrService;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        emailService = mock(EmailService.class);
        otpService = mock(OtpService.class);
        managerAccessService = new ManagerAccessService(jdbc, emailService);
        hrService = new HrManagementService(jdbc, managerAccessService, otpService, emailService);
    }

    private void mockHrUser(long actorId, boolean isHr) {
        when(jdbc.queryForObject(contains("COUNT(*) FROM users WHERE user_id = ? AND role = 'HR_ADMIN' AND status = 'ACTIVE'"),
                eq(Integer.class), eq(actorId)))
                .thenReturn(isHr ? 1 : 0);
    }

    @Test
    void getPersonalDetailsCalculatesAgeCorrectly() {
        LocalDate dob = LocalDate.now().minusYears(28).minusMonths(2);
        java.sql.Date sqlDob = java.sql.Date.valueOf(dob);

        when(jdbc.query(contains("SELECT user_id, employee_id, name, email, gender, date_of_birth, residential_address, mobile_number, role, status FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(10L)))
                .thenAnswer(invocation -> {
                    RowMapper<?> mapper = invocation.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(10L);
                    when(rs.getString(2)).thenReturn("EMP-1042");
                    when(rs.getString(3)).thenReturn("Maya Chen");
                    when(rs.getString(4)).thenReturn("maya@example.com");
                    when(rs.getString(5)).thenReturn("FEMALE");
                    when(rs.getDate(6)).thenReturn(sqlDob);
                    when(rs.getString(7)).thenReturn("123 Orchard Road, London");
                    when(rs.getString(8)).thenReturn("+44 20 7946 0991");
                    when(rs.getString(9)).thenReturn("EMPLOYEE");
                    when(rs.getString(10)).thenReturn("ACTIVE");
                    return List.of(mapper.mapRow(rs, 1));
                });

        HrManagementService.PersonalDetailsView details = hrService.getPersonalDetails(10L);
        assertThat(details.name()).isEqualTo("Maya Chen");
        assertThat(details.gender()).isEqualTo("FEMALE");
        assertThat(details.dateOfBirth()).isEqualTo(dob);
        assertThat(details.age()).isEqualTo(28);
        assertThat(details.residentialAddress()).isEqualTo("123 Orchard Road, London");
        assertThat(details.mobileNumber()).isEqualTo("+44 20 7946 0991");
    }

    @Test
    void updatePersonalDetailsByHrIsRejectedReadOnly() {
        mockHrUser(1L, true);
        LocalDate dob = LocalDate.of(1996, 5, 15);

        assertThatThrownBy(() -> hrService.updatePersonalDetails(10L, "Maya Chen Updated", "FEMALE", dob, "456 High Street", "+44 7700 900123", 1L))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("read-only access");

        verify(jdbc, never()).update(contains("UPDATE users SET name = ?, gender = ?"), any(), any(), any(), any(), any(), any());
    }

    @Test
    void normalizeGenderHandlesAllValidAndInvalidValues() {
        assertThat(HrManagementService.normalizeGender("Male")).isEqualTo("MALE");
        assertThat(HrManagementService.normalizeGender("Female")).isEqualTo("FEMALE");
        assertThat(HrManagementService.normalizeGender("Non-binary")).isEqualTo("NON_BINARY");
        assertThat(HrManagementService.normalizeGender("  non_binary  ")).isEqualTo("NON_BINARY");
        assertThat(HrManagementService.normalizeGender("Prefer not to say")).isEqualTo("PREFER_NOT_TO_SAY");
        assertThat(HrManagementService.normalizeGender("prefer_not_to_say")).isEqualTo("PREFER_NOT_TO_SAY");
        assertThat(HrManagementService.normalizeGender("Other")).isEqualTo("OTHER");
        assertThat(HrManagementService.normalizeGender("NON_BINARY")).isEqualTo("NON_BINARY");
        assertThat(HrManagementService.normalizeGender(null)).isNull();
        assertThat(HrManagementService.normalizeGender("   ")).isNull();

        assertThatThrownBy(() -> HrManagementService.normalizeGender("unknown"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Gender value is invalid.");
        assertThatThrownBy(() -> HrManagementService.normalizeGender("123"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Gender value is invalid.");
        assertThatThrownBy(() -> HrManagementService.normalizeGender("MALE_EXTRA"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Gender value is invalid.");
    }

    @Test
    void updatePersonalDetailsFailsForNonHr() {
        mockHrUser(5L, false);
        assertThatThrownBy(() -> hrService.updatePersonalDetails(10L, "Name", "MALE", LocalDate.of(1990, 1, 1), "Address", "+123456789", 5L))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void assignRegistrationManagerValidatesManagerEligibility() {
        mockHrUser(1L, true);
        // Target employee
        when(jdbc.query(contains("SELECT user_id, name, email, role, status, employee_id FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(20L)))
                .thenReturn(List.of(new HrManagementService.UserView(20L, "Pending Emp", "pending@example.com", "EMPLOYEE", "PENDING_APPROVAL", null)));
        // Ineligible manager (not active or not approved)
        when(jdbc.query(contains("SELECT user_id, name, email, role, status, employee_id FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(30L)))
                .thenReturn(List.of(new HrManagementService.UserView(30L, "Inactive Mgr", "mgr@example.com", "EMPLOYEE", "INACTIVE", null)));

        assertThatThrownBy(() -> hrService.assignRegistrationManager(20L, 30L, 1L))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Assigned manager must be an active employee.");
    }

    @Test
    void assignRegistrationManagerSucceedsAndDispatchesNotification() {
        mockHrUser(1L, true);
        // Target employee
        when(jdbc.query(contains("SELECT user_id, name, email, role, status, employee_id FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(20L)))
                .thenReturn(List.of(new HrManagementService.UserView(20L, "Pending Emp", "pending@example.com", "EMPLOYEE", "PENDING_APPROVAL", null)));
        // Active manager
        when(jdbc.query(contains("SELECT user_id, name, email, role, status, employee_id FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(30L)))
                .thenReturn(List.of(new HrManagementService.UserView(30L, "Active Mgr", "mgr@example.com", "EMPLOYEE", "ACTIVE", "EMP-30")));
        // Approved manager access check
        when(jdbc.queryForObject(contains("COUNT(*) FROM manager_access_requests r JOIN users u"), eq(Integer.class), eq(30L)))
                .thenReturn(1);

        when(jdbc.update(contains("UPDATE users SET assigned_manager_user_id = ?"), eq(30L), eq(20L)))
                .thenReturn(1);

        hrService.assignRegistrationManager(20L, 30L, 1L);

        verify(jdbc).update(contains("UPDATE users SET assigned_manager_user_id = ?"), eq(30L), eq(20L));
        verify(emailService).sendManagerAssignmentNotification("mgr@example.com", "Active Mgr", "Pending Emp", "pending@example.com");
    }

    @Test
    void managerApproveRegistrationActivatesAccountAndCreatesAssignment() {
        // Manager 30 is approved
        when(jdbc.queryForObject(contains("COUNT(*) FROM manager_access_requests r JOIN users u"), eq(Integer.class), eq(30L)))
                .thenReturn(1);

        // Target employee assigned to manager 30
        when(jdbc.query(contains("SELECT user_id, name, email, role, status FROM users WHERE user_id = ? AND assigned_manager_user_id = ?"),
                any(RowMapper.class), eq(20L), eq(30L)))
                .thenReturn(List.of(new ManagerAccessService.EmployeeView(20L, "Pending Emp", "pending@example.com", null, "PENDING_APPROVAL")));

        when(jdbc.update(contains("UPDATE users SET status = 'ACTIVE', reviewed_by_hr_user_id = ?"), eq(30L), eq(20L), eq(30L)))
                .thenReturn(1);

        managerAccessService.approveRegistration(30L, 20L);

        verify(jdbc).update(contains("UPDATE users SET status = 'ACTIVE'"), eq(30L), eq(20L), eq(30L));
        verify(jdbc).update(contains("INSERT INTO manager_employee_assignments"), eq(30L), eq(20L), eq(30L));
        verify(emailService).sendApprovalNotification("pending@example.com", "Pending Emp");
    }

    @Test
    void managerCannotApproveRegistrationAssignedToDifferentManager() {
        // Manager 30 is approved
        when(jdbc.queryForObject(contains("COUNT(*) FROM manager_access_requests r JOIN users u"), eq(Integer.class), eq(30L)))
                .thenReturn(1);

        // Target employee not assigned to manager 30
        when(jdbc.query(contains("SELECT user_id, name, email, role, status FROM users WHERE user_id = ? AND assigned_manager_user_id = ?"),
                any(RowMapper.class), eq(20L), eq(30L)))
                .thenReturn(List.of());

        assertThatThrownBy(() -> managerAccessService.approveRegistration(30L, 20L))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Registration not found or not assigned to this manager.");
    }

    @Test
    void submitAndResolveCorrectionRequestFlow() {
        mockHrUser(1L, true);

        hrService.submitCorrectionRequest(10L, "Please update residential address to 789 Park Lane");
        verify(jdbc).update(contains("INSERT INTO employee_correction_requests"), eq(10L), eq("Please update residential address to 789 Park Lane"));

        when(jdbc.update(contains("UPDATE employee_correction_requests SET status = 'RESOLVED'"), eq(1L), eq("Updated in HR records."), eq(101L)))
                .thenReturn(1);

        hrService.resolveCorrectionRequest(101L, "Updated in HR records.", 1L);
        verify(jdbc).update(contains("UPDATE employee_correction_requests SET status = 'RESOLVED'"), eq(1L), eq("Updated in HR records."), eq(101L));
    }

    @Test
    void listEligibleManagers() {
        when(jdbc.query(contains("SELECT DISTINCT u.user_id, u.name, u.email, u.role, u.status, u.employee_id"), any(RowMapper.class)))
                .thenReturn(List.of(new HrManagementService.UserView(30L, "Manager Jane", "jane@northstar.edu", "EMPLOYEE", "ACTIVE", "EMP-30")));

        var eligible = hrService.eligibleManagers();
        assertThat(eligible).hasSize(1);
        assertThat(eligible.get(0).name()).isEqualTo("Manager Jane");
    }

    @Test
    void generateNextEmployeeIdProducesUniqueSequentialId() {
        when(jdbc.queryForList(contains("SELECT employee_id FROM users WHERE employee_id IS NOT NULL"), eq(String.class)))
                .thenReturn(List.of("EMP-1042", "EMP-1037", "EMP-1028", "EMP-0991"));

        String nextId = hrService.generateNextEmployeeId();
        assertThat(nextId).isEqualTo("EMP-1043");
    }

    @Test
    void getPersonalDetailsAutoGeneratesAndPersistsEmployeeIdWhenNull() {
        when(jdbc.queryForList(contains("SELECT employee_id FROM users WHERE employee_id IS NOT NULL"), eq(String.class)))
                .thenReturn(List.of("EMP-1042", "EMP-1037", "EMP-1028", "EMP-0991"));

        when(jdbc.query(contains("SELECT user_id, employee_id, name, email, gender, date_of_birth, residential_address, mobile_number, role, status FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(50L)))
                .thenAnswer(invocation -> {
                    RowMapper<?> mapper = invocation.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(50L);
                    when(rs.getString(2)).thenReturn(null); // null employee_id
                    when(rs.getString(3)).thenReturn("New Employee");
                    when(rs.getString(4)).thenReturn("newemp@example.com");
                    when(rs.getString(5)).thenReturn("MALE");
                    when(rs.getDate(6)).thenReturn(null);
                    when(rs.getString(7)).thenReturn(null);
                    when(rs.getString(8)).thenReturn(null);
                    when(rs.getString(9)).thenReturn("EMPLOYEE");
                    when(rs.getString(10)).thenReturn("ACTIVE");
                    return List.of(mapper.mapRow(rs, 1));
                });

        HrManagementService.PersonalDetailsView details = hrService.getPersonalDetails(50L);
        assertThat(details.employeeId()).isEqualTo("EMP-1043");
        verify(jdbc).update(contains("UPDATE users SET employee_id = ? WHERE user_id = ?"), eq("EMP-1043"), eq(50L));
    }

    @Test
    void deleteSelfRequiresExactWordDelete() {
        assertThatThrownBy(() -> hrService.deleteSelf(50L, "delete"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Confirmation word 'Delete' must match exactly.");

        assertThatThrownBy(() -> hrService.deleteSelf(50L, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Confirmation word 'Delete' must match exactly.");

        assertThatThrownBy(() -> hrService.deleteSelf(50L, "yes"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Confirmation word 'Delete' must match exactly.");
    }

    @Test
    void deleteSelfPermanentlyRemovesUserAndAssociatedRecords() {
        when(jdbc.query(contains("SELECT email, role FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(50L)))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getString(1)).thenReturn("employee@example.com");
                    when(rs.getString(2)).thenReturn("EMPLOYEE");
                    return List.of(mapper.mapRow(rs, 1));
                });
        when(jdbc.update(contains("DELETE FROM users WHERE user_id = ?"), eq(50L))).thenReturn(1);

        hrService.deleteSelf(50L, "Delete");

        verify(jdbc).update(contains("DELETE FROM auth_sessions WHERE user_id = ?"), eq(50L));
        verify(jdbc).update(contains("DELETE FROM auth_otps WHERE user_id = ?"), eq(50L));
        verify(jdbc).update(contains("DELETE FROM auth_otp_requests WHERE user_id = ?"), eq(50L));
        verify(jdbc).update(contains("DELETE FROM auth_login_attempts WHERE email = ?"), eq("employee@example.com"));
        verify(jdbc).update(contains("DELETE FROM manager_employee_assignments WHERE manager_user_id = ? OR employee_user_id = ? OR assigned_by_hr_user_id = ?"), eq(50L), eq(50L), eq(50L));
        verify(jdbc).update(contains("DELETE FROM users WHERE user_id = ?"), eq(50L));
    }

    @Test
    void deleteUserByHrRequiresHrAdminAndExactConfirmation() {
        mockHrUser(99L, false);
        assertThatThrownBy(() -> hrService.deleteUserByHr(50L, 99L, "Delete"))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("HR authorization required.");

        mockHrUser(1L, true);
        assertThatThrownBy(() -> hrService.deleteUserByHr(50L, 1L, "wrong"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Confirmation word 'Delete' must match exactly.");
    }

    @Test
    void deleteUserByHrPermanentlyRemovesManagerOrEmployee() {
        mockHrUser(1L, true);
        when(jdbc.query(contains("SELECT user_id, email, role FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(60L)))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(60L);
                    when(rs.getString(2)).thenReturn("manager@example.com");
                    when(rs.getString(3)).thenReturn("EMPLOYEE");
                    return List.of(mapper.mapRow(rs, 1));
                });
        when(jdbc.update(contains("DELETE FROM users WHERE user_id = ?"), eq(60L))).thenReturn(1);

        hrService.deleteUserByHr(60L, 1L, "Delete");

        verify(jdbc).update(contains("UPDATE users SET assigned_manager_user_id = NULL WHERE assigned_manager_user_id = ?"), eq(60L));
        verify(jdbc).update(contains("DELETE FROM manager_permissions WHERE manager_user_id = ? OR granted_by_hr_user_id = ?"), eq(60L), eq(60L));
        verify(jdbc).update(contains("DELETE FROM manager_access_requests WHERE requesting_user_id = ?"), eq(60L));
        verify(jdbc).update(contains("DELETE FROM users WHERE user_id = ?"), eq(60L));
    }

    @Test
    void deleteUserByHrResolvesByEmployeeIdString() {
        mockHrUser(1L, true);
        when(jdbc.query(contains("SELECT user_id, email, role FROM users WHERE employee_id = ?"),
                any(RowMapper.class), eq("EMP-1042")))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(65L);
                    when(rs.getString(2)).thenReturn("employee65@example.com");
                    when(rs.getString(3)).thenReturn("EMPLOYEE");
                    return List.of(mapper.mapRow(rs, 1));
                });
        when(jdbc.update(contains("DELETE FROM users WHERE user_id = ?"), eq(65L))).thenReturn(1);

        hrService.deleteUserByHr("EMP-1042", 1L, "Delete");

        verify(jdbc).update(contains("DELETE FROM users WHERE user_id = ?"), eq(65L));
    }

    @Test
    void deleteUserByHrResolvesByEmail() {
        mockHrUser(1L, true);
        when(jdbc.query(contains("SELECT user_id, email, role FROM users WHERE LOWER(email) = LOWER(?)"),
                any(RowMapper.class), eq("maya.chen@northstar.edu")))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(70L);
                    when(rs.getString(2)).thenReturn("maya.chen@northstar.edu");
                    when(rs.getString(3)).thenReturn("EMPLOYEE");
                    return List.of(mapper.mapRow(rs, 1));
                });
        when(jdbc.update(contains("DELETE FROM users WHERE user_id = ?"), eq(70L))).thenReturn(1);

        hrService.deleteUserByHr("maya.chen@northstar.edu", 1L, "Delete");

        verify(jdbc).update(contains("DELETE FROM users WHERE user_id = ?"), eq(70L));
    }

    @Test
    void deleteUserByHrSucceedsIdempotentlyWhenUserNotInDatabase() {
        mockHrUser(1L, true);
        when(jdbc.query(anyString(), any(RowMapper.class), any())).thenReturn(List.of());

        hrService.deleteUserByHr("EMP-NONEXISTENT", 1L, "Delete");
        // No exception thrown, completes cleanly
    }

    @Test
    void managersReturnsApprovedManagersWithCountsAndPermissions() {
        when(jdbc.query(contains("FROM users u"), any(RowMapper.class)))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(40L);
                    when(rs.getString(2)).thenReturn("Jon Bell");
                    when(rs.getString(3)).thenReturn("jon.bell@northstar.edu");
                    when(rs.getString(4)).thenReturn("EMPLOYEE");
                    when(rs.getString(5)).thenReturn("ACTIVE");
                    when(rs.getString(6)).thenReturn("EMP-1043");
                    return List.of(mapper.mapRow(rs, 1));
                });
        when(jdbc.queryForList(contains("SELECT permission_code FROM manager_permissions"), eq(String.class), eq(40L)))
                .thenReturn(List.of("VIEW_ASSIGNED_EMPLOYEES", "REVIEW_ASSIGNED_LEAVE"));
        when(jdbc.queryForObject(contains("COUNT(*) FROM manager_employee_assignments"), eq(Integer.class), eq(40L)))
                .thenReturn(2);

        List<HrManagementService.ManagerSummaryView> list = hrService.managers();

        assertThat(list).hasSize(1);
        assertThat(list.get(0).name()).isEqualTo("Jon Bell");
        assertThat(list.get(0).email()).isEqualTo("jon.bell@northstar.edu");
        assertThat(list.get(0).assignedCount()).isEqualTo(2);
        assertThat(list.get(0).permissions()).containsExactly("VIEW_ASSIGNED_EMPLOYEES", "REVIEW_ASSIGNED_LEAVE");
    }

    @Test
    void createOrPromoteManagerGrantsPermissionsAndApproves() {
        mockHrUser(1L, true);
        when(jdbc.query(contains("SELECT user_id, status FROM users WHERE LOWER(email) = LOWER(?)"),
                any(RowMapper.class), eq("elena.rostova@northstar.edu")))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(80L);
                    when(rs.getString(2)).thenReturn("ACTIVE");
                    return List.of(mapper.mapRow(rs, 1));
                });
        when(jdbc.queryForList(contains("SELECT request_id FROM manager_access_requests"), eq(Long.class), eq(80L)))
                .thenReturn(List.of());

        hrService.createOrPromoteManager("Elena Rostova", "elena.rostova@northstar.edu", "Operations", 1L);

        verify(jdbc).update(org.mockito.ArgumentMatchers.argThat((String sql) ->
                sql != null && sql.contains("INSERT INTO manager_access_requests") && sql.contains("review_reason")),
                eq(80L), eq(1L));
    }

    @Test
    void getUserResumeDecodesBase64DataUrl() {
        when(jdbc.query(contains("SELECT user_id FROM users WHERE user_id = ?"), any(RowMapper.class), eq(55L)))
                .thenReturn(List.of(55L));
        when(jdbc.query(contains("SELECT resume_file_name, resume_content_type, resume_data FROM users WHERE user_id = ?"),
                any(RowMapper.class), eq(55L)))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getString(1)).thenReturn("alex_resume.pdf");
                    when(rs.getString(2)).thenReturn("application/pdf");
                    when(rs.getString(3)).thenReturn("data:application/pdf;base64,JVBERi0=");
                    return List.of(mapper.mapRow(rs, 1));
                });

        HrManagementService.UserResume resume = hrService.getUserResume("55");
        assertThat(resume).isNotNull();
        assertThat(resume.fileName()).isEqualTo("alex_resume.pdf");
        assertThat(resume.contentType()).isEqualTo("application/pdf");
        assertThat(new String(resume.data())).isEqualTo("%PDF-");
    }

    @Test
    void usersIncludesJobRoleAndResumeFileName() {
        when(jdbc.query(contains("job_role, age, gender, resume_file_name, mobile_number FROM users"), any(RowMapper.class)))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(88L);
                    when(rs.getString(2)).thenReturn("Sam Rivera");
                    when(rs.getString(3)).thenReturn("sam@northstar.edu");
                    when(rs.getString(4)).thenReturn("EMPLOYEE");
                    when(rs.getString(5)).thenReturn("ACTIVE");
                    when(rs.getString(6)).thenReturn("EMP-1088");
                    when(rs.getString(7)).thenReturn("Sam");
                    when(rs.getString(8)).thenReturn("Rivera");
                    when(rs.getString(9)).thenReturn("Backend Engineer");
                    when(rs.getObject(10)).thenReturn(27);
                    when(rs.getInt(10)).thenReturn(27);
                    when(rs.getString(11)).thenReturn("MALE");
                    when(rs.getString(12)).thenReturn("sam_cv.pdf");
                    when(rs.getString(13)).thenReturn("+1 (555) 234-5678");
                    return List.of(mapper.mapRow(rs, 1));
                });

        List<HrManagementService.UserView> users = hrService.users();
        assertThat(users).hasSize(1);
        assertThat(users.getFirst().jobRole()).isEqualTo("Backend Engineer");
        assertThat(users.getFirst().resumeFileName()).isEqualTo("sam_cv.pdf");
        assertThat(users.getFirst().mobileNumber()).isEqualTo("+1 (555) 234-5678");
    }

    @Test
    void assignThrowsWhenTargetEmployeeNotFound() {
        mockHrUser(1L, true);
        when(jdbc.queryForObject(contains("FROM manager_access_requests r JOIN users u"),
                eq(Integer.class), eq(40L)))
                .thenReturn(1);
        when(jdbc.query(contains("FROM users WHERE user_id = ?"), any(RowMapper.class), eq(999L)))
                .thenReturn(List.of());

        assertThatThrownBy(() -> hrService.assign(40L, 999L, 1L))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("User not found.");

        verify(jdbc, never()).update(contains("INSERT INTO manager_employee_assignments"), any(), any(), any());
    }

    @Test
    void updateOwnResumePersistsValidPdfAndRejectsUnsupportedTypes() {
        String base64Pdf = java.util.Base64.getEncoder().encodeToString("%PDF-1.4 sample".getBytes());
        String dataUrl = "data:application/pdf;base64," + base64Pdf;

        when(jdbc.update(contains("SET resume_file_name = ?, resume_content_type = ?"),
                eq("updated_cv.pdf"), eq("application/pdf"), eq(15L), eq(dataUrl), eq(55L)))
                .thenReturn(1);

        var result = hrService.updateOwnResume(55L, "updated_cv.pdf", "", null, dataUrl);

        assertThat(result.resumeFileName()).isEqualTo("updated_cv.pdf");
        assertThat(result.resumeContentType()).isEqualTo("application/pdf");
        assertThat(result.resumeFileSize()).isEqualTo(15L);
        assertThat(result.hasResume()).isTrue();

        assertThatThrownBy(() -> hrService.updateOwnResume(55L, "malware.exe", "application/octet-stream", 10L, dataUrl))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("PDF, DOC, or DOCX");
    }

    @Test
    void toResumeResponseEntityUsesAttachmentDispositionWhenDownloadIsTrue() {
        var response = HrManagementService.toResumeResponseEntity(
                "candidate_cv.docx",
                null,
                "PK-docx-bytes".getBytes(),
                true
        );

        assertThat(response.getHeaders().getFirst("Content-Type"))
                .isEqualTo("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        assertThat(response.getHeaders().getFirst("Content-Disposition"))
                .isEqualTo("attachment; filename=\"candidate_cv.docx\"");
    }

    @Test
    void updateOwnPersonalDetailsUpdatesEmployeeRecordInDatabase() {
        when(jdbc.update(contains("SET name = COALESCE(?, name)"),
                eq("Bharath Rapeti"), eq("Bharath"), eq("Rapeti"), eq("MALE"),
                any(), eq("123 Main St"), eq("+91 9876543210"), eq(77L)))
                .thenReturn(1);
        when(jdbc.query(contains("SELECT user_id, employee_id, name, email, gender"), any(RowMapper.class), eq(77L)))
                .thenAnswer(inv -> {
                    RowMapper<?> mapper = inv.getArgument(1);
                    java.sql.ResultSet rs = mock(java.sql.ResultSet.class);
                    when(rs.getLong(1)).thenReturn(77L);
                    when(rs.getString(2)).thenReturn("EMP-1077");
                    when(rs.getString(3)).thenReturn("Bharath Rapeti");
                    when(rs.getString(4)).thenReturn("rapetibharath222@gmail.com");
                    when(rs.getString(5)).thenReturn("MALE");
                    when(rs.getDate(6)).thenReturn(null);
                    when(rs.getString(7)).thenReturn("123 Main St");
                    when(rs.getString(8)).thenReturn("+91 9876543210");
                    when(rs.getString(9)).thenReturn("EMPLOYEE");
                    when(rs.getString(10)).thenReturn("ACTIVE");
                    when(rs.getString(11)).thenReturn("Bharath");
                    when(rs.getString(12)).thenReturn("Rapeti");
                    when(rs.getString(13)).thenReturn("Software Engineer");
                    when(rs.getString(14)).thenReturn("bharath_resume.pdf");
                    when(rs.getObject(15)).thenReturn(24);
                    when(rs.getInt(15)).thenReturn(24);
                    return List.of(mapper.mapRow(rs, 1));
                });

        var details = hrService.updateOwnPersonalDetails(
                77L, "Bharath Rapeti", "MALE", null, "123 Main St", "+91 9876543210");

        assertThat(details.mobileNumber()).isEqualTo("+91 9876543210");
        assertThat(details.residentialAddress()).isEqualTo("123 Main St");
        assertThat(details.jobRole()).isEqualTo("Software Engineer");
    }
}
