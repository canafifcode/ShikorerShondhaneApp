// Profile photos, kept in the member's own folder:
//   <user>/join/<file>     sent with sign-up, until an admin approves them (0009_join_photo.sql)
//   <user>/profile/<file>  an approved member's own photo, from their account page (0010_member_photo.sql)
// and the ones admins add with a new person (admin/people/<file>).

/** Largest photo accepted, after it has been shrunk in the browser. */
export const PROFILE_PHOTO_MB = 10;

const safeExt = (fileName: string) =>
  (fileName.split(/[\\/]/).pop() ?? "")
    .split(".")
    .slice(1)
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 5) || "jpg";

export type PhotoFolder = "join" | "profile";

/** <user>/<folder>/<random>.<ext> */
export function ownPhotoPath(userId: string, folder: PhotoFolder, fileName: string, id = crypto.randomUUID()) {
  return `${userId}/${folder}/${id}.${safeExt(fileName)}`;
}

export function isOwnPhotoPath(userId: string, folder: PhotoFolder, path: string) {
  const parts = path.split("/");
  return parts.length === 3 && parts[0] === userId && parts[1] === folder && /^[\w-]+\.[a-z0-9]{1,5}$/.test(parts[2]);
}

/** <user>/join/<random>.<ext>: the only place someone waiting for approval may upload to. */
export const joinPhotoPath = (userId: string, fileName: string, id?: string) => ownPhotoPath(userId, "join", fileName, id);
export const isJoinPhotoPath = (userId: string, path: string) => isOwnPhotoPath(userId, "join", path);

/** admin/people/<random>.<ext>: where the tree's photos live. */
export function personPhotoPath(fileName: string, id = crypto.randomUUID()) {
  return `admin/people/${id}.${safeExt(fileName)}`;
}

export function isPersonPhotoPath(path: string) {
  return /^admin\/people\/[\w-]+\.[a-z0-9]{1,5}$/.test(path);
}
