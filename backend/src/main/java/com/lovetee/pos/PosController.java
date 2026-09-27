package com.lovetee.pos;
import org.springframework.web.bind.annotation.*;
import com.lovetee.common.response.ApiResponse;
@RestController @RequestMapping("/api/v1/pos")
public class PosController {
    @PostMapping("/shifts/open") public ApiResponse<Object> openShift() { return ApiResponse.success(null); }
    @PutMapping("/shifts/{shiftId}/close") public ApiResponse<Object> closeShift(@PathVariable String shiftId) { return ApiResponse.success(null); }
    @PostMapping("/invoices") public ApiResponse<Object> posInvoice() { return ApiResponse.success(null); }
    @GetMapping("/customers/search") public ApiResponse<Object> posSearchCustomer() { return ApiResponse.success(null); }
}
