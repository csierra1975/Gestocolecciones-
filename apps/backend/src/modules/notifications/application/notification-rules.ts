import { achievementCodeSchema } from '@gestocolecciones/contracts';
import * as z from 'zod';
import type { Notification as NotificationEntity } from '../domain/notification.js';
import { Notification } from '../domain/notification.js';
import type { OutboxEvent } from '../domain/outbox-event.js';

/** Tipos de evento de dominio que producen avisos: los únicos que entran al outbox. */
export const NOTIFIABLE_EVENT_TYPES = [
  'FollowCreated',
  'CommentPosted',
  'WishlistMatched',
  'LoanOverdue',
  'AchievementUnlocked',
] as const;

const actor = (handle: string, displayName: string | null) => ({ handle, displayName });

const followCreated = z.object({
  followerId: z.uuid(),
  followeeId: z.uuid(),
  followerHandle: z.string(),
  followerDisplayName: z.string().nullable(),
});

const commentPosted = z.object({
  authorId: z.uuid(),
  authorHandle: z.string(),
  authorDisplayName: z.string().nullable(),
  targetKind: z.enum(['collections', 'items']),
  targetId: z.uuid(),
  collectionId: z.uuid(),
  ownerId: z.uuid(),
});

const wishlistMatched = z.object({
  wisherId: z.uuid(),
  adId: z.uuid(),
  adTitle: z.string(),
  sellerId: z.uuid(),
  sellerHandle: z.string(),
  sellerDisplayName: z.string().nullable(),
});

const loanOverdue = z.object({
  ownerId: z.uuid(),
  ownerHandle: z.string(),
  ownerDisplayName: z.string().nullable(),
  itemId: z.uuid(),
  itemTitle: z.string(),
});

const achievementUnlocked = z.object({
  userId: z.uuid(),
  handle: z.string(),
  displayName: z.string().nullable(),
  code: achievementCodeSchema,
});

const actorOnly = z.object({
  followerId: z.uuid().optional(),
  authorId: z.uuid().optional(),
  sellerId: z.uuid().optional(),
});

/**
 * Quién provoca el aviso (quien sigue, comenta o anuncia), para no avisar entre personas
 * bloqueadas (ADR 057). Los recordatorios propios (préstamos) no tienen a otra persona: null.
 */
export function actorIdOf(event: OutboxEvent): string | null {
  if (event.type === 'LoanOverdue' || event.type === 'AchievementUnlocked') return null;
  const parsed = actorOnly.safeParse(event.payload);
  if (!parsed.success) return null;
  return parsed.data.followerId ?? parsed.data.authorId ?? parsed.data.sellerId ?? null;
}

/**
 * A quién avisa cada evento y de qué. Un evento mal formado no produce avisos (y se da por
 * procesado: reintentarlo no lo arreglaría). Nadie recibe avisos de lo que hace él mismo.
 */
export function notificationsFor(event: OutboxEvent, newId: () => string): NotificationEntity[] {
  if (event.type === 'FollowCreated') {
    const parsed = followCreated.safeParse(event.payload);
    if (!parsed.success || parsed.data.followerId === parsed.data.followeeId) return [];
    const e = parsed.data;
    return [
      Notification.create({
        id: newId(),
        recipientId: e.followeeId,
        type: 'new_follower',
        payload: {
          actor: actor(e.followerHandle, e.followerDisplayName),
          collectionId: null,
          itemId: null,
        },
        outboxEventId: event.id,
        createdAt: event.createdAt,
      }),
    ];
  }
  if (event.type === 'CommentPosted') {
    const parsed = commentPosted.safeParse(event.payload);
    if (!parsed.success || parsed.data.authorId === parsed.data.ownerId) return [];
    const e = parsed.data;
    return [
      Notification.create({
        id: newId(),
        recipientId: e.ownerId,
        type: 'new_comment',
        payload: {
          actor: actor(e.authorHandle, e.authorDisplayName),
          collectionId: e.collectionId,
          itemId: e.targetKind === 'items' ? e.targetId : null,
        },
        outboxEventId: event.id,
        createdAt: event.createdAt,
      }),
    ];
  }
  if (event.type === 'WishlistMatched') {
    const parsed = wishlistMatched.safeParse(event.payload);
    if (!parsed.success || parsed.data.wisherId === parsed.data.sellerId) return [];
    const e = parsed.data;
    return [
      Notification.create({
        id: newId(),
        recipientId: e.wisherId,
        type: 'wishlist_match',
        payload: {
          actor: actor(e.sellerHandle, e.sellerDisplayName),
          collectionId: null,
          itemId: null,
          adId: e.adId,
          adTitle: e.adTitle,
        },
        outboxEventId: event.id,
        createdAt: event.createdAt,
      }),
    ];
  }
  if (event.type === 'LoanOverdue') {
    const parsed = loanOverdue.safeParse(event.payload);
    if (!parsed.success) return [];
    const e = parsed.data;
    // Es un recordatorio para quien prestó: el «actor» es la propia persona.
    return [
      Notification.create({
        id: newId(),
        recipientId: e.ownerId,
        type: 'loan_overdue',
        payload: {
          actor: actor(e.ownerHandle, e.ownerDisplayName),
          collectionId: null,
          itemId: e.itemId,
          adId: null,
          adTitle: e.itemTitle,
        },
        outboxEventId: event.id,
        createdAt: event.createdAt,
      }),
    ];
  }
  if (event.type === 'AchievementUnlocked') {
    const parsed = achievementUnlocked.safeParse(event.payload);
    if (!parsed.success) return [];
    const e = parsed.data;
    // Un logro propio: el «actor» es la propia persona.
    return [
      Notification.create({
        id: newId(),
        recipientId: e.userId,
        type: 'achievement_unlocked',
        payload: {
          actor: actor(e.handle, e.displayName),
          collectionId: null,
          itemId: null,
          achievement: e.code,
        },
        outboxEventId: event.id,
        createdAt: event.createdAt,
      }),
    ];
  }
  return [];
}
