import { describe, expect, it } from 'vitest'
import {
  buildFriendInviteUrl, createFriendInvite, encodeFriendInvite, FRIEND_HASH_PREFIX, parseFriendInvite,
} from '../lib/onlineFriend'

describe('online friend invite links', () => {
  it('encodes and decodes invite links with pace, color, and UTF-8 player names', () => {
    const invite = createFriendInvite({
      pace: '5+3',
      colorChoice: 'b',
      hostName: 'Usman ♞',
      roomId: 'abc123def4',
    })
    const hash = encodeFriendInvite(invite)
    expect(hash.startsWith(FRIEND_HASH_PREFIX)).toBe(true)

    const fullUrl = buildFriendInviteUrl(invite, 'https://chess.studio/#home')
    expect(fullUrl).toBe(`https://chess.studio/${hash}`)

    const parsed = parseFriendInvite(hash)
    expect(parsed).toEqual({
      roomId: 'abc123def4',
      pace: '5+3',
      hostColor: 'b',
      hostName: 'Usman ♞',
    })
  })

  it('resolves random color deterministically to w or b and rejects malformed invites', () => {
    const invite = createFriendInvite({ pace: '3+2', colorChoice: 'random', hostName: '  ' })
    expect(['w', 'b']).toContain(invite.hostColor)
    expect(invite.hostName).toBe('Player')
    expect(invite.roomId.length).toBe(10)

    expect(parseFriendInvite('#friend=short.5+0.w')).toBeUndefined()
    expect(parseFriendInvite('#friend=validroom1.99+0.w')).toBeUndefined()
    expect(parseFriendInvite('#friend=validroom1.5+0.x')).toBeUndefined()
    expect(parseFriendInvite('')).toBeUndefined()
  })
})
