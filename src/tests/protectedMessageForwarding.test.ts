import {expect, test, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {AppMessagesManager} from '@appManagers/appMessagesManager';
import type {Message} from '@layer';

const fromPeerId = (42 as UserId).toPeerId(false);
const targetPeerId = (43 as UserId).toPeerId(false);

function makeManager() {
  const manager = new AppMessagesManager();
  const sourceMessage = {
    _: 'message',
    pFlags: {},
    message: '**literal**',
    peerId: fromPeerId,
    mid: 7
  } as Message.message;
  const noForwards = vi.fn(() => false);
  Object.assign(manager, {
    appPeersManager: {noForwards, getPeerMigratedTo: (): PeerId => undefined}
  });
  vi.spyOn(manager, 'getMessageByPeer').mockReturnValue(sourceMessage);
  const forward = (dropCaptions = false) => manager.forwardMessagesInner({
    peerId: targetPeerId,
    fromPeerId,
    mids: [sourceMessage.mid],
    dropCaptions
  });
  return {manager, sourceMessage, noForwards, forward};
}

test('copies protected text literally without forwarding the source id', async() => {
  const {manager, sourceMessage, forward} = makeManager();
  sourceMessage.pFlags.noforwards = true;
  const send = vi.spyOn(manager, 'sendText').mockResolvedValue(undefined);
  expect(manager.canForward(sourceMessage)).toBe(true);
  await forward();
  expect(send).toHaveBeenCalledWith(expect.objectContaining({peerId: targetPeerId, text: sourceMessage.message, noMarkdown: true}));
  expect(send).toHaveBeenCalledTimes(1);
});

test.each([true, false])('copies a protected chat photo with dropCaptions=%s', async(dropCaptions) => {
  const {manager, sourceMessage, noForwards, forward} = makeManager();
  noForwards.mockReturnValue(true);
  sourceMessage.media = {
    _: 'messageMediaPhoto',
    pFlags: {spoiler: true},
    photo: {_: 'photo', id: '123', access_hash: '456', file_reference: new Uint8Array()}
  } as Message.message['media'];
  const send = vi.spyOn(manager, 'sendOther').mockResolvedValue(undefined);
  await forward(dropCaptions);
  expect(send).toHaveBeenCalledWith(expect.objectContaining({
    peerId: targetPeerId,
    inputMedia: expect.objectContaining({_: 'inputMediaPhoto', pFlags: {spoiler: true}}),
    caption: dropCaptions ? undefined : expect.objectContaining({message: sourceMessage.message})
  }));
  expect(send).toHaveBeenCalledTimes(1);
});
