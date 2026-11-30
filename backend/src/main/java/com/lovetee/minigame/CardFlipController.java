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

    @Operation(summary = "Trạng thái lật thẻ",
            description = "Khách đã lật hôm nay chưa, kết quả hôm nay và 7 lượt gần nhất.")
    @GetMapping
    public CardFlipService.State state() {
        return game.state(security.getCurrentCustomerId().intValue());
    }

    @Operation(summary = "Lật thẻ nhận voucher",
            description = "Mỗi khách 1 lượt miễn phí mỗi ngày (theo giờ Việt Nam). Máy chủ chọn giải, cấp voucher riêng dùng 1 lần, hạn 7 ngày.")
    @PostMapping("/plays")
    public CardFlipService.Result play(@Valid @RequestBody PlayRequest request) {
        return game.play(security.getCurrentCustomerId().intValue(), request.cardIndex());
    }
}
