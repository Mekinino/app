from dotenv import load_dotenv
from pathlib import Path
import os

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta
import uuid
import logging
import bcrypt
import jwt
import stripe
import httpx

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or "sk_test_emergent"
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "")

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = "HS256"
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")

app = FastAPI()
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("parque")


def now_utc():
    return datetime.now(timezone.utc)


def new_id(prefix="id"):
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode(), hashed.encode())
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "type": "access",
               "exp": now_utc() + timedelta(days=7)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def set_auth_cookie(response: Response, token: str):
    response.set_cookie(key="access_token", value=token, httponly=True,
                        secure=True, samesite="none", max_age=604800, path="/")


async def get_user_by_id(user_id: str):
    return await db.users.find_one({"id": user_id}, {"_id": 0})


async def _user_from_jwt(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            return None
        return await get_user_by_id(payload["sub"])
    except jwt.PyJWTError:
        return None


async def _user_from_session(session_token: str):
    sess = await db.user_sessions.find_one({"session_token": session_token})
    if not sess:
        return None
    exp = sess["expires_at"]
    if isinstance(exp, str):
        exp = datetime.fromisoformat(exp)
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= now_utc():
        return None
    return await get_user_by_id(sess["user_id"])


async def get_current_user(request: Request):
    session_token = request.cookies.get("session_token")
    if session_token:
        user = await _user_from_session(session_token)
        if user:
            return user

    token = request.cookies.get("access_token")
    if token:
        user = await _user_from_jwt(token)
        if user:
            return user

    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        candidate = auth_header[7:]
        user = await _user_from_session(candidate) or await _user_from_jwt(candidate)
        if user:
            return user

    raise HTTPException(status_code=401, detail="Não autenticado")


async def require_staff(request: Request):
    user = await get_current_user(request)
    if user.get("role") not in ("admin", "employee"):
        raise HTTPException(status_code=403, detail="Acesso restrito à equipe")
    return user


async def require_admin(request: Request):
    user = await get_current_user(request)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Acesso restrito ao administrador")
    return user


def public_user(u: dict) -> dict:
    return {k: u.get(k) for k in ("id", "email", "name", "role", "picture", "phone", "cpf", "created_at")}


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class RegisterInput(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    phone: Optional[str] = None
    cpf: Optional[str] = None


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class DayToggleInput(BaseModel):
    date: str
    is_open: bool
    is_holiday: bool = False
    note: Optional[str] = None


class LodgingInput(BaseModel):
    name: str
    description: str = ""
    price_per_night: float
    capacity: int = 2
    quantity: int = 1
    images: List[str] = []
    amenities: List[str] = []
    active: bool = True


class SettingsInput(BaseModel):
    park_name: Optional[str] = None
    tagline: Optional[str] = None
    about_text: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    instagram: Optional[str] = None
    opening_hours: Optional[str] = None
    rules_text: Optional[str] = None
    price_weekday: Optional[float] = None
    price_weekend: Optional[float] = None
    price_child: Optional[float] = None
    hero_image: Optional[str] = None


class RoleInput(BaseModel):
    role: Literal["customer", "employee", "admin"]


class WristbandCheckoutInput(BaseModel):
    date: str
    adults: int = Field(0, ge=0)
    children: int = Field(0, ge=0)
    coupon_code: Optional[str] = None
    origin_url: str


class LodgingCheckoutInput(BaseModel):
    lodging_id: str
    check_in: str
    check_out: str
    guests: int = Field(1, ge=1)
    coupon_code: Optional[str] = None
    origin_url: str


class CouponInput(BaseModel):
    code: str
    kind: Literal["percent", "fixed"] = "percent"
    value: float = Field(gt=0)
    applies_to: Literal["wristband", "lodging", "both"] = "both"
    active: bool = True
    valid_from: Optional[str] = None
    valid_to: Optional[str] = None
    max_uses: int = 0
    description: Optional[str] = None


class CouponValidateInput(BaseModel):
    code: str
    applies_to: Literal["wristband", "lodging"]
    subtotal: float


class GalleryInput(BaseModel):
    url: str
    caption: Optional[str] = ""


# ---------------------------------------------------------------------------
# Defaults / seed
# ---------------------------------------------------------------------------
DEFAULT_SETTINGS = {
    "id": "site",
    "park_name": "Parque Aquático Ribeiro dos Oliveiras",
    "tagline": "O paraíso tropical da sua família em um só lugar",
    "about_text": "Diversão garantida para toda a família! Tobogãs radicais, piscinas de ondas, área infantil e chalés aconchegantes para você aproveitar dias inesquecíveis.",
    "phone": "(00) 0000-0000",
    "whatsapp": "5500000000000",
    "email": "contato@parqueribeirodosoliveiras.com.br",
    "address": "Estrada do Parque, s/n - Zona Rural",
    "instagram": "@parqueribeirodosoliveiras",
    "opening_hours": "09:00 às 17:30",
    "rules_text": "É obrigatório o uso de trajes de banho adequados. Crianças pagam meia mediante apresentação de documento de identidade. Proibida a entrada de alimentos e bebidas.",
    "price_weekday": 40.0,
    "price_weekend": 50.0,
    "price_child": 30.0,
    "hero_image": "https://images.unsplash.com/photo-1704668961045-831f565e62bd?crop=entropy&cs=srgb&fm=jpg&q=85",
}


async def seed():
    await db.users.create_index("email", unique=True)
    await db.user_sessions.create_index("session_token")
    await db.operating_days.create_index("date", unique=True)

    if not await db.settings.find_one({"id": "site"}):
        await db.settings.insert_one(dict(DEFAULT_SETTINGS))

    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com").lower()
    admin_pw = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "id": new_id("user"), "email": admin_email, "name": "Administrador",
            "password_hash": hash_password(admin_pw), "role": "admin",
            "auth_provider": "password", "picture": None, "phone": None, "cpf": None,
            "created_at": now_utc().isoformat()})
    elif not existing.get("password_hash") or not verify_password(admin_pw, existing["password_hash"]):
        await db.users.update_one({"email": admin_email},
                                  {"$set": {"password_hash": hash_password(admin_pw), "role": "admin"}})

    if await db.lodging.count_documents({}) == 0:
        samples = [
            {"name": "Chalé Família", "description": "Amplo chalé para até 6 pessoas, com varanda e vista para o parque.",
             "price_per_night": 350.0, "capacity": 6, "quantity": 3,
             "images": ["https://images.unsplash.com/photo-1566665797739-1674de7a421a?crop=entropy&cs=srgb&fm=jpg&q=85",
                        "https://images.unsplash.com/photo-1631049421450-348ccd7f8949?crop=entropy&cs=srgb&fm=jpg&q=85"],
             "amenities": ["Café da manhã incluso", "Ar-condicionado", "Acesso livre ao parque", "Wi-Fi"]},
            {"name": "Suíte Master Casal", "description": "Suíte romântica para casais, com hidromassagem e café da manhã.",
             "price_per_night": 290.0, "capacity": 2, "quantity": 4,
             "images": ["https://images.unsplash.com/photo-1559841644-08984562005a?crop=entropy&cs=srgb&fm=jpg&q=85"],
             "amenities": ["Café da manhã incluso", "Hidromassagem", "Ar-condicionado", "Wi-Fi"]},
            {"name": "Bangalô Tropical", "description": "Bangalô cercado por natureza, ideal para relaxar.",
             "price_per_night": 220.0, "capacity": 4, "quantity": 5,
             "images": ["https://images.unsplash.com/photo-1618681850501-6e1aae4f916f?crop=entropy&cs=srgb&fm=jpg&q=85"],
             "amenities": ["Café da manhã incluso", "Ventilador", "Acesso livre ao parque"]},
        ]
        for s in samples:
            s.update({"id": new_id("lodg"), "active": True, "created_at": now_utc().isoformat()})
            await db.lodging.insert_one(s)

    Path("/app/memory/test_credentials.md").parent.mkdir(parents=True, exist_ok=True)
    Path("/app/memory/test_credentials.md").write_text(
        f"""# Test Credentials

## Admin (owner)
- Email: {admin_email}
- Senha: {admin_pw}
- Role: admin

## Auth
- Email/senha (JWT) e Google OAuth (Emergent) suportados.
- Endpoints: /api/auth/register, /api/auth/login, /api/auth/logout, /api/auth/me, /api/auth/google/session

## Notes
- Novos cadastros recebem role "customer".
- Admin promove usuarios via PUT /api/admin/users/{{id}}/role.
- Stripe: sandbox (test). Cartao de teste 4242 4242 4242 4242, validade futura, qualquer CVC.
"""
    )


