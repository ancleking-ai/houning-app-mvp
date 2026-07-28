import type { CheckinCalendarDay } from "../../types/api";
import CoinSprite from "./CoinSprite";

function stateClass(state: CheckinCalendarDay["state"], isBig: boolean): string {
  const base = "cash-cal-day";
  if (state === "today_done") {
    return `${base} cash-cal-day--today-done${isBig ? " cash-cal-day--big" : ""}`;
  }
  if (state === "today_pending") {
    return `${base} cash-cal-day--today${isBig ? " cash-cal-day--big" : ""}`;
  }
  if (state === "done") {
    return `${base} cash-cal-day--done${isBig ? " cash-cal-day--big" : ""}`;
  }
  return `${base} cash-cal-day--locked${isBig ? " cash-cal-day--big" : ""}`;
}

export default function CheckInCalendar({
  days,
  headline,
  celebrateDay = false,
  uiSkin = "classic_cash",
}: {
  days: CheckinCalendarDay[];
  headline: string;
  celebrateDay?: boolean;
  uiSkin?: "care_loop" | "classic_cash";
}) {
  const careLoop = uiSkin === "care_loop";

  return (
    <div className="cash-cal-panel">
      <div className="cash-cal-header">
        <span className="cash-cal-title">{careLoop ? "连续陪伴" : "7日连签"}</span>
        <span className="cash-cal-headline">{headline}</span>
      </div>
      <div className="cash-cal-track" role="list" aria-label={careLoop ? "7日心意日历" : "7日签到日历"}>
        {days.map((day) => (
          <div
            key={day.day}
            className={[
              stateClass(day.state, day.is_big_reward),
              celebrateDay && day.state === "today_done" ? "cash-cal-day--celebrate" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            role="listitem"
            aria-label={careLoop ? `${day.label} 心意` : `${day.label} 随机红包`}
          >
            <span className="cash-cal-day-label">
              {day.is_big_reward ? (careLoop ? "加倍进罐" : "大额") : day.label}
            </span>
            <span className="cash-cal-day-icon" aria-hidden>
              {day.state === "done" || day.state === "today_done" ? (
                <svg viewBox="0 0 24 24" className="cash-cal-check">
                  <path
                    fill="currentColor"
                    d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"
                  />
                </svg>
              ) : day.state === "today_pending" ? (
                <CoinSprite size={28} className="cash-cal-coin-sprite" />
              ) : (
                <span className="cash-cal-lock">🔒</span>
              )}
            </span>
            <span className="cash-cal-day-random">随机</span>
            {day.state === "today_pending" && (
              <span className="cash-cal-today-badge">今天</span>
            )}
            {day.state === "today_done" && (
              <span className="cash-cal-today-badge cash-cal-today-badge--done">已签</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
