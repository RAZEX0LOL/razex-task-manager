import path from "node:path";
import { fileURLToPath } from "node:url";
import { AccessToken, EgressClient, RoomServiceClient, EncodedFileOutput, EncodedFileType, EgressStatus } from "livekit-server-sdk";

export const mediaConfigured = () => Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
const credentials = () => [process.env.LIVEKIT_HTTP_URL || process.env.LIVEKIT_URL?.replace(/^ws/, "http"), process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET];
export const mediaAvailable = async () => {
  if (!mediaConfigured()) return false;
  try {
    const response = await fetch(credentials()[0], { signal: AbortSignal.timeout(1500), redirect: "error" });
    await response.body?.cancel();
    return response.ok;
  } catch { return false; }
};
export const roomName = (id) => `meeting-${id}`;
export const recordingDirectory = () => path.resolve(process.env.MEETING_RECORDINGS_DIR || fileURLToPath(new URL("../.recordings", import.meta.url)));
export const recordingPath = (id) => {
  if (!/^[a-f0-9]{24}$/i.test(String(id))) throw new Error("Invalid recording identifier");
  return path.join(recordingDirectory(), `${id}.mp4`);
};
export const meetingToken = async (meeting, user) => {
  const token = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, { identity: String(user._id), name: user.name, ttl: "5m" });
  token.addGrant({ roomJoin: true, room: roomName(meeting._id), canPublish: true, canSubscribe: true, canPublishData: false });
  return token.toJwt();
};
export const startRecording = async (id) => new EgressClient(...credentials()).startRoomCompositeEgress(
  roomName(id), new EncodedFileOutput({ fileType: EncodedFileType.MP4, filepath: `/recordings/${id}.mp4` }), { audioOnly: true },
);
export const stopRecording = (id) => new EgressClient(...credentials()).stopEgress(id);
export const recordingState = async (id) => {
  const rows = await new EgressClient(...credentials()).listEgress({ egressId: id });
  const row = rows[0];
  if (!row) return "waiting";
  if (row.status === EgressStatus.EGRESS_COMPLETE) return "ready";
  if ([EgressStatus.EGRESS_FAILED, EgressStatus.EGRESS_ABORTED, EgressStatus.EGRESS_LIMIT_REACHED].includes(row.status)) return "failed";
  return "waiting";
};
export const closeRoom = async (id) => {
  try { await new RoomServiceClient(...credentials()).deleteRoom(roomName(id)); }
  catch (error) { if (error.code !== "not_found") throw error; }
};
