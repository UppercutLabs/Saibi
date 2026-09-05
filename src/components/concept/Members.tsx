import { people } from './conceptData';
export function Person({ index = 0, small = false }: { index?: number; small?: boolean }) {
  const p = people[index];
  return (
    <span className={`oc-avatar oc-avatar--${p.color} ${small ? 'oc-avatar--small' : ''}`}>
      <img src={`/concept/portraits/${p.photo}.webp`} alt={p.name} width="96" height="96" />
    </span>
  );
}
