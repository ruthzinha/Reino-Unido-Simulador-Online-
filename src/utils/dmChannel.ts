import type { ChatMessage, Citizen } from '../types/game';

export const DM_CHANNEL_PREFIX = 'dm__';

export function makeDmChannelId(uidA: string, uidB: string): string {
  const pair = [uidA.trim(), uidB.trim()].sort((a, b) => a.localeCompare(b));
  return `${DM_CHANNEL_PREFIX}${pair[0]}__${pair[1]}`;
}

export function isDmChannelId(channelId: string): boolean {
  return channelId.startsWith(DM_CHANNEL_PREFIX);
}

export function getDmPeerId(channelId: string, myUserId: string): string | null {
  if (!isDmChannelId(channelId)) return null;
  const parts = channelId.slice(DM_CHANNEL_PREFIX.length).split('__');
  if (parts.length !== 2) return null;
  const [a, b] = parts;
  if (a === myUserId) return b || null;
  if (b === myUserId) return a || null;
  return null;
}

export interface DmThreadSummary {
  channelId: string;
  peerId: string;
  peer: Citizen | null;
  lastMessage: ChatMessage;
  messages: ChatMessage[];
}

export function listDmThreadsForUser(
  chats: Record<string, ChatMessage[]> | undefined,
  myUserId: string,
  citizens: Citizen[]
): DmThreadSummary[] {
  if (!chats || !myUserId) return [];
  const threads: DmThreadSummary[] = [];

  for (const [channelId, msgs] of Object.entries(chats)) {
    if (!isDmChannelId(channelId) || !msgs || msgs.length === 0) continue;
    const peerId = getDmPeerId(channelId, myUserId);
    if (!peerId) continue;
    const sorted = [...msgs].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const peer = citizens.find((c) => c.userId === peerId) || null;
    threads.push({
      channelId,
      peerId,
      peer,
      lastMessage: sorted[sorted.length - 1],
      messages: sorted,
    });
  }

  return threads.sort(
    (a, b) => (b.lastMessage.createdAt || 0) - (a.lastMessage.createdAt || 0)
  );
}
