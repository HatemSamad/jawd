export default function Stars({ n, big }: { n: number; big?: boolean }) {
  return (
    <div className={`flex justify-center gap-1 ${big ? "text-5xl" : "text-xl"}`} aria-label={`${n} / 3 stars`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className={i <= n ? "pop text-gold" : "opacity-30"} style={{ animationDelay: `${i * 0.15}s` }}>★</span>
      ))}
    </div>
  );
}
