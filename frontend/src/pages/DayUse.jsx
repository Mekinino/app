import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Minus, Plus, Ticket, Clock, Info, Loader2 } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import MonthCalendar from "@/components/MonthCalendar";
import CouponBox from "@/components/CouponBox";
import api, { formatApiError } from "@/lib/api";
import { BRL, prettyDate, isWeekend, ymd } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

export default function DayUse() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [month, setMonth] = useState(new Date());
  const [meta, setMeta] = useState({});
  const [selected, setSelected] = useState(null);
  const [s, setS] = useState({});
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [loading, setLoading] = useState(false);
  const [coupon, setCoupon] = useState({ code: null, discount: 0 });
  const [selectedHoliday, setSelectedHoliday] = useState(false);

  const loadMeta = useCallback(() => {
    const y = month.getFullYear(), m = month.getMonth();
    const start = `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const end = `${y}-${String(m + 1).padStart(2, "0")}-31`;
    api.get("/operating-days", { params: { start, end } }).then(({ data }) => {
      const map = {}; data.forEach((d) => (map[d.date] = d)); setMeta(map);
    });
  }, [month]);

  useEffect(() => { api.get("/settings").then(({ data }) => setS(data)); }, []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  const onSelect = (ds, info) => {
    if (!info?.is_open) { toast.error("O parque está fechado nesta data."); return; }
    setSelected(ds);
    setSelectedHoliday(!!info.is_holiday);
  };

  const weekendPrice = selected && (isWeekend(selected) || selectedHoliday);
  const adultPrice = weekendPrice ? s.price_weekend : s.price_weekday;
  const subtotal = (adultPrice || 0) * adults + (s.price_child || 0) * children;
  const discount = Math.min(coupon.discount || 0, subtotal);
  const total = Math.max(0, subtotal - discount);

  const buy = async () => {
    if (!user) { toast.info("Faça login para comprar."); navigate("/entrar"); return; }
    if (!selected) { toast.error("Selecione uma data disponível."); return; }
    if (adults + children <= 0) { toast.error("Selecione ao menos uma pulseira."); return; }
    setLoading(true);
    try {
      const { data } = await api.post("/checkout/wristband", {
        date: selected, adults, children, coupon_code: coupon.code, origin_url: window.location.origin,
      });
      window.location.href = data.checkout_url;
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
      setLoading(false);
    }
  };

  const Counter = ({ label, sub, value, set, testid }) => (
    <div className="flex items-center justify-between py-3 border-b border-amber-100 last:border-0">
      <div><p className="font-semibold text-brand-navy">{label}</p><p className="text-xs text-brand-navy/50">{sub}</p></div>
      <div className="flex items-center gap-3">
        <button data-testid={`${testid}-minus`} onClick={() => set(Math.max(0, value - 1))} className="w-8 h-8 rounded-full bg-brand-sand hover:bg-amber-100 flex items-center justify-center"><Minus className="h-4 w-4" /></button>
        <span data-testid={`${testid}-value`} className="w-6 text-center font-bold text-brand-navy">{value}</span>
        <button data-testid={`${testid}-plus`} onClick={() => set(value + 1)} className="w-8 h-8 rounded-full bg-brand-navy text-white hover:bg-brand-ocean flex items-center justify-center"><Plus className="h-4 w-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-brand-sand">
      <Header />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="mb-8">
          <span className="inline-flex items-center gap-2 text-brand-sun font-bold text-xs uppercase tracking-widest"><Ticket className="h-4 w-4" /> {s.dayuse_eyebrow}</span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-brand-navy tracking-tight mt-1">{s.dayuse_title}</h1>
          <p className="text-brand-navy/60 mt-2">{s.dayuse_subtitle}</p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl p-6 shadow-lg border border-amber-100">
            <h2 className="font-display font-bold text-xl text-brand-navy mb-4">1. Escolha a data</h2>
            <MonthCalendar month={month} onMonthChange={setMonth} meta={meta} selected={selected} onSelectDay={onSelect} />
            <div className="mt-4 flex items-start gap-2 text-xs text-brand-navy/60 bg-brand-sand rounded-xl p-3">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand-cyan" /> Apenas dias marcados como <b className="mx-1 text-emerald-600">Aberto</b> pela equipe podem ser reservados.
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 shadow-lg border border-amber-100 flex flex-col">
            <h2 className="font-display font-bold text-xl text-brand-navy mb-1">2. Monte seu pedido</h2>
            <p className="text-sm text-brand-navy/60 mb-4">
              {selected ? <>Data: <b>{prettyDate(selected)}</b> — {weekendPrice ? "Fim de semana/Feriado" : "Dia útil"}</> : "Nenhuma data selecionada"}
            </p>

            <Counter label="Adultos" sub={`${BRL(adultPrice)} por pulseira`} value={adults} set={setAdults} testid="adults" />
            <Counter label="Crianças" sub={`${BRL(s.price_child)} — apresentar documento`} value={children} set={setChildren} testid="children" />

            <div className="mt-auto pt-6">
              {subtotal > 0 && <CouponBox appliesTo="wristband" subtotal={subtotal} applied={coupon} onApply={setCoupon} />}
              {discount > 0 && (
                <div className="flex items-center justify-between mb-2 text-sm">
                  <span className="text-brand-navy/50">Subtotal</span><span className="text-brand-navy/60 line-through">{BRL(subtotal)}</span>
                </div>
              )}
              <div className="flex items-center justify-between mb-4">
                <span className="text-brand-navy/60 font-semibold">Total</span>
                <span data-testid="wristband-total" className="font-display text-3xl font-extrabold text-brand-navy">{BRL(total)}</span>
              </div>
              <button data-testid="buy-wristband-btn" onClick={buy} disabled={loading || !selected}
                className="w-full rounded-full bg-brand-sun text-white font-bold py-4 hover:bg-brand-gold transition-colors disabled:opacity-40 flex items-center justify-center gap-2">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Ticket className="h-5 w-5" />}
                {loading ? "Redirecionando…" : "Comprar pulseiras"}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 bg-brand-navy text-white rounded-3xl p-6 flex flex-wrap gap-6 items-center">
          <div className="flex items-center gap-2"><Clock className="h-5 w-5 text-brand-gold" /> <span className="font-semibold">Horário: {s.opening_hours}</span></div>
          <p className="text-white/70 text-sm flex-1">{s.rules_text}</p>
        </div>
      </div>
      <Footer />
    </div>
  );
}
