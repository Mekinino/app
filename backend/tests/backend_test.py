"""End-to-end backend tests for Parque Aquático Ribeiro dos Oliveiras."""
import os
import time
from datetime import date, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://parque-oliveiras.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "mekinino@gmail.com"
ADMIN_PASSWORD = "Parque@2026"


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
