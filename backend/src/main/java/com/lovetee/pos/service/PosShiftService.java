package com.lovetee.pos.service;

import com.lovetee.common.exception.BadRequestException;
import com.lovetee.common.exception.ConflictException;
import com.lovetee.common.exception.ResourceNotFoundException;
import com.lovetee.common.response.PageResponse;
import com.lovetee.common.util.MoneyFormat;
import com.lovetee.common.util.Paging;
import com.lovetee.pos.dto.PosShiftDtos.CashMovementRequest;
import com.lovetee.pos.dto.PosShiftDtos.CashMovementView;
import com.lovetee.pos.dto.PosShiftDtos.CloseShiftRequest;
import com.lovetee.pos.dto.PosShiftDtos.OpenShiftRequest;
import com.lovetee.pos.dto.PosShiftDtos.ShiftView;
import com.lovetee.pos.entity.PosCashMovement;
import com.lovetee.pos.entity.PosShift;
import com.lovetee.pos.repository.PosCashMovementRepository;
import com.lovetee.pos.repository.PosReturnRepository;
import com.lovetee.pos.repository.PosShiftRepository;
import com.lovetee.security.AuthenticatedUser;
import com.lovetee.staff.StaffAccessService;
import com.lovetee.staff.StaffAccessService.StaffMember;
import com.lovetee.staff.StaffProfileRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Cash-desk shifts ("mở ca / đóng ca"). A seller (staff or admin) opens a shift with the cash in the drawer before
 * selling; counter invoices and returns made meanwhile belong to it. Closing counts the drawer:
 * <pre>
 *   expected cash = initial cash + cash taken by the shift's invoices − cash given back for returns in the shift
 *                   + cash put in (thu) − cash taken out (chi) without an invoice
 *   difference    = counted cash − expected cash   (a difference must be explained in the note)
 * </pre>
 * Bank transfers and the part of an exchange paid by goods given back never reach the drawer. One open shift per
 * seller (UX_pos_shifts_staff_open); the previous shift must be closed before a new one is opened. The admin may close
 * the shift a seller forgot (counting the drawer for them). A closed shift never changes.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional
public class PosShiftService {

    private final PosShiftRepository shiftRepository;
    private final PosReturnRepository returnRepository;
    private final PosCashMovementRepository movementRepository;
    private final StaffAccessService staffAccessService;
    private final StaffProfileRepository staffProfileRepository;
    private final com.lovetee.schedule.WorkScheduleService scheduleService;
    private final Clock clock;

    /** The open shift of the signed-in seller, or null. */
    @Transactional(readOnly = true)
    public ShiftView currentShift(AuthenticatedUser user) {
        StaffMember seller = staffAccessService.sellerOf(user);
        return shiftRepository.findOpenByStaffId(seller.staffId()).map(shift -> view(shift, seller.staffName())).orElse(null);
    }

    public ShiftView openShift(AuthenticatedUser user, OpenShiftRequest request) {
        StaffMember seller = staffAccessService.sellerOf(user);
        if (shiftRepository.findOpenByStaffId(seller.staffId()).isPresent()) {
            throw new ConflictException("Bạn đang có một ca chưa đóng. Hãy đóng ca đó trước khi mở ca mới.");
        }
        // a staff member sells only during an approved shift of their schedule (the admin at any time)
        Integer scheduleId = seller.isAdmin() ? null : scheduleService.requireOpenable(seller.staffId()).getScheduleId();
        // UX_pos_shifts_staff_open is the last guard against a double click on two devices
        PosShift shift = shiftRepository.saveAndFlush(PosShift.builder()
                .staffId(seller.staffId())
                .scheduleId(scheduleId)
                .openedAt(now())
                .initialCash(request.getInitialCash())
                .build());
        log.info("Staff {} opened shift {} with {}", seller.staffId(), shift.getShiftId(), request.getInitialCash());
        return view(shift, seller.staffName());
    }

