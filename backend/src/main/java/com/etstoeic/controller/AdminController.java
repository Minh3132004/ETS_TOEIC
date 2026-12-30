package com.etstoeic.controller;

import com.etstoeic.common.ApiResponse;
import com.etstoeic.dto.AdminDtos.*;
import com.etstoeic.dto.AuthDtos.UserDto;
import com.etstoeic.dto.ExamDtos.TestSummaryDto;
import com.etstoeic.entity.Question;
import com.etstoeic.security.UserPrincipal;
import com.etstoeic.service.AdminService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/overview")
    public ApiResponse<AdminOverviewDto> overview() {
        return ApiResponse.ok(adminService.getOverview());
    }

    @GetMapping("/tests")
    public ApiResponse<List<TestSummaryDto>> tests() {
        return ApiResponse.ok(adminService.listAllTests());
    }

    @PutMapping("/tests/{testId}")
    public ApiResponse<TestSummaryDto> updateTest(
            @PathVariable Long testId,
            @RequestBody UpdateTestRequest req
    ) {
        return ApiResponse.ok("Đã cập nhật bộ đề", adminService.updateTest(testId, req));
    }

    @PostMapping(value = "/tests/{testId}/audio", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<TestSummaryDto> uploadAudio(
            @PathVariable Long testId,
            @RequestParam(required = false) Integer partNumber,
            @RequestPart("file") MultipartFile file
    ) {
        return ApiResponse.ok("Đã tải lên âm thanh thành công", adminService.uploadTestAudio(testId, partNumber, file));
    }

    @PutMapping("/questions/{questionId}")
    public ApiResponse<Question> updateQuestion(
            @PathVariable Long questionId,
            @RequestBody UpdateQuestionRequest req
    ) {
        return ApiResponse.ok("Đã cập nhật câu hỏi", adminService.updateQuestion(questionId, req));
    }

    @GetMapping("/users")
    public ApiResponse<List<UserDto>> users() {
        return ApiResponse.ok(adminService.listUsers());
    }

    @PutMapping("/users/{userId}")
    public ApiResponse<UserDto> updateUser(
            @PathVariable Long userId,
            @Valid @RequestBody UpdateUserRequest req,
            @AuthenticationPrincipal UserPrincipal admin
    ) {
        return ApiResponse.ok("Đã cập nhật tài khoản", adminService.updateUser(userId, req, admin.id()));
    }
}
