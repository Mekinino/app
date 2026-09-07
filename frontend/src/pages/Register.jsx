import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "", cpf: "" });
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form);
      toast.success("Conta criada com sucesso!");
      navigate("/minha-conta");
    } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); setLoading(false); }
  };

  const goGoogle = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/minha-conta";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="min-h-screen bg-brand-sand flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-amber-100 p-8">
        <Link to="/" className="flex justify-center mb-6"><Logo className="h-14" /></Link>
        <h1 className="font-display text-2xl font-extrabold text-brand-navy text-center">Criar conta</h1>
        <p className="text-sm text-brand-navy/60 text-center mb-6">Cadastre-se para comprar pulseiras e reservar diárias.</p>
        <form onSubmit={submit} className="space-y-3">
          <input data-testid="reg-name" required placeholder="Nome completo" value={form.name} onChange={set("name")} className="w-full rounded-xl border border-input px-4 py-3" />
          <input data-testid="reg-email" type="email" required placeholder="E-mail" value={form.email} onChange={set("email")} className="w-full rounded-xl border border-input px-4 py-3" />
          <input data-testid="reg-password" type="password" required minLength={6} placeholder="Senha (mín. 6 caracteres)" value={form.password} onChange={set("password")} className="w-full rounded-xl border border-input px-4 py-3" />
          <div className="grid grid-cols-2 gap-3">
            <input data-testid="reg-phone" placeholder="Telefone" value={form.phone} onChange={set("phone")} className="w-full rounded-xl border border-input px-4 py-3" />
            <input data-testid="reg-cpf" placeholder="CPF" value={form.cpf} onChange={set("cpf")} className="w-full rounded-xl border border-input px-4 py-3" />
          </div>
          <button data-testid="reg-submit" disabled={loading} className="w-full rounded-full bg-brand-navy text-white font-bold py-3 hover:bg-brand-ocean transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Cadastrar
          </button>
        </form>
        <div className="flex items-center gap-3 my-5"><div className="flex-1 h-px bg-border" /><span className="text-xs text-brand-navy/40">ou</span><div className="flex-1 h-px bg-border" /></div>
        <button onClick={goGoogle} data-testid="google-register-btn" className="w-full flex items-center justify-center gap-3 rounded-full border border-input bg-white py-3 font-semibold text-brand-navy hover:bg-brand-sand transition-colors">
          <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="h-5 w-5" /> Continuar com Google
        </button>
        <p className="text-sm text-center text-brand-navy/60 mt-6">Já tem conta? <Link to="/entrar" className="font-bold text-brand-cyan">Entrar</Link></p>
      </div>
    </div>
  );
}
