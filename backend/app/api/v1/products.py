import csv
import io
import uuid
from decimal import Decimal, InvalidOperation
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.session import get_db
from app.models.catalog import Product, FactoryStock, Category
from app.models.tenant import Tenant, TenantStatus, TenantType
from app.schemas.product import ProductCreate, ProductUpdate, ProductOut
from app.api.deps import get_current_context, require_tenant, CurrentContext

router = APIRouter()
UPLOAD_DIR = Path(__file__).resolve().parents[3] / "uploads" / "products"
ALLOWED_IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
MAX_IMAGE_SIZE = 5 * 1024 * 1024

IMPORT_COLUMNS = {
    "name", "sku", "barcode", "description", "unit", "base_price", "cost_price", "initial_stock"
}


@router.post("", response_model=ProductOut)
def create_product(
    data: ProductCreate,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    if ctx.tenant.type != TenantType.factory and not ctx.is_superadmin:
        raise HTTPException(403, "Only factories can create products")

    product = Product(
        tenant_id=ctx.tenant_id,
        name=data.name,
        sku=data.sku,
        barcode=data.barcode,
        description=data.description,
        category_id=data.category_id,
        unit=data.unit,
        base_price=data.base_price,
        cost_price=data.cost_price,
        attributes=data.attributes,
    )
    db.add(product)
    db.flush()

    stock = FactoryStock(
        tenant_id=ctx.tenant_id,
        product_id=product.id,
        available_quantity=data.initial_stock or Decimal(0),
    )
    db.add(stock)
    db.commit()
    db.refresh(product)

    out = ProductOut.model_validate(product)
    out.available_quantity = stock.available_quantity
    return out


@router.post("/import-csv")
async def import_products_csv(
    file: UploadFile = File(...),
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    if ctx.tenant.type != TenantType.factory and not ctx.is_superadmin:
        raise HTTPException(403, "Only factories can import products")
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Please upload a CSV file")

    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text))
    except UnicodeDecodeError:
        raise HTTPException(400, "CSV must use UTF-8 encoding")

    if not reader.fieldnames:
        raise HTTPException(400, "CSV must include a header row")
    headers = {header.strip().lower() for header in reader.fieldnames if header}
    unknown = headers - IMPORT_COLUMNS
    if unknown:
        raise HTTPException(400, f"Unsupported CSV columns: {', '.join(sorted(unknown))}")
    if "name" not in headers:
        raise HTTPException(400, "CSV must include a name column")

    rows = list(reader)
    if not rows:
        raise HTTPException(400, "CSV does not contain any products")

    existing_skus = {
        sku for (sku,) in db.query(Product.sku).filter(
            Product.tenant_id == ctx.tenant_id,
            Product.sku.isnot(None),
        ).all()
    }
    imported_skus = set()
    products = []
    errors = []

    for row_number, raw_row in enumerate(rows, start=2):
        row = {(key or "").strip().lower(): (value or "").strip() for key, value in raw_row.items()}
        name = row.get("name", "")
        sku = row.get("sku") or None
        if not name:
            errors.append(f"Row {row_number}: name is required")
            continue
        if sku and (sku in existing_skus or sku in imported_skus):
            errors.append(f"Row {row_number}: SKU '{sku}' already exists")
            continue

        try:
            base_price = Decimal(row.get("base_price") or "0")
            cost_price = Decimal(row["cost_price"]) if row.get("cost_price") else None
            initial_stock = Decimal(row.get("initial_stock") or "0")
            if base_price < 0 or (cost_price is not None and cost_price < 0) or initial_stock < 0:
                raise ValueError
        except (InvalidOperation, ValueError):
            errors.append(f"Row {row_number}: price and stock values must be non-negative numbers")
            continue

        imported_skus.add(sku) if sku else None
        products.append(Product(
            tenant_id=ctx.tenant_id,
            name=name,
            sku=sku,
            barcode=row.get("barcode") or None,
            description=row.get("description") or None,
            unit=row.get("unit") or "piece",
            base_price=base_price,
            cost_price=cost_price,
        ))

    if errors:
        raise HTTPException(400, {"message": "No products were imported", "errors": errors})

    try:
        for product, raw_row in zip(products, rows):
            db.add(product)
            db.flush()
            initial_stock = Decimal((raw_row.get("initial_stock") or "0").strip())
            db.add(FactoryStock(
                tenant_id=ctx.tenant_id,
                product_id=product.id,
                available_quantity=initial_stock,
            ))
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(400, "Could not import products. Check that SKUs are unique for this factory.")

    return {"imported": len(products), "message": f"Successfully imported {len(products)} products"}


@router.post("/{product_id}/image", response_model=ProductOut)
async def upload_product_image(
    product_id: str,
    request: Request,
    file: UploadFile = File(...),
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(
        Product.id == product_id,
        Product.tenant_id == ctx.tenant_id,
    ).first()
    if not product or (ctx.tenant.type != TenantType.factory and not ctx.is_superadmin):
        raise HTTPException(404, "Product not found")
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, "Only JPG, PNG, and WebP images are supported")

    content = await file.read()
    if len(content) > MAX_IMAGE_SIZE:
        raise HTTPException(400, "Product images must be 5 MB or smaller")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4()}{ALLOWED_IMAGE_TYPES[file.content_type]}"
    image_path = UPLOAD_DIR / filename
    image_path.write_bytes(content)
    product.image_url = f"{request.base_url}uploads/products/{filename}"
    db.commit()
    db.refresh(product)
    return ProductOut.model_validate(product)


@router.get("", response_model=List[ProductOut])
def list_products(
    tenant_id: Optional[str] = None,
    search: Optional[str] = None,
    ctx: CurrentContext = Depends(get_current_context),
    db: Session = Depends(get_db),
):
    q = db.query(Product).join(Tenant, Product.tenant_id == Tenant.id).filter(
        Product.is_active == True,
        Tenant.type == TenantType.factory,
        Tenant.status == TenantStatus.active,
    )
    if tenant_id:
        q = q.filter(Product.tenant_id == tenant_id)
    elif ctx.tenant and ctx.tenant.type == TenantType.factory:
        q = q.filter(Product.tenant_id == ctx.tenant_id)
    # Businesses can see all active factory products
    if search:
        term = f"%{search}%"
        q = q.filter(
            Product.name.ilike(term)
            | Product.sku.ilike(term)
            | Product.description.ilike(term)
        )
    products = q.order_by(Product.name).all()
    result = []
    for p in products:
        out = ProductOut.model_validate(p)
        out.tenant_name = p.tenant.name if p.tenant else None
        fs = db.query(FactoryStock).filter(FactoryStock.product_id == p.id).first()
        out.available_quantity = fs.available_quantity if fs else Decimal(0)
        result.append(out)
    return result


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: str, db: Session = Depends(get_db), ctx: CurrentContext = Depends(get_current_context)):
    p = db.query(Product).filter(Product.id == product_id).first()
    if not p:
        raise HTTPException(404, "Product not found")
    out = ProductOut.model_validate(p)
    out.tenant_name = p.tenant.name if p.tenant else None
    fs = db.query(FactoryStock).filter(FactoryStock.product_id == p.id).first()
    out.available_quantity = fs.available_quantity if fs else Decimal(0)
    return out


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str,
    data: ProductUpdate,
    ctx: CurrentContext = Depends(require_tenant),
    db: Session = Depends(get_db),
):
    p = db.query(Product).filter(Product.id == product_id, Product.tenant_id == ctx.tenant_id).first()
    if not p:
        raise HTTPException(404, "Product not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    db.commit()
    db.refresh(p)
    return ProductOut.model_validate(p)
