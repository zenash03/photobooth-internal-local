import {
  findDeliveryGrantByRawToken,
  getPrisma,
  isDeliveryGrantActive,
  recordDeliveryGrantAccess,
  type DeliveryGrant,
  type GuestSession,
  type SessionPhoto,
} from "@memori-abadi/database";
import {
  StorageConfigError,
  StorageNotFoundError,
  StorageOperationError,
  type ObjectStorage,
} from "@memori-abadi/storage";
import { tryGetObjectStorage } from "@/lib/server/storage";
import { GALLERY_SIGNED_URL_TTL_SECONDS, GALLERY_UNAVAILABLE_MESSAGE } from "./constants";
import { GalleryUnavailableError } from "./errors";

export type GalleryServiceDeps = {
  storage?: ObjectStorage;
  now?: () => Date;
  /** When false, skip accessCount bump (e.g. internal probes). Default true. */
  recordAccess?: boolean;
};

function nowOf(deps?: GalleryServiceDeps): Date {
  return deps?.now?.() ?? new Date();
}

function storageOf(deps?: GalleryServiceDeps): ObjectStorage {
  if (deps?.storage) return deps.storage;
  const resolved = tryGetObjectStorage();
  if (!resolved.ok) throw new GalleryUnavailableError();
  return resolved.storage;
}

const DELIVERY_OK = new Set(["READY", "SENT"]);

export type GalleryPhotoView = {
  photoId: string;
  kind: "ORIGINAL" | "FRAMED";
  sequence: number;
  contentType: string;
  /** Short-lived signed GET URL for inline viewing. Never log. */
  viewUrl: string;
  /** Same-origin download path that re-validates the grant then redirects. */
  downloadPath: string;
  byteSize: number;
};

export type GalleryView = {
  expiresAt: string;
  photos: GalleryPhotoView[];
  framedCount: number;
  originalCount: number;
};

type SessionWithPhotos = GuestSession & { photos: SessionPhoto[] };
type GrantWithSession = DeliveryGrant & { guestSession: SessionWithPhotos };

async function loadGrantBundle(rawToken: string): Promise<GrantWithSession | null> {
  const grant = await findDeliveryGrantByRawToken(rawToken);
  if (!grant) return null;
  const session = await getPrisma().guestSession.findUnique({
    where: { id: grant.guestSessionId },
    include: {
      photos: { orderBy: [{ kind: "asc" }, { sequence: "asc" }] },
    },
  });
  if (!session) return null;
  return { ...grant, guestSession: session };
}

/**
 * Validate a raw gallery token against grant + session rules.
 * Failures always throw GalleryUnavailableError with a generic message.
 */
export function assertGalleryAccess(
  grant: Pick<DeliveryGrant, "expiresAt" | "revokedAt" | "guestSessionId">,
  session: Pick<GuestSession, "id" | "status" | "deliveryStatus" | "expiresAt"> & {
    photos: Array<Pick<SessionPhoto, "id">>;
  },
  now = new Date(),
): void {
  if (!isDeliveryGrantActive(grant, now)) {
    throw new GalleryUnavailableError();
  }
  if (grant.guestSessionId !== session.id) {
    throw new GalleryUnavailableError();
  }
  if (session.status !== "COMPLETED") {
    throw new GalleryUnavailableError();
  }
  if (session.deliveryStatus === "EXPIRED" || session.deliveryStatus === "FAILED") {
    throw new GalleryUnavailableError();
  }
  if (!DELIVERY_OK.has(session.deliveryStatus)) {
    throw new GalleryUnavailableError();
  }
  // Authoritative retention clock — visits/downloads never extend this.
  if (session.expiresAt.getTime() <= now.getTime()) {
    throw new GalleryUnavailableError();
  }
  if (session.photos.length === 0) {
    throw new GalleryUnavailableError();
  }
}

