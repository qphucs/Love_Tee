package com.lovetee.dashboard;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class AdminService {
    @Autowired
    private AdminRepository adminRepository;

    public List<Map<String, Object>> getInvoices() {
        return adminRepository.getInvoices();
    }

    public Map<String, Object> getDashboardSummary() {
        return adminRepository.getDashboardSummary();
    }
}
