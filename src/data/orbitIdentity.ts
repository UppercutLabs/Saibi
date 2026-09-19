import type { ID } from '../types/domain';
export const ORBIT_SERVER_ID='srv-orbit';
export const isOrbitServer=(id:ID | null | undefined)=>id===ORBIT_SERVER_ID;
export const isOrbitSpace=(id:ID | null | undefined)=>Boolean(id?.startsWith('sp-orbit-'));
