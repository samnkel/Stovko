-- ============================================================
-- STOVKO (Stock'O) - Complete MySQL Database Schema
-- Multi-tenant Inventory & Supply Chain Platform
-- Shared Schema + tenant_id strategy
-- Compatible with MySQL 8.0+ / Workbench
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Drop existing tables if re-running
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS deliveries;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS factory_stock;
DROP TABLE IF EXISTS inventory_items;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS tenant_users;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS tenants;

-- ============================================================
-- 1. TENANTS (Organizations: Business / Factory / Delivery)
-- ============================================================
CREATE TABLE tenants (
    id              CHAR(36) PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    type            ENUM('business', 'factory', 'delivery') NOT NULL,
    status          ENUM('pending', 'active', 'suspended', 'rejected') NOT NULL DEFAULT 'pending',
    registration_number VARCHAR(100) NULL,
    contact_email   VARCHAR(255) NOT NULL,
    contact_phone   VARCHAR(50) NULL,
    address_line1   VARCHAR(255) NULL,
    address_line2   VARCHAR(255) NULL,
    city            VARCHAR(100) NULL,
    province        VARCHAR(100) NULL,
    postal_code     VARCHAR(20) NULL,
    country         VARCHAR(100) DEFAULT 'South Africa',
    logo_url        VARCHAR(500) NULL,
    notes           TEXT NULL,
    approved_by     CHAR(36) NULL,
    approved_at     DATETIME NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_tenants_type (type),
    INDEX idx_tenants_status (status),
    INDEX idx_tenants_email (contact_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. USERS (Global users)
-- ============================================================
CREATE TABLE users (
    id              CHAR(36) PRIMARY KEY,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(255) NOT NULL,
    phone           VARCHAR(50) NULL,
    avatar_url      VARCHAR(500) NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    is_superadmin   BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
    email_verification_token VARCHAR(128) NULL,
    email_verification_sent_at DATETIME NULL,
    last_login_at   DATETIME NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_users_email (email),
    INDEX idx_users_active (is_active),
    INDEX idx_users_verify_token (email_verification_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. TENANT_USERS (User ↔ Tenant membership + role)
-- ============================================================
CREATE TABLE tenant_users (
    id              CHAR(36) PRIMARY KEY,
    tenant_id       CHAR(36) NOT NULL,
    user_id         CHAR(36) NOT NULL,
    role            ENUM('owner', 'manager', 'staff', 'driver', 'viewer') NOT NULL DEFAULT 'staff',
    is_primary      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE KEY uq_tenant_user (tenant_id, user_id),
    CONSTRAINT fk_tu_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
    CONSTRAINT fk_tu_user   FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE CASCADE,
    INDEX idx_tu_user (user_id),
    INDEX idx_tu_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. CATEGORIES (Platform-level, managed by Admin)
-- ============================================================
CREATE TABLE categories (
    id              CHAR(36) PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    slug            VARCHAR(150) NOT NULL UNIQUE,
    parent_id       CHAR(36) NULL,
    description     TEXT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order      INT NOT NULL DEFAULT 0,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_cat_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL,
    INDEX idx_cat_parent (parent_id),
    INDEX idx_cat_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 5. PRODUCTS (Owned by Factory tenants)
-- ============================================================
CREATE TABLE products (
    id              CHAR(36) PRIMARY KEY,
    tenant_id       CHAR(36) NOT NULL,                    -- Factory that owns the product
    category_id     CHAR(36) NULL,
    name            VARCHAR(255) NOT NULL,
    sku             VARCHAR(100) NULL,
    barcode         VARCHAR(100) NULL,
    description     TEXT NULL,
    unit            VARCHAR(50) NOT NULL DEFAULT 'piece',  -- piece, kg, box, liter, pack...
    base_price      DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    cost_price      DECIMAL(12,2) NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    attributes      JSON NULL,                             -- flexible attributes
    image_url       VARCHAR(500) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_prod_tenant   FOREIGN KEY (tenant_id)   REFERENCES tenants(id) ON DELETE CASCADE,
    CONSTRAINT fk_prod_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
    INDEX idx_prod_tenant (tenant_id),
    INDEX idx_prod_category (category_id),
    INDEX idx_prod_sku (sku),
    INDEX idx_prod_active (tenant_id, is_active),
    UNIQUE KEY uq_tenant_sku (tenant_id, sku)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. FACTORY STOCK
-- ============================================================
CREATE TABLE factory_stock (
    id                  CHAR(36) PRIMARY KEY,
    tenant_id           CHAR(36) NOT NULL,                -- Factory
    product_id          CHAR(36) NOT NULL,
    available_quantity  DECIMAL(12,3) NOT NULL DEFAULT 0,
    reserved_quantity   DECIMAL(12,3) NOT NULL DEFAULT 0,
    reorder_level       DECIMAL(12,3) NULL,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_fs_tenant  FOREIGN KEY (tenant_id)  REFERENCES tenants(id)  ON DELETE CASCADE,
    CONSTRAINT fk_fs_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE KEY uq_fs_tenant_product (tenant_id, product_id),
    INDEX idx_fs_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. INVENTORY ITEMS (Business side stock)
-- ============================================================
CREATE TABLE inventory_items (
    id                  CHAR(36) PRIMARY KEY,
    tenant_id           CHAR(36) NOT NULL,                -- Business
    product_id          CHAR(36) NOT NULL,
    current_quantity    DECIMAL(12,3) NOT NULL DEFAULT 0,
    min_quantity        DECIMAL(12,3) NOT NULL DEFAULT 0,  -- low stock alert
    max_quantity        DECIMAL(12,3) NULL,
    location            VARCHAR(100) NULL,                -- shelf / zone
    last_counted_at     DATETIME NULL,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_inv_tenant  FOREIGN KEY (tenant_id)  REFERENCES tenants(id)  ON DELETE CASCADE,
    CONSTRAINT fk_inv_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE KEY uq_inv_tenant_product (tenant_id, product_id),
    INDEX idx_inv_tenant (tenant_id),
    INDEX idx_inv_low_stock (tenant_id, current_quantity, min_quantity)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 8. STOCK MOVEMENTS (Audit trail for inventory)
-- ============================================================
CREATE TABLE stock_movements (
    id                  CHAR(36) PRIMARY KEY,
    tenant_id           CHAR(36) NOT NULL,
    inventory_item_id   CHAR(36) NOT NULL,
    movement_type       ENUM('in', 'out', 'adjustment', 'sale', 'return', 'transfer') NOT NULL,
    quantity            DECIMAL(12,3) NOT NULL,
    previous_quantity   DECIMAL(12,3) NULL,
    new_quantity        DECIMAL(12,3) NULL,
    reference_type      VARCHAR(50) NULL,                 -- 'order', 'manual', 'delivery'
    reference_id        CHAR(36) NULL,
    notes               TEXT NULL,
    created_by          CHAR(36) NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_sm_tenant   FOREIGN KEY (tenant_id)         REFERENCES tenants(id) ON DELETE CASCADE,
    CONSTRAINT fk_sm_item     FOREIGN KEY (inventory_item_id) REFERENCES inventory_items(id) ON DELETE CASCADE,
    CONSTRAINT fk_sm_user     FOREIGN KEY (created_by)        REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_sm_tenant (tenant_id),
    INDEX idx_sm_item (inventory_item_id),
    INDEX idx_sm_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 9. ORDERS (Business → Factory)
-- ============================================================
CREATE TABLE orders (
    id                  CHAR(36) PRIMARY KEY,
    order_number        VARCHAR(50) NOT NULL UNIQUE,
    buyer_tenant_id     CHAR(36) NOT NULL,                -- Business
    seller_tenant_id    CHAR(36) NOT NULL,                -- Factory
    status              ENUM(
                            'draft', 'pending', 'accepted', 'rejected',
                            'processing', 'ready', 'dispatched',
                            'delivered', 'cancelled', 'completed'
                        ) NOT NULL DEFAULT 'draft',
    total_amount        DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    notes               TEXT NULL,
    expected_delivery_date DATE NULL,
    rejection_reason    TEXT NULL,
    created_by          CHAR(36) NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_ord_buyer  FOREIGN KEY (buyer_tenant_id)  REFERENCES tenants(id) ON DELETE RESTRICT,
    CONSTRAINT fk_ord_seller FOREIGN KEY (seller_tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT,
    CONSTRAINT fk_ord_user   FOREIGN KEY (created_by)       REFERENCES users(id)   ON DELETE SET NULL,
    INDEX idx_ord_buyer (buyer_tenant_id),
    INDEX idx_ord_seller (seller_tenant_id),
    INDEX idx_ord_status (status),
    INDEX idx_ord_number (order_number),
    INDEX idx_ord_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 10. ORDER ITEMS
-- ============================================================
CREATE TABLE order_items (
    id              CHAR(36) PRIMARY KEY,
    order_id        CHAR(36) NOT NULL,
    product_id      CHAR(36) NOT NULL,
    quantity        DECIMAL(12,3) NOT NULL,
    unit_price      DECIMAL(12,2) NOT NULL,
    total_price     DECIMAL(14,2) NOT NULL,
    notes           VARCHAR(500) NULL,
    
    CONSTRAINT fk_oi_order   FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
    CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
    INDEX idx_oi_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 11. DELIVERIES
-- ============================================================
CREATE TABLE deliveries (
    id                  CHAR(36) PRIMARY KEY,
    order_id            CHAR(36) NOT NULL,
    delivery_tenant_id  CHAR(36) NOT NULL,                -- Delivery company
    assigned_driver_id  CHAR(36) NULL,                   -- user who is the driver
    status              ENUM(
                            'pending', 'assigned', 'picked_up',
                            'in_transit', 'delivered', 'failed', 'cancelled'
                        ) NOT NULL DEFAULT 'pending',
    pickup_address      TEXT NULL,
    delivery_address    TEXT NULL,
    scheduled_at        DATETIME NULL,
    picked_up_at        DATETIME NULL,
    delivered_at        DATETIME NULL,
    proof_of_delivery   VARCHAR(500) NULL,               -- image URL or notes
    failure_reason      TEXT NULL,
    notes               TEXT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_del_order    FOREIGN KEY (order_id)           REFERENCES orders(id)  ON DELETE CASCADE,
    CONSTRAINT fk_del_tenant   FOREIGN KEY (delivery_tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT,
    CONSTRAINT fk_del_driver   FOREIGN KEY (assigned_driver_id) REFERENCES users(id)   ON DELETE SET NULL,
    INDEX idx_del_order (order_id),
    INDEX idx_del_tenant (delivery_tenant_id),
    INDEX idx_del_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 12. NOTIFICATIONS
-- ============================================================
CREATE TABLE notifications (
    id              CHAR(36) PRIMARY KEY,
    tenant_id       CHAR(36) NULL,                       -- null = system-wide
    user_id         CHAR(36) NULL,
    type            VARCHAR(50) NOT NULL,                 -- 'order', 'stock', 'system', 'promo'
    title           VARCHAR(255) NOT NULL,
    message         TEXT NOT NULL,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    related_type    VARCHAR(50) NULL,
    related_id      CHAR(36) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_notif_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
    CONSTRAINT fk_notif_user   FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE CASCADE,
    INDEX idx_notif_user (user_id, is_read),
    INDEX idx_notif_tenant (tenant_id),
    INDEX idx_notif_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 13. AUDIT LOGS
-- ============================================================
CREATE TABLE audit_logs (
    id              CHAR(36) PRIMARY KEY,
    tenant_id       CHAR(36) NULL,
    user_id         CHAR(36) NULL,
    action          VARCHAR(100) NOT NULL,                -- 'create', 'update', 'delete', 'login'...
    entity_type     VARCHAR(100) NOT NULL,
    entity_id       CHAR(36) NULL,
    old_values      JSON NULL,
    new_values      JSON NULL,
    ip_address      VARCHAR(45) NULL,
    user_agent      VARCHAR(500) NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_audit_tenant (tenant_id),
    INDEX idx_audit_user (user_id),
    INDEX idx_audit_entity (entity_type, entity_id),
    INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- SEED DATA (for immediate testing)
-- ============================================================

-- Super Admin user (password: Admin@123)
-- bcrypt hash for "Admin@123"
INSERT INTO users (id, email, password_hash, full_name, is_superadmin, is_active) VALUES
('11111111-1111-1111-1111-111111111111', 'admin@stovko.co.za', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.G2oQ.Y5qK8qK8q', 'Sam Mpiyonke', TRUE, TRUE);

-- Sample Categories
INSERT INTO categories (id, name, slug, is_active, sort_order) VALUES
('c1111111-1111-1111-1111-111111111111', 'Electronics', 'electronics', TRUE, 1),
('c2222222-2222-2222-2222-222222222222', 'Food & Beverage', 'food-beverage', TRUE, 2),
('c3333333-3333-3333-3333-333333333333', 'Hardware & Tools', 'hardware-tools', TRUE, 3),
('c4444444-4444-4444-4444-444444444444', 'Clothing & Apparel', 'clothing-apparel', TRUE, 4),
('c5555555-5555-5555-5555-555555555555', 'Home & Kitchen', 'home-kitchen', TRUE, 5);

-- ============================================================
-- NOTES FOR WORKBENCH
-- ============================================================
-- 1. Create a database first:
--    CREATE DATABASE stovko CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--    USE stovko;
-- 2. Then run this entire script.
-- 3. Default admin login:
--    Email: admin@stovko.co.za
--    Password: Admin@123   (you must re-hash this properly in the app)
-- ============================================================