function filenameForPhoto(photo: SessionPhoto): string {
  const ext =
    photo.contentType === "image/png" ? "png" : photo.contentType === "image/webp" ? "webp" : "jpg";
  const kind = photo.kind.toLowerCase();
  return `memori-${kind}-${photo.sequence}.${ext}`;
}

function contentDispositionAttachment(filename: string): string {
  const safe = filename.replace(/[^\w.\-]+/g, "_");
  return `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * Resolve a public gallery for a raw token. Records a customer access by default.
 * Response fields never include organizationId, photoboxId, objectKey, or payment details.
 */
export async function resolveGallery(rawToken: string, deps?: GalleryServiceDeps): Promise<GalleryView> {
  const now = nowOf(deps);
  const token = rawToken.trim();
  if (token.length < 32 || token.length > 256) {
    throw new GalleryUnavailableError();
  }

  let bundle: GrantWithSession | null;
  try {
    bundle = await loadGrantBundle(token);
  } catch {
    throw new GalleryUnavailableError();
  }
  if (!bundle) throw new GalleryUnavailableError();

  try {
    assertGalleryAccess(bundle, bundle.guestSession, now);
  } catch {
    throw new GalleryUnavailableError();
  }

  if (deps?.recordAccess !== false) {
    await recordDeliveryGrantAccess(bundle.id, now);
  }

  const storage = storageOf(deps);
  const photos: GalleryPhotoView[] = [];
  try {
    for (const photo of bundle.guestSession.photos) {
      const signed = await storage.createDownloadUrl({
        key: photo.objectKey,
        expiresInSeconds: GALLERY_SIGNED_URL_TTL_SECONDS,
        responseContentType: photo.contentType,
      });
      photos.push({
        photoId: photo.id,
        kind: photo.kind,
        sequence: photo.sequence,
        contentType: photo.contentType,
        viewUrl: signed.url,
        downloadPath: `/api/d/${encodeURIComponent(token)}/photos/${photo.id}`,
        byteSize: photo.byteSize,
      });
    }
  } catch (err) {
    if (
      err instanceof StorageConfigError ||
      err instanceof StorageOperationError ||
      err instanceof StorageNotFoundError
    ) {
      throw new GalleryUnavailableError();
    }
    throw err;
  }

  return {
    expiresAt: bundle.expiresAt.toISOString(),
    photos,
    framedCount: photos.filter((p) => p.kind === "FRAMED").length,
    originalCount: photos.filter((p) => p.kind === "ORIGINAL").length,
  };
}

/**
 * Re-validate grant and return a short-lived signed download URL for one photo
 * belonging to the granted session. Counts as a customer download access.
 */
export async function resolveGalleryPhotoDownload(
  rawToken: string,
  photoId: string,
  deps?: GalleryServiceDeps,
): Promise<{ url: string; contentType: string; filename: string }> {
  const now = nowOf(deps);
  const token = rawToken.trim();
  if (token.length < 32 || token.length > 256 || !photoId.trim()) {
    throw new GalleryUnavailableError();
  }

  const bundle = await loadGrantBundle(token);
  if (!bundle) throw new GalleryUnavailableError();
  assertGalleryAccess(bundle, bundle.guestSession, now);

  const photo = bundle.guestSession.photos.find((p) => p.id === photoId);
  if (!photo) throw new GalleryUnavailableError();

  if (deps?.recordAccess !== false) {
    await recordDeliveryGrantAccess(bundle.id, now);
  }

  const storage = storageOf(deps);
  const filename = filenameForPhoto(photo);
  try {
    const signed = await storage.createDownloadUrl({
      key: photo.objectKey,
      expiresInSeconds: GALLERY_SIGNED_URL_TTL_SECONDS,
      responseContentType: photo.contentType,
      responseContentDisposition: contentDispositionAttachment(filename),
    });
    return { url: signed.url, contentType: photo.contentType, filename };
  } catch {
    throw new GalleryUnavailableError();
  }
}

export function galleryUnavailableMessage(): string {
  return GALLERY_UNAVAILABLE_MESSAGE;
}
