package com.example.employeehr.auth.controller;

import com.example.employeehr.auth.model.AuthUser;
import com.example.employeehr.hr.controller.HrManagementController;
import com.example.employeehr.hr.service.HrManagementService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/employee")
public class EmployeeController {
    private final HrManagementService hrManagementService;

    public EmployeeController(HrManagementService hrManagementService) {
        this.hrManagementService = hrManagementService;
    }

    @GetMapping("/me")
    public EmployeeProfile me(Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        return new EmployeeProfile(user.id(), user.name(), user.email(), user.role(), user.status());
    }

    @GetMapping("/personal-details")
    public HrManagementService.PersonalDetailsView personalDetails(Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        return hrManagementService.getPersonalDetails(user.id());
    }

    @PutMapping("/personal-details")
    public HrManagementService.PersonalDetailsView updatePersonalDetails(
            @Valid @RequestBody UpdateOwnPersonalDetailsRequest request,
            Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        return hrManagementService.updateOwnPersonalDetails(
                user.id(),
                request.name(),
                request.gender(),
                request.dateOfBirth(),
                request.residentialAddress(),
                request.mobileNumber());
    }

    @GetMapping("/resume")
    public ResponseEntity<byte[]> myResume(
            @RequestParam(value = "download", defaultValue = "false") boolean download,
            Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        var resume = hrManagementService.getUserResume(String.valueOf(user.id()));
        if (resume == null || resume.data() == null) {
            return ResponseEntity.notFound().build();
        }
        return HrManagementService.toResumeResponseEntity(resume.fileName(), resume.contentType(), resume.data(), download);
    }

    @RequestMapping(value = "/resume", method = {RequestMethod.POST, RequestMethod.PUT})
    public HrManagementService.ResumeUploadView uploadMyResume(
            @Valid @RequestBody UploadResumeRequest request,
            Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        return hrManagementService.updateOwnResume(
                user.id(),
                request.resumeFileName(),
                request.resumeContentType(),
                request.resumeFileSize(),
                request.resumeData());
    }

    @PostMapping("/correction-requests")
    public HrManagementController.Message submitCorrectionRequest(
            @Valid @RequestBody CorrectionRequestDto request,
            Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        hrManagementService.submitCorrectionRequest(user.id(), request.requestedChanges());
        return new HrManagementController.Message("Correction request submitted to HR.");
    }

    @GetMapping("/correction-requests")
    public List<HrManagementService.CorrectionRequestView> correctionRequests(Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        return hrManagementService.employeeCorrectionRequests(user.id());
    }

    @PostMapping("/account/delete")
    public HrManagementController.Message deleteMyAccount(@RequestBody(required = false) DeleteAccountRequest request, Authentication authentication) {
        AuthUser user = (AuthUser) authentication.getPrincipal();
        String confirmation = request != null ? request.confirmation() : null;
        hrManagementService.deleteSelf(user.id(), confirmation);
        return new HrManagementController.Message("Account deleted successfully.");
    }

    @DeleteMapping("/account")
    public HrManagementController.Message deleteMyAccountViaDelete(@RequestBody(required = false) DeleteAccountRequest request, Authentication authentication) {
        return deleteMyAccount(request, authentication);
    }

    public record DeleteAccountRequest(String confirmation) {}
    public record EmployeeProfile(long id, String name, String email, String role, String status) {}
    public record CorrectionRequestDto(@NotBlank @Size(max = 2000) String requestedChanges) {}
    public record UploadResumeRequest(
            @NotBlank @Size(max = 255) String resumeFileName,
            @Size(max = 100) String resumeContentType,
            Long resumeFileSize,
            @NotBlank String resumeData) {}
    public record UpdateOwnPersonalDetailsRequest(
            @Size(max = 160) String name,
            @Size(max = 32) String gender,
            LocalDate dateOfBirth,
            @Size(max = 500) String residentialAddress,
            @Size(max = 32) String mobileNumber) {}
}