@app.on_event("startup")
async def _startup():
    await seed()


# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------
@api.post("/auth/register")
async def register(inp: RegisterInput, response: Response):
    email = inp.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="E-mail já cadastrado")
    uid = new_id("user")
    doc = {"id": uid, "email": email, "name": inp.name,
           "password_hash": hash_password(inp.password), "role": "customer",
           "auth_provider": "password", "picture": None,
           "phone": inp.phone, "cpf": inp.cpf, "created_at": now_utc().isoformat()}
    await db.users.insert_one(doc)
    set_auth_cookie(response, create_access_token(uid, email))
    return public_user(doc)


@api.post("/auth/login")
async def login(inp: LoginInput, response: Response):
    email = inp.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash") or not verify_password(inp.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="E-mail ou senha inválidos")
    set_auth_cookie(response, create_access_token(user["id"], email))
    return public_user(user)


@api.post("/auth/google/session")
async def google_session(request: Request, response: Response):
    session_id = request.headers.get("X-Session-ID")
    if not session_id:
        raise HTTPException(status_code=400, detail="Session ID ausente")
    async with httpx.AsyncClient() as hc:
        r = await hc.get("https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                         headers={"X-Session-ID": session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Falha na autenticação Google")
    data = r.json()
    email = data["email"].lower()
    user = await db.users.find_one({"email": email})
    if not user:
        uid = new_id("user")
        user = {"id": uid, "email": email, "name": data.get("name", email),
                "password_hash": None, "role": "customer", "auth_provider": "google",
                "picture": data.get("picture"), "phone": None, "cpf": None,
                "created_at": now_utc().isoformat()}
        await db.users.insert_one(user)
    else:
        await db.users.update_one({"id": user["id"]},
                                  {"$set": {"picture": data.get("picture", user.get("picture"))}})
    session_token = data["session_token"]
    await db.user_sessions.insert_one({
        "user_id": user["id"], "session_token": session_token,
        "expires_at": (now_utc() + timedelta(days=7)).isoformat(), "created_at": now_utc().isoformat()})
    response.set_cookie(key="session_token", value=session_token, httponly=True,
                        secure=True, samesite="none", max_age=604800, path="/")
    return public_user(user)


