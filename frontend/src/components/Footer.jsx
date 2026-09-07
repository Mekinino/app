import React, { useEffect, useState } from "react";
import { Instagram, MapPin, Phone, Mail } from "lucide-react";
import api from "@/lib/api";
import { Logo } from "@/components/Logo";

export default function Footer() {
  const [s, setS] = useState({});
  useEffect(() => { api.get("/settings").then(({ data }) => setS(data)).catch(() => {}); }, []);

  return (
    <footer id="contato" className="bg-brand-navy text-white/90 mt-24">
      <div className="max-w-7xl mx-auto px-6 py-14 grid gap-10 md:grid-cols-3">
        <div>
          <div className="bg-white rounded-2xl p-3 inline-block mb-4"><Logo className="h-12" /></div>
          <p className="text-sm text-white/70 max-w-xs">{s.tagline}</p>
        </div>
        <div className="space-y-3">
          <h4 className="font-display font-bold text-lg text-brand-gold">Contato</h4>
          <p className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-brand-cyan" /> {s.address}</p>
          <p className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4 text-brand-cyan" /> {s.phone}</p>
          <p className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4 text-brand-cyan" /> {s.email}</p>
          <p className="flex items-center gap-2 text-sm"><Instagram className="h-4 w-4 text-brand-cyan" /> {s.instagram}</p>
        </div>
        <div className="space-y-3">
          <h4 className="font-display font-bold text-lg text-brand-gold">Funcionamento</h4>
          <p className="text-sm text-white/70">Horário: {s.opening_hours}</p>
          <p className="text-sm text-white/70">{s.rules_text}</p>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">
        © {new Date().getFullYear()} {s.park_name}. Todos os direitos reservados.
      </div>
    </footer>
  );
}
