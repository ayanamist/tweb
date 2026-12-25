import {Message} from '@layer';

export default function canSeeMessageMedia(message: Message) {
  const media = (message as Message.message)?.media;
  if(!media) {
    return false;
  }

  return true;
}
