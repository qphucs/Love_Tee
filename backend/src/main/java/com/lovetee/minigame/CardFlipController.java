package com.lovetee.minigame;

import com.lovetee.common.apidoc.ApiDocGroups;
import com.lovetee.common.util.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@Tag(name = ApiDocGroups.WALLET, description = ApiDocGroups.WALLET_DESC)
@RestController
@RequestMapping("/api/v2/me/minigame")
@RequiredArgsConstructor
public class CardFlipController {
    private final CardFlipService game;
    private final SecurityUtils security;

    public record PlayRequest(@NotNull @Min(0) @Max(5) Integer cardIndex) {}

    @Operation(summary = "Trạng thái gắp gấu",
            description = "Số lượt còn hôm nay (3 lượt/ngày theo giờ Việt Nam), kết quả hôm nay, 9 lượt gần nhất và bảng giải.")
    @GetMapping
    public CardFlipService.State state() {
        return game.state(security.getCurrentCustomerId().intValue());
    }

    @Operation(summary = "Gắp gấu",
            description = "cardIndex là vị trí càng gắp 0-5 (chỉ để hiển thị). Mỗi khách 3 lượt miễn phí mỗi ngày (giờ Việt Nam), hết lượt trả 409. "
                    + "Máy chủ chọn giải: trượt, voucher giảm tiền (đơn từ 200.000đ) hoặc voucher quà tặng (1 quà kèm đơn tiếp theo). "
                    + "Voucher riêng dùng 1 lần, hạn 7 ngày, lưu vào kho voucher.")
    @PostMapping("/plays")
    public CardFlipService.Result play(@Valid @RequestBody PlayRequest request) {
        return game.play(security.getCurrentCustomerId().intValue(), request.cardIndex());
    }
}
