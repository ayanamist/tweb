import type {Message} from '@layer';
import isAnchoredEphemeralMessage from '@appManagers/utils/messages/isAnchoredEphemeralMessage';

// An anchor displays another message's content under the original id.
export default function canForwardMessage(message: Message.message | Message.messageService) {
  return message?._ === 'message' && !isAnchoredEphemeralMessage(message);
}
