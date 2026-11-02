package com.lovetee.common.apidoc;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lovetee.common.storage.LocalStorageService;
import com.lovetee.config.ClockConfig;
import com.lovetee.config.JacksonConfig;
import com.lovetee.security.SecurityConfig;
import com.lovetee.security.SecurityErrorHandler;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springdoc.core.configuration.SpringDocConfiguration;
import org.springdoc.core.configuration.SpringDocSpecPropertiesConfiguration;
import org.springdoc.core.properties.SpringDocConfigProperties;
import org.springdoc.webmvc.core.configuration.SpringDocWebMvcConfiguration;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.beans.factory.support.BeanDefinitionRegistryPostProcessor;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.util.ClassUtils;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.*;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/**
 * The admin API documentation (/api/v1/admin/api-docs) must stay complete and true:
 * every handler under /api is documented with a Vietnamese summary, one of the groups of ApiDocGroups and x-roles, and x-roles is
 * what SecurityConfig really does. Runs every real controller with the real SecurityConfig; services are mocks.
 * A new endpoint without @Operation (or with a summary that is not Vietnamese) makes this test fail.
 */
@WebMvcTest
@Import({SecurityConfig.class, SecurityErrorHandler.class, OpenApiConfig.class, JacksonConfig.class, ClockConfig.class,
        ApiDocumentationTest.Mocks.class})
@ImportAutoConfiguration({SpringDocConfiguration.class, SpringDocConfigProperties.class,
        SpringDocSpecPropertiesConfiguration.class, SpringDocWebMvcConfiguration.class})
class ApiDocumentationTest {

    private static final String SPEC = "/api/v1/admin/api-docs";
    private static final Pattern VIETNAMESE = Pattern.compile("[À-ỹĐđ]");
    private static final List<String> ACTORS = List.of("anonymous", "customer", "staff", "admin");

    @Autowired
    private MockMvc mvc;

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Autowired
    private ObjectMapper objectMapper;

    private static JsonNode spec;

    /** Mocks for whatever the controllers and SecurityConfig need (services, repositories, SecurityUtils...). */
    @TestConfiguration
    static class Mocks {
        @Bean
        LocalStorageService localStorageService() {
            LocalStorageService storage = Mockito.mock(LocalStorageService.class);
            Mockito.when(storage.getRootLocation()).thenReturn("file:./target/test-uploads/");
            return storage;
        }

        @Bean
        static BeanDefinitionRegistryPostProcessor mockMissingDependencies() {
            return new BeanDefinitionRegistryPostProcessor() {
                private final Set<Class<?>> toMock = new LinkedHashSet<>();

                @Override
                public void postProcessBeanDefinitionRegistry(BeanDefinitionRegistry registry) throws BeansException {
                    Set<String> defined = new HashSet<>();
                    List<Class<?>> classes = new ArrayList<>();
                    for (String name : registry.getBeanDefinitionNames()) {
                        BeanDefinition definition = registry.getBeanDefinition(name);
                        Class<?> type = load(definition.getBeanClassName());
                        if (type != null) {
                            defined.add(type.getName());
                            if (type.getName().startsWith("com.lovetee.")) {
                                classes.add(type);
                            }
                        }
                    }
                    defined.add(LocalStorageService.class.getName());
                    defined.add(com.lovetee.common.storage.StorageService.class.getName()); // implemented by it
                    Set<Class<?>> needed = new LinkedHashSet<>();
                    for (Class<?> type : classes) {
                        for (Constructor<?> constructor : type.getDeclaredConstructors()) {
                            needed.addAll(List.of(constructor.getParameterTypes()));
                        }
                        for (Field field : type.getDeclaredFields()) {
                            if (field.isAnnotationPresent(Autowired.class)) {
                                needed.add(field.getType());
                            }
                        }
                        for (Method method : type.getDeclaredMethods()) {
                            if (method.isAnnotationPresent(Bean.class)) {
                                needed.addAll(List.of(method.getParameterTypes()));
                            }
                        }
                    }
                    for (Class<?> type : needed) {
                        if (type.getName().startsWith("com.lovetee.") && !defined.contains(type.getName())) {
                            toMock.add(type);
                            defined.add(type.getName());
                        }
                    }
                }

                /** ready-made singletons: Spring injects nothing into a mock */
                @Override
                public void postProcessBeanFactory(org.springframework.beans.factory.config.ConfigurableListableBeanFactory factory) {
                    toMock.forEach(type -> factory.registerSingleton("mock." + type.getName(), Mockito.mock(type)));
                }

                private Class<?> load(String name) {
                    try {
                        return name == null ? null : ClassUtils.forName(name, getClass().getClassLoader());
                    } catch (ClassNotFoundException | LinkageError e) {
                        return null;
                    }
                }
            };
        }
    }

