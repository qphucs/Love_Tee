package com.lovetee.common.storage;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.response.ApiResponse;
import com.lovetee.custom.service.ImageFileInspector;
import com.lovetee.custom.service.ImageFileInspector.InspectedImage;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import com.lovetee.common.apidoc.ApiDocGroups;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Image upload of the admin catalogue (categories, products). Same checks and storage as the custom request images:
 * JPG / PNG / WEBP detected from the content, at most MAX_MB, at least MIN_PX × MIN_PX; the file name is generated.
 * Returns the public path (/uploads/{folder}/yyyy/MM/uuid.ext) to save on the category or product image.
 */
@Tag(name = ApiDocGroups.ADMIN_MISC, description = ApiDocGroups.ADMIN_MISC_DESC)
@RestController
@RequestMapping("/api/v1/admin/uploads")
@RequiredArgsConstructor
public class AdminUploadController {

    static final int MAX_MB = 5;
    static final int MIN_PX = 200;
    private static final Set<String> FOLDERS = Set.of("categories", "products");

    private final StorageService storageService;

    @Operation(summary = "Tải ảnh lên",
            description = "multipart: file (ảnh thật, kiểm tra nội dung) + folder (categories | products). Trả đường dẫn /uploads/... để lưu vào image_url.")
    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<Map<String, String>> uploadImage(@RequestParam("file") MultipartFile file,
                                                        @RequestParam(defaultValue = "products") String folder) throws IOException {
        if (!FOLDERS.contains(folder)) {
            throw new BadRequestException("Thư mục ảnh không hợp lệ");
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ảnh");
        }
        InspectedImage image;
        try {
            image = ImageFileInspector.inspectDesignImage(file.getOriginalFilename(), file.getContentType(), file.getBytes(),
                    MAX_MB * 1024L * 1024L, MIN_PX);
        } catch (ImageFileInspector.InvalidImageException e) {
            throw new BadRequestException(e.getMessage());
        }
        String url = storageService.store(image.content(), folder, image.format().getExtension());
        return new ApiResponse<>(true, "Đã tải ảnh lên", Map.of("url", url));
    }
}
