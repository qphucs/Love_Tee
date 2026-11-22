package com.lovetee.checkout;

import com.lovetee.checkout.dto.MyOrderDtos.MyOrdersView;
import com.lovetee.checkout.dto.MyOrderDtos.ReorderResult;
import com.lovetee.checkout.service.MyOrderService;
import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.common.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import org.springframework.web.bind.annotation.*;

/** "Đơn mua" in "Tài khoản của tôi": tabs with counts, search on the server, "Mua lại". Detail and cancel: /me/invoices. */
@Tag(name = ApiDocGroups.CART, description = ApiDocGroups.CART_DESC)
@RestController
@RequestMapping("/api/v1/me/orders")
@RequiredArgsConstructor
public class MyOrderController {

    private final MyOrderService myOrderService;
    private final SecurityUtils securityUtils;

    @Operation(summary = "Đơn mua theo tab",
            description = "tab: all | pending | processing (đã xác nhận + đang xử lý) | shipping | completed | cancelled (đã huỷ + hoàn tiền); "
                    + "keyword: mã đơn, tên sản phẩm hoặc SKU (không phân biệt hoa thường, có dấu hay không). Trả về số đơn của từng tab "
                    + "theo keyword và một trang thẻ đơn (tối đa 3 dòng đầu, ảnh sản phẩm, phần trả bằng ví, huỷ được / mua lại được).")
    @GetMapping
    public ApiResponse<MyOrdersView> orders(@RequestParam(required = false) String tab,
                                            @RequestParam(required = false) String keyword,
                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                                            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.success(myOrderService.search(securityUtils.getCurrentCustomerId(), tab, keyword, fromDate, toDate, page, size));
    }

    @Operation(summary = "Mua lại đơn hàng",
            description = "Thêm lại các áo / set của đơn vào giỏ (giá hôm nay). Áo custom, sản phẩm ngừng bán hoặc không đủ tồn được bỏ qua kèm lý do. "
                    + "Đơn của người khác → 404.")
    @PostMapping("/{invoiceId}/reorder")
    public ApiResponse<ReorderResult> reorder(@PathVariable Long invoiceId) {
        ReorderResult result = myOrderService.reorder(securityUtils.getCurrentCustomerId(), invoiceId);
        return new ApiResponse<>(true, result.addedLines() > 0 ? "Đã thêm vào giỏ hàng" : "Không thêm được sản phẩm nào", result);
    }
}
