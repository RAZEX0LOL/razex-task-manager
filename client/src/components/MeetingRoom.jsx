import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { FiMic, FiMicOff, FiVideo, FiVideoOff, FiMonitor, FiPhoneOff, FiVolume2 } from "react-icons/fi";

const MediaTrack = ({ item }) => {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    item.track.attach(element);
    return () => { item.track.detach(element); };
  }, [item.track]);
  if (item.track.kind === Track.Kind.Audio) return <audio ref={ref} autoPlay />;
  return <div className='relative aspect-video min-w-0 overflow-hidden rounded-md bg-black'><video className='h-full w-full object-contain' ref={ref} autoPlay playsInline muted={item.local} /><span className='absolute bottom-2 left-2 max-w-[90%] truncate rounded bg-black/70 px-2 py-1 text-xs text-white'>{item.name}</span></div>;
};

const MeetingRoom = ({ connection, onLeave }) => {
  const roomRef = useRef(null);
  const [tracks, setTracks] = useState([]);
  const [names, setNames] = useState([]);
  const [status, setStatus] = useState("Подключение…");
  const [error, setError] = useState("");
  const [mic, setMic] = useState(false);
  const [camera, setCamera] = useState(false);
  const [screen, setScreen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;
    let cancelled = false;
    const sync = () => {
      const items = [], labels = [];
      for (const participant of [room.localParticipant, ...room.remoteParticipants.values()]) {
        labels.push(participant.name || participant.identity);
        for (const publication of participant.trackPublications.values()) {
          if (!publication.track || publication.isMuted || (participant === room.localParticipant && publication.kind === Track.Kind.Audio)) continue;
          items.push({ key: publication.trackSid, track: publication.track, local: participant === room.localParticipant, name: participant.name || participant.identity });
        }
      }
      setTracks(items);
      setNames(labels);
      setMic(room.localParticipant.isMicrophoneEnabled);
      setCamera(room.localParticipant.isCameraEnabled);
      setScreen(room.localParticipant.isScreenShareEnabled);
    };
    for (const event of [RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished, RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected]) room.on(event, sync);
    room.on(RoomEvent.Reconnecting, () => setStatus("Восстановление соединения…"));
    room.on(RoomEvent.Reconnected, () => setStatus("На связи"));
    room.on(RoomEvent.Disconnected, () => { setStatus("Соединение завершено"); setTracks([]); });
    (async () => {
      try {
        await room.connect(connection.url, connection.token);
        if (cancelled) { await room.disconnect(); return; }
        setStatus("На связи");
        sync();
        try { await room.localParticipant.setMicrophoneEnabled(true); }
        catch { setError("Микрофон недоступен. Разрешите доступ к нему в браузере."); }
        if (!cancelled) sync();
      } catch { if (!cancelled) setError("Не удалось подключиться к медиасерверу. Проверьте соединение."); }
    })();
    return () => { cancelled = true; room.removeAllListeners(); room.disconnect(); roomRef.current = null; };
  }, [connection]);
  const toggle = async (kind) => {
    const participant = roomRef.current?.localParticipant;
    if (!participant || busy) return;
    setBusy(true);
    try {
      if (kind === "mic") { await participant.setMicrophoneEnabled(!mic); setMic(!mic); }
      if (kind === "camera") { await participant.setCameraEnabled(!camera); setCamera(!camera); }
      if (kind === "screen") { await participant.setScreenShareEnabled(!screen); setScreen(!screen); }
      setError("");
    } catch { setError("Не удалось включить устройство. Проверьте разрешения браузера."); }
    finally { setBusy(false); }
  };
  return <section className='border-y border-line py-5'>
    <div className='mb-4 flex flex-wrap justify-between gap-2'><span className='text-sm font-medium'>{status}</span><span className='text-sm text-content-secondary'>Участников: {names.length}</span></div>
    {error && <p role='alert' className='mb-3 text-sm text-rose-600'>{error}</p>}
    <div className='grid min-w-0 gap-3 sm:grid-cols-2'>{tracks.map((item) => <MediaTrack key={item.key} item={item} />)}</div>
    <div className='mt-3 flex flex-wrap gap-2'>{names.map((name, index) => <span className='border-b border-line px-2 py-1 text-sm' key={`${name}-${index}`}>{name}</span>)}</div>
    <div className='mt-5 flex flex-wrap items-center justify-center gap-3'>
      {[{ kind: "mic", active: mic, label: mic ? "Выключить микрофон" : "Включить микрофон", Icon: mic ? FiMic : FiMicOff }, { kind: "camera", active: camera, label: camera ? "Выключить камеру" : "Включить камеру", Icon: camera ? FiVideo : FiVideoOff }, { kind: "screen", active: screen, label: screen ? "Остановить демонстрацию" : "Показать экран", Icon: FiMonitor }].map(({ kind, active, label, Icon }) => <button key={kind} type='button' title={label} aria-label={label} aria-pressed={active} disabled={busy} className={`ui-icon-button border border-line ${active ? "bg-brand-soft" : ""}`} onClick={() => toggle(kind)}><Icon /></button>)}
      <button type='button' className='ui-icon-button' title='Включить звук' aria-label='Включить звук' onClick={() => roomRef.current?.startAudio().catch(() => setError("Браузер не разрешил воспроизведение звука"))}><FiVolume2 /></button>
      <button type='button' className='ui-icon-button bg-rose-600 text-white' title='Выйти из звонка' aria-label='Выйти из звонка' onClick={onLeave}><FiPhoneOff /></button>
    </div>
  </section>;
};
export default MeetingRoom;
