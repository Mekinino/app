import React, { useEffect, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import api from "@/lib/api";

export function PaymentSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const [status, setStatus] = useState("checking");
  const navigate = useNavigate();

  useEffect(() => {
    if (!sessionId) { setStatus("error"); return; }
    let tries = 0;
    const poll = async () => {
      tries += 1;
      try {
        const { data } = await api.get(`/payments/status/${sessionId}`);
        if (data.payment_status === "paid") { setStatus("paid"); return; }
        if (["expired", "failed"].includes(data.payment_status)) { setStatus("error"); return; }
      } catch { setStatus("error"); return; }
      if (tries >= 8) { setStatus("pending"); return; }
      setTimeout(poll, 2000);
    };
    poll();
  }, [sessionId]);

  return (
    <div className="min-h-screen bg-brand-sand flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl border border-amber-100 p-10 max-w-md w-full text-center">
        <Link to="/" className="flex justify-center mb-6"><Logo className="h-12" /></Link>
        {status === "checking" && <><Loader2 className="h-12 w-12 text-brand-cyan animate-spin mx-auto" /><p className="mt-4 font-display font-bold text-brand-navy">Confirmando pagamento…</p></>}
        {status === "paid" && <>
          <CheckCircle2 className="h-16 w-16 text-emerald-500 mx-auto" />
          <h1 className="font-display text-2xl font-extrabold text-brand-navy mt-4">Pagamento confirmado!</h1>
          <p className="text-brand-navy/60 mt-2">Sua compra foi registrada. Acesse "Minha Conta" para ver seus ingressos e reservas.</p>
          <button data-testid="go-account-btn" onClick={() => navigate("/minha-conta")} className="mt-6 rounded-full bg-brand-navy text-white font-bold px-8 py-3 hover:bg-brand-ocean">Ver minha conta</button>
        </>}
        {status === "pending" && <><Loader2 className="h-12 w-12 text-amber-500 animate-spin mx-auto" /><p className="mt-4 font-display font-bold text-brand-navy">Pagamento em processamento</p><p className="text-brand-navy/60 mt-2 text-sm">Verifique em Minha Conta em instantes.</p></>}
        {status === "error" && <><XCircle className="h-16 w-16 text-rose-500 mx-auto" /><p className="mt-4 font-display font-bold text-brand-navy">Não foi possível confirmar</p><Link to="/" className="mt-4 inline-block text-brand-cyan font-bold">Voltar ao início</Link></>}
      </div>
    </div>
  );
}

export function PaymentCancel() {
  return (
    <div className="min-h-screen bg-brand-sand flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl border border-amber-100 p-10 max-w-md w-full text-center">
        <Link to="/" className="flex justify-center mb-6"><Logo className="h-12" /></Link>
        <XCircle className="h-16 w-16 text-brand-sun mx-auto" />
        <h1 className="font-display text-2xl font-extrabold text-brand-navy mt-4">Pagamento cancelado</h1>
        <p className="text-brand-navy/60 mt-2">Nenhuma cobrança foi feita. Você pode tentar novamente quando quiser.</p>
        <Link to="/day-use" className="mt-6 inline-block rounded-full bg-brand-navy text-white font-bold px-8 py-3 hover:bg-brand-ocean">Voltar</Link>
      </div>
    </div>
  );
}
