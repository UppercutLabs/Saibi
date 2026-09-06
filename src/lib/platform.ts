import type { ID } from '../types/domain';

/** Product-owned identifiers. These are infrastructure, not community configuration. */
export const SAIBI_SERVER_ID: ID = '94e1254e-82fc-468f-a89e-ecb9cd127dc9';
export const PLATFORM_ADMIN_SPACE_ID: ID = '7a1b1c2d-3e4f-4a5b-8c6d-7e8f9012a345';

export function isPlatformAdminSpace(spaceId: ID | null | undefined): boolean {
  return spaceId === PLATFORM_ADMIN_SPACE_ID;
}
