package com.lovetee.custom.service;

import com.lovetee.common.storage.StorageService;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;

/**
 * Keeps files and database in step for one transaction:
 * files stored during the transaction are deleted if it rolls back,
 * files replaced or removed are deleted only after it commits.
 */
final class UploadedFileCleanup {

    private final StorageService storageService;
    private final List<String> storedInThisTransaction = new ArrayList<>();
    private final List<String> obsoleteAfterCommit = new ArrayList<>();

    private UploadedFileCleanup(StorageService storageService) {
        this.storageService = storageService;
    }

    /** Must be called inside an active transaction. */
    static UploadedFileCleanup register(StorageService storageService) {
        UploadedFileCleanup cleanup = new UploadedFileCleanup(storageService);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                List<String> toDelete = status == STATUS_COMMITTED ? cleanup.obsoleteAfterCommit : cleanup.storedInThisTransaction;
                toDelete.forEach(storageService::delete);
            }
        });
        return cleanup;
    }

    String store(byte[] content, String folder, String extension) {
        String url = storageService.store(content, folder, extension);
        storedInThisTransaction.add(url);
        return url;
    }

    void deleteAfterCommit(String url) {
        if (url != null) {
            obsoleteAfterCommit.add(url);
        }
    }
}
