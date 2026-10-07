package com.lovetee.custom.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** JPA converters storing the custom module enums as their lowercase database codes. */
public final class CustomEnumConverters {

    private CustomEnumConverters() {
    }

    @Converter
    public static class StatusConverter implements AttributeConverter<CustomRequestStatus, String> {
        @Override
        public String convertToDatabaseColumn(CustomRequestStatus value) {
            return value == null ? null : value.getCode();
        }

        @Override
        public CustomRequestStatus convertToEntityAttribute(String code) {
            return code == null ? null : CustomRequestStatus.requireCode(code);
        }
    }

    @Converter
    public static class TypeConverter implements AttributeConverter<CustomType, String> {
        @Override
        public String convertToDatabaseColumn(CustomType value) {
            return value == null ? null : value.getCode();
        }

        @Override
        public CustomType convertToEntityAttribute(String code) {
            return code == null ? null : CustomType.fromCode(code)
                    .orElseThrow(() -> new IllegalArgumentException("Unknown custom type: " + code));
        }
    }

    @Converter
    public static class PlacementConverter implements AttributeConverter<CustomPlacement, String> {
        @Override
        public String convertToDatabaseColumn(CustomPlacement value) {
            return value == null ? null : value.getCode();
        }

        @Override
        public CustomPlacement convertToEntityAttribute(String code) {
            return code == null ? null : CustomPlacement.fromCode(code)
                    .orElseThrow(() -> new IllegalArgumentException("Unknown placement: " + code));
        }
    }
}
