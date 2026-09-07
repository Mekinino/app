import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/context/AuthContext";
import { formatApiError } from "@/lib/api";

const GoogleBtn = () => {
  const go = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/minha-conta";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };
  return (
    <button onClick={go} data-testid="google-login-btn" type="button"
      className="w-full flex items-center justify-center gap-3 rounded-full border border-input bg-white py-3 font-semibold text-brand-navy hover:bg-brand-sand transition-colors">
      <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="h-5 w-5" /> Continuar com Google
    </button>
  );
};

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await login(email, password);
      toast.success(`Bem-vindo, ${u.name}!`);
      navigate(u.role === "admin" || u.role === "employee" ? "/admin" : "/minha-conta");
    } catch (err) { toast.error(formatApiError(err.response?.data?.detail)); setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-brand-sand flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-amber-100 p-8">
        <Link to="/" className="flex justify-center mb-6"><Logo className="h-14" /></Link>
        <h1 className="font-display text-2xl font-extrabold text-brand-navy text-center">Entrar</h1>
        <p className="text-sm text-brand-navy/60 text-center mb-6">Acesse suas pulseiras e reservas.</p>
        <form onSubmit={submit} className="space-y-4">
          <input data-testid="login-email" type="email" required placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-input px-4 py-3" />
          <input data-testid="login-password" type="password" required placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-input px-4 py-3" />
          <button data-testid="login-submit" disabled={loading}
            className="w-full rounded-full bg-brand-navy text-white font-bold py-3 hover:bg-brand-ocean transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
            {loading && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
          </button>
        </form>
        <div className="flex items-center gap-3 my-5"><div className="flex-1 h-px bg-border" /><span className="text-xs text-brand-navy/40">ou</span><div className="flex-1 h-px bg-border" /></div>
        <GoogleBtn />
        <p className="text-sm text-center text-brand-navy/60 mt-6">Não tem conta? <Link to="/cadastro" data-testid="go-register" className="font-bold text-brand-cyan">Cadastre-se</Link></p>
      </div>
    </div>
  );
}
