import {
  LockSimpleIcon,
  MicrophoneIcon,
  MicrophoneSlashIcon,
  MonitorArrowUpIcon,
  PhoneDisconnectIcon,
  VideoCameraIcon,
  VideoCameraSlashIcon,
  WaveformIcon,
} from '@phosphor-icons/react';

import { memberById } from '../../data/members';
import { usePermissions } from '../../hooks/usePermissions';
import { formatRelative } from '../../lib/time';
import { useStore } from '../../state/store';
import type { LiveParticipant, Space } from '../../types/domain';
import { Avatar } from '../ui/Avatar';
import { Button, Chip, IconButton } from '../ui/primitives';
import './live.css';

/**
 * An audio or video room.
 *
 * No media is captured or transmitted: the controls move local state so the
 * closed, open, joined and muted states are all reachable. Opening and closing
 * a room is permissioned, which is the point of the feature. A room that anyone
 * can leave permanently occupied is the problem it exists to solve.
 */
export function LiveSpace({ space }: { space: Space }) {
  const { state, dispatch } = useStore();
  const permissions = usePermissions(space.id);

  const room = state.rooms[space.id];
  if (!room) return null;

  const joined = state.joinedRoomSpaceId === space.id;
  const self = room.participants.find((p) => p.memberId === state.currentMemberId);
  const canOpen = permissions.can('live.openRoom');
  const overridden = permissions.overridden.includes('live.openRoom');
  const opener = room.openedById ? memberById(room.openedById) : null;

  if (room.state === 'closed') {
    return (
      <div className="live live--closed">
        <div className="live__closedcard">
          <span className="live__closedicon" aria-hidden="true">
            <LockSimpleIcon size={26} />
          </span>
          <h2>{space.name} is closed</h2>
          <p><strong>Room preview</strong> · Audio, video and screen sharing are not connected yet. Use a gathering’s meeting link for a real call.</p>
          <p>
            {space.topic} A room stays closed until someone with permission opens it, so nobody can
            leave it running empty.
          </p>
          <div className="live__closedactions">
            <Button
              variant="primary"
              disabled={!canOpen}
              title={canOpen ? undefined : 'Opening a room needs the Open and close live rooms permission.'}
              onClick={() => {
                dispatch({
                  type: 'set-room-state',
                  spaceId: space.id,
                  state: 'open',
                  byMemberId: state.currentMemberId,
                });
                dispatch({ type: 'join-room', spaceId: space.id });
              }}
            >
              Open room preview
            </Button>
            {!canOpen && (
              <p className="live__permissionnote">
                Ask a moderator or an ambassador to open it.
              </p>
            )}
            {canOpen && overridden && (
              <p className="live__permissionnote">
                This space allows Contributors to open it, which the server default does not.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="live">
      <p className="live__preview" role="status"><strong>Room preview</strong> · Audio, video and screen sharing are not connected yet. Use a gathering’s meeting link for a real call.</p>
      <header className="live__head">
        <div>
          <div className="live__headline">
            <Chip tone="positive">
              <WaveformIcon size={11} weight="fill" /> Preview
            </Chip>
            <h2>{room.topic ?? space.name}</h2>
          </div>
          <p className="live__opened">
            {opener ? `Opened by ${opener.displayName}` : 'Open'}
            {room.openedAt && ` · ${formatRelative(room.openedAt)}`} · {room.participants.length} of{' '}
            {room.capacity}
          </p>
        </div>

        {canOpen && (
          <Button
            variant="secondary"
            onClick={() => {
              dispatch({
                type: 'set-room-state',
                spaceId: space.id,
                state: 'closed',
                byMemberId: state.currentMemberId,
              });
              dispatch({
                type: 'push-toast',
                toast: {
                  title: `${space.name} closed`,
                  detail: 'Everyone was disconnected. Members can no longer join until it reopens.',
                  tone: 'info',
                },
              });
            }}
          >
            Close the room
          </Button>
        )}
      </header>

      {room.medium === 'video' ? (
        <ul className="live__tiles" data-count={Math.min(room.participants.length, 6)}>
          {room.participants.map((participant) => (
            <VideoTile key={participant.memberId} participant={participant} />
          ))}
        </ul>
      ) : (
        <ul className="live__speakers">
          {room.participants.map((participant) => {
            const member = memberById(participant.memberId);
            return (
              <li key={participant.memberId} data-speaking={participant.speaking || undefined}>
                <Avatar member={member} size={56} presence={false} />
                <span className="live__speakername">{member.displayName}</span>
                <span className="live__speakerstate">
                  {participant.muted ? (
                    <>
                      <MicrophoneSlashIcon size={12} /> Muted
                    </>
                  ) : participant.speaking ? (
                    <>
                      <WaveformIcon size={12} weight="fill" /> Speaking
                    </>
                  ) : (
                    <>
                      <MicrophoneIcon size={12} /> Listening
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <footer className="live__controls">
        {joined ? (
          <>
            <IconButton
              label={self?.muted ? 'Unmute' : 'Mute'}
              active={self?.muted}
              onClick={() => dispatch({ type: 'toggle-self-mute' })}
              className="live__control"
            >
              {self?.muted ? <MicrophoneSlashIcon size={19} /> : <MicrophoneIcon size={19} />}
            </IconButton>
            {room.medium === 'video' && (
              <IconButton
                label={self?.videoOn ? 'Turn camera off' : 'Turn camera on'}
                active={self?.videoOn}
                onClick={() => dispatch({ type: 'toggle-self-video' })}
                className="live__control"
              >
                {self?.videoOn ? <VideoCameraIcon size={19} /> : <VideoCameraSlashIcon size={19} />}
              </IconButton>
            )}
            <IconButton
              label="Screen sharing unavailable in preview" disabled
              className="live__control"
              onClick={() =>
                dispatch({
                  type: 'push-toast',
                  toast: {
                    title: 'Screen sharing needs a media service',
                    detail:
                      'Rooms, membership and who is in them are live. Carrying actual audio and video needs a WebRTC provider Saibi does not have yet.',
                    tone: 'info',
                  },
                })
              }
            >
              <MonitorArrowUpIcon size={19} />
            </IconButton>
            <Button
              variant="danger"
              icon={<PhoneDisconnectIcon size={15} />}
              onClick={() => dispatch({ type: 'leave-room' })}
            >
              Leave
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            disabled={room.participants.length >= room.capacity}
            onClick={() => dispatch({ type: 'join-room', spaceId: space.id })}
          >
            {room.participants.length >= room.capacity ? 'Room is full' : 'Join room preview'}
          </Button>
        )}
      </footer>
    </div>
  );
}

function VideoTile({ participant }: { participant: LiveParticipant }) {
  const member = memberById(participant.memberId);
  return (
    <li
      className="live__tile"
      data-speaking={participant.speaking || undefined}
      data-sharing={participant.screenSharing || undefined}
    >
      {participant.videoOn ? (
        <div
          className="live__stream"
          style={{ backgroundColor: member.avatarColor }}
          aria-hidden="true"
        >
          <span>{member.initials}</span>
        </div>
      ) : (
        <div className="live__streamoff">
          <Avatar member={member} size={64} presence={false} />
        </div>
      )}
      <div className="live__tilebar">
        {participant.muted ? <MicrophoneSlashIcon size={13} /> : <MicrophoneIcon size={13} />}
        <span>{member.displayName}</span>
        {participant.screenSharing && <Chip tone="accent">Sharing</Chip>}
      </div>
    </li>
  );
}
