import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, Sun, User, LogOut, LayoutDashboard, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";
import { ymd } from "@/lib/format";

const links = [
  { to: "/day-use", label: "Day Use" },
  { to: "/hospedagem", label: "Hospedagem" },
  { to: "/#atracoes", label: "Atrações" },
  { to: "/#contato", label: "Contato" },
];

export default function Header() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    const today = ymd(new Date());
    api.get("/operating-days", { params: { start: today, end: today } })
      .then(({ data }) => setStatusOpen(data.length > 0 && data[0].is_open))
      .catch(() => setStatusOpen(false));
  }, []);

  return (
    <header className="sticky top-0 z-50 glass bg-white/80 border-b border-amber-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between h-[70px]">
        <Link to="/" data-testid="nav-home-link"><Logo className="h-10 sm:h-12" /></Link>

        <nav className="hidden lg:flex items-center gap-7">
          {links.map((l) => (
            <a key={l.to} href={l.to} data-testid={`nav-${l.label.toLowerCase().replace(/\s/g, "-")}`}
              onClick={(e) => { if (!l.to.includes("#")) { e.preventDefault(); navigate(l.to); } }}
              className="text-sm font-semibold text-brand-navy/80 hover:text-brand-cyan transition-colors">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <span data-testid="park-status-badge"
            className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full ${
              statusOpen ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-600"}`}>
            <Sun className="h-3.5 w-3.5" /> {statusOpen ? "Aberto hoje" : "Fechado hoje"}
          </span>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              {(user.role === "admin" || user.role === "employee") && (
                <Link to="/admin" data-testid="nav-admin-link"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-sun transition-colors">
                  <ShieldCheck className="h-4 w-4" /> Painel
                </Link>
              )}
              <Link to="/minha-conta" data-testid="nav-account-link"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-navy hover:text-brand-cyan">
                <LayoutDashboard className="h-4 w-4" /> Minha Conta
              </Link>
              <button onClick={logout} data-testid="logout-btn" title="Sair"
                className="p-2 rounded-full hover:bg-rose-50 text-rose-500"><LogOut className="h-4 w-4" /></button>
            </div>
          ) : (
            <Link to="/entrar" data-testid="nav-login-link"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-brand-navy text-white text-sm font-semibold px-4 py-2 hover:bg-brand-ocean transition-colors">
              <User className="h-4 w-4" /> Entrar
            </Link>
          )}

          <button className="lg:hidden p-2" onClick={() => setOpen(!open)} data-testid="mobile-menu-btn">
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-amber-100 bg-white px-4 py-4 space-y-3">
          {links.map((l) => (
            <a key={l.to} href={l.to} className="block font-semibold text-brand-navy"
              onClick={(e) => { if (!l.to.includes("#")) { e.preventDefault(); navigate(l.to); } }}>{l.label}</a>
          ))}
          <div className="pt-3 border-t border-amber-100 flex flex-col gap-2">
            {user ? (
              <>
                {(user.role === "admin" || user.role === "employee") && <Link to="/admin" className="font-semibold text-brand-sun">Painel Administrativo</Link>}
                <Link to="/minha-conta" className="font-semibold text-brand-navy">Minha Conta</Link>
                <button onClick={logout} className="text-left font-semibold text-rose-500">Sair</button>
              </>
            ) : (
              <Link to="/entrar" className="font-semibold text-brand-navy">Entrar / Cadastrar</Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
