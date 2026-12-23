import { useEffect, useRef, type RefObject } from 'react'

export type Facing = 'environment' | 'user'

// Runs the phone's camera in a <video> only while `live` is true, and always
// stops it afterwards. Shared by the member photo and the receipt picture.
// onFail: the browser refused (no permission, no camera, not HTTPS).
export function useLiveCamera(
  live: boolean,
  facing: Facing,
  video: RefObject<HTMLVideoElement | null>,
  onFail: () => void,
  idealWidth = 1280,
) {
  const fail = useRef(onFail)
  useEffect(() => {
    fail.current = onFail
  })

  useEffect(() => {
    if (!live) return
    let stream: MediaStream | undefined
    let cancelled = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing, width: { ideal: idealWidth } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (video.current) video.current.srcObject = s
      })
      .catch(() => {
        if (!cancelled) fail.current()
      })
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [live, facing, video, idealWidth])
}
