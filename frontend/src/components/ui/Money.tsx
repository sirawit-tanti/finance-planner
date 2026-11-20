import { formatMoney, moneySign } from "../../lib/format/money";

interface Props {
  /** decimal string straight from the API */
  value: string;
  /** colour negative amounts red and positive ones teal (for balances, not for plain amounts) */
  signed?: boolean;
  className?: string;
}

export function Money({ value, signed = false, className = "" }: Props) {
  const sign = moneySign(value);
  const tone = !signed
    ? ""
    : sign === "negative"
      ? "text-red-600 dark:text-red-400"
      : sign === "positive"
        ? "text-teal-700 dark:text-teal-300"
        : "";

  return (
    <span className={`tabular-nums ${tone} ${className}`}>
      {formatMoney(value)}
    </span>
  );
}
