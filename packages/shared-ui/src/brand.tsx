/** Znak słowny „VerseOn”: zapis z nazwy (wielkie V i O), „On” cieńsze. */
export function Brand({className}: {className?: string}) {
  return (
    <span className={className ? `brand ${className}` : 'brand'} aria-label="VerseOn">
      <span aria-hidden="true">Verse</span>
      <span className="brand-on" aria-hidden="true">On</span>
    </span>
  );
}
