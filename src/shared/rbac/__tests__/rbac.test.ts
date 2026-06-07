import { describe, it, expect } from 'vitest';
import { hasPermission, Permission, SystemRole } from '../roles';

describe('hasPermission', () => {
  // ── USER ──────────────────────────────────────────────────────────────────────

  describe('USER role', () => {
    it('has send:message', () => {
      expect(hasPermission(SystemRole.USER, Permission.SEND_MESSAGE)).toBe(true);
    });

    it('has join:channel', () => {
      expect(hasPermission(SystemRole.USER, Permission.JOIN_CHANNEL)).toBe(true);
    });

    it('does not have delete:message', () => {
      expect(hasPermission(SystemRole.USER, Permission.DELETE_MESSAGE)).toBe(false);
    });

    it('does not have moderate:channel', () => {
      expect(hasPermission(SystemRole.USER, Permission.MODERATE_CHANNEL)).toBe(false);
    });
  });

  // ── MODERATOR ─────────────────────────────────────────────────────────────────

  describe('MODERATOR role', () => {
    it('has send:message', () => {
      expect(hasPermission(SystemRole.MODERATOR, Permission.SEND_MESSAGE)).toBe(true);
    });

    it('has join:channel', () => {
      expect(hasPermission(SystemRole.MODERATOR, Permission.JOIN_CHANNEL)).toBe(true);
    });

    it('has delete:message', () => {
      expect(hasPermission(SystemRole.MODERATOR, Permission.DELETE_MESSAGE)).toBe(true);
    });

    it('has moderate:channel', () => {
      expect(hasPermission(SystemRole.MODERATOR, Permission.MODERATE_CHANNEL)).toBe(true);
    });
  });

  // ── ADMIN ─────────────────────────────────────────────────────────────────────

  describe('ADMIN role', () => {
    it('has every defined permission', () => {
      for (const perm of Object.values(Permission)) {
        expect(hasPermission(SystemRole.ADMIN, perm)).toBe(true);
      }
    });
  });
});
