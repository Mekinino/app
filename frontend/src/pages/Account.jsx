import React, { useEffect, useState } from "react";
import { Ticket, BedDouble, CheckCircle2, Clock } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import api from "@/lib/api";
import { BRL, prettyDate } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

const StatusPill = ({ status }) => {
  const map = { paid: ["Pago", "bg-emerald-100 text-emerald-700"], pending: ["Aguardando pagamento", "bg-amber-100 text-amber-700"] };
  const [txt, cls] = map[status] || [status, "bg-slate-100 text-slate-600"];
  return <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${cls}`}>{txt}</span>;
};

export default function Account() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [tab, setTab] = useState("orders");

  useEffect(() => {
    api.get("/my/orders").then(({ data }) => setOrders(data)).catch(() => {});
    api.get("/my/bookings").then(({ data }) => setBookings(data)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-brand-sand">
      <Header />
      <div className="max-w-5xl mx-auto px-6 py-10">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-brand-navy">Olá, {user?.name?.split(" ")[0]} 👋</h1>
        <p className="text-brand-navy/60 mt-1">Aqui estão suas pulseiras e reservas.</p>

        <div className="flex gap-2 mt-6 mb-6">
          <button data-testid="tab-orders" onClick={() => setTab("orders")} className={`rounded-full px-5 py-2 font-semibold text-sm ${tab === "orders" ? "bg-brand-navy text-white" : "bg-white text-brand-navy border border-amber-100"}`}>
            <Ticket className="h-4 w-4 inline mr-1.5" /> Minhas Pulseiras
          </button>
          <button data-testid="tab-bookings" onClick={() => setTab("bookings")} className={`rounded-full px-5 py-2 font-semibold text-sm ${tab === "bookings" ? "bg-brand-navy text-white" : "bg-white text-brand-navy border border-amber-100"}`}>
            <BedDouble className="h-4 w-4 inline mr-1.5" /> Minhas Reservas
          </button>
        </div>

        {tab === "orders" && (
          <div className="grid sm:grid-cols-2 gap-5">
            {orders.map((o) => (
              <div key={o.id} data-testid={`order-${o.id}`} className="bg-white rounded-3xl border border-amber-100 shadow-sm p-6">
                <div className="flex items-start justify-between">
                  <div><p className="font-display font-bold text-lg text-brand-navy">Day Use · {prettyDate(o.date)}</p>
                    <p className="text-sm text-brand-navy/60">{o.adults} adulto(s), {o.children} criança(s)</p></div>
                  <StatusPill status={o.status} />
                </div>
                {o.status === "paid" && (
                  <div className="mt-4 flex items-center gap-4 bg-brand-sand rounded-2xl p-4">
                    <img alt="QR" className="h-24 w-24 rounded-lg bg-white p-1"
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(o.ticket_code)}`} />
                    <div>
                      <p className="text-xs text-brand-navy/50 uppercase font-bold tracking-wide">Código do ingresso</p>
                      <p className="font-mono font-bold text-brand-navy">{o.ticket_code}</p>
                      {o.checked_in ? <p className="text-xs text-emerald-600 font-semibold mt-1 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Já utilizado</p>
                        : <p className="text-xs text-brand-navy/50 mt-1">Apresente na entrada</p>}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex justify-between items-center">
                  <span className="text-brand-navy/50 text-sm">Total</span>
                  <span className="font-display font-extrabold text-xl text-brand-navy">{BRL(o.total)}</span>
                </div>
              </div>
            ))}
            {orders.length === 0 && <p className="text-brand-navy/50">Você ainda não comprou pulseiras.</p>}
          </div>
        )}

        {tab === "bookings" && (
          <div className="grid sm:grid-cols-2 gap-5">
            {bookings.map((b) => (
              <div key={b.id} data-testid={`booking-${b.id}`} className="bg-white rounded-3xl border border-amber-100 shadow-sm p-6">
                <div className="flex items-start justify-between">
                  <div><p className="font-display font-bold text-lg text-brand-navy">{b.lodging_name}</p>
                    <p className="text-sm text-brand-navy/60 flex items-center gap-1.5 mt-1"><Clock className="h-3.5 w-3.5" /> {prettyDate(b.check_in)} → {prettyDate(b.check_out)}</p>
                    <p className="text-sm text-brand-navy/60">{b.nights} diária(s), {b.guests} hóspede(s)</p></div>
                  <StatusPill status={b.status} />
                </div>
                <div className="mt-4 flex justify-between items-center border-t border-amber-100 pt-4">
                  <span className="text-brand-navy/50 text-sm">Total</span>
                  <span className="font-display font-extrabold text-xl text-brand-navy">{BRL(b.total)}</span>
                </div>
              </div>
            ))}
            {bookings.length === 0 && <p className="text-brand-navy/50">Você ainda não fez reservas.</p>}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
}
