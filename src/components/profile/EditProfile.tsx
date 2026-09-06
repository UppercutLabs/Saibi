import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { PencilSimpleIcon } from '@phosphor-icons/react';

import { assetPath, uploadPublicFile } from '../../adapters/assets';
import { updateProfile } from '../../adapters/community';
import { loadEligibleAffiliations, setProfileAffiliation } from '../../adapters/affiliations';
import { initialsFrom } from '../../adapters/communityMap';
import { patchMember } from '../../data/members';
import { useStore } from '../../state/store';
import type { CommunityAffiliation as CommunityAffiliationData, Member } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/primitives';
import { CommunityAffiliation } from './CommunityAffiliation';

export function EditProfile({
  member,
  frameId,
  children,
}: {
  member: Member;
  frameId?: string | null;
  children?: ReactNode;
}) {
  const { dispatch } = useStore();
  const [displayName, setDisplayName] = useState(member.displayName);
  const [bio, setBio] = useState(member.bio);
  const [pronouns, setPronouns] = useState(member.pronouns ?? '');
  const [location, setLocation] = useState(member.location ?? '');
  const [affiliationId, setAffiliationId] = useState(member.affiliation?.serverId ?? '');
  const [eligibleAffiliations, setEligibleAffiliations] = useState<CommunityAffiliationData[]>(
    member.affiliation ? [member.affiliation] : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const photo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadEligibleAffiliations()
      .then(setEligibleAffiliations)
      .catch(() => undefined);
  }, []);

  const dirty =
    displayName.trim() !== member.displayName ||
    bio.trim() !== member.bio ||
    pronouns.trim() !== (member.pronouns ?? '') ||
    location.trim() !== (member.location ?? '') ||
    affiliationId !== (member.affiliation?.serverId ?? '');

  const save = async () => {
    const nextName = displayName.trim() || member.displayName;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await updateProfile(member.id, {
        display_name: nextName,
        bio: bio.trim() || null,
        pronouns: pronouns.trim() || null,
        location: location.trim() || null,
      });
      if (affiliationId !== (member.affiliation?.serverId ?? '')) {
        await setProfileAffiliation(affiliationId || null);
      }
      const affiliation = eligibleAffiliations.find((option) => option.serverId === affiliationId);
      patchMember(member.id, {
        displayName: nextName,
        bio: bio.trim(),
        pronouns: pronouns.trim() || undefined,
        location: location.trim() || undefined,
        initials: initialsFrom(nextName),
        affiliation,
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
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="profile__self"
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty) void save();
      }}
    >
      <div className="profile__head">
        <div className="profile__shot">
          <Avatar member={member} size={84} frameId={frameId} presence={false} />
          <button
            type="button"
            className="profile__pencil"
            aria-label="Change photo"
            disabled={busy}
            onClick={() => photo.current?.click()}
          >
            <PencilSimpleIcon size={14} weight="bold" />
          </button>
          <input
            ref={photo}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(event) => void onAvatar(event)}
          />
        </div>
        <div className="profile__identity">
          <input
            className="profile__nameinput"
            value={displayName}
            aria-label="Display name"
            disabled={busy}
            onChange={(event) => {
              setDisplayName(event.target.value);
              setSaved(false);
            }}
          />
          <p className="profile__handle">
            @{member.handle}
            <span aria-hidden="true"> · </span>
            <input
              className="profile__metaInput"
              value={pronouns}
              placeholder="pronouns"
              aria-label="Pronouns"
              disabled={busy}
              onChange={(event) => {
                setPronouns(event.target.value);
                setSaved(false);
              }}
            />
            <span aria-hidden="true"> · </span>
            <input
              className="profile__metaInput"
              value={location}
              placeholder="location"
              aria-label="Location"
              disabled={busy}
              onChange={(event) => {
                setLocation(event.target.value);
                setSaved(false);
              }}
            />
          </p>
        </div>
        {children}
      </div>
      <textarea
        className="profile__bioinput"
        value={bio}
        placeholder="A short bio"
        aria-label="Bio"
        rows={3}
        disabled={busy}
        onChange={(event) => {
          setBio(event.target.value);
          setSaved(false);
        }}
      />
      {eligibleAffiliations.length > 0 && (
        <div className="profile__affiliation-field">
          {eligibleAffiliations.map((option) => (
            <label className="profile__affiliation-option" key={option.serverId}>
              <input
                type="checkbox"
                checked={affiliationId === option.serverId}
                disabled={busy}
                onChange={(event) => {
                  setAffiliationId(event.target.checked ? option.serverId : '');
                  setSaved(false);
                }}
              />
              <CommunityAffiliation affiliation={option} size={26} />
              <span>
                <strong>Show Affiliation Badge</strong>
                <small>{option.name}<span>Paid plan</span></small>
              </span>
            </label>
          ))}
        </div>
      )}
      <div className="profile__selfactions">
        <p className="profile__edithint">This identity is the same in every server.</p>
        <Button variant="primary" size="sm" type="submit" disabled={busy || !displayName.trim() || !dirty}>
          Save
        </Button>
        {saved && !dirty && <span className="profile__saved">Saved</span>}
      </div>
      {error && (
        <p className="profile__edithint" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
