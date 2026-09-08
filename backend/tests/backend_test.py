"""End-to-end backend tests for Parque Aquático Ribeiro dos Oliveiras."""
import os
import time
from pathlib import Path
from datetime import date, timedelta

import pytest
import requests
from dotenv import load_dotenv

# Load credentials from the backend .env (never hardcode secrets in source).
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://parque-oliveiras.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = os.environ["ADMIN_EMAIL"]
ADMIN_PASSWORD = os.environ["ADMIN_PASSWORD"]


# ------------------------ fixtures ------------------------
@pytest.fixture(scope="session")
def admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="session")
def customer_session():
    s = requests.Session()
    email = f"test_customer_{int(time.time())}@example.com"
    r = s.post(f"{API}/auth/register",
               json={"name": "TEST Customer", "email": email, "password": "senha123"}, timeout=15)
    assert r.status_code == 200, f"customer register failed: {r.status_code} {r.text}"
    s.customer_email = email
    return s


# ------------------------ health / settings ------------------------
class TestBasics:
    def test_get_settings(self):
        r = requests.get(f"{API}/settings", timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["park_name"]
        assert isinstance(d["price_weekday"], (int, float))

    def test_list_lodging_public(self):
        r = requests.get(f"{API}/lodging", timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ------------------------ auth ------------------------
class TestAuth:
    def test_admin_login_and_me(self, admin_session):
        r = admin_session.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=10)
        assert r.status_code == 401

    def test_register_customer(self, customer_session):
        r = customer_session.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 200
        assert r.json()["role"] == "customer"

    def test_me_without_cookie(self):
        r = requests.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 401


# ------------------------ operating days ------------------------
FUTURE_OPEN = (date.today() + timedelta(days=10)).isoformat()
FUTURE_CLOSED = (date.today() + timedelta(days=11)).isoformat()


class TestOperatingDays:
    def test_customer_cannot_toggle(self, customer_session):
        r = customer_session.post(f"{API}/operating-days",
                                  json={"date": FUTURE_OPEN, "is_open": True}, timeout=10)
        assert r.status_code == 403

    def test_admin_open_day(self, admin_session):
        r = admin_session.post(f"{API}/operating-days",
                               json={"date": FUTURE_OPEN, "is_open": True, "is_holiday": False}, timeout=10)
        assert r.status_code == 200
        # verify via GET
        r2 = requests.get(f"{API}/operating-days", params={"start": FUTURE_OPEN, "end": FUTURE_OPEN}, timeout=10)
        assert r2.status_code == 200
        days = r2.json()
        assert any(d["date"] == FUTURE_OPEN and d["is_open"] for d in days)

    def test_admin_close_day(self, admin_session):
        r = admin_session.post(f"{API}/operating-days",
                               json={"date": FUTURE_CLOSED, "is_open": False}, timeout=10)
        assert r.status_code == 200
        r2 = requests.get(f"{API}/operating-days", params={"start": FUTURE_CLOSED, "end": FUTURE_CLOSED}, timeout=10)
        assert any(d["date"] == FUTURE_CLOSED and d["is_open"] is False for d in r2.json())


# ------------------------ settings update ------------------------
class TestSettings:
    def test_customer_cannot_update(self, customer_session):
        r = customer_session.put(f"{API}/settings", json={"price_weekday": 99.0}, timeout=10)
        assert r.status_code == 403

    def test_admin_update_price(self, admin_session):
        # snapshot
        original = requests.get(f"{API}/settings", timeout=10).json()["price_weekday"]
        new_val = 42.0
        r = admin_session.put(f"{API}/settings", json={"price_weekday": new_val}, timeout=10)
        assert r.status_code == 200
        assert r.json()["price_weekday"] == new_val
        # persistence check
        r2 = requests.get(f"{API}/settings", timeout=10)
        assert r2.json()["price_weekday"] == new_val
        # restore
        admin_session.put(f"{API}/settings", json={"price_weekday": original}, timeout=10)


# ------------------------ lodging CRUD ------------------------
class TestLodgingCRUD:
    lodging_id = None

    def test_customer_cannot_create(self, customer_session):
        r = customer_session.post(f"{API}/lodging",
                                  json={"name": "TEST X", "price_per_night": 100}, timeout=10)
        assert r.status_code == 403

    def test_admin_create(self, admin_session):
        payload = {"name": "TEST_Chalé", "description": "test", "price_per_night": 150.0,
                   "capacity": 2, "quantity": 1, "images": [], "amenities": ["Wi-Fi"]}
        r = admin_session.post(f"{API}/lodging", json=payload, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["name"] == "TEST_Chalé"
        assert d["price_per_night"] == 150.0
        TestLodgingCRUD.lodging_id = d["id"]

    def test_admin_update(self, admin_session):
        assert TestLodgingCRUD.lodging_id
        payload = {"name": "TEST_Chalé Updated", "description": "u", "price_per_night": 175.0,
                   "capacity": 2, "quantity": 1, "images": [], "amenities": []}
        r = admin_session.put(f"{API}/lodging/{TestLodgingCRUD.lodging_id}", json=payload, timeout=10)
        assert r.status_code == 200
        assert r.json()["price_per_night"] == 175.0
        # GET persistence
        all_l = requests.get(f"{API}/lodging", params={"all": True}, timeout=10).json()
        found = [l for l in all_l if l["id"] == TestLodgingCRUD.lodging_id]
        assert found and found[0]["name"] == "TEST_Chalé Updated"

    def test_admin_delete(self, admin_session):
        r = admin_session.delete(f"{API}/lodging/{TestLodgingCRUD.lodging_id}", timeout=10)
        assert r.status_code == 200


# ------------------------ users / role ------------------------
class TestAdminUsers:
    def test_customer_cannot_list_users(self, customer_session):
        r = customer_session.get(f"{API}/admin/users", timeout=10)
        assert r.status_code == 403

    def test_admin_list_users(self, admin_session):
        r = admin_session.get(f"{API}/admin/users", timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)
        # ensure no password_hash leaked
        assert all("password_hash" not in u for u in r.json())

    def test_role_update(self, admin_session, customer_session):
        me = customer_session.get(f"{API}/auth/me", timeout=10).json()
        uid = me["id"]
        r = admin_session.put(f"{API}/admin/users/{uid}/role", json={"role": "employee"}, timeout=10)
        assert r.status_code == 200
        # verify
        users = admin_session.get(f"{API}/admin/users", timeout=10).json()
        u = next(x for x in users if x["id"] == uid)
        assert u["role"] == "employee"
        # revert
        admin_session.put(f"{API}/admin/users/{uid}/role", json={"role": "customer"}, timeout=10)


# ------------------------ checkout wristband ------------------------
class TestWristbandCheckout:
    def test_requires_auth(self):
        r = requests.post(f"{API}/checkout/wristband",
                          json={"date": FUTURE_OPEN, "adults": 1, "children": 0,
                                "origin_url": BASE_URL}, timeout=10)
        assert r.status_code == 401

    def test_blocked_on_closed_day(self, customer_session):
        r = customer_session.post(f"{API}/checkout/wristband",
                                  json={"date": FUTURE_CLOSED, "adults": 1, "children": 0,
                                        "origin_url": BASE_URL}, timeout=15)
        assert r.status_code == 400

    def test_open_day_returns_checkout_url(self, customer_session):
        r = customer_session.post(f"{API}/checkout/wristband",
                                  json={"date": FUTURE_OPEN, "adults": 2, "children": 1,
                                        "origin_url": BASE_URL}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "checkout_url" in d and "stripe.com" in d["checkout_url"]
        assert d["session_id"]


# ------------------------ checkout lodging ------------------------
class TestLodgingCheckout:
    def test_open_returns_checkout_url(self, customer_session):
        lodgings = requests.get(f"{API}/lodging", timeout=10).json()
        assert lodgings
        lid = lodgings[0]["id"]
        ci = (date.today() + timedelta(days=30)).isoformat()
        co = (date.today() + timedelta(days=32)).isoformat()
        r = customer_session.post(f"{API}/checkout/lodging",
                                  json={"lodging_id": lid, "check_in": ci, "check_out": co,
                                        "guests": 2, "origin_url": BASE_URL}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "stripe.com" in d["checkout_url"]

    def test_invalid_dates(self, customer_session):
        lodgings = requests.get(f"{API}/lodging", timeout=10).json()
        lid = lodgings[0]["id"]
        r = customer_session.post(f"{API}/checkout/lodging",
                                  json={"lodging_id": lid, "check_in": "2027-05-05",
                                        "check_out": "2027-05-05", "guests": 1,
                                        "origin_url": BASE_URL}, timeout=15)
        assert r.status_code == 400


# ------------------------ admin report / validate ticket ------------------------
class TestAdminReport:
    def test_report(self, admin_session):
        r = admin_session.get(f"{API}/admin/report", timeout=10)
        assert r.status_code == 200
        d = r.json()
        for k in ("wristband_revenue", "lodging_revenue", "total_revenue", "customers"):
            assert k in d

    def test_validate_unknown_ticket(self, admin_session):
        r = admin_session.post(f"{API}/admin/validate-ticket",
                               json={"ticket_code": "TKT_INVALID_XX"}, timeout=10)
        assert r.status_code == 404

    def test_validate_pending_ticket(self, admin_session, customer_session):
        # create pending order via checkout
        customer_session.post(f"{API}/checkout/wristband",
                              json={"date": FUTURE_OPEN, "adults": 1, "children": 0,
                                    "origin_url": BASE_URL}, timeout=20)
        orders = admin_session.get(f"{API}/admin/orders", timeout=10).json()
        assert orders
        code = orders[0]["ticket_code"]
        r = admin_session.post(f"{API}/admin/validate-ticket",
                               json={"ticket_code": code}, timeout=10)
        assert r.status_code == 200
        # pending status -> valid False
        assert r.json()["valid"] is False


# ------------------------ coupons ------------------------
class TestCoupons:
    coupon_id = None
    code = f"TEST{int(time.time())}"

    def test_customer_cannot_list(self, customer_session):
        r = customer_session.get(f"{API}/coupons", timeout=10)
        assert r.status_code == 403

    def test_admin_create_percent(self, admin_session):
        payload = {"code": TestCoupons.code, "kind": "percent", "value": 20,
                   "applies_to": "both", "active": True, "max_uses": 0}
        r = admin_session.post(f"{API}/coupons", json=payload, timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["code"] == TestCoupons.code.upper()
        assert d["value"] == 20
        assert d["used_count"] == 0
        TestCoupons.coupon_id = d["id"]

    def test_admin_list_contains_new(self, admin_session):
        r = admin_session.get(f"{API}/coupons", timeout=10)
        assert r.status_code == 200
        codes = [c["code"] for c in r.json()]
        assert TestCoupons.code.upper() in codes

    def test_duplicate_code_rejected(self, admin_session):
        r = admin_session.post(f"{API}/coupons",
            json={"code": TestCoupons.code, "kind": "percent", "value": 10,
                  "applies_to": "both", "active": True}, timeout=10)
        assert r.status_code == 400

    def test_validate_public_percent(self):
        r = requests.post(f"{API}/coupons/validate",
            json={"code": TestCoupons.code, "applies_to": "wristband", "subtotal": 100.0}, timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["valid"] is True
        assert d["discount"] == 20.0
        assert d["total"] == 80.0

    def test_validate_wrong_code(self):
        r = requests.post(f"{API}/coupons/validate",
            json={"code": "NOPE_XYZ_123", "applies_to": "wristband", "subtotal": 100.0}, timeout=10)
        assert r.status_code == 400

    def test_validate_wrong_type(self, admin_session):
        # create wristband-only coupon
        code2 = f"WBONLY{int(time.time())}"
        admin_session.post(f"{API}/coupons",
            json={"code": code2, "kind": "fixed", "value": 5, "applies_to": "wristband",
                  "active": True}, timeout=10)
        r = requests.post(f"{API}/coupons/validate",
            json={"code": code2, "applies_to": "lodging", "subtotal": 100.0}, timeout=10)
        assert r.status_code == 400
        # cleanup
        cs = admin_session.get(f"{API}/coupons", timeout=10).json()
        cid = next(c["id"] for c in cs if c["code"] == code2.upper())
        admin_session.delete(f"{API}/coupons/{cid}", timeout=10)

    def test_checkout_wristband_with_coupon(self, customer_session, admin_session):
        # ensure day is open (cross-worker safety)
        admin_session.post(f"{API}/operating-days",
                           json={"date": FUTURE_OPEN, "is_open": True, "is_holiday": False}, timeout=10)
        r = customer_session.post(f"{API}/checkout/wristband",
            json={"date": FUTURE_OPEN, "adults": 2, "children": 0,
                  "coupon_code": TestCoupons.code, "origin_url": BASE_URL}, timeout=20)
        assert r.status_code == 200, r.text
        assert "stripe.com" in r.json()["checkout_url"]

    def test_checkout_wristband_invalid_coupon(self, customer_session):
        r = customer_session.post(f"{API}/checkout/wristband",
            json={"date": FUTURE_OPEN, "adults": 1, "children": 0,
                  "coupon_code": "DOES_NOT_EXIST", "origin_url": BASE_URL}, timeout=15)
        assert r.status_code == 400

    def test_checkout_lodging_with_coupon(self, customer_session):
        lid = requests.get(f"{API}/lodging", timeout=10).json()[0]["id"]
        ci = (date.today() + timedelta(days=40)).isoformat()
        co = (date.today() + timedelta(days=42)).isoformat()
        r = customer_session.post(f"{API}/checkout/lodging",
            json={"lodging_id": lid, "check_in": ci, "check_out": co,
                  "guests": 2, "coupon_code": TestCoupons.code, "origin_url": BASE_URL}, timeout=20)
        assert r.status_code == 200, r.text
        assert "stripe.com" in r.json()["checkout_url"]

    def test_admin_update_coupon(self, admin_session):
        r = admin_session.put(f"{API}/coupons/{TestCoupons.coupon_id}",
            json={"code": TestCoupons.code, "kind": "percent", "value": 15,
                  "applies_to": "both", "active": True, "max_uses": 0}, timeout=10)
        assert r.status_code == 200
        assert r.json()["value"] == 15

    def test_admin_delete_coupon(self, admin_session):
        r = admin_session.delete(f"{API}/coupons/{TestCoupons.coupon_id}", timeout=10)
        assert r.status_code == 200
        # verify gone
        cs = admin_session.get(f"{API}/coupons", timeout=10).json()
        assert TestCoupons.code.upper() not in [c["code"] for c in cs]


# ------------------------ gallery ------------------------
class TestGallery:
    photo_id = None

    def test_public_list(self):
        r = requests.get(f"{API}/gallery", timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_customer_cannot_add(self, customer_session):
        r = customer_session.post(f"{API}/gallery",
            json={"url": "https://example.com/x.jpg", "caption": "no"}, timeout=10)
        assert r.status_code == 403

    def test_admin_add(self, admin_session):
        r = admin_session.post(f"{API}/gallery",
            json={"url": "https://images.unsplash.com/photo-test-abc.jpg",
                  "caption": "TEST photo"}, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["url"].endswith("test-abc.jpg")
        assert d["caption"] == "TEST photo"
        TestGallery.photo_id = d["id"]
        # public GET
        pub = requests.get(f"{API}/gallery", timeout=10).json()
        assert any(p["id"] == TestGallery.photo_id for p in pub)

    def test_admin_delete(self, admin_session):
        r = admin_session.delete(f"{API}/gallery/{TestGallery.photo_id}", timeout=10)
        assert r.status_code == 200
        pub = requests.get(f"{API}/gallery", timeout=10).json()
        assert not any(p["id"] == TestGallery.photo_id for p in pub)


# ------------------------ validate-ticket regression ------------------------
class TestValidateEmpty:
    def test_empty_code(self, admin_session):
        r = admin_session.post(f"{API}/admin/validate-ticket",
                               json={"ticket_code": ""}, timeout=10)
        assert r.status_code == 400


# ------------------------ Iteration 3: expanded settings / merge / arrays ------------------------
class TestSettingsExpanded:
    """Verify expanded DEFAULT_SETTINGS keys and PUT merge/backfill behavior."""

    def test_get_returns_expanded_keys(self):
        r = requests.get(f"{API}/settings", timeout=10)
        assert r.status_code == 200
        d = r.json()
        for k in ["lodging_label_plural", "lodging_label_singular",
                  "dayuse_title", "dayuse_subtitle", "dayuse_eyebrow",
                  "hospedagem_title", "hospedagem_subtitle", "hospedagem_eyebrow",
                  "attractions_title", "attractions_subtitle",
                  "cta_title", "cta_subtitle",
                  "gallery_title", "gallery_subtitle",
                  "attractions", "trust_badges"]:
            assert k in d, f"missing key {k}"
        assert isinstance(d["attractions"], list)
        assert isinstance(d["trust_badges"], list)
        assert all(isinstance(a, dict) and "title" in a for a in d["attractions"])

    def test_put_arbitrary_key_persists_and_backfills_defaults(self, admin_session):
        # PUT an arbitrary custom key + change lodging_label_plural
        patch = {"lodging_label_plural": "TEST_Chalés", "custom_marker_x": "hello"}
        r = admin_session.put(f"{API}/settings", json=patch, timeout=10)
        assert r.status_code == 200
        d = r.json()
        # merged with defaults
        assert d["lodging_label_plural"] == "TEST_Chalés"
        assert d["custom_marker_x"] == "hello"
        # defaults still present
        assert d["park_name"]
        assert d["cta_title"]
        # GET returns same
        r2 = requests.get(f"{API}/settings", timeout=10).json()
        assert r2["lodging_label_plural"] == "TEST_Chalés"
        assert r2["custom_marker_x"] == "hello"
        assert "attractions" in r2
        # restore
        admin_session.put(f"{API}/settings",
                          json={"lodging_label_plural": "Acomodações"}, timeout=10)

    def test_put_attractions_and_badges_roundtrip(self, admin_session):
        new_attr = [{"title": "TEST Atracao", "desc": "d", "image": "https://example.com/a.jpg"}]
        new_badges = ["TEST Selo A", "TEST Selo B"]
        r = admin_session.put(f"{API}/settings",
                              json={"attractions": new_attr, "trust_badges": new_badges}, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["attractions"] == new_attr
        assert d["trust_badges"] == new_badges
        # persist
        r2 = requests.get(f"{API}/settings", timeout=10).json()
        assert r2["attractions"] == new_attr
        assert r2["trust_badges"] == new_badges
        # restore defaults for arrays
        default_attr = [
            {"title": "Tobogãs Radicais", "desc": "Mega Kamikaze e Rio Lento para toda a adrenalina.",
             "image": "https://images.unsplash.com/photo-1701361650313-9b20b1d76820?crop=entropy&cs=srgb&fm=jpg&q=85"},
            {"title": "Piscina de Ondas", "desc": "Ondas tropicais com bar molhado.",
             "image": "https://images.unsplash.com/photo-1742307385508-6a20f9ec3282?crop=entropy&cs=srgb&fm=jpg&q=85"},
            {"title": "Área Infantil", "desc": "Balde maluco e piscina temática.",
             "image": "https://images.unsplash.com/photo-1648090272983-440e86555e8e?crop=entropy&cs=srgb&fm=jpg&q=85"},
            {"title": "Espaço de Descanso", "desc": "Descanso cercado pela natureza.",
             "image": "https://images.unsplash.com/photo-1582719508461-905c673771fd?crop=entropy&cs=srgb&fm=jpg&q=85"},
        ]
        default_badges = ["Ambiente familiar", "Piscinas & Tobogãs", "Estacionamento grátis", "Área verde"]
        admin_session.put(f"{API}/settings",
                          json={"attractions": default_attr, "trust_badges": default_badges}, timeout=10)

    def test_health_after_email_module_loaded(self):
        # Server healthy → email module import + helpers did not crash server
        r = requests.get(f"{API}/settings", timeout=10)
        assert r.status_code == 200
