export enum SystemRole {
  USER = 'user',
  MODERATOR = 'moderator',
  ADMIN = 'admin',
}

export enum Permission {
  SEND_MESSAGE = 'send:message',
  JOIN_CHANNEL = 'join:channel',
  DELETE_MESSAGE = 'delete:message',
  MODERATE_CHANNEL = 'moderate:channel',
  VIEW_AUDIT = 'view:audit',
  VIEW_ADMIN = 'view:admin',
}

const ROLE_PERMISSIONS: Record<SystemRole, Permission[]> = {
  [SystemRole.USER]: [Permission.SEND_MESSAGE, Permission.JOIN_CHANNEL],
  [SystemRole.MODERATOR]: [
    Permission.SEND_MESSAGE,
    Permission.JOIN_CHANNEL,
    Permission.DELETE_MESSAGE,
    Permission.MODERATE_CHANNEL,
  ],
  [SystemRole.ADMIN]: Object.values(Permission) as Permission[],
};

export function hasPermission(role: SystemRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
