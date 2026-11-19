export type PortalRole = 'citizen' | 'responder';

export function resolvePortalRole(responderAuthorized: boolean): PortalRole {
  return responderAuthorized ? 'responder' : 'citizen';
}
