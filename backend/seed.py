"""
Seed script for stock'O.
Run after creating the database and installing requirements:

  cd backend
  python -m venv venv
  source venv/bin/activate   # or venv\Scripts\activate on Windows
  pip install -r requirements.txt
  python seed.py
"""
from app.db.session import SessionLocal, engine
from app.db.base import Base
from app.core.security import get_password_hash
from app.models.user import User
from app.models.tenant import Tenant, TenantUser, TenantType, TenantStatus, TenantRole
from app.models.catalog import Category, Product, FactoryStock
from decimal import Decimal
import uuid

Base.metadata.create_all(bind=engine)
db = SessionLocal()

def seed():
    # Super Admin
    admin = db.query(User).filter(User.email == "admin@stovko.co.za").first()
    if not admin:
        admin = User(
            id="11111111-1111-1111-1111-111111111111",
            email="admin@stovko.co.za",
            password_hash=get_password_hash("Admin@123"),
            full_name="Sam Mpiyonke",
            is_superadmin=True,
            is_active=True,
            email_verified=True,
        )
        db.add(admin)
        print("Created admin@stovko.co.za / Admin@123")

    # Categories
    cats = [
        ("Electronics", "electronics"),
        ("Food & Beverage", "food-beverage"),
        ("Hardware & Tools", "hardware-tools"),
        ("Clothing & Apparel", "clothing-apparel"),
        ("Home & Kitchen", "home-kitchen"),
    ]
    for name, slug in cats:
        if not db.query(Category).filter(Category.slug == slug).first():
            db.add(Category(name=name, slug=slug, is_active=True))
    db.commit()

    # Sample Factory
    factory = db.query(Tenant).filter(Tenant.contact_email == "factory@stovko.co.za").first()
    if not factory:
        factory_owner = User(
            email="factory@stovko.co.za",
            password_hash=get_password_hash("Factory@123"),
            full_name="Thabo Factory Owner",
            is_active=True,
            email_verified=True,
        )
        db.add(factory_owner)
        db.flush()
        factory = Tenant(
            name="Cape Manufacturing Co",
            type=TenantType.factory,
            status=TenantStatus.active,
            contact_email="factory@stovko.co.za",
            contact_phone="+27 21 555 0100",
            city="Cape Town",
            province="Western Cape",
            approved_at=__import__("datetime").datetime.utcnow(),
        )
        db.add(factory)
        db.flush()
        db.add(TenantUser(tenant_id=factory.id, user_id=factory_owner.id, role=TenantRole.owner, is_primary=True))
        print("Created factory@stovko.co.za / Factory@123")

        # Sample products
        products_data = [
            ("Wireless Headphones", "WH-100", Decimal("450.00"), 200),
            ("Smart Watch Series 5", "SW-500", Decimal("1299.00"), 80),
            ("Portable Speaker", "PS-200", Decimal("350.00"), 150),
            ("Laptop Stand", "LS-050", Decimal("199.00"), 300),
            ("Phone Charger", "PC-020", Decimal("89.00"), 500),
        ]
        for name, sku, price, qty in products_data:
            p = Product(
                tenant_id=factory.id,
                name=name,
                sku=sku,
                unit="piece",
                base_price=price,
                is_active=True,
            )
            db.add(p)
            db.flush()
            db.add(FactoryStock(tenant_id=factory.id, product_id=p.id, available_quantity=Decimal(qty)))
        print("Created sample products")

    # Sample Business
    business = db.query(Tenant).filter(Tenant.contact_email == "shop@stovko.co.za").first()
    if not business:
        biz_owner = User(
            email="shop@stovko.co.za",
            password_hash=get_password_hash("Shop@123"),
            full_name="Lerato Shop Owner",
            is_active=True,
            email_verified=True,
        )
        db.add(biz_owner)
        db.flush()
        business = Tenant(
            name="Lerato's Corner Store",
            type=TenantType.business,
            status=TenantStatus.active,
            contact_email="shop@stovko.co.za",
            contact_phone="+27 11 555 0200",
            city="Johannesburg",
            province="Gauteng",
            approved_at=__import__("datetime").datetime.utcnow(),
        )
        db.add(business)
        db.flush()
        db.add(TenantUser(tenant_id=business.id, user_id=biz_owner.id, role=TenantRole.owner, is_primary=True))
        print("Created shop@stovko.co.za / Shop@123")

    db.commit()
    print("\n✅ Seed complete!")
    print("Login credentials:")
    print("  Admin:   admin@stovko.co.za  / Admin@123")
    print("  Factory: factory@stovko.co.za / Factory@123")
    print("  Shop:    shop@stovko.co.za    / Shop@123")

if __name__ == "__main__":
    seed()
    db.close()
