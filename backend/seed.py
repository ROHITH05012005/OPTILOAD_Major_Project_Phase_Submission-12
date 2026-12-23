import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy.orm import Session
from backend.database import engine, Base, SessionLocal
from backend.models import (
    User, Vehicle, Driver, Dealership, Shipment, CargoItem,
    ModelVersion, NetworkNode, NetworkEdge
)
from backend.auth import get_password_hash

def seed_database():
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()
    
    try:
        # ── 1. Seed Single Admin User Only ───────────────────────────────────
        if not db.query(User).filter(User.role == "admin").first():
            print("[SEED] Seeding Single Admin User...")
            admin_user = User(
                username="admin",
                email="admin@logiload.in",
                hashed_password=get_password_hash("logiload2024"),
                full_name="Operations Administrator",
                role="admin",
            )
            db.add(admin_user)
            db.commit()
            
        # ── 2. Seed Indian Fleet Vehicles ────────────────────────────────────
        if not db.query(Vehicle).first():
            print("[SEED] Seeding Fleet Vehicles...")
            vehicles = [
                Vehicle(id="default-truck-1", name="Tata LPT 1613 Container", length_cm=600, width_cm=240, height_cm=240, max_weight_kg=16000),
                Vehicle(id="tata-1109", name="Tata 1109 Cabin Chassis", length_cm=450, width_cm=220, height_cm=220, max_weight_kg=11000),
                Vehicle(id="eicher-12ft", name="Eicher 12 Ft Single Axle", length_cm=360, width_cm=180, height_cm=180, max_weight_kg=7500),
                Vehicle(id="bharatbenz-1623r", name="BharatBenz 1623R Tipper", length_cm=550, width_cm=230, height_cm=150, max_weight_kg=16000),
                Vehicle(id="ashok-1616", name="Ashok Leyland 1616 HD", length_cm=650, width_cm=240, height_cm=240, max_weight_kg=16000),
                Vehicle(id="mahindra-blazo", name="Mahindra Blazo 25 HP Tipper", length_cm=480, width_cm=210, height_cm=160, max_weight_kg=25000),
                Vehicle(id="tata-407", name="Tata 407 Gold SFC", length_cm=320, width_cm=170, height_cm=170, max_weight_kg=4000),
                Vehicle(id="eicher-pro-2049", name="Eicher Pro 2049", length_cm=580, width_cm=230, height_cm=230, max_weight_kg=20000),
                Vehicle(id="ashok-leyland-dost", name="Ashok Leyland Dost+", length_cm=280, width_cm=160, height_cm=160, max_weight_kg=1900),
                Vehicle(id="mahindra-furio", name="Mahindra Furio 17", length_cm=520, width_cm=220, height_cm=220, max_weight_kg=17000),
                Vehicle(id="tata-signa-4825", name="Tata Signa 4825.TK", length_cm=700, width_cm=250, height_cm=250, max_weight_kg=48000),
            ]
            db.add_all(vehicles)
            db.commit()
            
        # ── 3. Drivers & Shipments intentionally start empty for clean Admin-managed onboarding ──
            
        # ── 4. Seed Dealerships ──────────────────────────────────────────────
        if not db.query(Dealership).first():
            print("[SEED] Seeding Dealerships...")
            dealerships = [
                Dealership(
                    id="dealer-1",
                    name="LogiLoad Mumbai Dealership",
                    location="Nariman Point, Mumbai",
                    city="Mumbai, Maharashtra",
                    contact_person="Rahul Sharma",
                    phone="+91 98765 43210",
                    current_stock=[{"item": "Steel Coils", "qty": 15}, {"item": "Auto Parts Box", "qty": 45}, {"item": "Electronics Crate", "qty": 8}],
                    incoming_shipments=2
                ),
                Dealership(
                    id="dealer-2",
                    name="Pune Elite Motors",
                    location="Hinjawadi Phase 2, Pune",
                    city="Pune, Maharashtra",
                    contact_person="Amit Patel",
                    phone="+91 87654 32109",
                    current_stock=[{"item": "Steel Coils", "qty": 5}, {"item": "Auto Parts Box", "qty": 120}, {"item": "Laptop Box", "qty": 30}],
                    incoming_shipments=1
                ),
                Dealership(
                    id="dealer-3",
                    name="South India Logistics Hub",
                    location="Koramangala 4th Block, Bangalore",
                    city="Bangalore, Karnataka",
                    contact_person="Vikram K.",
                    phone="+91 76543 21098",
                    current_stock=[{"item": "Electronics Crate", "qty": 25}, {"item": "Laptop Box", "qty": 75}],
                    incoming_shipments=0
                )
            ]
            db.add_all(dealerships)
            db.commit()
            
        # Shipments start empty until customers place real orders and Admin dispatches them.
            
        print("[SEED] Database seeding completed successfully.")
    finally:
        db.close()

if __name__ == "__main__":
    seed_database()
