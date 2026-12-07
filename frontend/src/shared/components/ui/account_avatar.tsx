import { useState, type ReactNode } from "react";
import { api_asset_url } from "../../api/uploads";

function Photo({ src, fallback }: { src: string; fallback: ReactNode }) {
    const [failed, set_failed] = useState(false);
    return failed ? (
        fallback
    ) : (
        <img
            src={src}
            alt=""
            className="size-full rounded-full object-cover"
            onError={() => set_failed(true)}
        />
    );
}

export default function AccountAvatar({
    photo_url,
    fallback,
    className = "",
}: {
    photo_url?: string | null;
    fallback: ReactNode;
    className?: string;
}) {
    const src = photo_url?.startsWith("/api/profile/photos/file/")
        ? api_asset_url(photo_url)
        : null;
    return (
        <span aria-hidden="true" className={`overflow-hidden ${className}`}>
            {src ? <Photo key={src} src={src} fallback={fallback} /> : fallback}
        </span>
    );
}
