import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Ticket, Home as HomeIcon, Waves, Sun, TreePalm, ShieldCheck, Car, Baby, ArrowRight } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import api from "@/lib/api";
import { BRL } from "@/lib/format";

const attractions = [
  { title: "Tobogãs Radicais", desc: "Mega Kamikaze e Rio Lento para toda a adrenalina.", img: "https://images.unsplash.com/photo-1701361650313-9b20b1d76820?crop=entropy&cs=srgb&fm=jpg&q=85", span: "md:col-span-2 md:row-span-2" },
  { title: "Piscina de Ondas", desc: "Ondas tropicais com bar molhado.", img: "https://images.unsplash.com/photo-1742307385508-6a20f9ec3282?crop=entropy&cs=srgb&fm=jpg&q=85", span: "" },
  { title: "Área Infantil", desc: "Balde maluco e piscina temática.", img: "https://images.unsplash.com/photo-1648090272983-440e86555e8e?crop=entropy&cs=srgb&fm=jpg&q=85", span: "" },
  { title: "Chalés Arborizados", desc: "Descanso cercado pela natureza.", img: "https://images.unsplash.com/photo-1582719508461-905c673771fd?crop=entropy&cs=srgb&fm=jpg&q=85", span: "md:col-span-2" },
];

export default function Home() {
  const [s, setS] = useState({});
  const [gallery, setGallery] = useState([]);
  const navigate = useNavigate();
  useEffect(() => {
    api.get("/settings").then(({ data }) => setS(data)).catch(() => {});
    api.get("/gallery").then(({ data }) => setGallery(data)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-brand-sand">
      <Header />

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <img src={s.hero_image} alt="Parque Aquático" className="w-full h-full object-cover" />
          <div className="absolute inset-0" style={{ background: "linear-gradient(185deg, rgba(0,43,73,0.88) 0%, rgba(0,130,200,0.55) 55%, rgba(250,246,240,0.96) 100%)" }} />
        </div>
        <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-28 sm:pt-24 sm:pb-40">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-white/90 text-xs font-bold uppercase tracking-widest bg-white/10 border border-white/20 rounded-full px-4 py-1.5 mb-6">
              <Sun className="h-4 w-4 text-brand-gold" /> {s.park_name}
            </span>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold text-white leading-none tracking-tight text-balance">
              {s.tagline}
            </h1>
            <p className="mt-5 text-white/85 text-lg max-w-xl">{s.about_text}</p>

            <div className="mt-9 grid sm:grid-cols-2 gap-4 max-w-xl">
              <button data-testid="hero-dayuse-btn" onClick={() => navigate("/day-use")}
                className="group flex items-center gap-3 rounded-2xl bg-brand-sun text-white p-5 text-left shadow-xl hover:scale-[1.02] transition-transform">
                <Ticket className="h-8 w-8 shrink-0" />
                <span><span className="block font-display font-bold text-lg">Day Use</span><span className="text-sm text-white/85">Comprar pulseiras <ArrowRight className="inline h-3.5 w-3.5" /></span></span>
              </button>
              <button data-testid="hero-hospedagem-btn" onClick={() => navigate("/hospedagem")}
                className="group flex items-center gap-3 rounded-2xl bg-white text-brand-navy p-5 text-left shadow-xl hover:scale-[1.02] transition-transform">
                <HomeIcon className="h-8 w-8 shrink-0 text-brand-cyan" />
                <span><span className="block font-display font-bold text-lg">Hospedagem</span><span className="text-sm text-brand-navy/70">Reservar diárias <ArrowRight className="inline h-3.5 w-3.5" /></span></span>
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* PRICE HIGHLIGHTS */}
      <section className="max-w-7xl mx-auto px-6 -mt-16 relative z-10">
        <div className="grid sm:grid-cols-3 gap-5">
          {[
            { t: "Dia útil", p: s.price_weekday, i: <Sun className="h-6 w-6" />, c: "from-brand-cyan to-brand-ocean" },
            { t: "Fim de semana e feriados", p: s.price_weekend, i: <Waves className="h-6 w-6" />, c: "from-brand-sun to-brand-gold" },
            { t: "Infantil (com documento)", p: s.price_child, i: <Baby className="h-6 w-6" />, c: "from-brand-palm to-emerald-600" },
          ].map((x) => (
            <div key={x.t} data-testid="price-card" className="bg-white rounded-2xl p-6 shadow-lg border border-amber-100">
              <div className={`inline-flex p-3 rounded-xl bg-gradient-to-br ${x.c} text-white mb-4`}>{x.i}</div>
              <p className="text-sm font-semibold text-brand-navy/60">{x.t}</p>
              <p className="font-display text-3xl font-extrabold text-brand-navy mt-1">{BRL(x.p)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST */}
      <section className="max-w-7xl mx-auto px-6 py-14 grid grid-cols-2 md:grid-cols-4 gap-4">
        {[["Ambiente familiar", ShieldCheck], ["Piscinas & Tobogãs", Waves], ["Estacionamento grátis", Car], ["Área verde", TreePalm]].map(([t, I]) => (
          <div key={t} className="flex items-center gap-3 bg-white/60 rounded-xl px-4 py-3 border border-amber-100">
            <I className="h-5 w-5 text-brand-cyan shrink-0" /><span className="text-sm font-semibold text-brand-navy">{t}</span>
          </div>
        ))}
      </section>

      {/* ATTRACTIONS */}
      <section id="atracoes" className="max-w-7xl mx-auto px-6 py-10">
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-brand-navy tracking-tight">Nossas atrações te esperam</h2>
        <p className="text-brand-navy/60 mt-2 mb-8">Um dia inteiro de diversão para todas as idades.</p>
        <div className="grid md:grid-cols-4 gap-4 auto-rows-[200px]">
          {attractions.map((a) => (
            <div key={a.title} className={`relative rounded-3xl overflow-hidden group ${a.span}`}>
              <img src={a.img} alt={a.title} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
              <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/90 via-brand-navy/20 to-transparent" />
              <div className="absolute bottom-0 p-5">
                <h3 className="font-display font-bold text-white text-xl">{a.title}</h3>
                <p className="text-white/80 text-sm">{a.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* GALLERY */}
      {gallery.length > 0 && (
        <section id="galeria" className="max-w-7xl mx-auto px-6 py-10">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-brand-navy tracking-tight">Galeria de fotos</h2>
          <p className="text-brand-navy/60 mt-2 mb-8">Momentos reais no Parque Aquático Ribeiro dos Oliveiras.</p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {gallery.map((g) => (
              <div key={g.id} data-testid={`gallery-photo-${g.id}`} className="relative group rounded-2xl overflow-hidden aspect-[4/3]">
                <img src={g.url} alt={g.caption || "Foto do parque"} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                {g.caption && <p className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-brand-navy/90 to-transparent text-white text-sm font-semibold p-3">{g.caption}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="max-w-7xl mx-auto px-6 py-14">
        <div className="rounded-3xl bg-brand-navy p-10 sm:p-14 text-center relative overflow-hidden">
          <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-brand-sun/30 blur-3xl" />
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white relative">Pronto para o mergulho?</h2>
          <p className="text-white/70 mt-3 relative">Garanta suas pulseiras ou reserve seu chalé agora mesmo.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-4 relative">
            <button onClick={() => navigate("/day-use")} className="rounded-full bg-brand-sun text-white font-bold px-7 py-3 hover:scale-105 transition-transform">Comprar Pulseiras</button>
            <button onClick={() => navigate("/hospedagem")} className="rounded-full bg-white text-brand-navy font-bold px-7 py-3 hover:scale-105 transition-transform">Ver Chalés</button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
