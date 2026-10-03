package com.lovetee.category;
import org.springframework.stereotype.Service;
import java.util.List;
@Service
public class CategoryService {
    private final CategoryRepository repo;
    public CategoryService(CategoryRepository repo) { this.repo = repo; }
    public List<Category> getAll() { return repo.findAll(); }
    public Category create(Category cat) { return repo.save(cat); }
    public Category update(Integer id, Category cat) { cat.setCategoryId(id); return repo.save(cat); }
    public void delete(Integer id) { repo.deleteById(id); }
}