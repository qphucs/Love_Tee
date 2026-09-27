package com.lovetee.custom;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1")
public class CustomRequestController {
    @PostMapping("/custom-requests") public ApiResponse<Object> createCustom() { return ApiResponse.success(null); }
    @GetMapping("/me/custom-requests") public ApiResponse<Object> getMyCustom() { return ApiResponse.success(null); }
    @GetMapping("/custom-requests/{customRequestId}") public ApiResponse<Object> getCustom(@PathVariable String customRequestId) { return ApiResponse.success(null); }
}
