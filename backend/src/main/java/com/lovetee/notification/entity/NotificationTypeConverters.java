package com.lovetee.notification.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** JPA converters storing the notification enums as their lowercase database codes. */
public final class NotificationTypeConverters {

    private NotificationTypeConverters() {
    }

    @Converter
    public static class TypeConverter implements AttributeConverter<NotificationType, String> {
        @Override
        public String convertToDatabaseColumn(NotificationType value) {
            return value == null ? null : value.getCode();
        }

        @Override
        public NotificationType convertToEntityAttribute(String code) {
            return code == null ? null : NotificationType.fromCode(code);
        }
    }

    @Converter
    public static class RefTypeConverter implements AttributeConverter<NotificationRefType, String> {
        @Override
        public String convertToDatabaseColumn(NotificationRefType value) {
            return value == null ? null : value.getCode();
        }

        @Override
        public NotificationRefType convertToEntityAttribute(String code) {
            return code == null ? null : NotificationRefType.fromCode(code);
        }
    }
}
