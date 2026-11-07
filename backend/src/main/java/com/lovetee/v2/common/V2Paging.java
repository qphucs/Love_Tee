package com.lovetee.v2.common;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.FieldErrorResponse;
import com.lovetee.common.util.Paging;

import java.util.ArrayList;
import java.util.List;

/** page and size of an API v2 list: checked (400) instead of silently corrected like v1. */
public record V2Paging(int page, int size) {

    public static V2Paging of(int page, int size) {
        List<FieldErrorResponse> errors = new ArrayList<>();
        if (page < 0) {
            errors.add(new FieldErrorResponse("page", "page bắt đầu từ 0"));
        }
        if (size < 1 || size > Paging.MAX_SIZE) {
            errors.add(new FieldErrorResponse("size", "size phải từ 1 đến " + Paging.MAX_SIZE));
        }
        if (!errors.isEmpty()) {
            throw new BadRequestException(errors.get(0).message(), errors);
        }
        return new V2Paging(page, size);
    }
}