    /**
     * Closes a shift: the seller their own, the admin any open shift. The expected cash is computed here, the counted
     * cash and the note are recorded.
     */
    public ShiftView closeShift(AuthenticatedUser user, Integer shiftId, CloseShiftRequest request) {
        StaffMember member = staffAccessService.memberOf(user);
        PosShift shift = shiftRepository.findForUpdate(shiftId)
                .filter(found -> member.isAdmin() || found.getStaffId().equals(member.staffId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ca #" + shiftId));
        if (!shift.isOpen()) {
            throw new ConflictException("Ca #" + shiftId + " đã đóng");
        }
        BigDecimal expected = expectedCash(shift);
        String note = request.getNote() == null || request.getNote().isBlank() ? null : request.getNote().trim();
        // a drawer that does not match must be explained (counted wrong, change given twice...): the admin reads it
        if (request.getActualCash().compareTo(expected) != 0 && note == null) {
            BigDecimal difference = request.getActualCash().subtract(expected);
            throw new BadRequestException(String.format("Tiền đếm %s %s so với hệ thống, vui lòng ghi lý do trước khi đóng ca",
                    difference.signum() > 0 ? "dư" : "thiếu", MoneyFormat.vnd(difference.abs())));
        }
        shift.setExpectedCash(expected);
        shift.setActualCash(request.getActualCash());
        shift.setNote(note);
        shift.setClosedAt(now());
        shiftRepository.save(shift);
        log.info("Shift {} of staff {} closed by account {}: expected {}, actual {}", shiftId, shift.getStaffId(),
                user.accountId(), expected, request.getActualCash());
        return view(shift, nameOf(shift.getStaffId()));
    }

    /**
     * "Lịch sử ca": shifts opened between from and to (dates, inclusive), newest first. The admin sees every seller
     * (staffId filters one); a seller only their own shifts.
     */
    @Transactional(readOnly = true)
    public PageResponse<ShiftView> history(AuthenticatedUser user, Integer staffId, LocalDate from, LocalDate to,
                                           int page, int size) {
        StaffMember member = staffAccessService.memberOf(user);
        Integer onlyStaff = member.isAdmin() ? staffId : staffAccessService.sellerOf(user).staffId();
        int pageSize = Paging.size(size);
        int pageIndex = Paging.page(page);
        Page<PosShift> shifts = shiftRepository.findHistory(onlyStaff,
                from == null ? null : from.atStartOfDay(), to == null ? null : to.plusDays(1).atStartOfDay(),
                PageRequest.of(pageIndex, pageSize));
        Map<Integer, String> names = new HashMap<>();
        staffProfileRepository.findAllById(shifts.map(PosShift::getStaffId).toSet())
                .forEach(profile -> names.put(profile.getStaffId(), profile.getFullName()));
        return PageResponse.of(shifts.map(shift -> view(shift,
                        names.getOrDefault(shift.getStaffId(), "Nhân viên #" + shift.getStaffId()))).getContent(),
                pageIndex, pageSize, shifts.getTotalElements());
    }

    /**
     * "Thu / chi trong ca": records cash put into or taken out of the drawer of the seller's open shift, with its
     * reason. Taking out more than the drawer should hold is refused.
     */
    public ShiftView recordCashMovement(AuthenticatedUser user, CashMovementRequest request) {
        StaffMember seller = staffAccessService.sellerOf(user);
        PosShift shift = requireOpenShift(seller.staffId(), "ghi thu / chi");
        BigDecimal amount = request.getAmount();
        if (PosCashMovement.OUT.equals(request.getType())) {
            BigDecimal inDrawer = expectedCash(shift);
            if (amount.compareTo(inDrawer) > 0) {
                throw new BadRequestException("Két chỉ còn " + MoneyFormat.vnd(inDrawer) + ", không chi được "
                        + MoneyFormat.vnd(amount));
            }
        }
        movementRepository.save(PosCashMovement.builder()
                .shiftId(shift.getShiftId())
                .movementType(request.getType())
                .amount(amount)
                .reason(request.getReason().trim())
                .createdBy(seller.staffId())
                .createdAt(now())
                .build());
        log.info("Shift {}: cash {} {} by staff {} ({})", shift.getShiftId(), request.getType(), amount,
                seller.staffId(), request.getReason().trim());
        return view(shift, seller.staffName());
    }

    /** One shift (open or closed): the seller their own shifts, the admin any. */
    @Transactional(readOnly = true)
    public ShiftView shift(AuthenticatedUser user, Integer shiftId) {
        PosShift shift = visibleShift(user, shiftId);
        return view(shift, nameOf(shift.getStaffId()));
    }

    private PosShift visibleShift(AuthenticatedUser user, Integer shiftId) {
        StaffMember member = staffAccessService.memberOf(user);
        return shiftRepository.findById(shiftId)
                .filter(found -> member.isAdmin() || found.getStaffId().equals(member.staffId()))
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy ca #" + shiftId));
    }

    /** Movements of a shift, oldest first: the seller their own shifts, the admin any. */
    @Transactional(readOnly = true)
    public List<CashMovementView> cashMovements(AuthenticatedUser user, Integer shiftId) {
        PosShift shift = visibleShift(user, shiftId);
        List<PosCashMovement> rows = movementRepository.findByShiftIdOrderByCreatedAtAscMovementIdAsc(shift.getShiftId());
        Map<Integer, String> names = new HashMap<>();
        staffProfileRepository.findAllById(rows.stream().map(PosCashMovement::getCreatedBy).distinct().toList())
                .forEach(profile -> names.put(profile.getStaffId(), profile.getFullName()));
        return rows.stream().map(row -> new CashMovementView(row.getMovementId(), row.getShiftId(), row.getMovementType(),
                row.getAmount(), row.getReason(), names.getOrDefault(row.getCreatedBy(), "Nhân viên #" + row.getCreatedBy()),
                row.getCreatedAt())).toList();
    }

    /**
     * The seller's open shift, locked until the transaction ends (a sale or a return never overlaps the closing).
     * Selling and taking returns need one.
     */
    public PosShift requireOpenShift(Integer staffId, String action) {
        return shiftRepository.findOpenByStaffId(staffId)
                .flatMap(open -> shiftRepository.findForUpdate(open.getShiftId()))
                .filter(PosShift::isOpen)
                .orElseThrow(() -> new ConflictException("Chưa mở ca: hãy mở ca trước khi " + action));
    }

    /** true when the staff member still has an open shift (they cannot be set to "nghỉ việc" then). */
    @Transactional(readOnly = true)
    public boolean hasOpenShift(Integer staffId) {
        return shiftRepository.findOpenByStaffId(staffId).isPresent();
    }

    private BigDecimal expectedCash(PosShift shift) {
        return shift.getInitialCash().add(cashOf(paymentsOf(shift))).subtract(returnRepository.cashRefundsOf(shift.getShiftId()))
                .add(cashIn(shift)).subtract(cashOut(shift));
    }

    private BigDecimal cashIn(PosShift shift) {
        return nonNull(movementRepository.totalOf(shift.getShiftId(), PosCashMovement.IN));
    }

    private BigDecimal cashOut(PosShift shift) {
        return nonNull(movementRepository.totalOf(shift.getShiftId(), PosCashMovement.OUT));
    }

    private static BigDecimal nonNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private Map<String, BigDecimal> paymentsOf(PosShift shift) {
        Map<String, BigDecimal> payments = new TreeMap<>();
        for (Object[] row : shiftRepository.paymentsByMethod(shift.getShiftId())) {
            payments.put((String) row[0], (BigDecimal) row[1]);
        }
        payments.remove(PosService.EXCHANGE); // goods given back for an exchange: no money in the drawer
        return payments;
    }

    private static BigDecimal cashOf(Map<String, BigDecimal> payments) {
        return payments.getOrDefault("cash", BigDecimal.ZERO);
    }

    private ShiftView view(PosShift shift, String staffName) {
        Map<String, BigDecimal> payments = paymentsOf(shift);
        BigDecimal cash = cashOf(payments);
        BigDecimal cashRefunds = returnRepository.cashRefundsOf(shift.getShiftId());
        BigDecimal cashIn = cashIn(shift);
        BigDecimal cashOut = cashOut(shift);
        BigDecimal expected = shift.isOpen() ? shift.getInitialCash().add(cash).subtract(cashRefunds).add(cashIn).subtract(cashOut)
                : shift.getExpectedCash();
        BigDecimal difference = shift.isOpen() || shift.getActualCash() == null || shift.getExpectedCash() == null ? null
                : shift.getActualCash().subtract(shift.getExpectedCash());
        Object[] sales = shiftRepository.salesOf(shift.getShiftId()).stream().findFirst().orElse(new Object[]{0, BigDecimal.ZERO});
        BigDecimal sold = sales[1] == null ? BigDecimal.ZERO : (BigDecimal) sales[1];
        return new ShiftView(shift.getShiftId(), shift.getStaffId(), staffName, shift.getOpenedAt(), shift.getClosedAt(),
                shift.getInitialCash(), cash, cashRefunds, cashIn, cashOut, expected, shift.getActualCash(), difference,
                ((Number) sales[0]).longValue(), sold.subtract(returnRepository.returnedValueOf(shift.getShiftId())),
                payments, shift.getNote(), shift.isOpen());
    }

    private String nameOf(Integer staffId) {
        return staffProfileRepository.findById(staffId).map(profile -> profile.getFullName()).orElse("Nhân viên #" + staffId);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }
}
