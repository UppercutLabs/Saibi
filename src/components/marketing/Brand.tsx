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

export function Workstation({ priority = false }: { priority?: boolean }) {
  return (
    <div
      className="workstation"
      role="img"
      aria-label="Saibi’s community workspace on a red and blue developer workstation"
    >
      <img
        className="workstation__object"
        src="/landing/workstation.webp"
        alt=""
        width="1536"
        height="1024"
        fetchPriority={priority ? 'high' : 'auto'}
      />
      <img
        className="workstation__screen"
        src="/landing/chat.webp"
        alt=""
        width="3200"
        height="2000"
      />
    </div>
  );
}
