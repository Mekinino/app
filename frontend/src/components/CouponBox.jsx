import React, { useState, useEffect } from "react";
import { Tag, Check, X, Loader2 } from "lucide-react";
import api, { formatApiError } from "@/lib/api";
import { BRL } from "@/lib/format";

export default function CouponBox({ appliesTo, subtotal, applied, onApply }) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const apply = async () => {
    if (!code.trim()) return;
    setLoading(true); setError("");
    try {
      const { data } = await api.post("/coupons/validate", { code: code.trim(), applies_to: appliesTo, subtotal });
      onApply({ code: data.code, discount: data.discount });
    } catch (e) { setError(formatApiError(e.response?.data?.detail)); onApply({ code: null, discount: 0 }); }
    setLoading(false);
  };

  const clear = () => { setCode(""); setError(""); onApply({ code: null, discount: 0 }); };

  const appliedCode = applied?.code;
  useEffect(() => {
    if (!appliedCode) { return; }
    api.post("/coupons/validate", { code: appliedCode, applies_to: appliesTo, subtotal })
      .then(({ data }) => onApply({ code: data.code, discount: data.discount }))
      .catch((e) => { setError(formatApiError(e.response?.data?.detail)); onApply({ code: null, discount: 0 }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  if (applied?.code) {
    return (
      <div data-testid="coupon-applied" className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 mb-4">
        <span className="text-sm font-semibold text-emerald-700 flex items-center gap-2"><Check className="h-4 w-4" /> Cupom {applied.code} · -{BRL(applied.discount)}</span>
        <button onClick={clear} data-testid="remove-coupon-btn" className="text-emerald-700"><X className="h-4 w-4" /></button>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-navy/40" />
          <input data-testid="coupon-input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Cupom de desconto" className="w-full rounded-xl border border-input pl-9 pr-3 py-2.5 uppercase" />
        </div>
        <button data-testid="apply-coupon-btn" onClick={apply} disabled={loading} className="rounded-xl bg-brand-navy text-white font-bold px-5 flex items-center gap-1.5">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}
        </button>
      </div>
      {error && <p className="text-xs text-rose-500 mt-1.5">{error}</p>}
    </div>
  );
}
