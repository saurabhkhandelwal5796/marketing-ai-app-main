"use client";

export default function Button({
  variant = "primary",
  className = "",
  disabled,
  children,
  type = "button",
  ...props
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition duration-150 cursor-pointer";

  const styles = {
    primary: "bg-[#0176d3] text-white hover:bg-[#014486] disabled:opacity-60",
    secondary: "border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:opacity-60",
    outline: "border border-[#747474] bg-white text-[#0176d3] hover:bg-[#f3f3f3] disabled:opacity-60",
    ghost: "bg-transparent text-[#444444] hover:bg-[#f3f3f3] disabled:opacity-60",
  };

  return (
    <button type={type} className={`${base} ${styles[variant] || styles.primary} ${className}`} disabled={disabled} {...props}>
      {children}
    </button>
  );
}

