package com.lovetee.account;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface AccountRepository extends JpaRepository<Account, Integer> {
    Optional<Account> findByEmail(String email);
    Optional<Account> findByGoogleSub(String googleSub);
    boolean existsByEmail(String email);
    boolean existsByEmailAndAccountIdNot(String email, Integer accountId);

    /** Accounts with one of the roles and the given status, e.g. active admins to notify. */
    List<Account> findByRoleInAndStatus(Collection<String> roles, String status);
}
