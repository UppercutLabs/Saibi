import { useState } from 'react';
import { LockSimpleIcon } from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { serverById } from '../../data/servers';
import { nextId } from '../../adapters';
import { useStore } from '../../state/store';
import {
  BANNER_TEMPLATES,
  COSMETIC_PALETTE,
  FRAME_TEMPLATES,
  type BannerTemplate,
  type Cosmetic,
  type CosmeticStyle,
  type FrameTemplate,
} from '../../types/domain';
import { Avatar, readableOn } from '../ui/Avatar';
import { Button, Chip, Modal, Tabs } from '../ui/primitives';
import { CosmeticBanner } from './CosmeticBanner';
import './cosmetic.css';

type Tab = 'frames' | 'banners' | 'emoji' | 'studio';

const sourceLabel = (cosmetic: Cosmetic): string => {
  switch (cosmetic.source.kind) {
    case 'purchase':
      return `${cosmetic.source.price} credits`;
    case 'achievement':
      return cosmetic.source.requirement;
    case 'event':
      return `Earned at ${cosmetic.source.eventName}`;
    case 'role':
      return `Comes with the ${cosmetic.source.roleName} role`;
  }
};

/**
 * The cosmetic inventory and the studio.
 *
 * Cosmetics are global to the member, so items earned in one community can be
 * worn in another, and the card says where each one came from. The studio is a
 * deliberately small design tool: pick a template, pick up to two colours from
 * a fixed palette, pick an accent. That is the entire surface a creator gets.
 */