@api.get("/auth/me")
async def me(request: Request):
    user = await get_current_user(request)
    return public_user(user)


@api.post("/auth/logout")
async def logout(request: Request, response: Response):
    st = request.cookies.get("session_token")
    if st:
        await db.user_sessions.delete_one({"session_token": st})
    response.delete_cookie("session_token", path="/")
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Settings (customization)
# ---------------------------------------------------------------------------
@api.get("/settings")
async def get_settings():
    s = await db.settings.find_one({"id": "site"}, {"_id": 0})
    return s or DEFAULT_SETTINGS


@api.put("/settings")
async def update_settings(inp: SettingsInput, user=Depends(require_admin)):
    patch = {k: v for k, v in inp.model_dump().items() if v is not None}
    await db.settings.update_one({"id": "site"}, {"$set": patch}, upsert=True)
    return await db.settings.find_one({"id": "site"}, {"_id": 0})


# ---------------------------------------------------------------------------
# Operating calendar
# ---------------------------------------------------------------------------
@api.get("/operating-days")
async def operating_days(start: Optional[str] = None, end: Optional[str] = None):
    q = {}
    if start and end:
        q = {"date": {"$gte": start, "$lte": end}}
    return await db.operating_days.find(q, {"_id": 0}).to_list(1000)


@api.post("/operating-days")
async def set_operating_day(inp: DayToggleInput, user=Depends(require_staff)):
    doc = {"date": inp.date, "is_open": inp.is_open, "is_holiday": inp.is_holiday,
           "note": inp.note, "updated_by": user["email"], "updated_at": now_utc().isoformat()}
    await db.operating_days.update_one({"date": inp.date}, {"$set": doc}, upsert=True)
    return doc


