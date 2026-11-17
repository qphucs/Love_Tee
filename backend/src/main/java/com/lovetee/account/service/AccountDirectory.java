package com.lovetee.account.service;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.customer.repository.CustomerProfileRepository;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

/** Display names of accounts for histories and ledgers: staff or customer full name, otherwise the email (null-safe map). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AccountDirectory {

    private final AccountRepository accountRepository;
    private final StaffProfileRepository staffProfileRepository;
    private final CustomerProfileRepository customerProfileRepository;

    public Map<Integer, String> displayNames(Collection<Integer> accountIds) {
        Set<Integer> ids = accountIds.stream().filter(Objects::nonNull).collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return new HashMap<>();
        }
        Map<Integer, String> names = new HashMap<>(accountRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Account::getAccountId, Account::getEmail)));
        customerProfileRepository.findByAccountIdIn(ids)
                .forEach(profile -> names.put(profile.getAccountId(), profile.getFullName()));
        staffProfileRepository.findByAccountIds(ids)
                .forEach(profile -> names.put(profile.getAccount().getAccountId(), profile.getFullName()));
        return names;
    }
}
