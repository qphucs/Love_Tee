package com.lovetee.staff.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExcelImportResult {
    private int totalRows;
    private int successCount;
    private int failureCount;

    @Builder.Default
    private List<ExcelImportRowError> errors = new ArrayList<>();
}
