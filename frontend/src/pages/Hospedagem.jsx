import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Users, BedDouble, Check, Loader2, X, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import api, { formatApiError } from "@/lib/api";
import { BRL, ymd, prettyDate } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";
import CouponBox from "@/components/CouponBox";

const MS_PER_DAY = 86400000;

function Gallery({ images, name }) {
  const [i, setI] = useState(0);
  const imgs = images?.length ? images : ["https://images.unsplash.com/photo-1566665797739-1674de7a421a?crop=entropy&cs=srgb&fm=jpg&q=85"];
  return (
    <div className="relative h-56 overflow-hidden rounded-t-3xl">
      <img src={imgs[i]} alt={name} className="w-full h-full object-cover" />
      {imgs.length > 1 && (
        <>
          <button onClick={() => setI((i - 1 + imgs.length) % imgs.length)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/80 rounded-full p-1.5"><ChevronLeft className="h-4 w-4" /></button>
          <button onClick={() => setI((i + 1) % imgs.length)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/80 rounded-full p-1.5"><ChevronRight className="h-4 w-4" /></button>
        </>
      )}
    </div>
  );
}

function BookingModal({ lodging, onClose }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(2);
  const [loading, setLoading] = useState(false);
  const [avail, setAvail] = useState(null);
  const [coupon, setCoupon] = useState({ code: null, discount: 0 });
  const today = ymd(new Date());

  const nights = checkIn && checkOut ? Math.max(0, (new Date(checkOut) - new Date(checkIn)) / MS_PER_DAY) : 0;
  const subtotal = nights * lodging.price_per_night;
  const discount = Math.min(coupon.discount || 0, subtotal);
  const total = Math.max(0, subtotal - discount);

  useEffect(() => {
    if (checkIn && checkOut && nights > 0) {
      api.get(`/lodging/${lodging.id}/availability`, { params: { check_in: checkIn, check_out: checkOut } })
        .then(({ data }) => setAvail(data)).catch(() => setAvail(null));
    } else setAvail(null);
  }, [checkIn, checkOut, nights, lodging.id]);

  const reserve = async () => {
    if (!user) { toast.info("Faça login para reservar."); navigate("/entrar"); return; }
    if (nights <= 0) { toast.error("Selecione as datas de check-in e check-out."); return; }
    setLoading(true);
    try {
      const { data } = await api.post("/checkout/lodging", {
        lodging_id: lodging.id, check_in: checkIn, check_out: checkOut, guests, coupon_code: coupon.code, origin_url: window.location.origin,
      });
      window.location.href = data.checkout_url;
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-brand-navy/60 flex items-center justify-center p-4" onClick={onClose}>
      <div data-testid="booking-modal" className="bg-white rounded-3xl w-full max-w-lg p-6 relative" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute right-4 top-4 p-1.5 rounded-full hover:bg-brand-sand"><X className="h-5 w-5" /></button>
        <h3 className="font-display font-bold text-2xl text-brand-navy">{lodging.name}</h3>
        <p className="text-sm text-brand-navy/60 mb-5">{BRL(lodging.price_per_night)} / diária · até {lodging.capacity} pessoas</p>

        <div className="grid grid-cols-2 gap-4">
          <label className="text-sm font-semibold text-brand-navy">Check-in
            <input type="date" data-testid="checkin-input" min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)}
              className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" />
          </label>
          <label className="text-sm font-semibold text-brand-navy">Check-out
            <input type="date" data-testid="checkout-input" min={checkIn || today} value={checkOut} onChange={(e) => setCheckOut(e.target.value)}
              className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" />
          </label>
        </div>
        <label className="block mt-4 text-sm font-semibold text-brand-navy">Hóspedes
          <input type="number" min={1} max={lodging.capacity} value={guests} onChange={(e) => setGuests(+e.target.value)}
            className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" />
        </label>

        {avail && !avail.available && <p className="mt-3 text-sm text-rose-600 font-semibold">Sem disponibilidade nessas datas.</p>}

        {nights > 0 && <div className="mt-4"><CouponBox appliesTo="lodging" subtotal={subtotal} applied={coupon} onApply={setCoupon} /></div>}

        <div className="mt-5 flex items-center justify-between border-t border-amber-100 pt-4">
          <span className="text-brand-navy/60">{nights} diária(s){discount > 0 ? ` · -${BRL(discount)}` : ""}</span>
          <span data-testid="booking-total" className="font-display text-2xl font-extrabold text-brand-navy">{BRL(total)}</span>
        </div>
        <button data-testid="confirm-booking-btn" onClick={reserve} disabled={loading || nights <= 0 || (avail && !avail.available)}
          className="mt-4 w-full rounded-full bg-brand-cyan text-white font-bold py-3.5 hover:bg-brand-ocean transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <CalendarDays className="h-5 w-5" />} Reservar diárias
        </button>
      </div>
    </div>
  );
}

export default function Hospedagem() {
  const [lodging, setLodging] = useState([]);
  const [selected, setSelected] = useState(null);
  const [s, setS] = useState({});
  useEffect(() => {
    api.get("/lodging").then(({ data }) => setLodging(data));
    api.get("/settings").then(({ data }) => setS(data)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-brand-sand">
      <Header />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="mb-8">
          <span className="inline-flex items-center gap-2 text-brand-cyan font-bold text-xs uppercase tracking-widest"><BedDouble className="h-4 w-4" /> {s.hospedagem_eyebrow || "Hospedagem & Diárias"}</span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-brand-navy tracking-tight mt-1">{s.hospedagem_title || "Fique conosco"}</h1>
          <p className="text-brand-navy/60 mt-2 max-w-2xl">{s.hospedagem_subtitle}</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {lodging.map((l) => (
            <div key={l.id} data-testid={`lodging-card-${l.id}`} className="bg-white rounded-3xl shadow-lg border border-amber-100 overflow-hidden flex flex-col hover:shadow-xl transition-shadow">
              <Gallery images={l.images} name={l.name} />
              <div className="p-6 flex flex-col flex-1">
                <h3 className="font-display font-bold text-xl text-brand-navy">{l.name}</h3>
                <p className="text-sm text-brand-navy/60 mt-1 flex-1">{l.description}</p>
                <div className="flex items-center gap-1.5 text-xs text-brand-navy/60 mt-3"><Users className="h-4 w-4" /> Até {l.capacity} pessoas</div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {(l.amenities || []).slice(0, 4).map((a) => (
                    <span key={a} className="inline-flex items-center gap-1 text-[11px] bg-brand-sand text-brand-navy/70 rounded-full px-2 py-1"><Check className="h-3 w-3 text-brand-palm" /> {a}</span>
                  ))}
                </div>
                <div className="flex items-end justify-between mt-5">
                  <div><span className="font-display text-2xl font-extrabold text-brand-navy">{BRL(l.price_per_night)}</span><span className="text-sm text-brand-navy/50"> / diária</span></div>
                  <button data-testid={`book-btn-${l.id}`} onClick={() => setSelected(l)}
                    className="rounded-full bg-brand-navy text-white font-bold text-sm px-5 py-2.5 hover:bg-brand-ocean transition-colors">Reservar</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {lodging.length === 0 && <p className="text-brand-navy/50">Nenhuma acomodação cadastrada ainda.</p>}
      </div>
      {selected && <BookingModal lodging={selected} onClose={() => setSelected(null)} />}
      <Footer />
    </div>
  );
}
