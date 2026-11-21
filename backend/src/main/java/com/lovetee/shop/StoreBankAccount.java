package com.lovetee.shop;

/** The shop's bank account that receives Ví LoveTee top-ups (store_settings.bank_*). */
public record StoreBankAccount(String bankCode, String bankName, String accountNumber, String accountHolder) {
}
