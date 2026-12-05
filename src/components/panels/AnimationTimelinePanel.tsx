import { useEffect, useRef, useState } from "react";
import { saveAs } from "file-saver";
import { useAnimationStore } from "@/store/animationStore";
import { useCanvasStore } from "@/store/canvasStore";
import { useLayersStore } from "@/store/layersStore";
import { useNotificationStore } from "@/store/notificationStore";
import { applyAnimationFrame, exportAnimation, type AnimationFormat } from "@/utils/animationExport";

export function AnimationTimelinePanel() {
  const { tracks, currentTime, isPlaying, duration, selectedKeyframeId, setCurrentTime, setPlaying,
    setDuration, addTrack, removeTrack, addKeyframe, removeKeyframe, selectKeyframe } = useAnimationStore();
  const canvas = useCanvasStore((state) => state.canvas);
  const layers = useLayersStore((state) => state.layers);
  const [loop, setLoop] = useState(true);
  const [fps, setFps] = useState(24);
  const [format, setFormat] = useState<AnimationFormat>("gif");
  const [progress, setProgress] = useState<number | null>(null);
  const exportController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isPlaying || !canvas) return;
    const current = useAnimationStore.getState().currentTime;
    const start = performance.now() - (current >= duration ? 0 : current);
    let frame = 0;
    const tick = (time: number) => {
      const elapsed = time - start;
      if (!loop && elapsed >= duration) {
        setCurrentTime(duration);
        setPlaying(false);
        return;
      }
      setCurrentTime(elapsed % duration);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [canvas, isPlaying, duration, loop, setPlaying, setCurrentTime]);

  useEffect(() => {
    if (!canvas || tracks.length === 0) return;
    applyAnimationFrame(canvas, currentTime);
    canvas.requestRenderAll();
  }, [canvas, currentTime, tracks]);

  useEffect(() => () => exportController.current?.abort(), [canvas]);

  const addSelected = () => {
    const id = canvas?.getActiveObject()?.data?.layerId as string | undefined;
    if (!id) {
      useNotificationStore.getState().addToast("Select a layer on the canvas first.", "info");
      return;
    }
    if (!tracks.some((track) => track.objectId === id)) addTrack(id);
  };

  const download = async () => {
    if (!canvas || exportController.current) return;
    setPlaying(false);
    const controller = new AbortController();
    exportController.current = controller;
    setProgress(0);
    try {
      const blob = await exportAnimation(canvas, format, fps, controller.signal, setProgress);
      if (!controller.signal.aborted) saveAs(blob, `designbox-animation.${format === "png-zip" ? "zip" : format}`);
    } catch (error) {
      if (!controller.signal.aborted) {
        useNotificationStore.getState().addToast(error instanceof Error ? error.message : "Animation export failed.", "error");
      }
    } finally {
      exportController.current = null;
      setProgress(null);
    }
  };

  return (
    <section aria-label="Animation timeline" className="panel flex h-full flex-col gap-2 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button className="rounded bg-indigo-600 px-3 py-1 text-white" onClick={() => setPlaying(!isPlaying)}>
          {isPlaying ? "Pause" : "Play"}
        </button>
        <button className="surface rounded px-2 py-1" onClick={() => { setPlaying(false); setCurrentTime(0); }}>Reset</button>
        <button className="surface rounded px-2 py-1" onClick={addSelected}>Add selected layer</button>
        <label className="flex items-center gap-1">Duration
          <input className="surface w-14 rounded px-1 py-1" type="number" min="0.1" max="60" step="0.1"
            value={duration / 1000} onChange={(event) => setDuration(event.target.valueAsNumber * 1000)} /> s
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={loop} onChange={(event) => setLoop(event.target.checked)} /> Loop
        </label>
        <label className="flex items-center gap-1">FPS
          <select className="surface rounded px-2 py-1" value={fps} onChange={(event) => setFps(Number(event.target.value))}>
            {[12, 24, 30, 60].map((rate) => <option key={rate}>{rate}</option>)}
          </select>
        </label>
        <select aria-label="Animation export format" className="surface rounded px-2 py-1"
          value={format} onChange={(event) => setFormat(event.target.value as AnimationFormat)}>
          <option value="gif">GIF</option>
          <option value="webm">WebM</option>
          <option value="png-zip">PNG sequence (ZIP)</option>
          <option value="apng">APNG</option>
        </select>
        {progress === null
          ? <button className="surface rounded px-2 py-1" onClick={() => void download()}>Export animation</button>
          : <button className="surface rounded px-2 py-1" onClick={() => exportController.current?.abort()}>
              Cancel export ({progress}%)
            </button>}
      </div>
      <label className="flex items-center gap-2">
        <span className="w-24 tabular-nums">{(currentTime / 1000).toFixed(2)} s</span>
        <input type="range" aria-label="Scrub animation" className="min-w-12 flex-1 accent-indigo-500"
          min={0} max={duration} value={currentTime}
          onChange={(event) => { setPlaying(false); setCurrentTime(event.target.valueAsNumber); }} />
      </label>
      <div className="min-h-0 flex-1 space-y-1 overflow-auto">
        {tracks.length === 0 && <p className="text-slate-400">Select a layer to add a keyframe track.</p>}
        {tracks.map((track) => {
          const layer = layers.find((layer) => layer.id === track.objectId);
          const frame = track.keyframes.find((item) => item.id === selectedKeyframeId);
          return (
            <div key={track.id} className="surface flex items-center gap-2 rounded p-1.5">
              <div className="w-24 shrink-0 truncate">{layer?.name ?? "Missing layer"}</div>
              <div className="relative mx-2 h-5 flex-1 rounded bg-[var(--bg-primary)]">
                <div className="pointer-events-none absolute inset-y-0 border-l border-red-400"
                  style={{ left: `${currentTime * 100 / duration}%` }} />
                {track.keyframes.map((item) => (
                  <button key={item.id} title={`Keyframe at ${(item.time / 1000).toFixed(2)} s`}
                    className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-sm ${frame?.id === item.id ? "bg-indigo-400" : "bg-amber-400"}`}
                    style={{ left: `${item.time * 100 / duration}%` }}
                    onClick={() => { setPlaying(false); selectKeyframe(item.id); setCurrentTime(item.time); }} />
                ))}
              </div>
              <button className="surface rounded px-2 py-1" disabled={!layer} onClick={() => {
                const object = layer?.object;
                if (!object) return;
                addKeyframe(track.id, currentTime, { x: object.left, y: object.top, angle: object.angle,
                  scaleX: object.scaleX, scaleY: object.scaleY, opacity: object.opacity });
              }}>Add keyframe</button>
              {frame && <button className="surface rounded px-2 py-1" onClick={() => {
                removeKeyframe(track.id, frame.id);
                selectKeyframe(null);
              }}>Delete keyframe</button>}
              <button className="surface rounded px-2 py-1" aria-label="Remove track" onClick={() => removeTrack(track.id)}>×</button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
