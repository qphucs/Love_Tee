package com.lovetee.common.storage;

/**
 * Stores uploaded files. Business code only keeps the returned public URL, so the local
 * implementation can later be replaced by a cloud storage without touching the business logic.
 */
public interface StorageService {

    /**
     * Saves the content under {folder}/{yyyy}/{MM}/{uuid}.{extension}.
     *
     * @param folder    logical folder such as "custom-requests"
     * @param extension file extension without dot, already validated by the caller
     * @return public URL of the stored file, e.g. "/uploads/custom-requests/2026/10/uuid.png"
     */
    String store(byte[] content, String folder, String extension);

    /** Deletes a file previously returned by {@link #store}. Unknown or foreign URLs are ignored. */
    void delete(String publicUrl);

    /** Public URL for a storage key ("custom-requests/2026/10/uuid.png"). */
    String publicUrl(String storageKey);
}
