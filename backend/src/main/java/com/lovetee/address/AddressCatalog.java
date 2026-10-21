package com.lovetee.address;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.*;

/**
 * Two-level administrative units of Vietnam in force since 01/07/2025 (34 provinces / cities, 3,321 wards, communes
 * and special zones), read once from resources/address/vn-administrative-units-2025.json. The file comes from the
 * open dataset github.com/thanglequoc/vietnamese-provinces-database (codes of the GSO list danhmuchanhchinh.nso.gov.vn);
 * nothing is fetched from outside at run time. See database/README.md for the version and how to refresh it.
 */
@Component
public class AddressCatalog {

    static final String RESOURCE = "address/vn-administrative-units-2025.json";

    public record Ward(String code, String name, String fullName, String type) {
    }

    public record Province(String code, String name, String fullName, String type, List<Ward> wards) {
    }

    /** Version of the dataset (shown in the API documentation and the README). */
    public record Source(String source, String version, String latestDecree, String generatedAt, String downloadedAt) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record FileContent(String source, String version, String latestDecree, String generatedAt, String downloadedAt,
                       List<Province> provinces) {
    }

    private final List<Province> provinces;
    private final Map<String, Province> byCode;
    private final Map<String, Ward> wardsByCode;
    private final Source source;

    public AddressCatalog(ObjectMapper objectMapper) {
        try (InputStream input = new ClassPathResource(RESOURCE).getInputStream()) {
            FileContent content = objectMapper.readValue(input, FileContent.class);
            this.provinces = List.copyOf(content.provinces());
            this.source = new Source(content.source(), content.version(), content.latestDecree(), content.generatedAt(),
                    content.downloadedAt());
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + RESOURCE, e);
        }
        Map<String, Province> provinceIndex = new LinkedHashMap<>();
        Map<String, Ward> wardIndex = new HashMap<>();
        for (Province province : provinces) {
            provinceIndex.put(province.code(), province);
            province.wards().forEach(ward -> wardIndex.put(province.code() + "/" + ward.code(), ward));
        }
        this.byCode = Collections.unmodifiableMap(provinceIndex);
        this.wardsByCode = Collections.unmodifiableMap(wardIndex);
    }

    public List<Province> provinces() {
        return provinces;
    }

    public Optional<Province> province(String code) {
        return Optional.ofNullable(code == null ? null : byCode.get(code.trim()));
    }

    /** The ward only when it belongs to that province. */
    public Optional<Ward> ward(String provinceCode, String wardCode) {
        if (provinceCode == null || wardCode == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(wardsByCode.get(provinceCode.trim() + "/" + wardCode.trim()));
    }

    public Source source() {
        return source;
    }
}
