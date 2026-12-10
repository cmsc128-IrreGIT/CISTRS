// The list remains a real scroll container. This track is a pointer-only
// alternative to the native thumb; keyboard users scroll via the combobox.
export default function mountSelectScrollTrack(
    list: HTMLDivElement,
    track: HTMLDivElement,
    thumb: HTMLDivElement,
) {
    let drag: { id: number; offset: number } | undefined;
    function sync() {
        const max = Math.max(0, list.scrollHeight - list.clientHeight);
        track.hidden = max === 0;
        if (!max) return;
        const height = track.clientHeight;
        const thumb_height = Math.min(
            height,
            Math.max(28, (height * list.clientHeight) / list.scrollHeight),
        );
        thumb.style.height = `${thumb_height}px`;
        thumb.style.top = `${((height - thumb_height) * list.scrollTop) / max}px`;
    }
    function move(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.id) return;
        const rect = track.getBoundingClientRect();
        const travel = track.clientHeight - thumb.offsetHeight;
        if (travel > 0) {
            const fraction = Math.max(
                0,
                Math.min(1, (event.clientY - rect.top - drag.offset) / travel),
            );
            list.scrollTop = fraction * (list.scrollHeight - list.clientHeight);
            sync();
        }
    }
    function start(event: PointerEvent) {
        if (event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = thumb.getBoundingClientRect();
        const on_thumb =
            event.clientY >= rect.top && event.clientY <= rect.bottom;
        drag = {
            id: event.pointerId,
            offset: on_thumb ? event.clientY - rect.top : rect.height / 2,
        };
        track.setPointerCapture(event.pointerId);
        if (!on_thumb) move(event);
    }
    function stop(event: PointerEvent) {
        if (drag?.id !== event.pointerId) return;
        drag = undefined;
        if (track.hasPointerCapture(event.pointerId))
            track.releasePointerCapture(event.pointerId);
    }
    function wheel(event: WheelEvent) {
        event.preventDefault();
        const scale =
            event.deltaMode === 1
                ? 16
                : event.deltaMode === 2
                  ? list.clientHeight
                  : 1;
        list.scrollTop += event.deltaY * scale;
    }
    sync();
    const observer =
        typeof ResizeObserver === "undefined"
            ? undefined
            : new ResizeObserver(sync);
    observer?.observe(list);
    const mutation = new MutationObserver(sync);
    mutation.observe(list, {
        childList: true,
        subtree: true,
        characterData: true,
    });
    list.addEventListener("scroll", sync, { passive: true });
    track.addEventListener("pointerdown", start);
    track.addEventListener("pointermove", move);
    track.addEventListener("pointerup", stop);
    track.addEventListener("pointercancel", stop);
    track.addEventListener("lostpointercapture", stop);
    track.addEventListener("wheel", wheel, { passive: false });
    return () => {
        observer?.disconnect();
        mutation.disconnect();
        list.removeEventListener("scroll", sync);
        track.removeEventListener("pointerdown", start);
        track.removeEventListener("pointermove", move);
        track.removeEventListener("pointerup", stop);
        track.removeEventListener("pointercancel", stop);
        track.removeEventListener("lostpointercapture", stop);
        track.removeEventListener("wheel", wheel);
    };
}