    private JsonNode spec() throws Exception {
        if (spec == null) {
            String body = mvc.perform(get(SPEC).with(user("admin").roles("ADMIN")))
                    .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            spec = objectMapper.readTree(body);
        }
        return spec;
    }

    @BeforeAll
    static void reset() {
        spec = null;
    }

    /** "GET /api/v1/x" of every operation in the spec. */
    private static List<String> operations(JsonNode spec) {
        List<String> keys = new ArrayList<>();
        spec.get("paths").fields().forEachRemaining(path -> path.getValue().fieldNames()
                .forEachRemaining(method -> keys.add(method.toUpperCase(Locale.ROOT) + " " + path.getKey())));
        return keys;
    }

    @Test
    void everyHandlerIsDocumentedInVietnameseWithGroupAndRoles() throws Exception {
        Set<String> handlers = new TreeSet<>();
        for (Map.Entry<RequestMappingInfo, HandlerMethod> entry : handlerMapping.getHandlerMethods().entrySet()) {
            if (entry.getValue().getBeanType().getName().startsWith("org.springdoc")) {
                continue; // the spec endpoint itself
            }
            Set<String> patterns = entry.getKey().getPatternValues();
            Set<org.springframework.web.bind.annotation.RequestMethod> methods = entry.getKey().getMethodsCondition().getMethods();
            for (String pattern : patterns) {
                if (!pattern.startsWith("/api/")) {
                    continue;
                }
                assertThat(methods).as("an HTTP method on " + pattern).isNotEmpty();
                // the spec writes {id:\d+} as {id}
                String path = pattern.replaceAll("\\{(\\w+):[^}]+}", "{$1}");
                methods.forEach(method -> handlers.add(method.name() + " " + path));
            }
        }
        JsonNode spec = spec();
        Set<String> documented = new TreeSet<>(operations(spec));
        assertThat(documented).as("operations of the spec = handlers under /api").isEqualTo(handlers);
        assertThat(handlers).hasSizeGreaterThan(200);

        Set<String> groups = new HashSet<>();
        ApiDocGroups.GROUPS.forEach(group -> groups.add(group.name()));
        List<String> problems = new ArrayList<>();
        spec.get("paths").fields().forEachRemaining(path -> path.getValue().fields().forEachRemaining(op -> {
            String key = op.getKey().toUpperCase(Locale.ROOT) + " " + path.getKey();
            JsonNode operation = op.getValue();
            String summary = operation.path("summary").asText("");
            if (summary.isBlank() || !VIETNAMESE.matcher(summary).find()) {
                problems.add(key + ": thiếu @Operation(summary = \"...\") tiếng Việt");
            }
            if (operation.path("tags").size() != 1 || !groups.contains(operation.path("tags").get(0).asText())) {
                problems.add(key + ": phải thuộc đúng một nhóm của ApiDocGroups, đang là " + operation.path("tags"));
            }
            if (operation.path("x-roles").size() == 0) {
                problems.add(key + ": thiếu x-roles");
            }
        }));
        assertThat(problems).as("tài liệu API còn thiếu").isEmpty();
        assertThat(spec.get("tags")).hasSize(ApiDocGroups.GROUPS.size());
        assertThat(spec.path("info").path("description").asText()).contains("Quyền theo đường dẫn").doesNotContain("{{ACCESS_RULES}}");
    }

    /** x-roles of every operation against the real SecurityConfig: allowed actors pass security, the others get 401 / 403. */
    @Test
    void rolesOfTheSpecAreWhatSecurityDoes() throws Exception {
        List<String> mismatches = new ArrayList<>();
        JsonNode spec = spec();
        Iterator<Map.Entry<String, JsonNode>> paths = spec.get("paths").fields();
        while (paths.hasNext()) {
            Map.Entry<String, JsonNode> path = paths.next();
            String url = path.getKey().replaceAll("\\{[^/}]+}", "1");
            Iterator<Map.Entry<String, JsonNode>> ops = path.getValue().fields();
            while (ops.hasNext()) {
                Map.Entry<String, JsonNode> op = ops.next();
                List<String> roles = new ArrayList<>();
                op.getValue().path("x-roles").forEach(role -> roles.add(role.asText()));
                for (String actor : ACTORS) {
                    boolean allowed = roles.contains("public") || (!actor.equals("anonymous") && roles.contains("auth"))
                            || roles.contains(actor);
                    MockHttpServletRequestBuilder call = request(HttpMethod.valueOf(op.getKey().toUpperCase(Locale.ROOT)), url);
                    if (!actor.equals("anonymous")) {
                        call = call.with(user(actor).roles(actor.toUpperCase(Locale.ROOT)));
                    }
                    int status = mvc.perform(call).andReturn().getResponse().getStatus();
                    boolean denied = status == 401 || status == 403;
                    if (allowed == denied) {
                        mismatches.add(op.getKey().toUpperCase(Locale.ROOT) + " " + path.getKey() + " as " + actor
                                + ": x-roles " + roles + " but security answered " + status);
                    }
                }
            }
        }
        assertThat(mismatches).isEmpty();
    }

