"use client";

import { ChevronLeft, ChevronRight, Plus, Filter } from "lucide-react";
import { CALENDAR_VIEWS, formatMonthTitle } from "../../lib/calendarUtils";

const VIEW_OPTIONS = [
  { value: CALENDAR_VIEWS.MONTH, label: "Month" },
  { value: CALENDAR_VIEWS.WEEK, label: "Week" },
  { value: CALENDAR_VIEWS.DAY, label: "Day" },
];

export default function CalendarHeader({
  activeDate,
  view,
  onViewChange,
  onPrevious,
  onNext,
  onToday,
  onCreateMeeting,
  totalEvents = 0,
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-bold text-[#032d60]">Marketing Calendar</h1>
          <span className="rounded bg-[#f3f3f3] px-1.5 py-0.5 text-[10px] font-semibold text-[#706e6b]">
            {totalEvents} {totalEvents === 1 ? "Event" : "Events"}
          </span>
        </div>
        <div className="hidden h-5 w-px bg-[#dddbda] sm:block"></div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex overflow-hidden rounded-md border border-[#dddbda] bg-white">
            <button
              onClick={onPrevious}
              className="border-r border-[#dddbda] px-2 py-1.5 text-[#706e6b] transition-colors hover:bg-[#f3f3f3] hover:text-[#181818]"
              aria-label="Previous"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              onClick={onToday}
              className="border-r border-[#dddbda] px-2.5 py-1.5 text-xs font-semibold text-[#0176d3] transition-colors hover:bg-[#f3f3f3]"
            >
              Today
            </button>
            <button
              onClick={onNext}
              className="px-2 py-1.5 text-[#706e6b] transition-colors hover:bg-[#f3f3f3] hover:text-[#181818]"
              aria-label="Next"
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <h2 className="min-w-[120px] px-1 text-sm font-bold text-[#032d60]">
            {formatMonthTitle(activeDate)}
          </h2>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Segmented Control */}
        <div className="flex rounded-md border border-[#dddbda] bg-[#f3f3f3] p-0.5">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              onClick={() => onViewChange(option.value)}
              className={`rounded px-3 py-1 text-xs font-semibold transition-all ${
                option.value === view
                  ? "bg-white text-[#0176d3] shadow-2xs"
                  : "text-[#706e6b] hover:text-[#181818]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#dddbda] bg-white px-3 text-xs font-semibold text-[#706e6b] transition-colors hover:bg-[#f3f3f3] hover:text-[#181818]">
          <Filter size={14} />
          <span className="hidden sm:inline">Filter</span>
        </button>

        <button
          onClick={onCreateMeeting}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0176d3] px-3 text-xs font-semibold text-white transition hover:bg-[#014486]"
        >
          <Plus size={14} />
          New Event
        </button>
      </div>
    </div>
  );
}