async def _day_info(date_str: str):
    doc = await db.operating_days.find_one({"date": date_str}, {"_id": 0})
    d = datetime.strptime(date_str, "%Y-%m-%d").date()
    return {"is_open": bool(doc and doc.get("is_open")),
            "is_weekend": d.weekday() >= 5,
            "is_holiday": bool(doc and doc.get("is_holiday"))}


# ---------------------------------------------------------------------------
# Lodging
# ---------------------------------------------------------------------------
@api.get("/lodging")
async def list_lodging(all: bool = False):
    q = {} if all else {"active": True}
    return await db.lodging.find(q, {"_id": 0}).to_list(100)


@api.post("/lodging")
async def create_lodging(inp: LodgingInput, user=Depends(require_admin)):
    doc = inp.model_dump()
    doc.update({"id": new_id("lodg"), "created_at": now_utc().isoformat()})
    await db.lodging.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@api.put("/lodging/{lid}")
async def update_lodging(lid: str, inp: LodgingInput, user=Depends(require_admin)):
    await db.lodging.update_one({"id": lid}, {"$set": inp.model_dump()})
    return await db.lodging.find_one({"id": lid}, {"_id": 0})


@api.delete("/lodging/{lid}")
async def delete_lodging(lid: str, user=Depends(require_admin)):
    await db.lodging.delete_one({"id": lid})
    return {"ok": True}


@api.get("/lodging/{lid}/availability")
async def lodging_availability(lid: str, check_in: str, check_out: str):
    lodg = await db.lodging.find_one({"id": lid}, {"_id": 0})
    if not lodg:
        raise HTTPException(404, "Acomodação não encontrada")
    overlapping = await db.bookings.count_documents({
        "lodging_id": lid, "status": {"$in": ["paid", "pending"]},
        "check_in": {"$lt": check_out}, "check_out": {"$gt": check_in}})
    return {"available": overlapping < lodg.get("quantity", 1),
            "units_total": lodg.get("quantity", 1), "units_booked": overlapping}


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
async def _resolve_coupon(code, applies_to, subtotal):
    """Returns (discount_value, coupon_doc). Raises HTTPException if invalid."""
    if not code:
        return 0.0, None
    c = await db.coupons.find_one({"code": code.strip().upper()}, {"_id": 0})
    if not c or not c.get("active"):
        raise HTTPException(400, "Cupom inválido")
    if c["applies_to"] not in (applies_to, "both"):
        raise HTTPException(400, "Cupom não válido para este tipo de compra")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if c.get("valid_from") and today < c["valid_from"]:
        raise HTTPException(400, "Cupom ainda não está válido")
    if c.get("valid_to") and today > c["valid_to"]:
        raise HTTPException(400, "Cupom expirado")
    if c.get("max_uses") and c.get("used_count", 0) >= c["max_uses"]:
        raise HTTPException(400, "Cupom esgotado")
    discount = subtotal * c["value"] / 100 if c["kind"] == "percent" else c["value"]
    discount = min(discount, subtotal)
    return round(discount, 2), c


