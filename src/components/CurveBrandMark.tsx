export function CurveBrandMark({ className, size = 32 }: { className?: string; size?: number }) {
  return <img src="/curve-logo.svg" alt="" width={size} height={size} className={className} />;
}
