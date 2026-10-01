-- Dữ liệu mẫu tự động thêm khi ứng dụng chạy
-- Mật khẩu mặc định có thể là '123456' đã được mã hóa bằng BCrypt
INSERT INTO accounts (email, password_hash, role, status, created_at, updated_at) 
VALUES 
('admin@lovetee.com', '$2a$10$wY6.72x8Yn0Vz9m9xI7Vp.4G/24O2L./8j2v2Vw5P1cTq1o.vVfA6', 'admin', 'active', GETDATE(), GETDATE()),
('customer@lovetee.com', '$2a$10$wY6.72x8Yn0Vz9m9xI7Vp.4G/24O2L./8j2v2Vw5P1cTq1o.vVfA6', 'customer', 'active', GETDATE(), GETDATE());
