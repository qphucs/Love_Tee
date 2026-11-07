package com.lovetee.category;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/** Parent / child relations of the categories (a small table, read whole). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryTree {

    private final CategoryRepository categoryRepository;

    /** The category and every category below it; null for a null id (no filter). */
    public Set<Integer> withDescendants(Integer categoryId) {
        if (categoryId == null) {
            return null;
        }
        Map<Integer, List<Integer>> children = new HashMap<>();
        for (Category category : categoryRepository.findAll()) {
            if (category.getParentId() != null) {
                children.computeIfAbsent(category.getParentId(), key -> new ArrayList<>()).add(category.getCategoryId());
            }
        }
        Set<Integer> result = new LinkedHashSet<>();
        Deque<Integer> queue = new ArrayDeque<>(List.of(categoryId));
        while (!queue.isEmpty()) {
            Integer current = queue.poll();
            if (result.add(current)) {
                queue.addAll(children.getOrDefault(current, List.of()));
            }
        }
        return result;
    }
}
