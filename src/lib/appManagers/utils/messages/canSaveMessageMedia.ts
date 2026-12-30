import {Message, MessageMedia} from '@layer';

export default function canSaveMessageMedia(
  message: Message.message | Message.messageService,
  _noForwards?: boolean
) {
  return message &&
    !message.pFlags.is_outgoing &&
    !((message as Message.message).media as MessageMedia.messageMediaInvoice)?.extended_media;
}
