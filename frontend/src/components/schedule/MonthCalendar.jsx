import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, isoDate, monthGridDays, monthLabel, monthOf } from '../../utils/week';

const HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/**
 * A wall-calendar month (Monday → Sunday). Each day is a button: `renderDay(day)` draws what is planned on it and
 * clicking picks it (`onSelect`), so the actions of that day open beside the calendar.
 */
const MonthCalendar = ({ month, onMonth, selected, onSelect, renderDay, legend, toolbar }) => {
  const today = isoDate(new Date());
  const days = monthGridDays(month);
  const inMonth = (day) => day.slice(0, 7) === month.slice(0, 7);
  return (
    <section className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-gray-100">
        <button type="button" aria-label="Tháng trước" onClick={() => onMonth(addMonths(month, -1))}
          className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"><ChevronLeft className="w-4 h-4" /></button>
        <h3 className="min-w-36 text-center text-base font-bold text-gray-900">{monthLabel(month)}</h3>
        <button type="button" aria-label="Tháng sau" onClick={() => onMonth(addMonths(month, 1))}
          className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"><ChevronRight className="w-4 h-4" /></button>
        <button type="button" onClick={() => { onMonth(monthOf()); onSelect(today); }}
          className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium hover:bg-gray-50">Hôm nay</button>
        {toolbar && <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
      </div>
      <div className="grid grid-cols-7 bg-gray-50 text-[11px] sm:text-xs font-semibold text-gray-500">
        {HEADERS.map((name) => (
          <div key={name} className={`py-2 text-center ${name === 'CN' ? 'text-red-500' : ''}`}>{name}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 border-t border-gray-100">
        {days.map((day, index) => {
          const isToday = day === today;
          const isSelected = day === selected;
          const sunday = index % 7 === 6;
          return (
            <button key={day} type="button" onClick={() => onSelect(day)} aria-pressed={isSelected}
              aria-label={`Ngày ${day.slice(8)}/${day.slice(5, 7)}`}
              className={`relative min-h-20 sm:min-h-28 p-1 sm:p-1.5 text-left align-top border-b border-r border-gray-100 transition-colors
                ${inMonth(day) ? 'bg-white hover:bg-primary-50/40' : 'bg-gray-50/70 text-gray-400'}
                ${day < today && inMonth(day) ? 'bg-gray-50/40' : ''}
                ${isSelected ? 'ring-2 ring-inset ring-primary-500 z-10' : ''}`}>
              <span className={`inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full text-xs sm:text-sm font-semibold
                ${isToday ? 'bg-primary-600 text-white' : sunday && inMonth(day) ? 'text-red-500' : inMonth(day) ? 'text-gray-800' : ''}`}>
                {Number(day.slice(8))}
              </span>
              <div className="mt-0.5 space-y-0.5">{renderDay(day, inMonth(day))}</div>
            </button>
          );
        })}
      </div>
      {legend && <div className="flex flex-wrap gap-3 px-4 py-2.5 border-t border-gray-100 text-[11px] text-gray-600">{legend}</div>}
    </section>
  );
};

/** A small coloured mark used in the calendar legend. */
export const LegendDot = ({ className, children }) => (
  <span className="inline-flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-sm ${className}`} />{children}</span>
);

export default MonthCalendar;
