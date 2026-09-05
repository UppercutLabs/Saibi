export function Brand({ light = false }: { light?: boolean }) {
  return (
    <a className="saibi-brand" href="/" aria-label="Saibi home">
      <img
        src={light ? '/saibi-wordmark-light.png' : '/saibi-wordmark-dark.png'}
        alt="Saibi"
        width="925"
        height="262"
      />
    </a>
  );
}
