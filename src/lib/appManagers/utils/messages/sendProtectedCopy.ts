import type {Message} from '@layer';
import type {AppMessagesManager, MessageForwardParams} from '@appManagers/appMessagesManager';
import type {MyPhoto} from '@appManagers/appPhotosManager';
import getDocumentMediaInput from '@appManagers/utils/docs/getDocumentMediaInput';
import getPhotoMediaInput from '@appManagers/utils/photos/getPhotoMediaInput';
import toInputRichMessage from '@appManagers/utils/richMessage/toInputRichMessage';

// Leave unsupported media in the native forward batch rather than sending only its caption.
export default async function sendProtectedCopy(
  manager: AppMessagesManager,
  {media, message, entities, rich_message: rich}: Message.message,
  options: MessageForwardParams
): Promise<boolean> {
  if(media?._ === 'messageMediaPhoto' || media?._ === 'messageMediaDocument') {
    const inputMedia = media._ === 'messageMediaPhoto' && media.photo?._ === 'photo' ?
      getPhotoMediaInput(media.photo as MyPhoto) :
      media._ === 'messageMediaDocument' && media.document?._ === 'document' ?
        getDocumentMediaInput(media.document) : undefined;
    if(!inputMedia) return false;

    inputMedia.pFlags.spoiler = media.pFlags.spoiler;
    await manager.sendOther({
      ...options,
      inputMedia,
      caption: options.dropCaptions ? undefined : {message, entities}
    });
    return true;
  }

  if(media && media._ !== 'messageMediaWebPage' && media._ !== 'messageMediaEmpty') return false;
  if(!message && !rich) return false;

  await manager.sendText({
    ...options,
    text: message,
    entities,
    noMarkdown: true,
    splitPart: true,
    richMessage: rich && {input: toInputRichMessage(rich), output: rich}
  });
  return true;
}
