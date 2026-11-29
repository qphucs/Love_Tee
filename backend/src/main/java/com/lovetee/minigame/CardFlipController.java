package com.lovetee.minigame;

import com.lovetee.common.util.SecurityUtils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v2/me/minigame")
@RequiredArgsConstructor
public class CardFlipController {
    private final CardFlipService game;
    private final SecurityUtils security;

    public record PlayRequest(@NotNull @Min(0) @Max(5) Integer cardIndex) {}

    @GetMapping
    public CardFlipService.State state() {
        return game.state(security.getCurrentCustomerId().intValue());
    }

    @PostMapping("/plays")
    public CardFlipService.Result play(@Valid @RequestBody PlayRequest request) {
        return game.play(security.getCurrentCustomerId().intValue(), request.cardIndex());
    }
}
