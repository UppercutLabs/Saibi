import { useRef, useState, type ChangeEvent } from 'react';
import { PencilSimpleIcon } from '@phosphor-icons/react';

import { assetPath, uploadPublicFile } from '../../adapters/assets';
import { updateServerBrand } from '../../adapters/community';
import { patchServer } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { Server } from '../../types/domain';

export function BrandEditor({ server }: { server: Server }) {
  const { dispatch } = useStore();
  const permissions = usePermissions();
  const canEdit = permissions.can('manage.server');
  const [iconColor, setIconColor] = useState(server.iconColor);
  const [bannerFrom, setBannerFrom] = useState(server.bannerGradient[0]);
  const [bannerTo, setBannerTo] = useState(server.bannerGradient[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const iconFile = useRef<HTMLInputElement>(null);
  const bannerFile = useRef<HTMLInputElement>(null);

  const persist = async (patch: Parameters<typeof updateServerBrand>[1], local: Partial<Server>) => {
    if (!canEdit) return;
    setBusy(true);
    setError(null);
    try {
      await updateServerBrand(server.id, patch);
      patchServer(server.id, local);
      dispatch({ type: 'revise' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save branding.');
    } finally {
      setBusy(false);
    }
  };

  const onImage = async (kind: 'icon' | 'banner', event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canEdit) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Keep images under 2 MB.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const path = assetPath(kind === 'icon' ? 'server-icon' : 'server-banner', server.id, file);
      const url = await uploadPublicFile(path, file);
      if (kind === 'icon') await persist({ icon_url: url }, { iconUrl: url });
      else await persist({ banner_url: url }, { bannerUrl: url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setBusy(false);
    }
  };

  return (
    <section>
      <h3>Identity</h3>
      <div className="settings__identity">
        <div className="settings__shot">
          <span
            className="settings__logo"
            style={{
              background: iconColor,
              backgroundImage: server.iconUrl ? `url(${server.iconUrl})` : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            {server.iconUrl ? '' : server.tag}
          </span>
          {canEdit && (
            <>
              <button
                type="button"
                className="settings__pencil"
                aria-label="Change server icon"
                disabled={busy}
                onClick={() => iconFile.current?.click()}
              >
                <PencilSimpleIcon size={14} weight="bold" />
              </button>
              <input
                ref={iconFile}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(event) => void onImage('icon', event)}
              />
              <input
                type="color"
                className="settings__chip"
                value={iconColor}
                disabled={busy}
                aria-label="Icon colour"
                title="Icon colour"
                onChange={(event) => setIconColor(event.target.value)}
                onBlur={(event) => {
                  const next = event.target.value;
                  setIconColor(next);
                  void persist({ icon_color: next }, { iconColor: next });
                }}
              />
            </>
          )}
        </div>

        <div className="settings__shot settings__shot--wide">
          <div
            className="settings__bannerpreview"
            style={{
              backgroundImage: server.bannerUrl
                ? `url(${server.bannerUrl})`
                : `linear-gradient(150deg, ${bannerFrom}, ${bannerTo})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
          {canEdit && (
            <>
              <button
                type="button"
                className="settings__pencil"
                aria-label="Change header image"
                disabled={busy}
                onClick={() => bannerFile.current?.click()}
              >
                <PencilSimpleIcon size={14} weight="bold" />
              </button>
              <input
                ref={bannerFile}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(event) => void onImage('banner', event)}
              />
              <div className="settings__chips">
                <input
                  type="color"
                  className="settings__chip"
                  value={bannerFrom}
                  disabled={busy}
                  aria-label="Header colour start"
                  title="Header colour start"
                  onChange={(event) => setBannerFrom(event.target.value)}
                  onBlur={(event) => {
                    const next = event.target.value;
                    setBannerFrom(next);
                    void persist(
                      { banner_from: next, banner_to: bannerTo },
                      { bannerGradient: [next, bannerTo] },
                    );
                  }}
                />
                <input
                  type="color"
                  className="settings__chip"
                  value={bannerTo}
                  disabled={busy}
                  aria-label="Header colour end"
                  title="Header colour end"
                  onChange={(event) => setBannerTo(event.target.value)}
                  onBlur={(event) => {
                    const next = event.target.value;
                    setBannerTo(next);
                    void persist(
                      { banner_from: bannerFrom, banner_to: next },
                      { bannerGradient: [bannerFrom, next] },
                    );
                  }}
                />
              </div>
            </>
          )}
        </div>
      </div>
      {error && (
        <p className="settings__hint" role="alert">
          {error}
        </p>
      )}
      <p className="settings__hint">Pencil changes the picture. The dots change the fallback colours.</p>
    </section>
  );
}
