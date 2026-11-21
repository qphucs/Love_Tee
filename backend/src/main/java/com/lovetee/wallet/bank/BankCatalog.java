package com.lovetee.wallet.bank;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Vietnamese banks (resources/banks/vn-banks.json, from the public VietQR / NAPAS list): code such as "VCB", the
 * 6-digit BIN used in transfer QR codes, short and full name. Loaded once; the file is the only place to add a bank.
 */
@Component
public class BankCatalog {

    public record Bank(String code, String bin, String shortName, String name) {
    }

    private static final String FILE = "banks/vn-banks.json";

    private final List<Bank> banks;
    private final Map<String, Bank> byCode;

    public BankCatalog(ObjectMapper objectMapper) {
        try (InputStream in = new ClassPathResource(FILE).getInputStream()) {
            JsonNode root = objectMapper.readTree(in);
            List<Bank> list = new ArrayList<>();
            Map<String, Bank> map = new LinkedHashMap<>();
            for (JsonNode node : root.path("banks")) {
                Bank bank = new Bank(node.path("code").asText(), node.path("bin").asText(),
                        node.path("shortName").asText(), node.path("name").asText());
                list.add(bank);
                map.put(bank.code(), bank);
            }
            this.banks = List.copyOf(list);
            this.byCode = Map.copyOf(map);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + FILE, e);
        }
    }

    public List<Bank> all() {
        return banks;
    }

    public Optional<Bank> find(String code) {
        return code == null ? Optional.empty() : Optional.ofNullable(byCode.get(code.trim().toUpperCase(java.util.Locale.ROOT)));
    }
}