@api.post("/coupons/validate")
async def coupon_validate(inp: CouponValidateInput):
    discount, c = await _resolve_coupon(inp.code, inp.applies_to, inp.subtotal)
    return {"valid": True, "discount": discount, "total": round(inp.subtotal - discount, 2),
            "code": c["code"], "description": c.get("description")}


@api.get("/coupons")
async def list_coupons(user=Depends(require_admin)):
    return await db.coupons.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/coupons")
async def create_coupon(inp: CouponInput, user=Depends(require_admin)):
    code = inp.code.strip().upper()
    if await db.coupons.find_one({"code": code}):
        raise HTTPException(400, "Já existe um cupom com esse código")
    doc = inp.model_dump()
    doc["code"] = code
    doc.update({"id": new_id("coup"), "used_count": 0, "created_at": now_utc().isoformat()})
    await db.coupons.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@api.put("/coupons/{cid}")
async def update_coupon(cid: str, inp: CouponInput, user=Depends(require_admin)):
    patch = inp.model_dump()
    patch["code"] = inp.code.strip().upper()
    await db.coupons.update_one({"id": cid}, {"$set": patch})
    return await db.coupons.find_one({"id": cid}, {"_id": 0})


@api.delete("/coupons/{cid}")
async def delete_coupon(cid: str, user=Depends(require_admin)):
    await db.coupons.delete_one({"id": cid})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Gallery (park photos)
# ---------------------------------------------------------------------------
@api.get("/gallery")
async def list_gallery():
    return await db.gallery.find({}, {"_id": 0}).sort("created_at", 1).to_list(200)


@api.post("/gallery")
async def add_gallery(inp: GalleryInput, user=Depends(require_admin)):
    doc = inp.model_dump()
    doc.update({"id": new_id("photo"), "created_at": now_utc().isoformat()})
    await db.gallery.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}


@api.delete("/gallery/{gid}")
async def delete_gallery(gid: str, user=Depends(require_admin)):
    await db.gallery.delete_one({"id": gid})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Payments — Stripe checkout (BRL, DIY tax)
# ---------------------------------------------------------------------------
async def _create_checkout(line_items, metadata, amount, origin_url, discount=0.0):
    kwargs = dict(
        line_items=line_items,
        mode="payment",
        success_url=f"{origin_url}/pagamento/sucesso?session_id={{CHECKOUT_SESSION_ID}}",
        cancel_url=f"{origin_url}/pagamento/cancelado",
        metadata=metadata,
    )
    if discount and discount > 0:
        coupon = stripe.Coupon.create(amount_off=int(round(discount * 100)), currency="brl", duration="once")
        kwargs["discounts"] = [{"coupon": coupon.id}]
    session = stripe.checkout.Session.create(**kwargs)
    await db.payment_transactions.insert_one({
        "session_id": session.id, "amount": amount, "currency": "brl",
        "metadata": metadata, "status": "initiated", "payment_status": "pending",
        "created_at": now_utc().isoformat(), "updated_at": now_utc().isoformat()})
    return session


