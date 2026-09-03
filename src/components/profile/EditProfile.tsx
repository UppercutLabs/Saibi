import { useState, type ChangeEvent } from 'react';

import { assetPath, uploadPublicFile } from '../../adapters/assets';
import { updateProfile } from '../../adapters/community';
import { patchMember } from '../../data/members';
import { initialsFrom } from '../../adapters/communityMap';
import { useStore } from '../../state/store';
import type { Member } from '../../types/domain';
import { Button } from '../ui/primitives';

export function EditProfile({ member }: { member: Member }) {
  const { dispatch } = useStore();
  const [displayName, setDisplayName] = useState(member.displayName);
  const [bio, setBio] = useState(member.bio);
  const [pronouns, setPronouns] = useState(member.pronouns ?? '');
  const [location, setLocation] = useState(member.location ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateProfile(member.id, {
        display_name: displayName.trim() || member.displayName,
        bio: bio.trim() || null,
        pronouns: pronouns.trim() || null,
        location: location.trim() || null,
      });
      patchMember(member.id, {
        displayName: displayName.trim() || member.displayName,
        bio: bio.trim(),
        pronouns: pronouns.trim() || undefined,
        location: location.trim() || undefined,
        initials: initialsFrom(displayName.trim() || member.displayName),
      });
      dispatch({ type: 'revise' });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setBusy(false);
    }
  };

  const onAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Keep images under 2 MB.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const url = await uploadPublicFile(assetPath('avatar', member.id, file), file);
      await updateProfile(member.id, { avatar_url: url });
      patchMember(member.id, { avatarUrl: url });
      dispatch({ type: 'revise' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="profile__edit"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className="profile__edithint">This identity is the same in every server.</p>
      <label>
        Display name
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} disabled={busy} />
      </label>
      <label>
        Pronouns
        <input value={pronouns} onChange={(event) => setPronouns(event.target.value)} disabled={busy} />
      </label>
      <label>
        Location
        <input value={location} onChange={(event) => setLocation(event.target.value)} disabled={busy} />
      </label>
      <label>
        Bio
        <textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={3} disabled={busy} />
      </label>
      <div className="profile__editactions">
        <Button variant="secondary" size="sm" disabled={busy}>
          <label className="settings__file">
            Change photo
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void onAvatar(event)} />
          </label>
        </Button>
        <Button variant="primary" size="sm" type="submit" disabled={busy || !displayName.trim()}>
          Save profile
        </Button>
        {saved && <span>Saved</span>}
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
