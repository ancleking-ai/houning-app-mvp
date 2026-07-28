import { useEffect } from "react";
import { CARE_LOOP_UPDATED } from "../utils/careLoopEvents";

/** 订阅顾家闭环变更事件（换购、签到、设目标等） */
export function useCareLoopRefreshListener(onRefresh: () => void): void {
  useEffect(() => {
    const handler = () => onRefresh();
    window.addEventListener(CARE_LOOP_UPDATED, handler);
    return () => window.removeEventListener(CARE_LOOP_UPDATED, handler);
  }, [onRefresh]);
}
