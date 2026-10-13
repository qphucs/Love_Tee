package com.lovetee.common.apidoc;

import com.lovetee.security.ApiAccessRules;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.parameters.Parameter;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import io.swagger.v3.oas.models.tags.Tag;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * OpenAPI spec of the admin page "Tài liệu API", served only at /api/v1/admin/api-docs (role ADMIN, see
 * application.yml). Texts come from the annotations of the controllers; this adds what code can compute:
 * x-roles of each operation (from ApiAccessRules, the rules SecurityConfig applies), x-version, x-flag (@ApiFlag),
 * the 19 groups with their area, and the conventions (Markdown) with the access rules table generated from the code.
 */
@Configuration
public class OpenApiConfig {

    public static final String BEARER = "bearerAuth";

    /** Default texts of the common query parameters (an explicit @Parameter description wins). */
    private static final Map<String, String> PARAMETER_TEXTS = Map.of(
            "page", "Trang, bắt đầu từ 0",
            "size", "Số dòng mỗi trang (v2: 1–100)",
            "pageSize", "Số dòng mỗi trang",
            "sort", "Sắp xếp: trường,asc hoặc trường,desc",
            "keyword", "Từ khoá tìm kiếm",
            "storeId", "Cửa hàng / kho (admin chọn; nhân viên luôn là cửa hàng của mình)",
            "fromDate", "Từ ngày (yyyy-MM-dd)",
            "toDate", "Đến ngày (yyyy-MM-dd)");

    @Bean
    public OpenAPI loveteeOpenApi() {
        return new OpenAPI()
                .info(new Info().title("LoveTee API").version("v1 + v2").description(conventions()))
                .servers(List.of(new Server().url("http://localhost:8080").description("Backend (dev)")))
                .components(new Components().addSecuritySchemes(BEARER, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")
                        .description("Authorization: Bearer <accessToken> (lấy từ POST /api/v2/auth/login)")))
                .tags(groupTags())
                .extensions(new LinkedHashMap<>(Map.of("x-areas", ApiDocGroups.AREAS.stream()
                        .map(area -> Map.of("id", area.id(), "name", area.name())).toList())));
    }

    /** The 19 groups in display order with their area (one entry each: the @Tag of the controllers repeat them). */
    static List<Tag> groupTags() {
        return IntStream.range(0, ApiDocGroups.GROUPS.size()).mapToObj(i -> {
            ApiDocGroups.Group group = ApiDocGroups.GROUPS.get(i);
            return new Tag().name(group.name()).description(group.description())
                    .extensions(new LinkedHashMap<>(Map.of("x-area", group.area(), "x-order", i)));
        }).toList();
    }

    /** x-roles and x-version of every operation, and the bearer requirement where a sign-in is needed. */
    @Bean
    public OpenApiCustomizer accessRolesCustomizer() {
        return openApi -> {
            openApi.setTags(groupTags());
            if (openApi.getPaths() == null) {
                return;
            }
            openApi.getPaths().forEach((path, item) -> item.readOperationsMap().forEach((method, operation) -> {
                ApiAccessRules.Access access = ApiAccessRules.accessOf(method.name(), path);
                operation.addExtension("x-roles", access.docRoles());
                operation.addExtension("x-version", path.startsWith("/api/v2/") ? "v2" : "v1");
                if (access != ApiAccessRules.Access.PUBLIC) {
                    operation.setSecurity(List.of(new SecurityRequirement().addList(BEARER)));
                }
            }));
        };
    }

    /** x-flag from @ApiFlag, default descriptions of the common parameters. */
    @Bean
    public OperationCustomizer flagAndParameterCustomizer() {
        return (operation, handlerMethod) -> {
            ApiFlag flag = handlerMethod.getMethodAnnotation(ApiFlag.class);
            if (flag != null) {
                operation.addExtension("x-flag", flag.value());
            }
            describeParameters(operation);
            return operation;
        };
    }

    private static void describeParameters(Operation operation) {
        if (operation.getParameters() == null) {
            return;
        }
        for (Parameter parameter : operation.getParameters()) {
            if (parameter.getDescription() == null && PARAMETER_TEXTS.containsKey(parameter.getName())) {
                parameter.setDescription(PARAMETER_TEXTS.get(parameter.getName()));
            }
        }
    }

    /** api-docs/conventions.md with {{ACCESS_RULES}} replaced by the rules of ApiAccessRules. */
    static String conventions() {
        try {
            String text = new ClassPathResource("api-docs/conventions.md").getContentAsString(StandardCharsets.UTF_8);
            return text.replace("{{ACCESS_RULES}}", accessRulesTable());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    static String accessRulesTable() {
        Map<ApiAccessRules.Access, String> labels = Map.of(
                ApiAccessRules.Access.PUBLIC, "Công khai",
                ApiAccessRules.Access.AUTHENTICATED, "Mọi tài khoản đã đăng nhập",
                ApiAccessRules.Access.CUSTOMER, "Khách hàng",
                ApiAccessRules.Access.STORE_TEAM, "Nhân viên và admin",
                ApiAccessRules.Access.ADMIN, "Admin");
        StringBuilder table = new StringBuilder("| Phương thức | Đường dẫn | Ai được gọi |\n|---|---|---|\n");
        for (ApiAccessRules.Rule rule : ApiAccessRules.RULES) {
            table.append("| ").append(rule.method() == null ? "Mọi" : rule.method().name()).append(" | ")
                    .append(rule.patterns().stream().map(p -> "`" + p + "`").collect(Collectors.joining(", ")))
                    .append(" | ").append(labels.get(rule.access())).append(" |\n");
        }
        table.append("| Mọi | các đường dẫn khác | ").append(labels.get(ApiAccessRules.OTHERWISE)).append(" |\n");
        return table.toString();
    }
}
