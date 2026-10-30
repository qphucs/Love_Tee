package com.lovetee.custominquiry.repository;

import com.lovetee.custominquiry.entity.CustomSample;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomSampleRepository extends JpaRepository<CustomSample, Integer> {

    List<CustomSample> findByIsActiveTrueOrderByDisplayOrderAscSampleIdAsc();

    List<CustomSample> findAllByOrderByDisplayOrderAscSampleIdAsc();
}
