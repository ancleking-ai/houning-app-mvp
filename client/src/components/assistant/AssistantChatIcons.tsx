interface IconProps {
  className?: string;
  active?: boolean;
}

/** 微信风格：键盘旁语音图标 */
export function AssistantMicIcon({ className = "", active = false }: IconProps) {
  const stroke = active ? "#e02e24" : "#1a1a1a";
  return (
    <svg
      className={className}
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
    >
      <circle cx="14" cy="14" r="13" stroke={stroke} strokeWidth="1.5" />
      <rect x="11" y="7" width="6" height="10" rx="3" fill={stroke} />
      <path
        d="M9 13a5 5 0 0 0 10 0"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M14 18v3" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M11 21h6" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** 微信风格：「+」扩展区（此处用于选图） */
export function AssistantAlbumIcon({ className = "" }: IconProps) {
  return (
    <svg
      className={className}
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden
    >
      <circle cx="14" cy="14" r="13" stroke="#1a1a1a" strokeWidth="1.5" />
      <rect
        x="8"
        y="9"
        width="12"
        height="10"
        rx="1.5"
        stroke="#1a1a1a"
        strokeWidth="1.5"
      />
      <circle cx="11" cy="12" r="1.2" fill="#1a1a1a" />
      <path
        d="M8 16l3-2.5 2.5 2 3.5-4.5 3 3.5"
        stroke="#1a1a1a"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 微信风格：发送（向上箭头圆钮） */
export function AssistantSendIcon({ className = "" }: IconProps) {
  return (
    <svg
      className={className}
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
    >
      <circle cx="16" cy="16" r="16" fill="currentColor" />
      <path
        d="M16 21V11M16 11l-4 4M16 11l4 4"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
