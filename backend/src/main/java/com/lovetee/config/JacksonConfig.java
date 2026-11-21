package com.lovetee.config;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;

/**
 * Date-times of the API carry the shop offset, e.g. "2026-10-08T09:13:05+07:00", so every client shows the same
 * moment whatever its own time zone. Every LocalDateTime of the application is Asia/Ho_Chi_Minh time (JVM default
 * zone, SQL Server SYSDATETIME()). Request bodies may send a date-time with an offset (converted to shop time) or
 * without one (read as shop time).
 */
@Configuration
public class JacksonConfig {

    private static final DateTimeFormatter OUTPUT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssXXX");

    @Bean
    public Jackson2ObjectMapperBuilderCustomizer shopDateTimeCustomizer() {
        return builder -> builder
                .serializerByType(LocalDateTime.class, new ShopDateTimeSerializer())
                .deserializerByType(LocalDateTime.class, new ShopDateTimeDeserializer());
    }

    static final class ShopDateTimeSerializer extends JsonSerializer<LocalDateTime> {
        @Override
        public void serialize(LocalDateTime value, JsonGenerator generator, SerializerProvider provider) throws IOException {
            generator.writeString(value.atZone(ClockConfig.SHOP_ZONE).format(OUTPUT));
        }
    }

    static final class ShopDateTimeDeserializer extends JsonDeserializer<LocalDateTime> {
        @Override
        public LocalDateTime deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            String text = parser.getValueAsString();
            if (text == null || text.isBlank()) {
                return null;
            }
            String value = text.trim();
            try {
                return OffsetDateTime.parse(value).atZoneSameInstant(ClockConfig.SHOP_ZONE).toLocalDateTime();
            } catch (DateTimeParseException withoutOffset) {
                try {
                    return LocalDateTime.parse(value);
                } catch (DateTimeParseException ex) {
                    return (LocalDateTime) context.handleWeirdStringValue(LocalDateTime.class, value,
                            "Ngày giờ không đúng định dạng");
                }
            }
        }
    }
}
