import NumberFlow from '@number-flow/react';

interface NumberTickerProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

export function NumberTicker({
  value,
  prefix = '',
  suffix = '',
  decimals = 2,
  className = '',
}: NumberTickerProps) {
  const safeValue = Number.isFinite(value) ? value : 0;

  return (
    <span className={`inline-flex items-baseline font-mono tabular-nums ${className}`}>
      {prefix ? <span className="mr-0.5">{prefix}</span> : null}
      <NumberFlow
        value={safeValue}
        format={{
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
          useGrouping: true,
        }}
        transformTiming={{ duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
        spinTiming={{ duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
        opacityTiming={{ duration: 180, easing: 'ease-out' }}
      />
      {suffix ? <span className="ml-0.5">{suffix}</span> : null}
    </span>
  );
}
