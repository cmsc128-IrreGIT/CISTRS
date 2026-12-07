export const ACCOUNT_PHOTO_CHANGED = "cistrs:account-photo-changed";

export type AccountPhotoChange = {
    employee_id: string;
    photo_url: string | null;
};

export function publish_account_photo(
    employee_id: string,
    photo: string | null | undefined,
) {
    const photo_url = photo?.startsWith("/api/profile/photos/file/")
        ? photo
        : null;
    window.dispatchEvent(
        new CustomEvent<AccountPhotoChange>(ACCOUNT_PHOTO_CHANGED, {
            detail: { employee_id, photo_url },
        }),
    );
}
