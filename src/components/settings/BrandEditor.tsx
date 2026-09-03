import { useState, type ChangeEvent } from 'react';

import { assetPath, uploadPublicFile } from '../../adapters/assets';
import { updateServerBrand } from '../../adapters/community';
import { patchServer } from '../../data/servers';
import { usePermissions } from '../../hooks/usePermissions';
import { useStore } from '../../state/store';
import type { Server } from '../../types/domain';
import { Button } from '../ui/primitives';

export function BrandEditor({ server }: { server: Server }) {
  const { dispatch } = useStore();
  const permissions = usePermissions();
  const canEdit = permissions.can('manage.server');
  const [iconColor, setIconColor] = useState(server.iconColor);
  const [bannerFrom, setBannerFrom] = useState(server.bannerGradient[0]);
  const [bannerTo, setBannerTo] = useState(server.bannerGradient[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      if (kind === 'icon') {
        await persist({ icon_url: url }, { iconUrl: url });
      } else {
        await persist({ banner_url: url }, { bannerUrl: url });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setBusy(false);
    }
  };

  return (
    <section>
      <h3>Identity</h3>
      <div className="settings__identity">
        <span
          className="settings__logo"
          style={{
            background: iconColor,
            backgroundImage: server.iconUrl ? `url(${server.iconUrl})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
          aria-hidden="true"
        >
          {server.iconUrl ? '' : server.tag}
        </span>
        <div
          className="settings__bannerpreview"
          style={{
            backgroundImage: server.bannerUrl
              ? `url(${server.bannerUrl})`
              : `linear-gradient(150deg, ${bannerFrom}, ${bannerTo})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
          aria-hidden="true"
        />
      </div>

      <div className="settings__fields">
        <label>
          Rail colour
          <input
            type="color"
            value={iconColor}
            disabled={!canEdit || busy}
            onChange={(event) => setIconColor(event.target.value)}
            onBlur={() => void persist({ icon_color: iconColor }, { iconColor })}
          />
        </label>
        <label>
          Header from
          <input
            type="color"
            value={bannerFrom}
            disabled={!canEdit || busy}
            onChange={(event) => setBannerFrom(event.target.value)}
            onBlur={() =>
              void persist({ banner_from: bannerFrom, banner_to: bannerTo }, { bannerGradient: [bannerFrom, bannerTo] })
            }
          />
        </label>
        <label>
          Header to
          <input
            type="color"
            value={bannerTo}
            disabled={!canEdit || busy}
            onChange={(event) => setBannerTo(event.target.value)}
            onBlur={() =>
              void persist({ banner_from: bannerFrom, banner_to: bannerTo }, { bannerGradient: [bannerFrom, bannerTo] })
            }
          />
        </label>
      </div>

      <div className="settings__uploads">
        <Button variant="secondary" size="sm" disabled={!canEdit || busy}>
          <label className="settings__file">
            Upload rail image
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void onImage('icon', event)} />
          </label>
        </Button>
        <Button variant="secondary" size="sm" disabled={!canEdit || busy}>
          <label className="settings__file">
            Upload header image
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void onImage('banner', event)} />
          </label>
        </Button>
      </div>

      {error && (
        <p className="settings__hint" role="alert">
          {error}
        </p>
      )}
      <p className="settings__hint">
        The rail image is the server icon. The header image sits behind the server name. Both are
        owner-only.
      </p>
    </section>
  );
}
