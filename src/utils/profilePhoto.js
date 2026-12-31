import {personalStorage, scoped} from './identity.js';

const key = 'luminous.profilePhoto.v1';
export function profilePhoto() {
  try {
    const data = personalStorage().getItem(scoped(key));
    return data?.startsWith('data:image/jpeg;base64,') ? data : null;
  } catch {
    return null;
  }
}

export function saveProfilePhoto(photo) {
  if (photo) personalStorage().setItem(scoped(key), photo);
  else personalStorage().removeItem(scoped(key));
}