@api.post("/checkout/wristband")
async def checkout_wristband(inp: WristbandCheckoutInput, request: Request):
    user = await get_current_user(request)
    if inp.adults + inp.children <= 0:
        raise HTTPException(400, "Selecione ao menos uma pulseira")
    info = await _day_info(inp.date)
    if not info["is_open"]:
        raise HTTPException(400, "O parque não está aberto na data selecionada")
    settings = await db.settings.find_one({"id": "site"}, {"_id": 0})
    adult_price = settings["price_weekend"] if (info["is_weekend"] or info["is_holiday"]) else settings["price_weekday"]
    child_price = settings["price_child"]
    subtotal = adult_price * inp.adults + child_price * inp.children
    discount, coupon = await _resolve_coupon(inp.coupon_code, "wristband", subtotal)
    total = round(subtotal - discount, 2)

    order_id = new_id("order")
    line_items = []
    tag = "Fim de semana/Feriado" if (info["is_weekend"] or info["is_holiday"]) else "Dia útil"
    if inp.adults:
        line_items.append({"price_data": {"currency": "brl",
            "product_data": {"name": f"Pulseira Adulto ({tag}) - {inp.date}"},
            "unit_amount": int(round(adult_price * 100))}, "quantity": inp.adults})
    if inp.children:
        line_items.append({"price_data": {"currency": "brl",
            "product_data": {"name": f"Pulseira Infantil - {inp.date}"},
            "unit_amount": int(round(child_price * 100))}, "quantity": inp.children})

    metadata = {"type": "wristband", "order_id": order_id, "user_id": user["id"],
                "coupon": coupon["code"] if coupon else ""}
    session = await _create_checkout(line_items, metadata, total, inp.origin_url, discount=discount)

    await db.wristband_orders.insert_one({
        "id": order_id, "user_id": user["id"], "user_email": user["email"],
        "user_name": user["name"], "date": inp.date, "adults": inp.adults,
        "children": inp.children, "adult_price": adult_price, "child_price": child_price,
        "subtotal": subtotal, "discount": discount, "coupon_code": coupon["code"] if coupon else None,
        "total": total, "status": "pending", "session_id": session.id,
        "ticket_code": new_id("TKT").upper(), "checked_in": False,
        "created_at": now_utc().isoformat()})
    return {"checkout_url": session.url, "session_id": session.id}


@api.post("/checkout/lodging")
async def checkout_lodging(inp: LodgingCheckoutInput, request: Request):
    user = await get_current_user(request)
    lodg = await db.lodging.find_one({"id": inp.lodging_id}, {"_id": 0})
    if not lodg:
        raise HTTPException(404, "Acomodação não encontrada")
    ci = datetime.strptime(inp.check_in, "%Y-%m-%d").date()
    co = datetime.strptime(inp.check_out, "%Y-%m-%d").date()
    nights = (co - ci).days
    if nights <= 0:
        raise HTTPException(400, "Datas inválidas")
    avail = await db.bookings.count_documents({
        "lodging_id": inp.lodging_id, "status": {"$in": ["paid", "pending"]},
        "check_in": {"$lt": inp.check_out}, "check_out": {"$gt": inp.check_in}})
    if avail >= lodg.get("quantity", 1):
        raise HTTPException(400, "Sem disponibilidade para as datas selecionadas")
    subtotal = lodg["price_per_night"] * nights
    discount, coupon = await _resolve_coupon(inp.coupon_code, "lodging", subtotal)
    total = round(subtotal - discount, 2)
    booking_id = new_id("book")
    line_items = [{"price_data": {"currency": "brl",
        "product_data": {"name": f"{lodg['name']} — {nights} diária(s) ({inp.check_in} a {inp.check_out})"},
        "unit_amount": int(round(lodg["price_per_night"] * 100))}, "quantity": nights}]
    metadata = {"type": "lodging", "booking_id": booking_id, "user_id": user["id"],
                "coupon": coupon["code"] if coupon else ""}
    session = await _create_checkout(line_items, metadata, total, inp.origin_url, discount=discount)

    await db.bookings.insert_one({
        "id": booking_id, "user_id": user["id"], "user_email": user["email"],
        "user_name": user["name"], "lodging_id": inp.lodging_id, "lodging_name": lodg["name"],
        "check_in": inp.check_in, "check_out": inp.check_out, "nights": nights,
        "guests": inp.guests, "subtotal": subtotal, "discount": discount,
        "coupon_code": coupon["code"] if coupon else None, "total": total, "status": "pending",
        "session_id": session.id, "created_at": now_utc().isoformat()})
    return {"checkout_url": session.url, "session_id": session.id}


