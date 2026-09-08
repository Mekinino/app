import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ymd } from "@/lib/format";

const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

export default function MonthCalendar({ month, onMonthChange, meta = {}, selected, onSelectDay, allowPast = false }) {
  const year = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(year, m, 1);
  const startDay = first.getDay();
  const daysInMonth = new Date(year, m + 1, 0).getDate();
  const todayStr = ymd(new Date());

  const cells = [];
  for (let i = 0; i < startDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const go = (delta) => onMonthChange(new Date(year, m + delta, 1));

  return (
    <div data-testid="month-calendar" className="w-full">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => go(-1)} data-testid="cal-prev" className="p-2 rounded-full hover:bg-brand-sand text-brand-navy">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="font-display font-bold text-lg text-brand-navy">{MONTHS[m]} {year}</span>
        <button onClick={() => go(1)} data-testid="cal-next" className="p-2 rounded-full hover:bg-brand-sand text-brand-navy">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WD.map((w) => <div key={w} className="text-xs font-bold text-brand-navy/50 py-1">{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={`empty-${year}-${m}-${i}`} />;
          const ds = `${year}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const info = meta[ds];
          const isOpen = info?.is_open;
          const isHoliday = info?.is_holiday;
          const wd = new Date(year, m, d).getDay();
          const isWknd = wd === 0 || wd === 6;
          const isPast = ds < todayStr;
          const isSel = selected === ds;
          const disabled = !allowPast && isPast;

          let cls = "bg-white border-border text-brand-navy/70";
          if (isOpen) cls = "bg-emerald-500 text-white border-emerald-500 shadow-sm";
          else if (info && info.is_open === false) cls = "bg-rose-50 text-rose-400 border-rose-100 line-through";
          else if (isWknd) cls = "bg-amber-50 text-brand-navy border-amber-100";

          return (
            <button key={ds} disabled={disabled} data-testid={`day-${ds}`}
              onClick={() => onSelectDay && onSelectDay(ds, info)}
              className={`relative aspect-square rounded-xl border text-sm font-semibold transition-all
                ${cls} ${isSel ? "ring-2 ring-brand-cyan ring-offset-1 scale-105" : ""}
                ${disabled ? "opacity-30 cursor-not-allowed" : "hover:scale-105 cursor-pointer"}`}>
              {d}
              {isHoliday && <span className="absolute top-0.5 right-1 text-[9px]">★</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3 mt-4 text-xs text-brand-navy/60">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-500" /> Aberto</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-rose-100 border border-rose-200" /> Fechado</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-50 border border-amber-200" /> Fim de semana</span>
        <span className="flex items-center gap-1">★ Feriado</span>
      </div>
    </div>
  );
}
