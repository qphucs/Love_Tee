package com.lovetee.staff;

import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.staff.dto.*;
import com.lovetee.security.Roles;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class StaffService {

    private final StaffProfileRepository staffRepository;
    private final AccountRepository accountRepository;
    private final StoreRepository storeRepository;
    private final PasswordEncoder passwordEncoder;

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@(.+)$");
    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    @Transactional(readOnly = true)
    public StaffStatisticsResponse getStatistics() {
        long totalStaff = staffRepository.count();
        long activeStaff = staffRepository.countByIsActiveTrue();
        long inactiveStaff = staffRepository.countByIsActiveFalse();

        LocalDateTime startOfMonth = LocalDateTime.now().withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0);
        long newThisMonth = staffRepository.countByCreatedAtGreaterThanEqual(startOfMonth);

        return StaffStatisticsResponse.builder()
                .totalStaff(totalStaff)
                .activeStaff(activeStaff)
                .inactiveStaff(inactiveStaff)
                .newThisMonth(newThisMonth)
                .build();
    }

    @Transactional(readOnly = true)
    public Page<StaffResponse> getStaffPage(String keyword, Boolean isActive, String positionName, Integer storeId, Pageable pageable) {
        String cleanKeyword = (keyword != null && !keyword.trim().isEmpty()) ? keyword.trim() : null;
        String cleanPosition = (positionName != null && !positionName.trim().isEmpty() && !"Tất cả".equalsIgnoreCase(positionName.trim())) ? positionName.trim() : null;

        Page<StaffProfile> staffPage = staffRepository.searchStaff(cleanKeyword, isActive, cleanPosition, storeId, pageable);
        return staffPage.map(this::mapToResponse);
    }

    @Transactional(readOnly = true)
    public StaffResponse getStaffById(Integer staffId) {
        StaffProfile staff = staffRepository.findById(staffId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy nhân viên với ID: " + staffId));
        return mapToResponse(staff);
    }

    @Transactional(readOnly = true)
    public List<String> getDistinctPositions() {
        return staffRepository.findDistinctPositionNames();
    }

    @Transactional
    public StaffResponse createStaff(CreateStaffRequest request) {
        // 1. Validate Password
        if (request.getPassword() == null || request.getPassword().trim().length() < 6) {
            throw new IllegalArgumentException("Mật khẩu tối thiểu 6 ký tự");
        }
        if (request.getConfirmPassword() != null && !request.getPassword().equals(request.getConfirmPassword())) {
            throw new IllegalArgumentException("Mật khẩu xác nhận không khớp");
        }

        // 2. Validate Email
        String email = request.getEmail().trim().toLowerCase();
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new IllegalArgumentException("Email không đúng định dạng");
        }
        if (accountRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("Email '" + email + "' đã tồn tại trong hệ thống");
        }

        // 3. Validate Phone
        String phone = (request.getPhone() != null && !request.getPhone().trim().isEmpty()) ? request.getPhone().trim() : null;
        if (phone != null && staffRepository.existsByPhone(phone)) {
            throw new IllegalArgumentException("Số điện thoại '" + phone + "' đã tồn tại trong hệ thống");
        }

        // 4. Generate or Validate Staff Code
        String staffCode = request.getStaffCode() != null && !request.getStaffCode().trim().isEmpty()
                ? request.getStaffCode().trim().toUpperCase()
                : generateStaffCode();

        if (staffRepository.existsByStaffCode(staffCode)) {
            throw new IllegalArgumentException("Mã nhân viên '" + staffCode + "' đã tồn tại");
        }

        // 5. Validate Store
        Store store = null;
        if (request.getStoreId() != null) {
            store = storeRepository.findById(request.getStoreId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cửa hàng với ID: " + request.getStoreId()));
        }

        // 6. Role check: a staff member always belongs to a store (POS, stock and invoices are per store)
        String role = resolveRole(request.getRole());
        requireStoreForStaff(role, store);

        // 7. Create Account
        boolean active = request.getIsActive() == null || request.getIsActive();
        Account account = new Account();
        account.setEmail(email);
        account.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        account.setRole(role);
        account.setStatus(active ? "active" : "blocked");
        account = accountRepository.save(account);

        // 8. Create StaffProfile
        StaffProfile staff = StaffProfile.builder()
                .account(account)
                .store(store)
                .staffCode(staffCode)
                .fullName(request.getFullName().trim())
                .phone(phone)
                .positionName(request.getPositionName() != null ? request.getPositionName().trim() : "Nhân viên")
                .isActive(active)
                .build();

        staff = staffRepository.save(staff);
        log.info("Created staff: {} ({}) with account ID {}", staff.getFullName(), staff.getStaffCode(), account.getAccountId());

        return mapToResponse(staff);
    }

    @Transactional
    public StaffResponse updateStaff(Integer staffId, UpdateStaffRequest request) {
        StaffProfile staff = staffRepository.findById(staffId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy nhân viên với ID: " + staffId));

        Account account = staff.getAccount();

        // 1. Email check if changing
        if (request.getEmail() != null && !request.getEmail().trim().isEmpty()) {
            String newEmail = request.getEmail().trim().toLowerCase();
            if (!EMAIL_PATTERN.matcher(newEmail).matches()) {
                throw new IllegalArgumentException("Email không đúng định dạng");
            }
            if (!newEmail.equalsIgnoreCase(account.getEmail())) {
                if (accountRepository.existsByEmailAndAccountIdNot(newEmail, account.getAccountId())) {
                    throw new IllegalArgumentException("Email '" + newEmail + "' đã được tài khoản khác sử dụng");
                }
                account.setEmail(newEmail);
            }
        }

        // 2. Phone check if changing
        if (request.getPhone() != null && !request.getPhone().trim().isEmpty()) {
            String newPhone = request.getPhone().trim();
            if (!newPhone.equalsIgnoreCase(staff.getPhone())) {
                if (staffRepository.existsByPhoneAndStaffIdNot(newPhone, staffId)) {
                    throw new IllegalArgumentException("Số điện thoại '" + newPhone + "' đã được nhân viên khác sử dụng");
                }
                staff.setPhone(newPhone);
            }
        } else {
            staff.setPhone(null);
        }

        // 3. Store check
        if (request.getStoreId() != null) {
            Store store = storeRepository.findById(request.getStoreId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy cửa hàng với ID: " + request.getStoreId()));
            staff.setStore(store);
        } else {
            staff.setStore(null);
        }

        // 4. Update basic fields
        if (request.getFullName() != null && !request.getFullName().trim().isEmpty()) {
            staff.setFullName(request.getFullName().trim());
        }

        if (request.getPositionName() != null) {
            staff.setPositionName(request.getPositionName().trim());
        }

        if (request.getRole() != null && !request.getRole().trim().isEmpty()) {
            account.setRole(resolveRole(request.getRole()));
        }
        requireStoreForStaff(account.getRole(), staff.getStore());

        if (request.getIsActive() != null) {
            staff.setIsActive(request.getIsActive());
            account.setStatus(request.getIsActive() ? "active" : "blocked");
        }

        accountRepository.save(account);
        staff = staffRepository.save(staff);

        log.info("Updated staff: {} ({})", staff.getFullName(), staff.getStaffCode());
        return mapToResponse(staff);
    }

    @Transactional
    public StaffResponse updateStaffStatus(Integer staffId, Boolean isActive) {
        StaffProfile staff = staffRepository.findById(staffId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy nhân viên với ID: " + staffId));

        boolean newStatus = Boolean.TRUE.equals(isActive);
        staff.setIsActive(newStatus);

        Account account = staff.getAccount();
        if (account != null) {
            account.setStatus(newStatus ? "active" : "blocked");
            accountRepository.save(account);
        }

        staff = staffRepository.save(staff);
        log.info("Updated staff {} status to {}", staff.getStaffCode(), newStatus);
        return mapToResponse(staff);
    }

    @Transactional(readOnly = true)
    public byte[] exportToExcel(String keyword, Boolean isActive, String positionName, Integer storeId) throws IOException {
        String cleanKeyword = (keyword != null && !keyword.trim().isEmpty()) ? keyword.trim() : null;
        String cleanPosition = (positionName != null && !positionName.trim().isEmpty() && !"Tất cả".equalsIgnoreCase(positionName.trim())) ? positionName.trim() : null;

        List<StaffProfile> list = staffRepository.searchStaffList(cleanKeyword, isActive, cleanPosition, storeId);

        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Danh sách nhân viên");

            // Header Style
            CellStyle headerStyle = workbook.createCellStyle();
            Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerFont.setColor(IndexedColors.WHITE.getIndex());
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(IndexedColors.ROSE.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);
            headerStyle.setVerticalAlignment(VerticalAlignment.CENTER);

            // Border style for data
            CellStyle dataStyle = workbook.createCellStyle();
            dataStyle.setBorderBottom(BorderStyle.THIN);
            dataStyle.setBorderTop(BorderStyle.THIN);
            dataStyle.setBorderRight(BorderStyle.THIN);
            dataStyle.setBorderLeft(BorderStyle.THIN);

            CellStyle centerDataStyle = workbook.createCellStyle();
            centerDataStyle.cloneStyleFrom(dataStyle);
            centerDataStyle.setAlignment(HorizontalAlignment.CENTER);

            // Headers
            String[] headers = {
                    "STT", "Mã nhân viên", "Họ tên", "Email", "Số điện thoại",
                    "Chức vụ", "Cửa hàng", "Trạng thái", "Ngày tạo"
            };

            Row headerRow = sheet.createRow(0);
            headerRow.setHeightInPoints(28);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            // Fill rows
            int rowIdx = 1;
            for (StaffProfile staff : list) {
                Row row = sheet.createRow(rowIdx);
                row.setHeightInPoints(20);

                Cell c0 = row.createCell(0);
                c0.setCellValue(rowIdx);
                c0.setCellStyle(centerDataStyle);

                Cell c1 = row.createCell(1);
                c1.setCellValue(staff.getStaffCode() != null ? staff.getStaffCode() : "");
                c1.setCellStyle(centerDataStyle);

                Cell c2 = row.createCell(2);
                c2.setCellValue(staff.getFullName() != null ? staff.getFullName() : "");
                c2.setCellStyle(dataStyle);

                Cell c3 = row.createCell(3);
                c3.setCellValue(staff.getAccount() != null ? staff.getAccount().getEmail() : "");
                c3.setCellStyle(dataStyle);

                Cell c4 = row.createCell(4);
                c4.setCellValue(staff.getPhone() != null ? staff.getPhone() : "");
                c4.setCellStyle(centerDataStyle);

                Cell c5 = row.createCell(5);
                c5.setCellValue(staff.getPositionName() != null ? staff.getPositionName() : "");
                c5.setCellStyle(dataStyle);

                Cell c6 = row.createCell(6);
                c6.setCellValue(staff.getStore() != null ? staff.getStore().getStoreName() : "Toàn hệ thống");
                c6.setCellStyle(dataStyle);

                Cell c7 = row.createCell(7);
                c7.setCellValue(Boolean.TRUE.equals(staff.getIsActive()) ? "Đang hoạt động" : "Ngừng hoạt động");
                c7.setCellStyle(centerDataStyle);

                Cell c8 = row.createCell(8);
                c8.setCellValue(staff.getCreatedAt() != null ? staff.getCreatedAt().format(DATE_TIME_FORMATTER) : "");
                c8.setCellStyle(centerDataStyle);

                rowIdx++;
            }

            for (int i = 0; i < headers.length; i++) {
                sheet.autoSizeColumn(i);
                sheet.setColumnWidth(i, Math.max(sheet.getColumnWidth(i) + 1200, 3000));
            }

            workbook.write(out);
            return out.toByteArray();
        }
    }

    @Transactional
    public ExcelImportResult importFromExcel(MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn file Excel");
        }

        List<ExcelImportRowError> errors = new ArrayList<>();
        int successCount = 0;
        int failureCount = 0;
        int totalRows = 0;

        try (Workbook workbook = WorkbookFactory.create(file.getInputStream())) {
            Sheet sheet = workbook.getSheetAt(0);
            int lastRowNum = sheet.getLastRowNum();

            // Row 0 is header:
            // STT (0) | Mã NV (1) | Họ tên (2) | Email (3) | SĐT (4) | Chức vụ (5) | Mã/Tên Cửa hàng (6) | Mật khẩu (7)
            for (int r = 1; r <= lastRowNum; r++) {
                Row row = sheet.getRow(r);
                if (row == null || isRowEmpty(row)) {
                    continue;
                }

                totalRows++;
                int displayRow = r + 1; // 1-based index in Excel

                String staffCode = getCellValueAsString(row.getCell(1));
                String fullName = getCellValueAsString(row.getCell(2));
                String email = getCellValueAsString(row.getCell(3));
                String phone = getCellValueAsString(row.getCell(4));
                String position = getCellValueAsString(row.getCell(5));
                String storeRef = getCellValueAsString(row.getCell(6));
                String password = getCellValueAsString(row.getCell(7));

                List<String> rowFieldErrors = new ArrayList<>();

                // Validate fullName
                if (fullName == null || fullName.trim().isEmpty()) {
                    rowFieldErrors.add("Thiếu họ và tên");
                    errors.add(new ExcelImportRowError(displayRow, "Họ và tên", "Thiếu họ và tên"));
                }

                // Validate email
                if (email == null || email.trim().isEmpty()) {
                    rowFieldErrors.add("Thiếu email");
                    errors.add(new ExcelImportRowError(displayRow, "Email", "Thiếu email"));
                } else {
                    email = email.trim().toLowerCase();
                    if (!EMAIL_PATTERN.matcher(email).matches()) {
                        rowFieldErrors.add("Email không đúng định dạng");
                        errors.add(new ExcelImportRowError(displayRow, "Email", "Email không đúng định dạng"));
                    } else if (accountRepository.existsByEmail(email)) {
                        rowFieldErrors.add("Email đã tồn tại");
                        errors.add(new ExcelImportRowError(displayRow, "Email", "Email '" + email + "' đã tồn tại"));
                    }
                }

                // Validate phone
                if (phone != null && !phone.trim().isEmpty()) {
                    phone = phone.trim();
                    if (staffRepository.existsByPhone(phone)) {
                        rowFieldErrors.add("Số điện thoại đã tồn tại");
                        errors.add(new ExcelImportRowError(displayRow, "Số điện thoại", "Số điện thoại '" + phone + "' đã tồn tại"));
                    }
                } else {
                    phone = null;
                }

                // Validate staffCode
                if (staffCode != null && !staffCode.trim().isEmpty()) {
                    staffCode = staffCode.trim().toUpperCase();
                    if (staffRepository.existsByStaffCode(staffCode)) {
                        rowFieldErrors.add("Mã nhân viên đã tồn tại");
                        errors.add(new ExcelImportRowError(displayRow, "Mã nhân viên", "Mã nhân viên '" + staffCode + "' đã tồn tại"));
                    }
                } else {
                    staffCode = generateStaffCode();
                }

                // Validate store
                Store store = null;
                if (storeRef != null && !storeRef.trim().isEmpty()) {
                    String cleanStoreRef = storeRef.trim();
                    Optional<Store> storeOpt = storeRepository.findByStoreCode(cleanStoreRef);
                    if (storeOpt.isEmpty()) {
                        // Thử tìm theo ID nếu là số
                        try {
                            int storeId = Integer.parseInt(cleanStoreRef);
                            storeOpt = storeRepository.findById(storeId);
                        } catch (NumberFormatException ignored) {}
                    }
                    if (storeOpt.isEmpty()) {
                        rowFieldErrors.add("Không tìm thấy cửa hàng");
                        errors.add(new ExcelImportRowError(displayRow, "Cửa hàng", "Không tìm thấy cửa hàng '" + cleanStoreRef + "'"));
                    } else {
                        store = storeOpt.get();
                    }
                }

                if (store == null && rowFieldErrors.isEmpty()) {
                    rowFieldErrors.add("Thiếu cửa hàng");
                    errors.add(new ExcelImportRowError(displayRow, "Cửa hàng", "Nhân viên bán hàng phải thuộc một cửa hàng"));
                }

                if (!rowFieldErrors.isEmpty()) {
                    failureCount++;
                    continue;
                }

                // Create Account & StaffProfile
                try {
                    String defaultPassword = (password != null && password.trim().length() >= 6) ? password.trim() : "123456";

                    Account account = new Account();
                    account.setEmail(email);
                    account.setPasswordHash(passwordEncoder.encode(defaultPassword));
                    account.setRole(Roles.STAFF);
                    account.setStatus("active");
                    account = accountRepository.save(account);

                    StaffProfile staff = StaffProfile.builder()
                            .account(account)
                            .store(store)
                            .staffCode(staffCode)
                            .fullName(fullName.trim())
                            .phone(phone)
                            .positionName(position != null && !position.trim().isEmpty() ? position.trim() : "Nhân viên")
                            .isActive(true)
                            .build();

                    staffRepository.save(staff);
                    successCount++;
                } catch (Exception ex) {
                    failureCount++;
                    errors.add(new ExcelImportRowError(displayRow, "Hệ thống", "Lỗi lưu dữ liệu: " + ex.getMessage()));
                }
            }
        }

        return ExcelImportResult.builder()
                .totalRows(totalRows)
                .successCount(successCount)
                .failureCount(failureCount)
                .errors(errors)
                .build();
    }

    private String generateStaffCode() {
        Optional<StaffProfile> lastStaff = staffRepository.findTopByOrderByStaffIdDesc();
        int nextId = lastStaff.map(s -> s.getStaffId() + 1).orElse(1);
        return String.format("NV%03d", nextId);
    }

    /** Accounts managed here are staff (default) or admin. */
    private String resolveRole(String role) {
        if (role == null || role.trim().isEmpty()) {
            return Roles.STAFF;
        }
        String r = role.trim().toLowerCase();
        if (Roles.STAFF.equals(r) || Roles.ADMIN.equals(r)) {
            return r;
        }
        throw new IllegalArgumentException("Vai trò không hợp lệ: chỉ có nhân viên (staff) hoặc quản trị (admin)");
    }

    private static void requireStoreForStaff(String role, Store store) {
        if (Roles.STAFF.equals(role) && store == null) {
            throw new IllegalArgumentException("Nhân viên bán hàng phải thuộc một cửa hàng");
        }
    }

    private boolean isRowEmpty(Row row) {
        for (int c = row.getFirstCellNum(); c < row.getLastCellNum(); c++) {
            Cell cell = row.getCell(c);
            if (cell != null && cell.getCellType() != CellType.BLANK && !getCellValueAsString(cell).trim().isEmpty()) {
                return false;
            }
        }
        return true;
    }

    private String getCellValueAsString(Cell cell) {
        if (cell == null) return null;
        switch (cell.getCellType()) {
            case STRING:
                return cell.getStringCellValue();
            case NUMERIC:
                if (DateUtil.isCellDateFormatted(cell)) {
                    return cell.getLocalDateTimeCellValue().format(DATE_TIME_FORMATTER);
                }
                double num = cell.getNumericCellValue();
                if (num == Math.floor(num)) {
                    return String.format("%.0f", num);
                }
                return String.valueOf(num);
            case BOOLEAN:
                return String.valueOf(cell.getBooleanCellValue());
            case FORMULA:
                try {
                    return cell.getStringCellValue();
                } catch (Exception e) {
                    return String.valueOf(cell.getNumericCellValue());
                }
            default:
                return null;
        }
    }

    private StaffResponse mapToResponse(StaffProfile staff) {
        Account account = staff.getAccount();
        Store store = staff.getStore();

        return StaffResponse.builder()
                .staffId(staff.getStaffId())
                .accountId(account != null ? account.getAccountId() : null)
                .staffCode(staff.getStaffCode())
                .fullName(staff.getFullName())
                .email(account != null ? account.getEmail() : null)
                .phone(staff.getPhone())
                .positionName(staff.getPositionName())
                .role(account != null ? account.getRole() : null)
                .storeId(store != null ? store.getStoreId() : null)
                .storeName(store != null ? store.getStoreName() : null)
                .storeCode(store != null ? store.getStoreCode() : null)
                .isActive(staff.getIsActive())
                .accountStatus(account != null ? account.getStatus() : null)
                .createdAt(staff.getCreatedAt())
                .build();
    }
}