async def _mark_paid(session_id: str):
    tx = await db.payment_transactions.find_one({"session_id": session_id})
    if not tx or tx.get("payment_status") == "paid":
        return
    await db.payment_transactions.update_one(
        {"session_id": session_id, "payment_status": {"$ne": "paid"}},
        {"$set": {"status": "completed", "payment_status": "paid", "updated_at": now_utc().isoformat()}})
    await db.wristband_orders.update_one({"session_id": session_id}, {"$set": {"status": "paid"}})
    await db.bookings.update_one({"session_id": session_id}, {"$set": {"status": "paid"}})
    code = (tx.get("metadata") or {}).get("coupon")
    if code:
        await db.coupons.update_one({"code": code}, {"$inc": {"used_count": 1}})


@api.get("/payments/status/{session_id}")
async def payment_status(session_id: str):
    tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if not tx:
        raise HTTPException(404, "Transação não encontrada")
    if tx.get("payment_status") != "paid":
        try:
            s = stripe.checkout.Session.retrieve(session_id)
            if s.payment_status == "paid" or s.status == "complete":
                await _mark_paid(session_id)
                tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
        except stripe.error.StripeError:
            pass
    return {"session_id": tx["session_id"], "status": tx["status"],
            "payment_status": tx["payment_status"]}


@api.post("/stripe/webhook")
async def stripe_webhook(request: Request):
    payload = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        event = stripe.Webhook.construct_event(payload, sig, STRIPE_WEBHOOK_SECRET)
    except Exception:
        raise HTTPException(400, "Assinatura inválida")
    obj = event["data"]["object"]
    if event["type"] in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        await _mark_paid(obj["id"])
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Customer data
# ---------------------------------------------------------------------------
@api.get("/my/orders")
async def my_orders(request: Request):
    user = await get_current_user(request)
    return await db.wristband_orders.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api.get("/my/bookings")
async def my_bookings(request: Request):
    user = await get_current_user(request)
    return await db.bookings.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)


# ---------------------------------------------------------------------------
# Admin / staff
# ---------------------------------------------------------------------------
@api.get("/admin/orders")
async def admin_orders(user=Depends(require_staff)):
    return await db.wristband_orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.get("/admin/bookings")
async def admin_bookings(user=Depends(require_staff)):
    return await db.bookings.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.get("/admin/users")
async def admin_users(user=Depends(require_admin)):
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(1000)


@api.put("/admin/users/{uid}/role")
async def set_role(uid: str, inp: RoleInput, user=Depends(require_admin)):
    await db.users.update_one({"id": uid}, {"$set": {"role": inp.role}})
    return {"ok": True}


@api.post("/admin/validate-ticket")
async def validate_ticket(request: Request, user=Depends(require_staff)):
    body = await request.json()
    code = (body.get("ticket_code") or "").strip().upper()
    if not code:
        raise HTTPException(400, "Informe o código do ingresso")
    order = await db.wristband_orders.find_one({"ticket_code": code}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Ingresso não encontrado")
    if order["status"] != "paid":
        return {"valid": False, "reason": "Pagamento não confirmado", "order": order}
    already = order.get("checked_in")
    if not already:
        await db.wristband_orders.update_one({"ticket_code": code},
            {"$set": {"checked_in": True, "checked_in_at": now_utc().isoformat()}})
    return {"valid": True, "already_used": already, "order": order}


@api.get("/admin/report")
async def admin_report(user=Depends(require_staff)):
    orders = await db.wristband_orders.find({"status": "paid"}, {"_id": 0}).to_list(5000)
    bookings = await db.bookings.find({"status": "paid"}, {"_id": 0}).to_list(5000)
    wb_total = sum(o["total"] for o in orders)
    bk_total = sum(b["total"] for b in bookings)
    return {
        "wristband_revenue": wb_total, "wristband_count": len(orders),
        "wristband_people": sum(o["adults"] + o["children"] for o in orders),
        "lodging_revenue": bk_total, "lodging_count": len(bookings),
        "total_revenue": wb_total + bk_total,
        "customers": await db.users.count_documents({"role": "customer"}),
    }


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)
