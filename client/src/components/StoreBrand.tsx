import { STORE_LOGO_SRC, STORE_NAME } from "../constants/brand";

interface StoreBrandProps {
  className?: string;
  logoClassName?: string;
  nameClassName?: string;
}

export default function StoreBrand({
  className = "pdd-brand-mark",
  logoClassName = "pdd-brand-logo",
  nameClassName = "pdd-brand",
}: StoreBrandProps) {
  return (
    <div className={className}>
      <img
        src={STORE_LOGO_SRC}
        alt=""
        className={logoClassName}
        width={32}
        height={32}
        decoding="async"
      />
      <span className={nameClassName}>{STORE_NAME}</span>
    </div>
  );
}
