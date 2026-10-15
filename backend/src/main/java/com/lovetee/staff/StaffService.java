package com.lovetee.staff;

import com.lovetee.common.search.KeywordSearch;
import com.lovetee.account.Account;
import com.lovetee.account.AccountRepository;
import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.Paging;
import com.lovetee.common.util.SecurityUtils;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.staff.dto.StaffDtos.*;
import com.lovetee.staff.dto.*;
import com.lovetee.security.Roles;
import com.lovetee.store.Store;
import com.lovetee.store.StoreRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Staff management (admin). Creating a staff member creates their sign-in account with the role staff. Every staff
 * member works in an active store. "Nghỉ việc" (inactive) locks the account; it is refused while the person has an open
 * POS shift. The code is generated (NV + id, older codes such as POS001 are kept) and the sign-in email never changes;
 * the admin can set a new password. Nothing is deleted.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class StaffService {

    private final StaffProfileRepository staffRepository;
    private final AccountRepository accountRepository;
    private final StoreRepository storeRepository;
    private final PasswordEncoder passwordEncoder;
    private final PosShiftRepository shiftRepository;
    private final StaffQuery staffQuery;
    private final SecurityUtils securityUtils;
    private final Clock clock;

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@(.+)$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^0[0-9]{9}$");
    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    @Transactional(readOnly = true)
    public StaffStatisticsResponse getStatistics() {
        long totalStaff = staffRepository.count();
        long activeStaff = staffRepository.countByIsActiveTrue();
        long inactiveStaff = staffRepository.countByIsActiveFalse();

        LocalDateTime startOfMonth = LocalDateTime.now(clock).withDayOfMonth(1).withHour(0).withMinute(0).withSecond(0).withNano(0);
        long newThisMonth = staffRepository.countByCreatedAtGreaterThanEqual(startOfMonth);

        return StaffStatisticsResponse.builder()
                .totalStaff(totalStaff)
                .activeStaff(activeStaff)
                .inactiveStaff(inactiveStaff)
                .newThisMonth(newThisMonth)
                .build();
    }

    /** keyword: code, name, phone, email; sort (Pageable): staffCode, fullName, createdAt, store.storeName. */
    @Transactional(readOnly = true)
    public PageResponse<StaffResponse> getStaffPage(String keyword, Boolean isActive, String positionName, Integer storeId, Pageable pageable) {
        String cleanKeyword = KeywordSearch.pattern(keyword); // %code / name / phone / email / store%, null = all
        String cleanPosition = (positionName != null && !positionName.trim().isEmpty() && !"Tất cả".equalsIgnoreCase(positionName.trim())) ? positionName.trim() : null;
        Pageable bounded = PageRequest.of(Paging.page(pageable.getPageNumber()), Paging.size(pageable.getPageSize()), pageable.getSort());
        Page<StaffProfile> staffPage = staffRepository.searchStaff(cleanKeyword, isActive, cleanPosition, storeId, bounded);
        return PageResponse.from(staffPage, this::mapToResponse);
    }

    @Transactional(readOnly = true)
    public StaffResponse getStaffById(Integer staffId) {
        return mapToResponse(find(staffId));
    }

    /** Information, store, POS sales (all time and this month) and the shift still open. */
    @Transactional(readOnly = true)
    public StaffDetail getStaffDetail(Integer staffId) {
        StaffProfile staff = find(staffId);
        LocalDateTime monthStart = LocalDateTime.now(clock).withDayOfMonth(1).toLocalDate().atStartOfDay();
        OpenShift open = shiftRepository.findOpenByStaffId(staffId)
                .map((PosShift shift) -> new OpenShift(shift.getShiftId(),
                        storeRepository.findById(shift.getStoreId()).map(Store::getStoreName).orElse(null), shift.getOpenedAt()))
                .orElse(null);
        return new StaffDetail(mapToResponse(staff), staffQuery.sales(staffId, monthStart), open);
    }

    /** POS shifts of the staff member, newest first. */
    @Transactional(readOnly = true)
    public PageResponse<ShiftRow> getShifts(Integer staffId, int page, int size) {
        find(staffId);
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        return PageResponse.of(staffQuery.shifts(staffId, pageIndex * pageSize, pageSize), pageIndex, pageSize,
                staffQuery.countShifts(staffId));
    }

    @Transactional(readOnly = true)
    public List<String> getDistinctPositions() {
        return staffRepository.findDistinctPositionNames();
    }

    /** New staff member and their account (role staff) in an active store. The code is generated. */
    @Transactional
    public StaffResponse createStaff(CreateStaffRequest request) {
        if (request.getPassword() == null || request.getPassword().trim().length() < 6) {
            throw new BadRequestException("Mật khẩu tối thiểu 6 ký tự");
        }
        if (request.getConfirmPassword() != null && !request.getPassword().equals(request.getConfirmPassword())) {
            throw new BadRequestException("Mật khẩu xác nhận không khớp");
        }
        String email = request.getEmail().trim().toLowerCase();
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new BadRequestException("Email không đúng định dạng");
        }
        if (accountRepository.existsByEmail(email)) {
            throw new ConflictException("Email '" + email + "' đã tồn tại trong hệ thống");
        }
        String phone = cleanPhone(request.getPhone());
        if (phone != null && staffRepository.existsByPhone(phone)) {
            throw new ConflictException("Số điện thoại '" + phone + "' đã tồn tại trong hệ thống");
        }
        Store store = activeStore(request.getStoreId());

        boolean active = request.getIsActive() == null || request.getIsActive();
        Account account = new Account();
        account.setEmail(email);
        account.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        account.setRole(Roles.STAFF);
        account.setStatus(active ? "active" : "blocked");
        account = accountRepository.save(account);

        StaffProfile staff = StaffProfile.builder()
                .account(account)
                .store(store)
                // staff_code is NOT NULL UNIQUE: a placeholder until the id is known
                .staffCode("TMP" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                .fullName(request.getFullName().trim())
                .phone(phone)
                .positionName(request.getPositionName() != null && !request.getPositionName().isBlank()
                        ? request.getPositionName().trim() : "Nhân viên bán hàng")
                .isActive(active)
                .build();
        staff = staffRepository.saveAndFlush(staff);
        staff.setStaffCode(codeFor(staff.getStaffId()));
        staff = staffRepository.saveAndFlush(staff);
        log.info("Created staff: {} ({}) with account ID {}", staff.getFullName(), staff.getStaffCode(), account.getAccountId());
        return mapToResponse(staff);
    }

    /** Name, phone, position and store; the sign-in email, the code and the role never change here. */
    @Transactional
    public StaffResponse updateStaff(Integer staffId, UpdateStaffRequest request) {
        StaffProfile staff = find(staffId);
        Account account = staff.getAccount();
        if (request.getEmail() != null && !request.getEmail().isBlank()
                && !request.getEmail().trim().equalsIgnoreCase(account.getEmail())) {
            throw new BadRequestException("Không sửa được email đăng nhập sau khi tạo nhân viên");
        }
        String phone = cleanPhone(request.getPhone());
        if (phone != null && !phone.equals(staff.getPhone()) && staffRepository.existsByPhoneAndStaffIdNot(phone, staffId)) {
            throw new ConflictException("Số điện thoại '" + phone + "' đã được nhân viên khác sử dụng");
        }
        staff.setPhone(phone);
        Store current = staff.getStore();
        if (request.getStoreId() == null) {
            if (Roles.STAFF.equals(account.getRole())) {
                throw new BadRequestException("Nhân viên bán hàng phải thuộc một cửa hàng đang hoạt động");
            }
            staff.setStore(null);
        } else if (current == null || !current.getStoreId().equals(request.getStoreId())) {
            staff.setStore(activeStore(request.getStoreId()));
        }
        if (request.getFullName() != null && !request.getFullName().trim().isEmpty()) {
            staff.setFullName(request.getFullName().trim());
        }
        if (request.getPositionName() != null) {
            staff.setPositionName(request.getPositionName().trim());
        }
        staff = staffRepository.save(staff);
        if (request.getIsActive() != null && !request.getIsActive().equals(staff.getIsActive())) {
            return updateStaffStatus(staffId, request.getIsActive());
        }
        log.info("Updated staff: {} ({})", staff.getFullName(), staff.getStaffCode());
        return mapToResponse(staff);
    }

    /**
     * true = đang làm (account unlocked, the store must be active); false = nghỉ việc (account locked, sign-in refused).
     * Refused while the person has an open POS shift, and for the signed-in admin themself.
     */
    @Transactional
    public StaffResponse updateStaffStatus(Integer staffId, Boolean isActive) {
        StaffProfile staff = find(staffId);
        boolean active = Boolean.TRUE.equals(isActive);
        Account account = staff.getAccount();
        if (!active) {
            if (account != null && account.getAccountId().equals(securityUtils.getCurrentAccountId())) {
                throw new ConflictException("Không thể tự chuyển tài khoản của chính mình sang nghỉ việc");
            }
            shiftRepository.findOpenByStaffId(staffId).ifPresent(shift -> {
                throw new ConflictException(staff.getFullName() + " đang có ca bán hàng mở (ca #" + shift.getShiftId()
                        + "). Hãy đóng ca trước khi chuyển sang nghỉ việc");
            });
        } else if (account != null && Roles.STAFF.equals(account.getRole())
                && (staff.getStore() == null || !Boolean.TRUE.equals(staff.getStore().getIsActive()))) {
            throw new ConflictException("Cửa hàng của nhân viên đang ngừng hoạt động. Hãy chọn một cửa hàng đang hoạt động trước");
        }
        staff.setIsActive(active);
        if (account != null) {
            account.setStatus(active ? "active" : "blocked");
            accountRepository.save(account);
        }
        StaffProfile saved = staffRepository.save(staff);
        log.info("Updated staff {} status to {}", saved.getStaffCode(), active);
        return mapToResponse(saved);
    }

    /** The admin sets a new password (at least 6 characters, typed twice). */
    @Transactional
    public StaffResponse resetPassword(Integer staffId, ResetPasswordRequest request) {
        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new BadRequestException("Mật khẩu xác nhận không khớp");
        }
        StaffProfile staff = find(staffId);
        Account account = staff.getAccount();
        account.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        accountRepository.save(account);
        log.info("Password of staff {} reset by account {}", staff.getStaffCode(), securityUtils.getCurrentAccountId());
        return mapToResponse(staff);
    }

    @Transactional(readOnly = true)
    public byte[] exportToExcel(String keyword, Boolean isActive, String positionName, Integer storeId) throws IOException {
        String cleanKeyword = KeywordSearch.pattern(keyword); // %code / name / phone / email / store%, null = all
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

    /** Import template (.xlsx): the columns read by importFromExcel and one example row. */
    public byte[] importTemplate() throws IOException {
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Nhân viên");
            String[] headers = {"STT", "Mã NV (tự sinh, để trống)", "Họ và tên", "Email", "Số điện thoại", "Chức vụ",
                    "Mã cửa hàng", "Mật khẩu (≥ 6 ký tự, trống = 123456)"};
            String[] example = {"1", "", "Nguyễn Văn Mẫu", "mau.nguyen@lovetee.com", "0987654321", "Nhân viên bán hàng",
                    "ST-HN-01", "123456"};
            Row header = sheet.createRow(0);
            Row row = sheet.createRow(1);
            for (int i = 0; i < headers.length; i++) {
                header.createCell(i).setCellValue(headers[i]);
                row.createCell(i).setCellValue(example[i]);
                sheet.setColumnWidth(i, 6000);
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
                    if (!PHONE_PATTERN.matcher(phone).matches()) {
                        rowFieldErrors.add("Số điện thoại không hợp lệ");
                        errors.add(new ExcelImportRowError(displayRow, "Số điện thoại", "Số điện thoại gồm 10 chữ số và bắt đầu bằng 0"));
                    } else if (staffRepository.existsByPhone(phone)) {
                        rowFieldErrors.add("Số điện thoại đã tồn tại");
                        errors.add(new ExcelImportRowError(displayRow, "Số điện thoại", "Số điện thoại '" + phone + "' đã tồn tại"));
                    }
                } else {
                    phone = null;
                }

                // The code column of the file is ignored: codes are generated (NV + id)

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
                    if (storeOpt.isPresent() && !Boolean.TRUE.equals(storeOpt.get().getIsActive())) {
                        rowFieldErrors.add("Cửa hàng đang ngừng hoạt động");
                        errors.add(new ExcelImportRowError(displayRow, "Cửa hàng", "Cửa hàng '" + cleanStoreRef + "' đang ngừng hoạt động"));
                    } else if (storeOpt.isEmpty()) {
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
                            .staffCode("TMP" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                            .fullName(fullName.trim())
                            .phone(phone)
                            .positionName(position != null && !position.trim().isEmpty() ? position.trim() : "Nhân viên")
                            .isActive(true)
                            .build();

                    staff = staffRepository.saveAndFlush(staff);
                    staff.setStaffCode(codeFor(staff.getStaffId()));
                    staffRepository.saveAndFlush(staff);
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

    /** NV + id (NV007); a suffix in the rare case an older code already uses it. */
    private String codeFor(Integer staffId) {
        String code = String.format("NV%03d", staffId);
        int suffix = 2;
        while (staffRepository.existsByStaffCode(code)) {
            code = String.format("NV%03d-%d", staffId, suffix++);
        }
        return code;
    }

    private Store activeStore(Integer storeId) {
        if (storeId == null) {
            throw new BadRequestException("Nhân viên bán hàng phải thuộc một cửa hàng đang hoạt động");
        }
        Store store = storeRepository.findById(storeId)
                .orElseThrow(() -> new BadRequestException("Không tìm thấy cửa hàng với ID: " + storeId));
        if (!Boolean.TRUE.equals(store.getIsActive())) {
            throw new ConflictException("Cửa hàng " + store.getStoreName() + " đang ngừng hoạt động");
        }
        return store;
    }

    private static String cleanPhone(String phone) {
        if (phone == null || phone.trim().isEmpty()) {
            return null;
        }
        String clean = phone.trim();
        if (!PHONE_PATTERN.matcher(clean).matches()) {
            throw new BadRequestException("Số điện thoại gồm 10 chữ số và bắt đầu bằng 0");
        }
        return clean;
    }

    private StaffProfile find(Integer staffId) {
        return staffRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên #" + staffId));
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