    /** The admin uses every area: shopping as a customer and the counter; staff never reach the customer APIs. */
    @Test
    void theAdminShopsAndSellsWhileStaffCannotShop() throws Exception {
        for (String shopping : List.of("GET /api/v1/cart", "POST /api/v1/cart/items", "POST /api/v1/invoices",
                "GET /api/v2/cart", "POST /api/v1/couples", "GET /api/v1/me/wallet", "POST /api/v1/me/wallet/topups",
                "POST /api/v1/me/wallet/withdrawals", "GET /api/v1/me/bank-accounts", "GET /api/v1/me/spending",
                "POST /api/v1/custom-inquiries", "GET /api/v1/me/custom-inquiries")) {
            String[] call = shopping.split(" ");
            assertThat(status(call[0], call[1], "STAFF")).as(shopping + " as staff").isEqualTo(403);
            assertThat(status(call[0], call[1], "ADMIN")).as(shopping + " as admin").isNotIn(401, 403);
            assertThat(status(call[0], call[1], "CUSTOMER")).as(shopping + " as customer").isNotIn(401, 403);
        }
        for (String counter : List.of("POST /api/v1/pos/shifts/open", "POST /api/v1/pos/invoices", "GET /api/v1/staff/invoices")) {
            String[] call = counter.split(" ");
            assertThat(status(call[0], call[1], "ADMIN")).as(counter + " as admin").isNotIn(401, 403);
            assertThat(status(call[0], call[1], "STAFF")).as(counter + " as staff").isNotIn(401, 403);
            assertThat(status(call[0], call[1], "CUSTOMER")).as(counter + " as customer").isEqualTo(403);
        }
        assertThat(status("GET", "/api/v1/store-info", null)).isNotIn(401, 403);
        assertThat(status("PUT", "/api/v1/admin/store-settings", "STAFF")).isEqualTo(403);
        // wallet administration is admin only; the payment webhook needs no login (the gateway verifies every call)
        assertThat(status("GET", "/api/v1/admin/wallet/withdrawals", "STAFF")).isEqualTo(403);
        assertThat(status("POST", "/api/v1/payments/webhook/demo", null)).isNotIn(401, 403);
        assertThat(status("GET", "/api/v1/banks", null)).isNotIn(401, 403);
        // custom inquiries: the page options are public, the inquiries are handled by the admin only
        assertThat(status("GET", "/api/v1/custom-inquiries/options", null)).isNotIn(401, 403);
        assertThat(status("POST", "/api/v1/custom-inquiries", null)).isEqualTo(401);
        assertThat(status("GET", "/api/v1/admin/custom-inquiries", "STAFF")).isEqualTo(403);
        assertThat(status("PUT", "/api/v1/admin/custom-inquiries/1/accept", "CUSTOMER")).isEqualTo(403);
    }

    private int status(String method, String url, String role) throws Exception {
        MockHttpServletRequestBuilder call = request(HttpMethod.valueOf(method), url);
        if (role != null) {
            call = call.with(user(role.toLowerCase(Locale.ROOT)).roles(role));
        }
        return mvc.perform(call).andReturn().getResponse().getStatus();
    }

    @Test
    void theSpecIsForTheAdminOnly() throws Exception {
        assertThat(mvc.perform(get(SPEC)).andReturn().getResponse().getStatus()).isEqualTo(401);
        assertThat(mvc.perform(get(SPEC).with(user("c").roles("CUSTOMER"))).andReturn().getResponse().getStatus()).isEqualTo(403);
        assertThat(mvc.perform(get(SPEC).with(user("s").roles("STAFF"))).andReturn().getResponse().getStatus()).isEqualTo(403);
        assertThat(mvc.perform(get(SPEC).with(user("a").roles("ADMIN"))).andReturn().getResponse().getStatus()).isEqualTo(200);
        assertThat(mvc.perform(get("/v3/api-docs").with(user("a").roles("ADMIN"))).andReturn().getResponse().getStatus()).isEqualTo(404);
    }
}