export function InventoryModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [tab, setTab] = useState<Tab>('frames');
  const me = memberById(state.currentMemberId);

  const owned = (kind: Cosmetic['kind']) => state.cosmetics.filter((c) => c.kind === kind);

  return (
    <Modal
      title="Cosmetics"
      description="Yours across every community. Items earned in one server can be worn in another."
      onClose={onClose}
      width={820}
    >
      <Tabs
        label="Cosmetic categories"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'frames', label: 'Frames', count: owned('frame').filter((c) => c.owned).length },
          { id: 'banners', label: 'Banners', count: owned('banner').filter((c) => c.owned).length },
          { id: 'emoji', label: 'Emoji and stickers' },
          { id: 'studio', label: 'Studio' },
        ]}
      />

      <div style={{ paddingTop: 'var(--space-6)' }}>
        {tab === 'frames' && (
          <div className="cosgrid">
            {owned('frame').map((cosmetic) => (
              <article
                key={cosmetic.id}
                className="coscard"
                data-equipped={state.equipped.frameId === cosmetic.id || undefined}
                data-locked={!cosmetic.owned || undefined}
              >
                <div className="coscard__preview">
                  <Avatar member={me} size={52} frameId={cosmetic.id} presence={false} />
                </div>
                <p className="coscard__name">{cosmetic.name}</p>
                <p className="coscard__source">
                  {cosmetic.serverId ? `${serverById(cosmetic.serverId).name} · ` : 'Saibi · '}
                  {sourceLabel(cosmetic)}
                </p>
                <div className="coscard__foot">
                  {cosmetic.owned ? (
                    <Button
                      size="sm"
                      variant={state.equipped.frameId === cosmetic.id ? 'secondary' : 'primary'}
                      onClick={() =>
                        dispatch({
                          type: 'equip-cosmetic',
                          kind: 'frame',
                          cosmeticId: state.equipped.frameId === cosmetic.id ? null : cosmetic.id,
                        })
                      }
                    >
                      {state.equipped.frameId === cosmetic.id ? 'Remove' : 'Wear'}
                    </Button>
                  ) : (
                    <AcquireButton cosmetic={cosmetic} />
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {tab === 'banners' && (
          <div className="cosgrid">
            {owned('banner').map((cosmetic) => (
              <article
                key={cosmetic.id}
                className="coscard"
                data-equipped={state.equipped.bannerId === cosmetic.id || undefined}
                data-locked={!cosmetic.owned || undefined}
              >
                <div className="coscard__preview coscard__preview--banner">
                  <CosmeticBanner cosmetic={cosmetic} height={74} />
                </div>
                <p className="coscard__name">{cosmetic.name}</p>
                <p className="coscard__source">
                  {cosmetic.serverId ? `${serverById(cosmetic.serverId).name} · ` : 'Saibi · '}
                  {sourceLabel(cosmetic)}
                </p>
                <div className="coscard__foot">
                  {cosmetic.owned ? (
                    <Button
                      size="sm"
                      variant={state.equipped.bannerId === cosmetic.id ? 'secondary' : 'primary'}
                      onClick={() =>
                        dispatch({
                          type: 'equip-cosmetic',
                          kind: 'banner',
                          cosmeticId: state.equipped.bannerId === cosmetic.id ? null : cosmetic.id,
                        })
                      }
                    >
                      {state.equipped.bannerId === cosmetic.id ? 'Remove' : 'Wear'}
                    </Button>
                  ) : (
                    <AcquireButton cosmetic={cosmetic} />
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {tab === 'emoji' && (
          <div className="cosgrid">
            {[...owned('emoji'), ...owned('sticker'), ...owned('badge')].map((cosmetic) => (
              <article key={cosmetic.id} className="coscard" data-locked={!cosmetic.owned || undefined}>
                <div className="coscard__preview">
                  <span className="coscard__glyph" aria-hidden="true">
                    {cosmetic.glyph}
                  </span>
                </div>
                <p className="coscard__name">
                  {cosmetic.kind === 'emoji' ? `:${cosmetic.name}:` : cosmetic.name}
                </p>
                <p className="coscard__source">
                  {cosmetic.serverId ? `${serverById(cosmetic.serverId).name} · ` : 'Saibi · '}
                  {sourceLabel(cosmetic)}
                </p>
                <div className="coscard__foot">
                  <Chip tone={cosmetic.owned ? 'positive' : 'neutral'}>
                    {cosmetic.owned ? 'Owned' : 'Locked'}
                  </Chip>
                  {cosmetic.kind === 'badge' && cosmetic.owned && (
                    <Button
                      size="sm"
                      variant={state.equipped.badgeIds.includes(cosmetic.id) ? 'secondary' : 'ghost'}
                      onClick={() => dispatch({ type: 'toggle-badge', cosmeticId: cosmetic.id })}
                    >
                      {state.equipped.badgeIds.includes(cosmetic.id) ? 'Pinned' : 'Pin'}
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {tab === 'studio' && <CosmeticStudio />}
      </div>
    </Modal>
  );
}

function AcquireButton({ cosmetic }: { cosmetic: Cosmetic }) {
  const { dispatch } = useStore();
  const purchasable = cosmetic.source.kind === 'purchase';

  return purchasable ? (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => {
        dispatch({ type: 'acquire-cosmetic', cosmeticId: cosmetic.id });
        dispatch({
          type: 'push-toast',
          toast: {
            title: `${cosmetic.name} added to your inventory`,
            detail: 'It is yours and saved to your profile. No money moved — payments do not exist yet.',
            tone: 'success',
          },
        });
      }}
    >
      Get for {cosmetic.source.kind === 'purchase' ? cosmetic.source.price : 0}
    </Button>
  ) : (
    <Chip tone="neutral">
      <LockSimpleIcon size={11} /> Locked
    </Chip>
  );
}

/**
 * The studio. Templates and a fixed palette, nothing else: no CSS, no upload,
 * no free-form colour. What comes out is data the renderer already understands,
 * which is why a member-made cosmetic cannot break or cover the interface.
 */
function CosmeticStudio() {
  const { state, dispatch } = useStore();

  const [kind, setKind] = useState<'frame' | 'banner'>('frame');
  const [template, setTemplate] = useState<FrameTemplate | BannerTemplate>('ring');
  const [colors, setColors] = useState<[string, string]>(['#4f5fef', '#4fd1e0']);
  const [accent, setAccent] = useState<NonNullable<CosmeticStyle['accent']>>('none');
  const [name, setName] = useState('');

  const preview: Cosmetic = {
    id: 'studio-preview',
    kind,
    name: name || 'Untitled',
    serverId: state.activeServerId,
    source: { kind: 'achievement', requirement: 'Made in the studio' },
    owned: true,
    style: { template, colors, accent },
  };

  const templates = kind === 'frame' ? FRAME_TEMPLATES : BANNER_TEMPLATES;

  return (
    <div className="studio">
      <div className="studio__stage">
        {kind === 'frame' ? (
          <StudioFramePreview cosmetic={preview} />
        ) : (
          <div style={{ width: '100%' }}>
            <CosmeticBanner cosmetic={preview} height={92} />
          </div>
        )}
      </div>

      <div className="studio__controls">
        <div className="studio__field">
          <span className="studio__legend">What are you making?</span>
          <div className="studio__options">
            {(['frame', 'banner'] as const).map((option) => (
              <button
                key={option}
                type="button"
                className="studio__option"
                data-selected={kind === option || undefined}
                onClick={() => {
                  setKind(option);
                  setTemplate(option === 'frame' ? 'ring' : 'linear');
                }}
              >
                {option === 'frame' ? 'Profile frame' : 'Profile banner'}
              </button>
            ))}
          </div>
        </div>

        <div className="studio__field">
          <span className="studio__legend">Template</span>
          <div className="studio__options">
            {templates.map((option) => (
              <button
                key={option}
                type="button"
                className="studio__option"
                data-selected={template === option || undefined}
                onClick={() => setTemplate(option)}
              >
                {option.replace('-', ' ')}
              </button>
            ))}
          </div>
          <p className="studio__hint">
            Templates are fixed. A creator chooses one; they cannot supply their own drawing, size
            or position.
          </p>
        </div>

        <div className="studio__field">
          <span className="studio__legend">Colours</span>
          <p className="studio__hint" style={{ marginBottom: 0 }}>
            Primary
          </p>
          <div className="studio__swatches">
            {COSMETIC_PALETTE.map((color) => (
              <button
                key={color}
                type="button"
                className="studio__swatch"
                style={{ background: color }}
                data-selected={colors[0] === color || undefined}
                aria-label={`Primary colour ${color}`}
                onClick={() => setColors([color, colors[1]])}
              />
            ))}
          </div>
          <p className="studio__hint" style={{ marginBottom: 0 }}>
            Secondary
          </p>
          <div className="studio__swatches">
            {COSMETIC_PALETTE.map((color) => (
              <button
                key={`b-${color}`}
                type="button"
                className="studio__swatch"
                style={{ background: color }}
                data-selected={colors[1] === color || undefined}
                aria-label={`Secondary colour ${color}`}
                onClick={() => setColors([colors[0], color])}
              />
            ))}
          </div>
          <p className="studio__hint">
            Two colours, both from the shared palette. Arbitrary colour values are not accepted, so
            a cosmetic can never impersonate a role colour or a system label.
          </p>
        </div>

        {kind === 'frame' && (
          <div className="studio__field">
            <span className="studio__legend">Accent</span>
            <div className="studio__options">
              {(['none', 'star', 'spark', 'orbit', 'wave'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  className="studio__option"
                  data-selected={accent === option || undefined}
                  onClick={() => setAccent(option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="studio__field">
          <label className="studio__legend" htmlFor="cosmetic-name">
            Name
          </label>
          <input
            id="cosmetic-name"
            className="studio__input"
            value={name}
            maxLength={28}
            placeholder="Release night"
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <Button
          variant="primary"
          disabled={!name.trim()}
          onClick={() => {
            const cosmetic: Cosmetic = {
              ...preview,
              id: nextId('cos'),
              name: name.trim(),
            };
            dispatch({ type: 'create-cosmetic', cosmetic });
            dispatch({
              type: 'push-toast',
              toast: {
                title: `${cosmetic.name} added to the ${serverById(state.activeServerId).name} collection`,
                detail: 'Saved to the server catalogue. Anybody in this server can now equip it.',
                tone: 'success',
              },
            });
            setName('');
          }}
        >
          Add to the server collection
        </Button>
      </div>
    </div>
  );
}

function StudioFramePreview({ cosmetic }: { cosmetic: Cosmetic }) {
  const { state } = useStore();
  const me = memberById(state.currentMemberId);
  // The preview reuses the same Avatar renderer as the rest of the app, so what
  // is designed here is exactly what appears everywhere else.
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 'var(--space-5)' }}>
      <PreviewAvatar cosmetic={cosmetic} size={84} />
      <div style={{ display: 'flex', gap: 'var(--space-5)', alignItems: 'center' }}>
        <PreviewAvatar cosmetic={cosmetic} size={38} />
        <PreviewAvatar cosmetic={cosmetic} size={26} />
      </div>
      <span className="studio__hint" style={{ textAlign: 'center' }}>
        {me.displayName.split(' ')[0]} at the sizes the app actually uses
      </span>
    </div>
  );
}

function PreviewAvatar({ cosmetic, size }: { cosmetic: Cosmetic; size: number }) {
  const { state } = useStore();
  const me = memberById(state.currentMemberId);
  const colors = cosmetic.style.colors;
  return (
    <span
      className="avatar"
      style={
        {
          '--av-size': `${size}px`,
          '--av-f1': colors[0],
          '--av-f2': colors[1] ?? colors[0],
        } as React.CSSProperties
      }
    >
      <span className="avatar__frame" data-frame={cosmetic.style.template} aria-hidden="true" />
      <span
        className="avatar__disc"
        style={{ background: me.avatarColor, color: readableOn(me.avatarColor) }}
        aria-hidden="true"
      >
        {me.initials}
      </span>
    </span>
  );
}
