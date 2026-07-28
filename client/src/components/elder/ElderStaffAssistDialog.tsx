import { ELDER_STORE_NAME } from "../../constants/elderMode";

interface ElderStaffAssistDialogProps {
  open: boolean;
  storePhone: string;
  storeName?: string;
  notifyBusy?: boolean;
  notifyDone?: boolean;
  onNotifyStore: () => void;
  onCall: () => void;
  onAskAssistant: () => void;
  onCancel: () => void;
}

/** 长辈模式 · 店员协助：通知门店 / 打电话 / 找小宁 / 否 */
export default function ElderStaffAssistDialog({
  open,
  storePhone,
  storeName = ELDER_STORE_NAME,
  notifyBusy = false,
  notifyDone = false,
  onNotifyStore,
  onCall,
  onAskAssistant,
  onCancel,
}: ElderStaffAssistDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="presentation"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="elder-staff-assist-title"
      >
        <h2 id="elder-staff-assist-title" className="text-xl font-bold text-gray-900">
          呼叫店员协助？
        </h2>
        <p className="mt-3 text-lg leading-relaxed text-gray-800">
          可以通知 {storeName} 的收银台来帮您；也可以打电话（{storePhone}），或让小宁联系店长。
        </p>
        {notifyDone && (
          <p className="mt-2 text-base text-emerald-800" role="status">
            已通知门店，店员会尽快联系您。
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            className="elder-btn-primary w-full rounded-xl px-4 py-3 text-lg font-medium disabled:opacity-50"
            disabled={notifyBusy || notifyDone}
            onClick={onNotifyStore}
          >
            {notifyBusy ? "通知中…" : notifyDone ? "已通知门店" : "通知门店帮忙"}
          </button>
          <button
            type="button"
            className="elder-btn-secondary w-full rounded-xl px-4 py-3 text-lg text-gray-800"
            onClick={onCall}
          >
            打电话
          </button>
          <button
            type="button"
            className="elder-btn-secondary w-full rounded-xl px-4 py-3 text-lg text-gray-800"
            onClick={onAskAssistant}
          >
            找小宁
          </button>
          <button
            type="button"
            className="w-full rounded-xl px-4 py-3 text-lg text-gray-600"
            onClick={onCancel}
          >
            否
          </button>
        </div>
      </div>
    </div>
  );
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/-/g, "")}`;
}
