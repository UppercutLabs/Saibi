import {
  BookOpenTextIcon,
  CalendarBlankIcon,
  GitBranchIcon,
  HashIcon,
  KanbanIcon,
  LifebuoyIcon,
  MapPinIcon,
  SpeakerHighIcon,
  VideoCameraIcon,
  GaugeIcon,
  HouseIcon,
  MegaphoneSimpleIcon,
  PuzzlePieceIcon,
} from '@phosphor-icons/react';

import type { SpaceType } from '../../types/domain';

/** One icon per space type, used in the sidebar, headers, search and menus. */
export function SpaceIcon({ type, size = 16 }: { type: SpaceType; size?: number }) {
  const props = { size, weight: 'regular' as const };
  switch (type) {
    case 'home':
      return <HouseIcon {...props} />;
    case 'updates':
      return <MegaphoneSimpleIcon {...props} />;
    case 'chat':
      return <HashIcon {...props} />;
    case 'forum':
      return <LifebuoyIcon {...props} />;
    case 'knowledge':
      return <BookOpenTextIcon {...props} />;
    case 'repository':
      return <GitBranchIcon {...props} />;
    case 'project':
      return <KanbanIcon {...props} />;
    case 'event':
      return <CalendarBlankIcon {...props} />;
    case 'chapter':
      return <MapPinIcon {...props} />;
    case 'admin':
      return <GaugeIcon {...props} />;
    case 'audio':
      return <SpeakerHighIcon {...props} />;
    case 'video':
      return <VideoCameraIcon {...props} />;
    case 'custom':
      return <PuzzlePieceIcon {...props} />;
  }
}

export const SPACE_TYPE_LABEL: Record<SpaceType, string> = {
  home: 'Community home',
  updates: 'Updates',
  chat: 'Chat',
  forum: 'Support forum',
  knowledge: 'Knowledge base',
  repository: 'Repository',
  project: 'Project',
  event: 'Events',
  chapter: 'Local chapter',
  admin: 'Platform control center',
  audio: 'Audio room',
  video: 'Video room',
  custom: 'Custom space',
};
