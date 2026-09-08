import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import {
  CalendarDays, Ticket, BedDouble, Users, ScanLine, Settings2, BarChart3,
  Plus, Trash2, Save, CheckCircle2, XCircle, Loader2, ArrowLeft, Tag, Image as ImageIcon, Camera,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import MonthCalendar from "@/components/MonthCalendar";
import QrScanner from "@/components/QrScanner";
import api, { formatApiError } from "@/lib/api";
import { BRL, prettyDate, ymd } from "@/lib/format";
import { useAuth } from "@/context/AuthContext";

const TABS = [
  { id: "report", label: "Relatório", icon: BarChart3 },
  { id: "calendar", label: "Funcionamento", icon: CalendarDays },
  { id: "orders", label: "Vendas Day Use", icon: Ticket },
  { id: "bookings", label: "Reservas", icon: BedDouble },
  { id: "validate", label: "Validar Ingresso", icon: ScanLine },
  { id: "lodging", label: "Hospedagem", icon: BedDouble },
  { id: "coupons", label: "Cupons", icon: Tag, adminOnly: true },
  { id: "gallery", label: "Fotos", icon: ImageIcon, adminOnly: true },
  { id: "customers", label: "Clientes", icon: Users, adminOnly: true },
  { id: "settings", label: "Configurações", icon: Settings2, adminOnly: true },
];

/* ---------------- Report ---------------- */
function Report() {
  const [r, setR] = useState(null);
  useEffect(() => { api.get("/admin/report").then(({ data }) => setR(data)); }, []);
  if (!r) return <Loader2 className="animate-spin text-brand-cyan" />;
  const cards = [
    ["Faturamento total", BRL(r.total_revenue), "from-brand-navy to-brand-ocean"],
    ["Pulseiras vendidas", r.wristband_count, "from-brand-sun to-brand-gold"],
    ["Pessoas (Day Use)", r.wristband_people, "from-brand-cyan to-brand-ocean"],
    ["Receita Day Use", BRL(r.wristband_revenue), "from-brand-palm to-emerald-600"],
    ["Reservas pagas", r.lodging_count, "from-brand-ocean to-brand-cyan"],
    ["Receita Hospedagem", BRL(r.lodging_revenue), "from-brand-gold to-brand-sun"],
    ["Clientes cadastrados", r.customers, "from-brand-navy to-brand-cyan"],
  ];
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {cards.map(([t, v, c]) => (
        <div key={t} className={`rounded-3xl p-6 bg-gradient-to-br ${c} text-white shadow-lg`}>
          <p className="text-white/80 text-sm font-semibold">{t}</p>
          <p className="font-display text-3xl font-extrabold mt-2">{v}</p>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Calendar ---------------- */
function CalendarAdmin() {
  const [month, setMonth] = useState(new Date());
  const [meta, setMeta] = useState({});
  const [day, setDay] = useState(null);
  const load = useCallback(() => {
    const y = month.getFullYear(), m = month.getMonth();
    api.get("/operating-days", { params: { start: `${y}-${String(m + 1).padStart(2, "0")}-01`, end: `${y}-${String(m + 1).padStart(2, "0")}-31` } })
      .then(({ data }) => { const map = {}; data.forEach((d) => (map[d.date] = d)); setMeta(map); });
  }, [month]);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (date, is_open, is_holiday) => {
    try {
      await api.post("/operating-days", { date, is_open, is_holiday });
      toast.success(`${prettyDate(date)} atualizado`);
      setDay(null); load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-amber-100">
        <p className="text-sm text-brand-navy/60 mb-4">Clique em um dia para definir se o parque estará aberto. Dias abertos ficam disponíveis para venda de pulseiras.</p>
        <MonthCalendar month={month} onMonthChange={setMonth} meta={meta} selected={day} onSelectDay={(d) => setDay(d)} allowPast />
      </div>
      {day && (
        <div data-testid="day-editor" className="bg-white rounded-3xl p-6 shadow-sm border border-amber-100">
          <h3 className="font-display font-bold text-xl text-brand-navy">{prettyDate(day)}</h3>
          <p className="text-sm text-brand-navy/60 mb-5">Status atual: {meta[day]?.is_open ? "Aberto" : meta[day] ? "Fechado" : "Não definido"}{meta[day]?.is_holiday ? " · Feriado" : ""}</p>
          <div className="space-y-3">
            <button data-testid="set-open" onClick={() => setStatus(day, true, false)} className="w-full rounded-xl bg-emerald-500 text-white font-bold py-3 hover:bg-emerald-600">Abrir (dia normal)</button>
            <button data-testid="set-open-holiday" onClick={() => setStatus(day, true, true)} className="w-full rounded-xl bg-brand-gold text-white font-bold py-3 hover:bg-brand-sun">Abrir como Feriado (preço fim de semana)</button>
            <button data-testid="set-closed" onClick={() => setStatus(day, false, false)} className="w-full rounded-xl bg-rose-500 text-white font-bold py-3 hover:bg-rose-600">Fechar</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Orders / Bookings tables ---------------- */
function Orders() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get("/admin/orders").then(({ data }) => setRows(data)); }, []);
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-amber-100 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-brand-sand text-brand-navy/60 text-left"><tr>
          {["Cliente", "Data", "Adultos", "Crianças", "Total", "Status", "Código", "Check-in"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map((o) => (
          <tr key={o.id} className="border-t border-amber-50">
            <td className="px-4 py-3">{o.user_name}<br /><span className="text-xs text-brand-navy/40">{o.user_email}</span></td>
            <td className="px-4 py-3">{prettyDate(o.date)}</td>
            <td className="px-4 py-3">{o.adults}</td><td className="px-4 py-3">{o.children}</td>
            <td className="px-4 py-3 font-bold">{BRL(o.total)}</td>
            <td className="px-4 py-3"><span className={`text-xs font-bold px-2 py-1 rounded-full ${o.status === "paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{o.status === "paid" ? "Pago" : "Pendente"}</span></td>
            <td className="px-4 py-3 font-mono text-xs">{o.ticket_code}</td>
            <td className="px-4 py-3">{o.checked_in ? "✅" : "—"}</td>
          </tr>))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="p-6 text-brand-navy/50">Nenhuma venda ainda.</p>}
    </div>
  );
}

function Bookings() {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get("/admin/bookings").then(({ data }) => setRows(data)); }, []);
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-amber-100 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-brand-sand text-brand-navy/60 text-left"><tr>
          {["Cliente", "Acomodação", "Check-in", "Check-out", "Diárias", "Total", "Status"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map((b) => (
          <tr key={b.id} className="border-t border-amber-50">
            <td className="px-4 py-3">{b.user_name}<br /><span className="text-xs text-brand-navy/40">{b.user_email}</span></td>
            <td className="px-4 py-3">{b.lodging_name}</td>
            <td className="px-4 py-3">{prettyDate(b.check_in)}</td><td className="px-4 py-3">{prettyDate(b.check_out)}</td>
            <td className="px-4 py-3">{b.nights}</td>
            <td className="px-4 py-3 font-bold">{BRL(b.total)}</td>
            <td className="px-4 py-3"><span className={`text-xs font-bold px-2 py-1 rounded-full ${b.status === "paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{b.status === "paid" ? "Pago" : "Pendente"}</span></td>
          </tr>))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="p-6 text-brand-navy/50">Nenhuma reserva ainda.</p>}
    </div>
  );
}

/* ---------------- Validate ticket ---------------- */
function Validate() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const check = async (val) => {
    const c = (val ?? code).trim();
    if (!c) return;
    setCode(c); setLoading(true); setResult(null);
    try {
      const { data } = await api.post("/admin/validate-ticket", { ticket_code: c });
      setResult(data);
    } catch (e) { setResult({ valid: false, reason: formatApiError(e.response?.data?.detail) }); }
    setLoading(false);
  };
  return (
    <div className="max-w-lg">
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-amber-100">
        <h3 className="font-display font-bold text-xl text-brand-navy mb-4">Validar ingresso na entrada</h3>
        <div className="flex gap-2">
          <input data-testid="validate-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Digite o código (TKT_...)" className="flex-1 rounded-xl border border-input px-4 py-3 uppercase" />
          <button data-testid="validate-btn" onClick={() => check()} disabled={loading} className="rounded-xl bg-brand-navy text-white font-bold px-6 flex items-center gap-2">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />} Validar</button>
        </div>
        <button data-testid="scan-toggle-btn" onClick={() => setScanning((s) => !s)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-cyan text-white font-bold px-5 py-2.5 hover:bg-brand-ocean transition-colors">
          <Camera className="h-4 w-4" /> {scanning ? "Cancelar leitura" : "Escanear QR com a câmera"}
        </button>
        {scanning && <QrScanner onScan={(txt) => { setScanning(false); check(txt); }} onClose={() => setScanning(false)} />}
        {result && (
          <div data-testid="validate-result" className={`mt-5 rounded-2xl p-5 ${result.valid ? "bg-emerald-50 border border-emerald-200" : "bg-rose-50 border border-rose-200"}`}>
            {result.valid ? (
              <>
                <p className="flex items-center gap-2 font-display font-bold text-emerald-700 text-lg"><CheckCircle2 className="h-6 w-6" /> Ingresso válido {result.already_used ? "(já utilizado antes)" : ""}</p>
                <p className="text-sm text-brand-navy/70 mt-2">{result.order.user_name} · {prettyDate(result.order.date)} · {result.order.adults} adulto(s), {result.order.children} criança(s)</p>
              </>
            ) : (
              <p className="flex items-center gap-2 font-display font-bold text-rose-600 text-lg"><XCircle className="h-6 w-6" /> {result.reason || "Ingresso inválido"}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Coupons ---------------- */
const emptyCoupon = { code: "", kind: "percent", value: 10, applies_to: "both", active: true, valid_from: "", valid_to: "", max_uses: 0, description: "" };
function Coupons() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const load = () => api.get("/coupons").then(({ data }) => setRows(data));
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      const payload = { ...form, value: +form.value, max_uses: +form.max_uses,
        valid_from: form.valid_from || null, valid_to: form.valid_to || null };
      if (form.id) await api.put(`/coupons/${form.id}`, payload);
      else await api.post("/coupons", payload);
      toast.success("Cupom salvo"); setForm(null); load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  const del = async (id) => { await api.delete(`/coupons/${id}`); toast.success("Cupom removido"); load(); };
  const label = { wristband: "Day Use", lodging: "Hospedagem", both: "Ambos" };

  return (
    <div>
      <button data-testid="new-coupon-btn" onClick={() => setForm({ ...emptyCoupon })} className="mb-5 inline-flex items-center gap-2 rounded-full bg-brand-navy text-white font-bold px-5 py-2.5"><Plus className="h-4 w-4" /> Novo cupom</button>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map((c) => (
          <div key={c.id} className="bg-white rounded-2xl border border-amber-100 p-5 shadow-sm">
            <div className="flex justify-between items-start">
              <div>
                <p className="font-display font-bold text-brand-navy text-lg">{c.code}</p>
                <p className="text-sm text-brand-navy/60">{c.kind === "percent" ? `${c.value}% off` : BRL(c.value) + " off"} · {label[c.applies_to]}</p>
              </div>
              <span className={`text-xs font-bold px-2 py-1 rounded-full ${c.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{c.active ? "Ativo" : "Inativo"}</span>
            </div>
            <p className="text-xs text-brand-navy/50 mt-2">Usos: {c.used_count || 0}{c.max_uses ? ` / ${c.max_uses}` : ""}{c.valid_to ? ` · até ${prettyDate(c.valid_to)}` : ""}</p>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setForm({ ...c, valid_from: c.valid_from || "", valid_to: c.valid_to || "", description: c.description || "" })} className="flex-1 rounded-lg bg-brand-sand text-brand-navy font-semibold py-2 text-sm">Editar</button>
              <button onClick={() => del(c.id)} className="rounded-lg bg-rose-50 text-rose-500 px-3"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
      {rows.length === 0 && <p className="text-brand-navy/50">Nenhum cupom criado ainda.</p>}

      {form && (
        <div className="fixed inset-0 z-[100] bg-brand-navy/60 flex items-center justify-center p-4" onClick={() => setForm(null)}>
          <div className="bg-white rounded-3xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display font-bold text-xl text-brand-navy mb-4">{form.id ? "Editar" : "Novo"} cupom</h3>
            <div className="space-y-3">
              <input data-testid="coupon-code" placeholder="CÓDIGO (ex: VERAO2026)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="w-full rounded-xl border border-input px-4 py-2.5 uppercase font-mono" />
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-brand-navy/60">Tipo
                  <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5"><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo (R$)</option></select>
                </label>
                <label className="text-xs font-semibold text-brand-navy/60">Valor
                  <input data-testid="coupon-value" type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" />
                </label>
              </div>
              <label className="text-xs font-semibold text-brand-navy/60 block">Aplica-se a
                <select value={form.applies_to} onChange={(e) => setForm({ ...form, applies_to: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5"><option value="both">Day Use e Hospedagem</option><option value="wristband">Somente Day Use</option><option value="lodging">Somente Hospedagem</option></select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-brand-navy/60">Válido de<input type="date" value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" /></label>
                <label className="text-xs font-semibold text-brand-navy/60">Válido até<input type="date" value={form.valid_to} onChange={(e) => setForm({ ...form, valid_to: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" /></label>
              </div>
              <label className="text-xs font-semibold text-brand-navy/60 block">Limite de usos (0 = ilimitado)<input type="number" value={form.max_uses} onChange={(e) => setForm({ ...form, max_uses: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5" /></label>
              <input placeholder="Descrição (opcional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-input px-4 py-2.5" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Ativo</label>
            </div>
            <button data-testid="save-coupon-btn" onClick={save} className="mt-5 w-full rounded-full bg-brand-navy text-white font-bold py-3 flex items-center justify-center gap-2"><Save className="h-4 w-4" /> Salvar cupom</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Gallery ---------------- */
function GalleryAdmin() {
  const [rows, setRows] = useState([]);
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const load = () => api.get("/gallery").then(({ data }) => setRows(data));
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!url.trim()) { toast.error("Informe a URL da foto"); return; }
    try { await api.post("/gallery", { url: url.trim(), caption }); setUrl(""); setCaption(""); toast.success("Foto adicionada"); load(); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  const del = async (id) => { await api.delete(`/gallery/${id}`); toast.success("Foto removida"); load(); };
  return (
    <div>
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-amber-100 mb-6 max-w-2xl">
        <h3 className="font-display font-bold text-lg text-brand-navy mb-3">Adicionar foto do parque</h3>
        <div className="flex flex-col sm:flex-row gap-3">
          <input data-testid="gallery-url" placeholder="URL da imagem (https://...)" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 rounded-xl border border-input px-4 py-2.5" />
          <input data-testid="gallery-caption" placeholder="Legenda (opcional)" value={caption} onChange={(e) => setCaption(e.target.value)} className="flex-1 rounded-xl border border-input px-4 py-2.5" />
          <button data-testid="add-gallery-btn" onClick={add} className="rounded-full bg-brand-navy text-white font-bold px-6 py-2.5 flex items-center gap-2"><Plus className="h-4 w-4" /> Adicionar</button>
        </div>
        {url.trim() && (
          <div className="mt-4" data-testid="gallery-preview">
            <p className="text-xs font-semibold text-brand-navy/60 mb-2">Prévia:</p>
            <img src={url} alt="Prévia" onError={(e) => { e.currentTarget.style.display = "none"; }} onLoad={(e) => { e.currentTarget.style.display = "block"; }}
              className="w-full max-w-sm h-48 object-cover rounded-2xl border border-amber-100" />
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {rows.map((g) => (
          <div key={g.id} className="relative group rounded-2xl overflow-hidden border border-amber-100">
            <img src={g.url} alt={g.caption} className="w-full h-40 object-cover" />
            {g.caption && <p className="absolute bottom-0 inset-x-0 bg-brand-navy/70 text-white text-xs p-2">{g.caption}</p>}
            <button onClick={() => del(g.id)} className="absolute top-2 right-2 bg-white/90 text-rose-500 rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      {rows.length === 0 && <p className="text-brand-navy/50">Nenhuma foto adicionada. As fotos aparecem na página inicial.</p>}
    </div>
  );
}

/* ---------------- Lodging CRUD ---------------- */
const empty = { name: "", description: "", price_per_night: 200, capacity: 2, quantity: 1, images: [], amenities: [], active: true };
function LodgingAdmin() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const load = () => api.get("/lodging", { params: { all: true } }).then(({ data }) => setRows(data));
  useEffect(() => { load(); }, []);
  const save = async () => {
    try {
      const payload = { ...form, price_per_night: +form.price_per_night, capacity: +form.capacity, quantity: +form.quantity,
        images: typeof form.images === "string" ? form.images.split(",").map((s) => s.trim()).filter(Boolean) : form.images,
        amenities: typeof form.amenities === "string" ? form.amenities.split(",").map((s) => s.trim()).filter(Boolean) : form.amenities };
      if (form.id) await api.put(`/lodging/${form.id}`, payload);
      else await api.post("/lodging", payload);
      toast.success("Acomodação salva"); setForm(null); load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };
  const del = async (id) => { await api.delete(`/lodging/${id}`); toast.success("Removida"); load(); };
  const edit = (l) => setForm({ ...l, images: (l.images || []).join(", "), amenities: (l.amenities || []).join(", ") });

  return (
    <div>
      <button data-testid="new-lodging-btn" onClick={() => setForm({ ...empty })} className="mb-5 inline-flex items-center gap-2 rounded-full bg-brand-navy text-white font-bold px-5 py-2.5"><Plus className="h-4 w-4" /> Nova acomodação</button>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map((l) => (
          <div key={l.id} className="bg-white rounded-2xl border border-amber-100 p-5 shadow-sm">
            <div className="flex justify-between items-start">
              <div><p className="font-display font-bold text-brand-navy">{l.name}</p><p className="text-sm text-brand-navy/60">{BRL(l.price_per_night)}/diária · {l.quantity} unidade(s)</p></div>
              {!l.active && <span className="text-xs bg-slate-100 px-2 py-1 rounded-full">Inativo</span>}
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => edit(l)} className="flex-1 rounded-lg bg-brand-sand text-brand-navy font-semibold py-2 text-sm">Editar</button>
              <button onClick={() => del(l.id)} className="rounded-lg bg-rose-50 text-rose-500 px-3"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>

      {form && (
        <div className="fixed inset-0 z-[100] bg-brand-navy/60 flex items-center justify-center p-4" onClick={() => setForm(null)}>
          <div className="bg-white rounded-3xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display font-bold text-xl text-brand-navy mb-4">{form.id ? "Editar" : "Nova"} acomodação</h3>
            <div className="space-y-3">
              <input data-testid="lodging-name" placeholder="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-xl border border-input px-4 py-2.5" />
              <textarea placeholder="Descrição" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-input px-4 py-2.5" rows={2} />
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs font-semibold text-brand-navy/60">Preço/diária<input data-testid="lodging-price" type="number" value={form.price_per_night} onChange={(e) => setForm({ ...form, price_per_night: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2" /></label>
                <label className="text-xs font-semibold text-brand-navy/60">Capacidade<input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2" /></label>
                <label className="text-xs font-semibold text-brand-navy/60">Unidades<input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="mt-1 w-full rounded-xl border border-input px-3 py-2" /></label>
              </div>
              <input placeholder="URLs de imagens (separadas por vírgula)" value={form.images} onChange={(e) => setForm({ ...form, images: e.target.value })} className="w-full rounded-xl border border-input px-4 py-2.5" />
              <input placeholder="Comodidades (separadas por vírgula)" value={form.amenities} onChange={(e) => setForm({ ...form, amenities: e.target.value })} className="w-full rounded-xl border border-input px-4 py-2.5" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Ativo (visível no site)</label>
            </div>
            <button data-testid="save-lodging-btn" onClick={save} className="mt-5 w-full rounded-full bg-brand-navy text-white font-bold py-3 flex items-center justify-center gap-2"><Save className="h-4 w-4" /> Salvar</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Customers ---------------- */
function Customers() {
  const [rows, setRows] = useState([]);
  const load = () => api.get("/admin/users").then(({ data }) => setRows(data));
  useEffect(() => { load(); }, []);
  const setRole = async (id, role) => { await api.put(`/admin/users/${id}/role`, { role }); toast.success("Cargo atualizado"); load(); };
  return (
    <div className="bg-white rounded-3xl shadow-sm border border-amber-100 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-brand-sand text-brand-navy/60 text-left"><tr>{["Nome", "E-mail", "Telefone", "Cargo", "Ações"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id} className="border-t border-amber-50">
            <td className="px-4 py-3">{u.name}</td><td className="px-4 py-3">{u.email}</td><td className="px-4 py-3">{u.phone || "—"}</td>
            <td className="px-4 py-3"><span className="text-xs font-bold px-2 py-1 rounded-full bg-brand-sand text-brand-navy">{u.role}</span></td>
            <td className="px-4 py-3">
              <select data-testid={`role-select-${u.id}`} value={u.role} onChange={(e) => setRole(u.id, e.target.value)} className="rounded-lg border border-input px-2 py-1.5 text-sm">
                <option value="customer">customer</option><option value="employee">employee</option><option value="admin">admin</option>
              </select>
            </td>
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- Settings (100% editável) ---------------- */
function SettingsAdmin() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get("/settings").then(({ data }) => setS(data)); }, []);
  if (!s) return <Loader2 className="animate-spin text-brand-cyan" />;

  const upd = (k, v) => setS({ ...s, [k]: v });
  const f = (k, label, type = "text") => (
    <label className="text-sm font-semibold text-brand-navy block">{label}
      <input type={type} value={s[k] ?? ""} onChange={(e) => upd(k, type === "number" ? +e.target.value : e.target.value)} data-testid={`setting-${k}`} className="mt-1 w-full rounded-xl border border-input px-4 py-2.5" />
    </label>
  );
  const ta = (k, label, rows = 3) => (
    <label className="text-sm font-semibold text-brand-navy block">{label}
      <textarea value={s[k] ?? ""} onChange={(e) => upd(k, e.target.value)} data-testid={`setting-${k}`} rows={rows} className="mt-1 w-full rounded-xl border border-input px-4 py-2.5" />
    </label>
  );

  const setAttr = (i, key, val) => { const arr = [...(s.attractions || [])]; arr[i] = { ...arr[i], [key]: val }; upd("attractions", arr); };
  const addAttr = () => upd("attractions", [...(s.attractions || []), { title: "", desc: "", image: "" }]);
  const delAttr = (i) => upd("attractions", (s.attractions || []).filter((_, x) => x !== i));

  const setBadge = (i, val) => { const arr = [...(s.trust_badges || [])]; arr[i] = val; upd("trust_badges", arr); };
  const addBadge = () => upd("trust_badges", [...(s.trust_badges || []), ""]);
  const delBadge = (i) => upd("trust_badges", (s.trust_badges || []).filter((_, x) => x !== i));

  const save = async () => {
    try {
      const clean = { ...s,
        attractions: (s.attractions || []).filter((a) => a.title || a.image),
        trust_badges: (s.trust_badges || []).filter(Boolean) };
      const { data } = await api.put("/settings", clean); setS(data); toast.success("Configurações salvas");
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const Section = ({ title, children }) => (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-amber-100">
      <h3 className="font-display font-bold text-lg text-brand-navy mb-4">{title}</h3>
      {children}
    </div>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <Section title="Identidade da marca">
        <div className="grid sm:grid-cols-2 gap-4">
          {f("park_name", "Nome do parque")}
          {f("tagline", "Título principal (hero)")}
          {f("hero_image", "Imagem de destaque (URL)")}
          {f("opening_hours", "Horário de funcionamento")}
        </div>
        <div className="mt-4">{ta("about_text", "Descrição / subtítulo do hero")}</div>
      </Section>

      <Section title="Preços das pulseiras">
        <div className="grid sm:grid-cols-3 gap-4">
          {f("price_weekday", "Dia útil (R$)", "number")}
          {f("price_weekend", "Fim de semana/feriado (R$)", "number")}
          {f("price_child", "Infantil (R$)", "number")}
        </div>
      </Section>

      <Section title="Terminologia">
        <div className="grid sm:grid-cols-2 gap-4">
          {f("lodging_label_singular", "Nome da acomodação (singular)")}
          {f("lodging_label_plural", "Nome da acomodação (plural)")}
        </div>
        <p className="text-xs text-brand-navy/50 mt-2">Ex.: troque "Chalé" por "Acomodação", "Suíte", "Cabana", etc.</p>
      </Section>

      <Section title="Contato & redes">
        <div className="grid sm:grid-cols-2 gap-4">
          {f("phone", "Telefone")}
          {f("whatsapp", "WhatsApp (só números)")}
          {f("email", "E-mail")}
          {f("instagram", "Instagram")}
          {f("address", "Endereço")}
        </div>
      </Section>

      <Section title="Textos das seções">
        <div className="grid sm:grid-cols-2 gap-4">
          {f("dayuse_eyebrow", "Day Use — rótulo")}
          {f("dayuse_title", "Day Use — título")}
          {f("hospedagem_eyebrow", "Hospedagem — rótulo")}
          {f("hospedagem_title", "Hospedagem — título")}
          {f("attractions_title", "Atrações — título")}
          {f("gallery_title", "Galeria — título")}
          {f("cta_title", "Chamada final — título")}
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          {ta("dayuse_subtitle", "Day Use — subtítulo", 2)}
          {ta("hospedagem_subtitle", "Hospedagem — subtítulo", 2)}
          {ta("attractions_subtitle", "Atrações — subtítulo", 2)}
          {ta("gallery_subtitle", "Galeria — subtítulo", 2)}
          {ta("cta_subtitle", "Chamada final — subtítulo", 2)}
          {ta("rules_text", "Regras / informações", 2)}
        </div>
      </Section>

      <Section title="Atrações (página inicial)">
        <div className="space-y-4">
          {(s.attractions || []).map((a, i) => (
            <div key={i} className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-start bg-brand-sand rounded-xl p-3">
              <input placeholder="Título" value={a.title} onChange={(e) => setAttr(i, "title", e.target.value)} className="rounded-lg border border-input px-3 py-2" />
              <input placeholder="Descrição" value={a.desc} onChange={(e) => setAttr(i, "desc", e.target.value)} className="rounded-lg border border-input px-3 py-2" />
              <input placeholder="URL da imagem" value={a.image} onChange={(e) => setAttr(i, "image", e.target.value)} className="rounded-lg border border-input px-3 py-2" />
              <button onClick={() => delAttr(i)} className="rounded-lg bg-rose-50 text-rose-500 px-3 py-2"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <button data-testid="add-attraction-btn" onClick={addAttr} className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-sand text-brand-navy font-semibold px-4 py-2 text-sm"><Plus className="h-4 w-4" /> Adicionar atração</button>
      </Section>

      <Section title="Selos de confiança">
        <div className="space-y-2">
          {(s.trust_badges || []).map((b, i) => (
            <div key={i} className="flex gap-2">
              <input value={b} onChange={(e) => setBadge(i, e.target.value)} className="flex-1 rounded-lg border border-input px-3 py-2" />
              <button onClick={() => delBadge(i)} className="rounded-lg bg-rose-50 text-rose-500 px-3"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <button data-testid="add-badge-btn" onClick={addBadge} className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-sand text-brand-navy font-semibold px-4 py-2 text-sm"><Plus className="h-4 w-4" /> Adicionar selo</button>
      </Section>

      <button data-testid="save-settings-btn" onClick={save} className="rounded-full bg-brand-navy text-white font-bold px-8 py-3 flex items-center gap-2 sticky bottom-4 shadow-xl"><Save className="h-4 w-4" /> Salvar todas as configurações</button>
    </div>
  );
}

/* ---------------- Shell ---------------- */
export default function Admin() {
  const { user } = useAuth();
  const [tab, setTab] = useState("report");
  const tabs = TABS.filter((t) => !t.adminOnly || user?.role === "admin");

  return (
    <div className="min-h-screen bg-brand-sand">
      <div className="bg-brand-navy text-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl p-1.5"><Logo className="h-8" /></div>
            <div><p className="font-display font-bold">Painel {user?.role === "admin" ? "Administrativo" : "da Equipe"}</p><p className="text-xs text-white/60">{user?.name}</p></div>
          </div>
          <Link to="/" className="text-sm font-semibold text-white/80 hover:text-white flex items-center gap-1.5"><ArrowLeft className="h-4 w-4" /> Voltar ao site</Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex gap-2 overflow-x-auto pb-3 mb-6">
          {tabs.map((t) => (
            <button key={t.id} data-testid={`admin-tab-${t.id}`} onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 font-semibold text-sm transition-colors ${tab === t.id ? "bg-brand-navy text-white" : "bg-white text-brand-navy border border-amber-100 hover:bg-amber-50"}`}>
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>

        {tab === "report" && <Report />}
        {tab === "calendar" && <CalendarAdmin />}
        {tab === "orders" && <Orders />}
        {tab === "bookings" && <Bookings />}
        {tab === "validate" && <Validate />}
        {tab === "lodging" && <LodgingAdmin />}
        {tab === "coupons" && <Coupons />}
        {tab === "gallery" && <GalleryAdmin />}
        {tab === "customers" && <Customers />}
        {tab === "settings" && <SettingsAdmin />}
      </div>
    </div>
  );
}
